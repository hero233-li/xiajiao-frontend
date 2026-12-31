# 阶段三 · RabbitMQ 替代 Celery 实现异步任务队列

> **一句话目标**：`POST /api/tasks` 一进来就返回 `taskId`（不阻塞等外部接口），任务消息丢进 RabbitMQ，后台多个并发 Worker 用 `@RabbitListener` 消费并调外部接口 —— 也就是把 Celery 的「`task.delay()` + Worker 池」用 Spring AMQP 重新实现一遍。

---

## 1. 本阶段目标与产出

**产出物**：`apitaskhub` 新增「接单 → 入队 → 并发消费」链路：

| 你的接口 / 组件 | 作用 | 对应 Celery |
| --- | --- | --- |
| `POST /api/tasks` | 接单，立刻返回 `taskId` + `202 Accepted` | `task.delay(kwargs)` |
| `TaskProducer` | `RabbitTemplate.convertAndSend` 把消息丢进队列 | `broker_url` + `apply_async` |
| `RabbitConfig` | 声明 Exchange / Queue / Binding + JSON 转换器 | `task_routes` + `Queue(...)` |
| `TaskConsumer` | `@RabbitListener` 消费，调外部接口 | `@app.task` 函数 + `-c 8` Worker |

**你要掌握的东西**：

- `spring-boot-starter-amqp` 与 `application.yml` 里的 `spring.rabbitmq.*`
- `Queue` / `Exchange` / `Binding` Bean 声明（RabbitAdmin 自动建拓扑）
- **为什么必须配 `Jackson2JsonMessageConverter`**（不配对真会踩雷）
- `RabbitTemplate` 发消息、`@RabbitListener` 收消息
- `concurrency`（并发消费者）和 `prefetch`（预取）各管什么

---

## 2. Celery ↔ Spring AMQP 一一映射

| Celery / Python | Spring Boot 3 + AMQP | 说明 |
| --- | --- | --- |
| `app.conf.broker_url = "amqp://guest:guest@localhost//"` | `spring.rabbitmq.host/port/username/password` | 同一个 RabbitMQ，连的是 5672 |
| `task.delay(name="x")` | `rabbitTemplate.convertAndSend(exchange, routingKey, dto)` | 参数从 kwargs 变成**强类型 DTO** |
| `@app.task` | `@RabbitListener(queues = "...")` | 一个方法就是一个消费者 |
| `celery worker -c 8` | `concurrency: "2-8"`（最小-最大并发） | 动态伸缩，忙时自动扩容 |
| `worker_prefetch_multiplier = 1` | `spring.rabbitmq.listener.simple.prefetch: 5` | 每个消费者手上最多预取几条 |
| `task_acks_late = True` | `acknowledge-mode: auto`（Spring 默认） | 消费**成功后**才 ack |
| `task_routes = {...}` | `Binding` Bean / 直接指定 routingKey | 本阶段用单个 routingKey 就够 |
| `AsyncResult(task_id).status` | `GET /api/tasks/{taskId}`（阶段五） | 本阶段先只发不查 |
| `@app.task(bind=True)` 里的 `self` | 方法参数里的 `TaskMessage` | 没有隐式的东西，全靠显式参数 |

> **最大的心智差异**：Celery 的消息体是 Python 对象序列化成 JSON 的「约定」；Spring AMQP 的 `convertAndSend` 会把 DTO 的**类名**写进 `__TypeId__` 头，消费端按这个类名反序列化。这既是便利（不用手写 `json.loads`），也是坑（类改名/包名变了会反序列化失败）。

---

## 3. 依赖与配置

### 3.1 `pom.xml` 打开 AMQP 依赖

第 2 阶段已经注释掉的那块，现在打开：

```xml
<!-- AMQP：RabbitMQ 客户端 + spring-retry（阶段四的重试要用，它随本依赖传递进来） -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-amqp</artifactId>
</dependency>
```

> `spring-boot-starter-amqp` 带的是 Spring AMQP（`spring-amqp` + `spring-rabbit`）+ RabbitMQ 官方 `amqp-client` + `spring-retry`。**不用**再单独引 `spring-retry`。

### 3.2 `application.yml` 追加 RabbitMQ 配置

```yaml
spring:
  rabbitmq:
    host: localhost
    port: 5672
    username: guest
    password: guest
    virtual-host: /
    listener:
      simple:
        # 消费成功后由容器 ack（等价 Celery 的 task_acks_late=True）
        acknowledge-mode: auto
        # 每个消费者手上最多预取几条消息。太小 -> 吞吐上不去；太大 -> 任务全堆在一个消费者手里
        prefetch: 5
        # 最小 2 个消费者（常驻），忙的时候自动扩到 8 个
        concurrency: 2
        max-concurrency: 8
        # 消费抛异常时不要无限重回队列（否则毒消息会把队列打爆）
        default-requeue-rejected: false
        # 启动时队列不存在是否直接报错退出。本地开发建议 false，方便先起应用再起 rabbitmq 之外的场景
        missing-queues-fatal: false

logging:
  level:
    com.apitaskhub: DEBUG
    org.springframework.amqp: INFO          # 想看容器/连接细节改成 DEBUG
```

**`concurrency` 和 `prefetch` 的区别，一句话记住**：

- `concurrency` = **开几个消费线程**（Worker 数），决定并行度。
- `prefetch` = **每个消费线程最多预取几条**，决定「消息在内存里排队」的量，也决定消费者挂掉时有多少消息处于 Unacked 需要重投。

`concurrency: 8` + `prefetch: 5` = 最多 40 条消息处于「已投递给消费者但还没 ack」的状态。在 RabbitMQ 后台的 Queues 页面看到 `Unacked 40` 就说明满载了。

---

## 4. RabbitConfig：拓扑声明 + JSON 转换器

### 4.1 命名常量（后面几个阶段都用这一套）

| 名称 | 值 | 用途 |
| --- | --- | --- |
| Exchange | `api.task.exchange` | 主交换机（direct） |
| Queue | `api.task.queue` | 主队列 |
| RoutingKey | `api.task.created` | 主路由键 |
| DLX（阶段四） | `api.task.dlx` | 死信交换机 |
| DLQ（阶段四） | `api.task.dead` | 死信队列 |

> 常量必须写成 `public static final String`：`@RabbitListener(queues = ...)` 是编译期注解，只能吃常量。

### 4.2 为什么**必须**配 `Jackson2JsonMessageConverter`

不做任何配置时，Spring AMQP 用的是 `SimpleMessageConverter`，它把 Java 对象当成 **Java 序列化**（`Serializable`）处理：

| 不配的后果 | 具体现象 |
| --- | --- |
| 消息体是二进制乱码 | RabbitMQ 后台 Get Message 看到一堆 `¬í\0\5sr\0...`，人工排障完全没法看 |
| 报 `SerializationFailedException` | `TaskMessage` 是 `record`，**不实现 `Serializable`**，一发就炸 |
| Python 侧消费不了 | 你还有旧 Python Worker 时，Java 序列化格式它根本读不懂 |
| 版本升级即断 | 类结构一改，老消息反序列化失败 |

配上 `Jackson2JsonMessageConverter` 之后：消息体是**可读 JSON**，跨语言可读，人工在管理后台能看到内容 —— 这才是 Celery 时代你习惯的样子。

```java
@Bean
public MessageConverter jsonMessageConverter() {
    // 这里单独建一个 ObjectMapper，不要注入 Spring MVC 那个：
    // 消息序列化规则和 HTTP 接口的 JSON 规则可以不同，共用一个容易互相影响
    ObjectMapper mapper = JsonMapper.builder()
            .addModule(new JavaTimeModule())                          // 支持 Instant / LocalDateTime
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)  // 时间输出 ISO 字符串
            .build();

    Jackson2JsonMessageConverter converter = new Jackson2JsonMessageConverter(mapper);
    // 只信任我们自己包里的类型，防止 __TypeId__ 被伪造导致反序列化任意类（安全项，生产必加）
    converter.setTrustedPackages("com.apitaskhub");
    return converter;
}
```

> **Bean 一挂上，两条链路自动生效**：Spring Boot 的 `RabbitAutoConfiguration` 会把这个 `MessageConverter` 同时装到 `RabbitTemplate` 和监听容器工厂上。
> 前提是容器里**只有一个** `MessageConverter` Bean —— 有多个时 Boot 无法决策，会退回默认的 `SimpleMessageConverter`。所以别乱加第二个。

### 4.3 `RabbitConfig` 全文

```java
// src/main/java/com/apitaskhub/mq/RabbitConfig.java
package com.apitaskhub.mq;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.amqp.core.*;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RabbitConfig {

    // ---------- 常量：@RabbitListener 只能吃编译期常量 ----------
    public static final String TASK_EXCHANGE    = "api.task.exchange";
    public static final String TASK_QUEUE       = "api.task.queue";
    public static final String TASK_ROUTING_KEY = "api.task.created";

    // 阶段四才真正用到，这里先占好名字
    public static final String DLX_EXCHANGE        = "api.task.dlx";
    public static final String DEAD_QUEUE          = "api.task.dead";
    public static final String DEAD_ROUTING_KEY    = "api.task.dead";

    /** 主交换机：direct（按 routingKey 精确匹配，等价 Celery 的默认 direct 路由） */
    @Bean
    public DirectExchange taskExchange() {
        return ExchangeBuilder.directExchange(TASK_EXCHANGE).durable(true).build();
    }

    /** 主队列：durable=true 队列本身持久化；消息持久化由 MessageDeliveryMode 控制（默认持久化） */
    @Bean
    public Queue taskQueue() {
        return QueueBuilder.durable(TASK_QUEUE).build();
        // 阶段四会在这里追加：
        //   .deadLetterExchange(DLX_EXCHANGE)
        //   .deadLetterRoutingKey(DEAD_ROUTING_KEY)
    }

    /** 绑定：Exchange + RoutingKey 指向哪个 Queue */
    @Bean
    public Binding taskBinding(Queue taskQueue, DirectExchange taskExchange) {
        return BindingBuilder.bind(taskQueue).to(taskExchange).with(TASK_ROUTING_KEY);
    }

    /** JSON 消息转换器（见 4.2 说明，必须配） */
    @Bean
    public MessageConverter jsonMessageConverter() {
        ObjectMapper mapper = JsonMapper.builder()
                .addModule(new JavaTimeModule())
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
                .build();
        Jackson2JsonMessageConverter converter = new Jackson2JsonMessageConverter(mapper);
        converter.setTrustedPackages("com.apitaskhub");
        return converter;
    }
}
```

> **拓扑是怎么自动建出来的**：Boot 自动配了一个 `RabbitAdmin` Bean，它会在**每条连接建立时**扫描容器里所有 `Exchange`/`Queue`/`Binding` Bean 并声明到 broker。
> 所以：**RabbitMQ 必须先起来**（`docker compose up -d rabbitmq`），应用启动后管理后台立刻能看到 exchange / queue / binding。
> 如果 RabbitMQ 没起，应用能启动成功（监听容器会不断重连），但队列不会创建 —— 别被「启动没报错」骗了。

---

## 5. 消息模型与接口 DTO

```java
// src/main/java/com/apitaskhub/dto/TaskMessage.java
package com.apitaskhub.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.time.Instant;
import java.util.Map;

/**
 * 队列里流转的消息体 —— 这就是 Celery 的「任务参数」。
 * 用 record：不可变、自带 equals/hashCode/toString，日志里打印出来就是可读内容。
 */
@JsonIgnoreProperties(ignoreUnknown = true)   // 以后加字段时，老消息也能正常反序列化
public record TaskMessage(
        String taskId,               // 全局唯一，贯穿日志、数据库、后续幂等
        String targetUrl,            // 要调的外部接口（阶段六会扩展成 List<String> endpoints）
        String method,               // "GET" / "POST"，阶段六做并发聚合时有用
        Map<String, Object> payload, // 传给外部接口的 JSON body，可为 null
        Instant createdAt            // 入队时间，便于算「消息积压了多久」
) { }
```

```java
// src/main/java/com/apitaskhub/dto/TaskSubmitRequest.java
package com.apitaskhub.dto;

import jakarta.validation.constraints.NotBlank;

/** 上游提交任务的请求体 */
public record TaskSubmitRequest(
        @NotBlank(message = "targetUrl 不能为空") String targetUrl,
        String method,
        java.util.Map<String, Object> payload
) { }
```

```java
// src/main/java/com/apitaskhub/dto/TaskSubmitResponse.java
package com.apitaskhub.dto;

/** 提交任务的响应：只回 taskId 和初始状态，不等结果 */
public record TaskSubmitResponse(
        String taskId,
        String status
) { }
```

> **`@NotBlank` 校验 record**：注解写在 record 组件上，Controller 参数上加 `@Valid`。
> 校验失败时 Spring 抛 `MethodArgumentNotValidException`，阶段二的 `GlobalExceptionHandler` 的 `Exception` 兜底会返回 500 —— 建议补一个处理器返回 400：

```java
// 追加到 GlobalExceptionHandler
@ExceptionHandler(org.springframework.web.bind.MethodArgumentNotValidException.class)
public ResponseEntity<ErrorResponse> handleValid(
        org.springframework.web.bind.MethodArgumentNotValidException e) {
    String msg = e.getBindingResult().getFieldErrors().stream()
            .map(f -> f.getField() + ": " + f.getDefaultMessage())
            .reduce((a, b) -> a + "; " + b).orElse("参数校验失败");
    return ResponseEntity.badRequest().body(new ErrorResponse("VALIDATION_ERROR", msg, null));
}
```

---

## 6. 生产者：`POST /api/tasks`

先把阶段二的 `ExternalApiClient` 上加一个「绝对 URL 调用」方法（任务消息里带的就是完整 URL，不走 baseUrl）：

```java
// 追加到 src/main/java/com/apitaskhub/client/ExternalApiClient.java
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

/** 用绝对 URL 调外部接口（baseUrl 会被忽略）。payload 为 null 时不发 body */
public JsonNode callAbsolute(String url, String method, Object payload) {
    boolean isGet = "GET".equalsIgnoreCase(method);
    RestClient.RequestBodySpec spec = isGet
            ? restClient.get().uri(url).headers(h -> h.setContentType(MediaType.APPLICATION_JSON))
            : restClient.post().uri(url).contentType(MediaType.APPLICATION_JSON);
    if (!isGet && payload != null) {
        spec.body(payload);
    }
    return spec.retrieve().body(JsonNode.class);
}
```

> 阶段二的 `externalRestClient` 里配的 connect/read 超时依然生效 —— **这一步很关键**，否则慢外部接口会把消费线程全占死。

```java
// src/main/java/com/apitaskhub/mq/TaskProducer.java
package com.apitaskhub.mq;

import com.apitaskhub.dto.TaskMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.core.MessagePostProcessor;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

@Component
public class TaskProducer {

    private static final Logger log = LoggerFactory.getLogger(TaskProducer.class);

    private final RabbitTemplate rabbitTemplate;

    // 这个 RabbitTemplate 是 Spring Boot 自动配的，MessageConverter 已经装好
    public TaskProducer(RabbitTemplate rabbitTemplate) {
        this.rabbitTemplate = rabbitTemplate;
    }

    /** 相当于 Celery 的 task.delay(...)：把消息丢进交换机，立刻返回 */
    public void send(TaskMessage message) {
        MessagePostProcessor postProcessor = msg -> {
            // 把 taskId 也写到 AMQP 的 messageId 上：RabbitMQ 后台列表页就能直接看到
            msg.getMessageProperties().setMessageId(message.taskId());
            msg.getMessageProperties().setContentEncoding("UTF-8");
            return msg;
        };

        rabbitTemplate.convertAndSend(
                RabbitConfig.TASK_EXCHANGE,
                RabbitConfig.TASK_ROUTING_KEY,
                message,
                postProcessor);

        log.info("[taskId={}] 已投递 exchange={} routingKey={} url={}",
                message.taskId(), RabbitConfig.TASK_EXCHANGE, RabbitConfig.TASK_ROUTING_KEY,
                message.targetUrl());
    }
}
```

```java
// src/main/java/com/apitaskhub/controller/TaskController.java
package com.apitaskhub.controller;

import com.apitaskhub.dto.TaskMessage;
import com.apitaskhub.dto.TaskSubmitRequest;
import com.apitaskhub.dto.TaskSubmitResponse;
import com.apitaskhub.mq.TaskProducer;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/tasks")
public class TaskController {

    private final TaskProducer taskProducer;

    public TaskController(TaskProducer taskProducer) {
        this.taskProducer = taskProducer;
    }

    /**
     * 提交异步任务：不阻塞、不等外部接口，直接返回 202 + taskId。
     * 阶段五会在投递前把任务写入 MySQL（PENDING），并且只有落库成功才投递。
     */
    @PostMapping
    public ResponseEntity<TaskSubmitResponse> submit(@Valid @RequestBody TaskSubmitRequest req) {
        String taskId = UUID.randomUUID().toString();

        TaskMessage message = new TaskMessage(
                taskId,
                req.targetUrl(),
                (req.method() == null || req.method().isBlank()) ? "POST" : req.method().toUpperCase(),
                req.payload(),
                Instant.now());

        taskProducer.send(message);

        return ResponseEntity.accepted()   // 202 Accepted：请求已接收，处理中
                .body(new TaskSubmitResponse(taskId, "PENDING"));
    }
}
```

> **为什么是 `202` 而不是 `200`**：`202 Accepted` 的语义就是「已受理、尚未处理完」，和异步任务场景完全对得上。调用方拿到 `taskId` 后自己轮询 `GET /api/tasks/{taskId}`（阶段五）。

---

## 7. 消费者：`@RabbitListener`

```java
// src/main/java/com/apitaskhub/consumer/TaskConsumer.java
package com.apitaskhub.consumer;

import com.apitaskhub.client.ExternalApiClient;
import com.apitaskhub.dto.TaskMessage;
import com.apitaskhub.mq.RabbitConfig;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

@Component
public class TaskConsumer {

    private static final Logger log = LoggerFactory.getLogger(TaskConsumer.class);

    private final ExternalApiClient externalApiClient;

    public TaskConsumer(ExternalApiClient externalApiClient) {
        this.externalApiClient = externalApiClient;
    }

    /**
     * 就是一个 @app.task 函数。
     * 参数类型 TaskMessage 会被 Jackson2JsonMessageConverter 自动反序列化（不用手写 json.loads）。
     */
    @RabbitListener(queues = RabbitConfig.TASK_QUEUE)
    public void onTask(TaskMessage message) {
        long start = System.currentTimeMillis();
        log.info("[taskId={}] 收到任务，线程={} url={}",
                message.taskId(), Thread.currentThread().getName(), message.targetUrl());

        JsonNode result = externalApiClient.callAbsolute(
                message.targetUrl(), message.method(), message.payload());

        log.info("[taskId={}] 执行完成，耗时={}ms 响应={}",
                message.taskId(), System.currentTimeMillis() - start, result);
    }
}
```

**要点拆解**：

1. **方法参数类型就是反序列化目标**。`@RabbitListener` 方法写了 `TaskMessage`，Spring AMQP 就会把 JSON 转成 `TaskMessage`。这个参数类型是**转换提示（conversionHint）**，优先级高于消息头里的 `__TypeId__` —— 也就是说 Java 侧改类名/包名，消费端声明了目标类型就不会挂。
2. **方法正常返回 = ack**。`acknowledge-mode: auto` 下，方法不抛异常就 ack；抛异常就 reject。
3. **一个方法 = 一个消费者的一个线程**。并发数由 `concurrency` 决定，不是靠方法里的多线程。
4. **别在方法里 catch 后吞掉异常**。吞掉等于「假装成功」，消息直接 ack 消失，阶段四的重试逻辑也一起失效。要记录日志就让异常继续往外抛。

---

## 8. `concurrency` 与 `prefetch` 到底怎么配

| 配置 | 影响 | 配错的现象 |
| --- | --- | --- |
| `concurrency: 2` / `max-concurrency: 8` | 常驻 2 个消费线程，忙时扩到 8 | 配成 1 且外部接口慢（3s）→ QPS 上限 0.33，队列永远在涨 |
| `prefetch: 5` | 每线程最多预取 5 条（Unacked） | 配成 250（AMQP 默认无限）→ 一个消费者把队列抽干，其他消费者空转；消费者一挂一片消息重新入队 |
| `acknowledge-mode: auto` | 成功后 ack | 改成 `none` → 消息投递即删，Worker 挂了任务就丢了 |
| `default-requeue-rejected: false` | 失败不重回队列 | 配成 `true` → 毒消息无限重投，CPU 100%，队列卡死 |

> 并发度的经验公式：**并发数 ≈ 外部接口平均耗时(s) × 目标 QPS**。外部接口 1s、目标 10 QPS → 至少 10 个消费线程。
> 上限还要看下游让不让你打这么多，别把人家打挂 —— 这也是后面把 `prefetch` 调小 + 幂等的原因。

---

## 9. 运行与验收

### 9.1 启动

```bash
# 1) 中间件（阶段零的 docker-compose.yml）
docker compose up -d rabbitmq

# 2) 应用
cd apitaskhub && mvn -q clean compile && mvn spring-boot:run
```

浏览器打开 <http://localhost:15672>（guest / guest），进 **Queues** 页，应该能看到 `api.task.queue`，`Exchanges` 页能看到 `api.task.exchange`。

### 9.2 验收命令

```bash
# ① 提交任务，立刻返回（注意耗时应 < 100ms，不等外部接口）
time curl -s -X POST http://localhost:8080/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"targetUrl":"https://httpbin.org/delay/2","method":"POST","payload":{"from":"apitaskhub"}}'
# 期望：{"taskId":"<uuid>","status":"PENDING"}

# ② 连续提交 10 个，观察并发
for i in $(seq 1 10); do
  curl -s -X POST http://localhost:8080/api/tasks \
    -H 'Content-Type: application/json' \
    -d '{"targetUrl":"https://httpbin.org/delay/2","method":"POST","payload":{"n":'"$i"'}}' > /dev/null
done
# 期望日志里出现 [task-1] ~ [task-8] 多个线程名，总耗时约 3~4s 而不是 20s
```

日志样例（`grep taskId` 或直接看控制台）：

```
2025-01-01 10:00:01.100  INFO [...] com.apitaskhub.mq.TaskProducer  - [taskId=8f0c...] 已投递 exchange=api.task.exchange routingKey=api.task.created url=https://httpbin.org/delay/2
2025-01-01 10:00:01.140  INFO [task-1] com.apitaskhub.consumer.TaskConsumer - [taskId=8f0c...] 收到任务，线程=task-1 url=...
2025-01-01 10:00:03.220  INFO [task-1] com.apitaskhub.consumer.TaskConsumer - [taskId=8f0c...] 执行完成，耗时=2080ms 响应={...}
```

### 9.3 逐条验收步骤

1. **立刻返回**：第 ① 条 curl 的 `time` 输出应远小于 2s —— 说明接口没有同步等外部接口。
2. **消息体是可读 JSON**：RabbitMQ 后台 → Queues → `api.task.queue` → **Get Messages**（Ack Mode 选 `Nack message requeue true` 免删消息）→ 看到的是
   `{"taskId":"...","targetUrl":"...","payload":{...},"createdAt":"2025-01-01T02:00:01.123Z"}`，**不是乱码**。
3. **并发生效**：提交 10 个 2s 任务，日志里线程名是 `task-1`...`task-8`（不是清一色 `task-1`），全部完成总耗时 ≈ 3~4s。
4. **消息不丢**：把 `mvn spring-boot:run` 停掉（Ctrl+C），再提交 5 个任务 —— 接口 500（连不上 RabbitMQ 了？不，应用没起，curl 失败）。正确做法是：**先停应用，用另一台机器/或临时注释掉 `@RabbitListener` 再启动**，提交 5 个任务，Queues 页面 `Ready` 变 5、`Unacked` 为 4 以内；然后恢复监听器重启，5 条消息被补齐消费。
   > 更省事的做法：直接把 `concurrency` 临时改成 `0-0`（不启动消费者）或注释掉 `@RabbitListener` 注解。**关键点**：消息在 Queue 里等着，重启后能补消费 —— 这就是「broker 持久化」的价值，Celery 时代你也是靠它。
5. **ack 生效**：Queues 页面 `Ready` 和 `Unacked` 在空闲几秒后都归 0（消息已被消费并删除）。
6. **JSON 转换器对照实验**：把 `jsonMessageConverter()` 这个 Bean 注释掉重启，再提交任务 —— 会看到 `SerializationFailedException` 或消息体变成乱码。**亲手看一次这个错误**，比看十遍文档记得牢。

---

## 10. 阶段自测清单

- [ ] Exchange、Queue、RoutingKey 三者关系是什么？direct 交换机和 fanout 的区别？
- [ ] 队列是 durable 的，消息为什么还可能丢？（`deliveryMode` / ack 前消费者挂掉）
- [ ] 为什么 `record` 不配 `Jackson2JsonMessageConverter` 会直接报错？
- [ ] `__TypeId__` 头是干什么的？为什么不信任外部包名会有安全风险？
- [ ] `MessagePostProcessor` 能改消息的哪些部分？（properties：headers、messageId、priority、expiration）
- [ ] `@RabbitListener` 方法抛异常时，消息会去哪？（`default-requeue-rejected` 决定重回队列还是丢弃/进 DLQ）
- [ ] `concurrency: 2` 和 `max-concurrency: 8` 是怎么触发扩容的？
- [ ] `prefetch` 设成 250 会有什么后果？为什么默认值不适合慢速接口？
- [ ] 队列 Bean 声明的时机是什么时候？RabbitMQ 没启动会发生什么？
- [ ] `POST /api/tasks` 返回 202 之后，调用方怎么知道结果？（阶段五的 `GET /api/tasks/{taskId}`）

---

## 11. 常见坑

| 坑 | 现象 | 解法 |
| --- | --- | --- |
| 没配 `Jackson2JsonMessageConverter` | `SerializationFailedException: TaskMessage cannot be cast to Serializable` | 加 `MessageConverter` Bean；且全容器只留一个 |
| 配了两个 `MessageConverter` Bean | 消息又变乱码了 | 删掉多余的，Boot 只认唯一的那个 |
| 忘了 `@RabbitListener` 的队列常量是 `static final` | 编译报错「attribute value must be constant」 | 常量写成 `public static final String` |
| RabbitMQ 没起就启动应用 | 应用起来了但队列不存在，发消息 `NOT_FOUND - no exchange` | 先 `docker compose up -d rabbitmq`，或 `RabbitAdmin` 首次连接时重建 |
| 改了 Queue 参数（加了 DLX）后重启 | `PRECONDITION_FAILED - inequivalent arg 'x-dead-letter-exchange'` | RabbitMQ 不允许修改已存在队列的参数。删掉旧队列（管理后台 Delete Queue）再启动 —— **阶段四一定会碰到** |
| 消费方法里 `catch (Exception e) {}` 吞异常 | 消息凭空消失，日志无报错 | 记录日志后 `throw`，让容器走 reject/DLQ 逻辑 |
| 用 `Thread.sleep` 模拟慢接口 | 单线程还行，并发一上来测量失真 | 用 `https://httpbin.org/delay/3` 或阶段四的本地 mock |
| `@RabbitListener` 方法里做了重 IO 又不配超时 | 线程全卡住，`Unacked` 打满 | 外部调用必须配 connect + read timeout（阶段二已配） |
| 本地起的 RabbitMQ 和 docker 里的都占 5672 | 端口冲突、连到了旧的 | `docker compose ps` 确认，必要时改 `server.port`/yml |

---

## 12. 小结

- **Celery → Spring AMQP 的最小闭环 = 4 个东西**：`RabbitConfig`（拓扑 + JSON 转换器）、`RabbitTemplate`（发）、`@RabbitListener`（收）、yml 里的 `concurrency`/`prefetch`。剩下的都是优化。
- **`Jackson2JsonMessageConverter` 不是可选项**，是「消息要能被人工和跨语言读懂」的前提。
- **`concurrency` 管并行度、`prefetch` 管预取量、`acknowledge-mode` 管可靠性**，三个都要显式配，别用默认值赌。
- **接口只负责接单（202 + taskId），执行交给 Worker** —— 这样上游不会被慢外部接口拖死，这就是异步队列的全部意义。
- 消息在 Queue 里是**能等**的，应用重启后能补消费；这个特性在下一阶段配合 ack 和 DLQ 就成了完整的可靠性保障。

---

下一站：[阶段四 · 可靠性保障：ACK、重试与死信队列](04-阶段四-可靠性保障-ACK重试与死信队列.md)
