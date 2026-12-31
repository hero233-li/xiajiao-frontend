# 阶段四 · 可靠性保障：ACK、重试与死信队列

> **一句话目标**：外部接口超时 / 500 时自动重试 3 次（1s → 2s → 4s 指数退避），重试耗尽后消息进死信队列 `api.task.dead` 等人工排查；而 400 这种「参数本身错了」的异常**一次都不重试**，直接进死信队列。

---

## 1. 本阶段目标与产出

| 外部接口表现 | 本阶段行为 | 对应 Celery |
| --- | --- | --- |
| 连接超时 / 读超时 | 重试 3 次，间隔 1s→2s→4s | `autoretry_for=(Timeout,)`, `retry_backoff=True` |
| HTTP 500 / 502 / 503 | 同上 | `autoretry_for=(HTTPError,)` |
| HTTP 400 / 404 / 422 | **不重试**，直接进 DLQ | `throw Ignore()` / `dont_autoretry_for` |
| 重试耗尽 | 消息进 `api.task.dead`（DLQ），主队列不留残渣 | `task_reject_on_worker_lost` + `dead_letter_queue` |
| 消费成功 | 容器 ack，消息从队列删除 | `acks_late` + 正常返回 |

**你要掌握的东西**：

- ACK 三种模式的区别，以及 Spring 的「auto」到底是什么语义
- `RetryTemplate` + `SimpleRetryPolicy`（按异常类型决定重不重试）+ `ExponentialBackOffPolicy`
- `AmqpRejectAndDontRequeueException` 到底绕过了什么
- DLX / DLQ 声明 + `x-death` 头怎么看
- 为什么「改了队列参数必须删掉旧队列」

---

## 2. 先把异常分成两类

这是整个可靠性设计的地基 —— **「要不要重试」取决于错误性质，不是取决于你在哪儿 catch**。

阶段二说的 `ExternalApiClient` 打出去之后可能抛出三种东西：

| 异常 | 触发条件 | 该不该重试 |
| --- | --- | --- |
| `HttpClientErrorException`（4xx） | 参数错、路径错、鉴权失败 | ❌ 重试 100 次结果一样，只会浪费机器 |
| `HttpServerErrorException`（5xx） | 对方挂了、内部错误 | ✅ 典型的瞬时故障 |
| `ResourceAccessException` | 连接超时 / 读超时 / 连不上 | ✅ 瞬时故障（网络抖动、对方偶发慢） |
| `HttpClientErrorException.TooManyRequests`（429） | 被限流 | ✅ 例外：4xx 里唯一值得重试的（进阶） |

所以先定义两个业务异常，把语义显式化：

```java
// src/main/java/com/apitaskhub/exception/RetryableApiException.java
package com.apitaskhub.exception;

/** 可重试：5xx、超时、限流。重试 3 次后仍失败才放弃 */
public class RetryableApiException extends RuntimeException {
    public RetryableApiException(String message, Throwable cause) {
        super(message, cause);
    }
}
```

```java
// src/main/java/com/apitaskhub/exception/NonRetryableApiException.java
package com.apitaskhub.exception;

/** 不可重试：4xx（除 429）。一次都不重试，直接进死信队列等人工处理 */
public class NonRetryableApiException extends RuntimeException {
    public NonRetryableApiException(String message, Throwable cause) {
        super(message, cause);
    }
}
```

---

## 3. ACK 机制：Spring 的 `auto` 不是 AMQP 的 `autoAck`

这块是最容易混的，先把三种模式钉死：

| AMQP / Spring | 谁负责 ack | 什么时候 ack | 消费者挂了会怎样 |
| --- | --- | --- | --- |
| `NONE`（AMQP `autoAck=true`） | broker | 消息**投递出去**就算成功 | 任务**永久丢失**，等于 Celery 的 `acks_late=False` + worker 被杀 |
| `AUTO`（**Spring 默认**） | 容器 | **监听方法正常返回后** | 消息还在队列里（Unacked），重连后重新投递 |
| `MANUAL` | 你的代码（`ChannelAwareMessageListener` + `channel.basicAck`） | 你说了算 | 你可以「先做业务再 ack」，适合「落库成功才算成功」的场景 |

> **关键认知**：Spring 的 `AcknowledgeMode.AUTO` = 「由容器在监听方法成功返回后 ack」，等价于 Celery 的 `task_acks_late=True`。
> 这和 AMQP 协议的 `autoAck=true`（投递即确认）完全不是一个东西，名字撞车而已。

**失败时的分支**（这段逻辑决定消息死活）：

```
监听方法抛异常
   ├─ 异常是 AmqpRejectAndDontRequeueException ──► reject，且【不重回队列】──► 进 DLQ
   ├─ default-requeue-rejected = false ─────────► reject，不重回队列 ────────► 进 DLQ
   └─ default-requeue-rejected = true ──────────► reject，重回队列头部 ──────► 死循环（毒消息！）
```

### `AmqpRejectAndDontRequeueException` 绕过了什么

它绕过的就是上表**最后两行**的判定 —— 具体来说：

1. **绕过 `default-requeue-rejected` 配置**。即使你把它配成 `true`（失败重回队列），只要抛出这个异常，容器也会强制 reject 且不 requeue。它是一条「立刻执行、不走配置」的强制通道。
2. **绕过 Spring 的错误处理器链里的「重回队列」分支**。`SimpleMessageListenerContainer` 捕获异常后，先判断是不是 `AmqpRejectAndDontRequeueException`，是就直接调 `basicReject(deliveryTag, false)`；否则才去看 `defaultRequeueRejected`。
3. **绕不过 DLX**。reject 之后消息仍然按队列的 `x-dead-letter-exchange` 参数走 —— 这正是我们想让它进 DLQ 的路径。

所以：`AmqpRejectAndDontRequeueException` 的语义 = **「这条消息别重投了，直接判死」**，它就是 Spring AMQP 给你的「立即放弃」开关。下面 `RejectAndDontRequeueRecoverer` 干的事情就是替你抛这个异常。

---

## 4. 本地 mock 接口：可控的故障发生器

> 阶段零文档预告过一个 `MockExternalController`，这里先给最小版（状态码 + 延迟可控），阶段六会再扩展一个「并发聚合」专用端点。
> 有了它，验证 500 / 400 / 超时都不用靠公网接口，快且稳定。

```java
// src/main/java/com/apitaskhub/controller/MockExternalController.java
package com.apitaskhub.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 模拟「不稳定的第三方接口」。
 *   GET/POST /mock/status/{code}?delayMs=0   返回任意状态码，可指定延迟
 *   POST     /mock/echo                      回显 body，永远 200
 * 注意：这是本地测试用的，生产要删掉或加鉴权。
 */
@RestController
@RequestMapping("/mock")
public class MockExternalController {

    private static final Logger log = LoggerFactory.getLogger(MockExternalController.class);

    @RequestMapping("/status/{code}")
    public ResponseEntity<Map<String, Object>> status(
            @PathVariable int code,
            @RequestParam(defaultValue = "0") long delayMs) throws InterruptedException {

        if (delayMs > 0) {
            Thread.sleep(delayMs);   // 故意慢，用来触发调用方的读超时
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("mock", true);
        body.put("status", code);
        body.put("delayMs", delayMs);
        body.put("message", code >= 500 ? "模拟服务端故障" : (code >= 400 ? "模拟参数错误" : "OK"));

        log.info("[mock] 返回 status={} delayMs={}", code, delayMs);
        return ResponseEntity.status(code).body(body);
    }

    @PostMapping("/echo")
    public Map<String, Object> echo(@RequestBody(required = false) Map<String, Object> payload) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("mock", true);
        body.put("echo", payload);
        return body;
    }
}
```

验收时把消息里的 `targetUrl` 写成：

| 目的 | targetUrl |
| --- | --- |
| 触发 500 重试 | `http://localhost:8080/mock/status/500` |
| 触发 400 不重试 | `http://localhost:8080/mock/status/400` |
| 触发读超时 | `http://localhost:8080/mock/status/200?delayMs=6000`（配合 5s read timeout） |
| 正常成功 | `http://localhost:8080/mock/echo` |

> 注意 mock 接口和你的应用同一个进程（同端口 8080），`Thread.sleep` 会占一个 Tomcat 线程。本地验证够用，别在压测时用它。

---

## 5. 消费者改造：异常分类 + 尝试次数日志

```java
// src/main/java/com/apitaskhub/consumer/TaskConsumer.java
package com.apitaskhub.consumer;

import com.apitaskhub.client.ExternalApiClient;
import com.apitaskhub.dto.TaskMessage;
import com.apitaskhub.exception.NonRetryableApiException;
import com.apitaskhub.exception.RetryableApiException;
import com.apitaskhub.mq.RabbitConfig;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.retry.RetryContext;
import org.springframework.retry.support.RetrySynchronizationManager;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;

@Component
public class TaskConsumer {

    private static final Logger log = LoggerFactory.getLogger(TaskConsumer.class);

    private final ExternalApiClient externalApiClient;

    public TaskConsumer(ExternalApiClient externalApiClient) {
        this.externalApiClient = externalApiClient;
    }

    @RabbitListener(queues = RabbitConfig.TASK_QUEUE)
    public void onTask(TaskMessage message) {
        // 当前是第几次尝试：RetryTemplate 会把上下文放在 ThreadLocal 里
        RetryContext ctx = RetrySynchronizationManager.getContext();
        int attempt = (ctx == null) ? 1 : ctx.getRetryCount() + 1;

        long start = System.currentTimeMillis();
        log.info("[taskId={}] 第 {} 次尝试 url={}", message.taskId(), attempt, message.targetUrl());

        try {
            JsonNode result = externalApiClient.callAbsolute(
                    message.targetUrl(), message.method(), message.payload());

            log.info("[taskId={}] 执行成功，第 {} 次尝试，耗时={}ms",
                    message.taskId(), attempt, System.currentTimeMillis() - start);

        } catch (HttpClientErrorException e) {
            int status = e.getStatusCode().value();

            // 429 限流是 4xx 里唯一值得重试的（进阶：这里先按不可重试处理，需要时单独放行）
            if (status == 429) {
                throw new RetryableApiException("外部接口限流 429", e);
            }

            // 4xx：参数/路径/鉴权错，重试没意义 —— 抛不可重试异常，RetryPolicy 直接放行给 recoverer
            log.warn("[taskId={}] 外部接口 4xx status={}，不重试，直接进死信队列", message.taskId(), status);
            throw new NonRetryableApiException("外部接口返回 " + status, e);

        } catch (HttpServerErrorException e) {
            // 5xx：瞬时故障，可重试
            log.warn("[taskId={}] 外部接口 5xx status={}，准备重试", message.taskId(), e.getStatusCode().value());
            throw new RetryableApiException("外部接口返回 " + e.getStatusCode().value(), e);

        } catch (ResourceAccessException e) {
            // 超时 / 连不上：瞬时故障，可重试
            log.warn("[taskId={}] 外部接口超时或不可达：{}，准备重试", message.taskId(), e.getMessage());
            throw new RetryableApiException("外部接口不可达：" + e.getMessage(), e);
        }
    }
}
```

> **`catch` 顺序很重要**：`HttpClientErrorException` / `HttpServerErrorException` 都是 `RestClientResponseException` 的子类，必须写在前面。如果你先 catch 了父类，4xx 和 5xx 就分不开了。
> **`ResourceAccessException` 不在上面那条继承链里**（它是 `RestClientException` 的另一分支），所以放最后独立 catch。

---

## 6. 重试配置：显式 `RetryTemplate` + 自定义容器工厂

### 6.1 两种配法，为什么选显式的那种

| 方式 | 代码量 | 能按异常类型决定「不重试」吗 |
| --- | --- | --- |
| yml：`spring.rabbitmq.listener.simple.retry.*`（3 行搞定） | 少 | ❌ 默认所有异常都重试，400 会被重试 4 次 |
| **显式 `RetryTemplate` + 自定义 `SimpleRabbitListenerContainerFactory`** | 多，但一目了然 | ✅ `SimpleRetryPolicy` 可以按异常类精确控制 |

我们的验收要求里明确有「400 一次都不重试」，所以走显式方案。

> **代价**：一旦自己定义了 `rabbitListenerContainerFactory` Bean，yml 里 `spring.rabbitmq.listener.simple.*` 那一段就**不再生效**了（那些属性是由 Boot 的 configurer 应用到它自建工厂上的）。
> 所以第 3 阶段 yml 里的 `acknowledge-mode` / `prefetch` / `concurrency` 都要**搬到 Java 代码里**，并且把 yml 那段删掉，避免「改 yml 没反应」的困惑。
> `spring.rabbitmq.host/port/username/password`（连接相关）不受影响，继续由 yml 管。

### 6.2 删掉 yml 里的 listener 配置块

```yaml
# application.yml —— 删除 spring.rabbitmq.listener 整段（改到 Java 里配）
spring:
  rabbitmq:
    host: localhost
    port: 5672
    username: guest
    password: guest
    virtual-host: /
```

### 6.3 `RabbitRetryConfig`

```java
// src/main/java/com/apitaskhub/config/RabbitRetryConfig.java
package com.apitaskhub.config;

import com.apitaskhub.exception.NonRetryableApiException;
import com.apitaskhub.mq.RabbitConfig;
import org.springframework.amqp.core.AcknowledgeMode;
import org.springframework.amqp.core.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.rabbit.config.RetryInterceptorBuilder;
import org.springframework.amqp.rabbit.config.SimpleRabbitListenerContainerFactory;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.retry.RejectAndDontRequeueRecoverer;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.retry.backoff.ExponentialBackOffPolicy;
import org.springframework.retry.policy.SimpleRetryPolicy;
import org.springframework.retry.support.RetryTemplate;

import java.util.HashMap;
import java.util.Map;

@Configuration
public class RabbitRetryConfig {

    /**
     * 重试模板：由 RetryTemplate 决定「重试几次、隔多久、哪些异常不重试」。
     * 名称特意不叫 rabbitTemplate，避免和 RabbitTemplate 混淆。
     */
    @Bean
    public RetryTemplate rabbitRetryTemplate() {
        // ① 重试策略：maxAttempts = 4 表示【首次 + 3 次重试】—— 注意和 Celery 的 max_retries=3 计数口径一致
        //    retryableExceptions 里显式标 false 的异常：一次都不重试
        Map<String, Boolean> retryableExceptions = new HashMap<>();
        retryableExceptions.put(NonRetryableApiException.class.getName(), false);
        retryableExceptions.put(AmqpRejectAndDontRequeueException.class.getName(), false);

        // 第三个参数 traverseCauses=true：异常被包了一层（比如被代理/反射包过）也能按 cause 分类
        SimpleRetryPolicy retryPolicy = new SimpleRetryPolicy(4, retryableExceptions, true);

        // ② 退避策略：1s → 2s → 4s（指数退避，乘数 2）
        ExponentialBackOffPolicy backOffPolicy = new ExponentialBackOffPolicy();
        backOffPolicy.setInitialInterval(1000L);   // 第一次重试等 1s
        backOffPolicy.setMultiplier(2.0);          // 每次翻倍
        backOffPolicy.setMaxInterval(10000L);      // 最长等 10s，防止无限拉长

        RetryTemplate template = new RetryTemplate();
        template.setRetryPolicy(retryPolicy);
        template.setBackOffPolicy(backOffPolicy);
        return template;
    }

    /**
     * 自定义监听容器工厂 —— Bean 名必须是 rabbitListenerContainerFactory，
     * @RabbitListener 默认就是找这个名字的工厂。
     */
    @Bean
    public SimpleRabbitListenerContainerFactory rabbitListenerContainerFactory(
            ConnectionFactory connectionFactory,
            MessageConverter jsonMessageConverter,     // 阶段三那个 JSON 转换器 Bean
            RetryTemplate rabbitRetryTemplate) {

        SimpleRabbitListenerContainerFactory factory = new SimpleRabbitListenerContainerFactory();
        factory.setConnectionFactory(connectionFactory);
        factory.setMessageConverter(jsonMessageConverter);

        // ↓↓↓ 这些原本在 yml 的 spring.rabbitmq.listener.simple.* 里，现在搬到这里 ↓↓↓
        factory.setConcurrentConsumers(2);
        factory.setMaxConcurrentConsumers(8);
        factory.setPrefetchCount(5);
        factory.setAcknowledgeMode(AcknowledgeMode.AUTO);   // 方法成功返回后才 ack
        factory.setDefaultRequeueRejected(false);           // 失败不重回队列
        factory.setMissingQueuesFatal(false);               // 队列暂时不存在也不让应用退出

        // 把「重试」织进监听调用链：
        //   stateless：重试发生在同一个消费线程内，消息期间保持 Unacked
        //   recoverer：重试耗尽（或异常不可重试）时抛 AmqpRejectAndDontRequeueException
        //              → 容器 reject 且不 requeue → 队列有 DLX → 进 DLQ
        factory.setAdviceChain(RetryInterceptorBuilder.stateless()
                .retryOperations(rabbitRetryTemplate)
                .recoverer(new RejectAndDontRequeueRecoverer())
                .build());

        return factory;
    }
}
```

**执行链路（500 场景）**：

```
消息投递 → RetryInterceptor
             尝试1 (t=0s)   抛 RetryableApiException(500)
             等待 1s
             尝试2 (t=1s)   抛 RetryableApiException(500)
             等待 2s
             尝试3 (t=3s)   抛 RetryableApiException(500)
             等待 4s
             尝试4 (t=7s)   抛 RetryableApiException(500)
           → SimpleRetryPolicy 判定「不能重试了」（retryCount=3 == maxAttempts-1 之后）
           → RejectAndDontRequeueRecoverer.recover() 抛 AmqpRejectAndDontRequeueException
           → 容器 basicReject(tag, false) → 消息按 x-dead-letter-exchange 路由到 api.task.dead
```

**执行链路（400 场景）**：

```
消息投递 → 尝试1 (t=0s) 抛 NonRetryableApiException
         → SimpleRetryPolicy.canRetry() 返回 false（该异常标了不可重试）
         → 立刻走 recoverer → reject → 进 DLQ        （总共只有 1 次尝试，0ms 退避）
```

> **注意 `maxAttempts` 的计数**：Spring Retry 的 `maxAttempts=4` = 1 次原始调用 + 3 次重试。Celery 的 `max_retries=3` 也是 1 次原始 + 3 次重试，两者口径一致。
> 如果你在日志里看到 4 条「第 N 次尝试」，就是对的。

---

## 7. DLX / DLQ 声明

### 7.1 改 `RabbitConfig`：给主队列挂上死信交换机

```java
// src/main/java/com/apitaskhub/mq/RabbitConfig.java —— 在阶段三的基础上追加

public static final String DLX_EXCHANGE     = "api.task.dlx";
public static final String DEAD_QUEUE       = "api.task.dead";
public static final String DEAD_ROUTING_KEY = "api.task.dead";

/** 主队列：关键改动是挂上 deadLetterExchange / deadLetterRoutingKey */
@Bean
public Queue taskQueue() {
    return QueueBuilder.durable(TASK_QUEUE)
            .deadLetterExchange(DLX_EXCHANGE)          // 被 reject 的消息往这个交换机扔
            .deadLetterRoutingKey(DEAD_ROUTING_KEY)    // 用这个 routingKey 路由
            .build();
}

/** 死信交换机 */
@Bean
public DirectExchange dlxExchange() {
    return ExchangeBuilder.directExchange(DLX_EXCHANGE).durable(true).build();
}

/** 死信队列：不用再挂 DLX，否则死信会无限套娃 */
@Bean
public Queue deadQueue() {
    return QueueBuilder.durable(DEAD_QUEUE).build();
}

/** 死信队列绑定到死信交换机 */
@Bean
public Binding deadBinding(Queue deadQueue, DirectExchange dlxExchange) {
    return BindingBuilder.bind(deadQueue).to(dlxExchange).with(DEAD_ROUTING_KEY);
}
```

### 7.2 ⚠️ 改完队列参数必须删掉旧队列

RabbitMQ 不允许「原地修改已存在队列的参数」。改了 `taskQueue()` 之后重启，你会看到：

```
PRECONDITION_FAILED - inequivalent arg 'x-dead-letter-exchange' for queue 'api.task.queue'
in vhost '/': received 'api.task.dlx' but current is 'none'
```

**这不是代码错，是 broker 上还躺着旧队列。** 处理方式（任选一个）：

```bash
# 方式 1：管理后台 → Queues → api.task.queue → Delete Queue（最简单）

# 方式 2：命令行删
docker exec -it apitaskhub-rabbitmq rabbitmqctl delete_queue api.task.queue

# 方式 3：换个队列名（api.task.queue.v2）—— 生产环境更常用，因为旧消息还得留给人处理
```

> **记住这个规律**：队列的 `durable` / `arguments`（TTL、DLX、max-length…）都是**不可变参数**；只有 binding 可以随时增删。
> 凡是改队列声明，先想「线上这个队列删不删得起」。删不起 → 新建队列 + 双写过渡。

### 7.3 死信队列的消费者：只负责把死信打出来

```java
// src/main/java/com/apitaskhub/consumer/DeadLetterConsumer.java
package com.apitaskhub.consumer;

import com.apitaskhub.mq.RabbitConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/**
 * 死信队列消费者：只负责「把死信打出来 + 落告警」，
 * 不自动重投！（否则死信队列就变成了第二个主队列，早晚也堵）
 * 真正的人工处理方式是：看日志 → 修数据/修代码 → 手动从 DLQ 重新投递。
 */
@Component
public class DeadLetterConsumer {

    private static final Logger log = LoggerFactory.getLogger(DeadLetterConsumer.class);

    @RabbitListener(queues = RabbitConfig.DEAD_QUEUE)
    public void onDead(Message message) {
        String body = new String(message.getBody(), StandardCharsets.UTF_8);

        // x-death 是 RabbitMQ 加的死信信息：死了几次、为什么死、从哪个队列来
        List<Map<String, ?>> xDeath =
                (List<Map<String, ?>>) message.getMessageProperties().getHeaders().get("x-death");

        String reason = "unknown";
        String originQueue = "unknown";
        long count = 0;
        if (xDeath != null && !xDeath.isEmpty()) {
            Map<String, ?> first = xDeath.get(0);
            reason = String.valueOf(first.get("reason"));         // rejected / expired / maxlen
            originQueue = String.valueOf(first.get("queue"));      // api.task.queue
            Object c = first.get("count");
            count = (c instanceof Long l) ? l : 0L;
        }

        log.error("【死信】来自队列={} 原因={} 次数={} messageId={} body={}",
                originQueue, reason, count, message.getMessageProperties().getMessageId(), body);

        // 这里可以接告警：钉钉/飞书 webhook、写入 dead_letter 表、发监控指标...
        // 方法是 void 且不抛异常 → 容器 auto ack，死信从 DLQ 删除（已经进日志/告警了）
    }
}
```

> 参数写 `Message`（`org.springframework.amqp.core.Message`）就拿到**原始消息**，不会再走 JSON 转换 —— 因为死信本身可能根本不是合法 JSON。要在 DLQ 里反序列化成 `TaskMessage`，就声明成 `public void onDead(TaskMessage m)`，但那样遇到非法消息会二次异常，逻辑更绕。先用 `Message` 最稳。

---

## 8. 运行与验收

### 8.1 启动

```bash
docker compose up -d rabbitmq
cd apitaskhub && mvn -q clean compile && mvn spring-boot:run
```

启动后在管理后台确认三件事：

1. `Queues` 页有 `api.task.queue` 和 `api.task.dead` 两个队列。
2. 点开 `api.task.queue` → **Arguments** 里能看到
   `x-dead-letter-exchange: api.task.dlx`、`x-dead-letter-routing-key: api.task.dead`。
3. `Exchanges` 页有 `api.task.exchange` 和 `api.task.dlx`。

### 8.2 验收 ①：500 → 重试 3 次 → 进 DLQ

```bash
curl -s -X POST http://localhost:8080/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"targetUrl":"http://localhost:8080/mock/status/500","method":"GET"}'
```

**期望日志**（注意时间戳的间隔）：

```
10:00:00.100 第 1 次尝试 url=http://localhost:8080/mock/status/500
10:00:00.150 外部接口 5xx status=500，准备重试
10:00:01.160 第 2 次尝试 ...
10:00:01.200 外部接口 5xx status=500，准备重试
10:00:03.210 第 3 次尝试 ...          ← 间隔约 2s
10:00:03.250 外部接口 5xx status=500，准备重试
10:00:07.270 第 4 次尝试 ...          ← 间隔约 4s
10:00:07.310 【死信】来自队列=api.task.queue 原因=rejected 次数=1 body={...}
```

**期望队列表现**：

| 队列 | 结果 |
| --- | --- |
| `api.task.queue` | Ready=0, Unacked=0（消息已经不在主队列） |
| `api.task.dead` | Ready=1（或者被你自己的 DLQ 消费者立刻消费掉，日志里有【死信】那一行） |

> 想亲眼在后台看到死信堆积，**先把 `DeadLetterConsumer` 的 `@RabbitListener` 注释掉**，重启后再提交 —— `api.task.dead` 的 Ready 会变成 1。用管理后台 Get Messages 看它的 headers：`x-death` 里 `reason=rejected`、`queue=api.task.queue`。

### 8.3 验收 ②：400 → 不重试 → 直接进 DLQ

```bash
curl -s -X POST http://localhost:8080/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"targetUrl":"http://localhost:8080/mock/status/400","method":"GET"}'
```

**期望日志**：只有 **1 条**「第 1 次尝试」，紧接着

```
外部接口 4xx status=400，不重试，直接进死信队列
【死信】来自队列=api.task.queue 原因=rejected 次数=1 body={...}
```

**耗时应该 < 1 秒**（没有任何退避等待）—— 这是和 500 场景最直观的对比。

### 8.4 验收 ③：读超时 → 重试 → 进 DLQ

`application.yml` 里保持 `apitaskhub.external.read-timeout-ms: 5000`，提交一个 6 秒的慢接口：

```bash
curl -s -X POST http://localhost:8080/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"targetUrl":"http://localhost:8080/mock/status/200?delayMs=6000","method":"GET"}'
```

**期望**：日志里 4 次 `外部接口超时或不可达：... Read timed out`，最后进 DLQ。
> 没有 read timeout 的话这里会「每条消息卡 6s × 永不放弃」—— 这就是阶段二反复强调「两个超时都要配」的原因。

### 8.5 验收 ④：正常任务不受影响

```bash
curl -s -X POST http://localhost:8080/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"targetUrl":"http://localhost:8080/mock/echo","method":"POST","payload":{"hello":"apitaskhub"}}'
```

**期望**：1 次尝试就成功，日志里「执行成功」，两个队列都保持干净。

### 8.6 验收 ⑤：观察 Unacked 的变化（理解积压）

提交一个 `delayMs=6000` 的成功任务（配 5s 超时前先临时把 read-timeout 调到 10s），在 RabbitMQ 后台反复刷新 Queues 页，你会看到这 7 秒内 `api.task.queue` 的 `Unacked=1` —— 说明**消息在重试期间一直处于未确认状态**。
这一点在容量规划上很重要：`Unacked` 占满 `concurrency × prefetch` 之后，新消息只能在 `Ready` 排队。

---

## 9. 阶段自测清单

- [ ] Spring 的 `AcknowledgeMode.AUTO` 和 AMQP 的 `autoAck=true` 有什么区别？分别什么时候 ack？
- [ ] `default-requeue-rejected: true` 会导致什么后果？为什么生产环境必须设 `false`？
- [ ] `AmqpRejectAndDontRequeueException` 绕过了什么？它能不能绕过 DLX？（后一问：不能，reject 照样走 DLX）
- [ ] `RejectAndDontRequeueRecoverer` 干了什么？为什么它和 DLX 配合刚好实现「重试耗尽进死信」？
- [ ] `SimpleRetryPolicy(4, map, true)` 里三个参数各是什么含义？
- [ ] `traverseCauses=true` 解决了什么问题？
- [ ] 为什么 400 不重试、500 要重试？429 属于哪类？（进阶：可重试）
- [ ] `ExponentialBackOffPolicy` 的 `initialInterval=1000, multiplier=2` 会算出哪几个间隔？`maxInterval` 是干什么的？
- [ ] stateless 重试期间消息是什么状态？消费者进程被 kill 会怎样？（回滚 → 重新投递 → 从头再来，不丢消息）
- [ ] `x-death` 头里的 `reason` / `count` / `queue` 分别表示什么？
- [ ] 改队列参数为什么会 `PRECONDITION_FAILED`？生产环境怎么处理（新建队列 + 双写）？
- [ ] DLQ 的消费者为什么**不要**自动重投？（否则等于死循环队列）

---

## 10. 常见坑

| 坑 | 现象 | 解法 |
| --- | --- | --- |
| 加了 DLX 后没删旧队列 | `PRECONDITION_FAILED - inequivalent arg 'x-dead-letter-exchange'` | 管理后台删队列，或换队列名 |
| 自己定义了 `rabbitListenerContainerFactory` 但没搬 yml 的配置 | 并发、prefetch、ack 全都回默认值，行为突变 | 全部在工厂里显式设置，并删掉 yml 的 `listener.simple` 段 |
| 忘设 `setMessageConverter` | 消费端报 `MessageConversionException` | 工厂里显式 `setMessageConverter(jsonMessageConverter)` |
| 自定义工厂 Bean 名不是 `rabbitListenerContainerFactory` | `@RabbitListener` 用回了 Boot 的默认工厂，重试不生效 | Bean 名必须是 `rabbitListenerContainerFactory` |
| `catch (Exception e)` 兜在 finally 块外吞掉 | 重试不触发、消息凭空消失 | 记录后继续抛；或用 `NonRetryableApiException` 明确表达「放弃」 |
| `catch (RestClientResponseException e)` 写在两个子类前面 | 4xx 也被重试 | 先 catch `HttpClientErrorException` / `HttpServerErrorException` |
| DLQ 里也配了 DLX | 死信再变死信，套娃 | 死信队列不再挂 `deadLetterExchange` |
| 重试期间又来了同一条任务 | 重复执行业务 | 阶段五的 Redis 幂等来兜底 |
| 期望「重启后还能继续第 2 次重试」 | stateless 重试丢了计数 | 需要跨重启的持久化重试 → 用 TTL + DLX 延迟队列或状态机落库（进阶） |
| 用 `maxAttempts=3` 以为总尝试 3 次 | 实际只有 1 次原始 + 2 次重试 | 记住：`maxAttempts = 1 + 重试次数` |

---

## 11. 进阶：把重试变成「可跨重启的延迟重投」

当前方案（stateless 内存重试）的代价是：**重试期间消息一直是 Unacked，且应用重启会从头再来**。
生产上另一种常见做法是「延迟队列 + 状态机」：

1. 任务失败 → 不重试，直接把**新消息**投到一个带 TTL 的队列 `api.task.retry.5s`，消息里带上 `attempt` 字段。
2. 5 秒后消息过期 → 靠这个队列的 `x-dead-letter-exchange` 重新路由回主队列。
3. Worker 按 `attempt` 分级：1 → 5s 队列，2 → 30s 队列，3 → 死信队列。

好处：重启不丢重试次数、不长期占用 Unconfirmed 配额、可以按业务分级退避。
代价：多几个队列 + 状态落在消息里（或数据库里）。
本教程选内存重试是因为代码更短、概念更少；知道两条路都存在，选哪种是工程判断。

---

## 12. 小结

- **可靠性 = ACK + 重试 + 死信** 三件套，缺一件就会「消息丢」或「消息卡死」。
- **异常分类是核心**：`RetryableApiException`（5xx/超时/429）进重试，`NonRetryableApiException`（4xx）直接判死。写在 `SimpleRetryPolicy` 里，不要散落在 if-else 中。
- **`AmqpRejectAndDontRequeueException` 是「立刻放弃」的强制通道**，绕过 `default-requeue-rejected` 配置，但绕不过 DLX —— 所以它正好是通往 DLQ 的正确姿势。
- **`RejectAndDontRequeueRecoverer` + DLX = Celery 的 `task_reject_on_worker_lost` + dead letter queue**，语义完全对上。
- **队列参数不可变**：改了 `x-dead-letter-exchange` 必须删旧队列，这个坑一定会踩一次，提前知道就不会慌。
- 关键指标要盯两个数字：`Unacked`（有多少消息正在被处理/重试）和 DLQ 的 `Ready`（有多少任务彻底失败了）。下一个阶段我们把「彻底失败」这件事也记录下来。

---

下一站：[阶段五 · 任务状态追踪：Redis 幂等与 MySQL 落库](05-阶段五-任务状态追踪-Redis幂等与MySQL落库.md)
