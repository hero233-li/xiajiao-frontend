# 阶段六 · 并发编排 + 定时调度 + Docker 上线

> 前置：阶段五已完成（状态可查、幂等生效、Token 有缓存）。
> 本阶段把「一个任务调 3 个接口」从串行改并发，用定时任务替代 Celery Beat，日志带 `taskId` 可 grep，最后用 Docker 一键起全套。

---

## 一、阶段目标与产出

| 目标 | 对应产出 |
| --- | --- |
| 一个任务并发调多个外部接口并汇总 | 自定义线程池 + `CompletableFuture.allOf` |
| 定时自动投递（替代 Celery Beat） | `@Scheduled`（单机）；多实例换 XXL-JOB |
| 一条任务的日志能串起来 | Logback + `MDC.put("taskId", ...)` |
| 一条命令起全栈 | `Dockerfile` + 完整 `docker-compose.yml` |
| 容器内存可控 | `-Xms256m -Xmx512m` 生效 |

---

## 二、本地 Mock 外部接口（阶段的靶子）

阶段三起就一直需要的可控接口，现在正式落地。放在 `com.apitaskhub.mock.MockExternalController`。

```java
package com.apitaskhub.mock;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/mock")
public class MockExternalController {
    /** delayMs 控制慢，status 控制 200/400/500 */
    @GetMapping("/data")
    public ResponseEntity<Map<String, Object>> data(
            @RequestParam(defaultValue = "0") long delayMs,
            @RequestParam(defaultValue = "200") int status) throws InterruptedException {
        if (delayMs > 0) {
            Thread.sleep(Math.min(delayMs, 10_000));   // 上限 10s，别把自己拖死
        }
        if (status >= 400) {
            return ResponseEntity.status(status).body(Map.of("code", status, "msg", "mock error"));
        }
        return ResponseEntity.ok(Map.of(
                "code", 200,
                "data", "ok",
                "at", System.currentTimeMillis()));
    }
}
```

```bash
curl "http://localhost:8080/mock/data?delayMs=1500"          # 1.5s 后返回 200
curl -o /dev/null -w '%{http_code}\n' "http://localhost:8080/mock/data?status=500"
```

---

## 三、并发编排：线程池 + `CompletableFuture`

### 1. `config/AsyncConfig.java`

```java
package com.apitaskhub.config;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import java.util.concurrent.ThreadPoolExecutor;

@Configuration
public class AsyncConfig {
    @Bean("externalCallExecutor")
    public ThreadPoolTaskExecutor externalCallExecutor() {
        ThreadPoolTaskExecutor ex = new ThreadPoolTaskExecutor();
        ex.setCorePoolSize(8);
        ex.setMaxPoolSize(16);
        ex.setQueueCapacity(200);
        ex.setKeepAliveSeconds(60);
        ex.setThreadNamePrefix("ext-call-");
        // 队列满时不抛异常，交给调用线程自己跑（避免任务直接被丢）
        ex.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
        ex.setWaitForTasksToCompleteOnShutdown(true);
        ex.setAwaitTerminationSeconds(20);
        ex.initialize();
        return ex;
    }
}
```

> **必须用自定义线程池**。默认的 `ForkJoinPool.commonPool()` 是全局共享的，外部接口一慢就把整个 JVM 的并行度吃光，
> 而且线程名全叫 `ForkJoinPool.commonPool-worker-x`，出问题根本查不到是哪个业务。
> Python 类比：`ThreadPoolExecutor(max_workers=8)`，但 Java 里它是**跨请求复用**的，别每次请求都 new 一个。

### 2. `task/AggregateCaller.java`

```java
package com.apitaskhub.task;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

@Component
public class AggregateCaller {
    private static final Logger log = LoggerFactory.getLogger(AggregateCaller.class);
    private final RestClient restClient;
    private final ThreadPoolTaskExecutor executor;
    public AggregateCaller(RestClient restClient,
                           @Qualifier("externalCallExecutor") ThreadPoolTaskExecutor executor) {
        this.restClient = restClient;
        this.executor = executor;
    }
    /** 并发调用多个接口，任一个失败/超时都不影响其它结果，最后按入参顺序返回 */
    public List<String> callAll(List<String> urls) {
        long start = System.currentTimeMillis();
        List<CompletableFuture<String>> futures = urls.stream()
                .map(url -> CompletableFuture
                        .supplyAsync(() -> restClient.get().uri(url).retrieve().body(String.class),
                                executor)
                        .orTimeout(5, TimeUnit.SECONDS)                  // 单个接口 5s 超时
                        .exceptionally(e -> "FAILED:" + url + " -> " + rootMsg(e)))
                .toList();
        // allOf 只是「等全部完成」，本身不带结果；结果要各自 join 取
        CompletableFuture.allOf(futures.toArray(CompletableFuture[]::new)).join();
        long cost = System.currentTimeMillis() - start;
        log.info("并发聚合完成，{} 个接口共耗时 {}ms（串行约需 {}ms）", urls.size(), cost, cost * urls.size());
        return futures.stream().map(CompletableFuture::join).toList();
    }
    private static String rootMsg(Throwable t) {
        Throwable cur = t;
        while (cur.getCause() != null && cur.getCause() != cur) {
            cur = cur.getCause();
        }
        return cur.getClass().getSimpleName() + ": " + cur.getMessage();
    }
}
```

在监听器里把「调一个接口」换成「调一组」：

```java
List<String> results = aggregateCaller.callAll(msg.targetUrls());   // 3 个 url
taskRecordService.markSuccess(taskId, String.join("\n---\n", results), cost);
```

| 方法 | 语义 | 对应 Celery |
| --- | --- | --- |
| `supplyAsync` + 线程池 | 并发起 N 个任务 | `group(...)` |
| `allOf(...).join()` | 等全部完成 | `chord` 的回调时机 |
| `orTimeout(5, SECONDS)` | 单个超时，抛 `TimeoutException` | `soft_time_limit` |
| `exceptionally(...)` | 兜底值，不让一个失败炸掉整体 | `ignore_result` / 容错汇总 |
| `join()` vs `get()` | `join` 不抛受检异常，`get` 抛 | — |

**验收关键点**：3 个接口各 1s，总耗时应该 ≈ 1s，而不是 3s。

---

## 四、定时触发：`@Scheduled` 替代 Celery Beat

### 1. 主类加 `@EnableScheduling`，写一个调度器

```java
package com.apitaskhub.schedule;
import com.apitaskhub.task.TaskRecordService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.util.List;
import java.util.UUID;

@Component
public class ScheduledTaskDispatcher {
    private static final Logger log = LoggerFactory.getLogger(ScheduledTaskDispatcher.class);
    private final RabbitTemplate rabbitTemplate;
    private final TaskRecordService taskRecordService;
    public ScheduledTaskDispatcher(RabbitTemplate rabbitTemplate, TaskRecordService taskRecordService) {
        this.rabbitTemplate = rabbitTemplate;
        this.taskRecordService = taskRecordService;
    }
    /** 每 30 秒投递一批巡检任务，等价于 Celery Beat 的 beat_schedule */
    @Scheduled(cron = "0/30 * * * * ?")
    public void dispatchPeriodicTasks() {
        String taskId = UUID.randomUUID().toString();
        List<String> urls = List.of(
                "http://localhost:8080/mock/data?delayMs=800",
                "http://localhost:8080/mock/data?delayMs=600",
                "http://localhost:8080/mock/data?delayMs=400");
        taskRecordService.createPending(taskId, urls.get(0), "{}");
        rabbitTemplate.convertAndSend("api.task.exchange", "api.task", new TaskMessage(taskId, urls));
        log.info("定时任务已投递 taskId={}", taskId);
    }
}
```

> `cron` 六位：秒 分 时 日 月 周。`0/30 * * * * ?` = 每 30 秒一次。
> `@Scheduled` **单机专用**：应用起 2 个实例就会投递 2 次，Redis 幂等能兜住重复执行，
> 但「只想跑一次」的语义靠幂等兜是治不了根的，所以要往上看。

### 2. 什么时候必须换 XXL-JOB

| 场景 | 选型 |
| --- | --- |
| 单实例 / 开发环境 / 只要 cron 表达力够 | `@Scheduled` |
| 多实例部署、要求「同一时刻只跑一次」 | XXL-JOB（调度中心统一触发） |
| 需要后台改 cron、看执行记录、手动重跑、失败告警 | XXL-JOB |
| 团队已经有 XXL-JOB 平台 | 直接接 |

接入要点（4 步，不用现在做，知道怎么接就行）：

1. `pom.xml` 加 `com.xuxueli:xxl-job-core:2.4.1`。
2. `application.yml` 配 `xxl.job.admin.addresses`、`xxl.job.executor.appname`、`xxl.job.executor.port`（如 9999）。
3. 注册一个 `XxlJobSpringExecutor` Bean（把 admin 地址、token、日志路径注入进去）。
4. 用注解替代 `@Scheduled`：

```java
@XxlJob("apiTaskInspectJob")
public void apiTaskInspectJob() {
    // 方法体与上面的 dispatchPeriodicTasks 完全一样
    log.info("XXL-JOB 触发，当前实例 {}", XxlJobHelper.getJobId());
}
```

> 本质差异：Spring 的 `@Scheduled` 是「每个进程自己看表」，XXL-JOB 是「调度中心看表，只通知一个 executor」。
> Celery Beat 同理：一个 Beat 进程是单点的，多 Worker 不会重复投递——所以 Beat 挂了定时任务就全停。

---

## 五、链路日志：Logback + MDC

`MDC` 就是 `loguru` 的 `bind()`：往当前线程的上下文里塞 key，日志 pattern 里用 `%X{key}` 取。

### 1. `src/main/resources/logback-spring.xml`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<configuration>
  <property name="PATTERN"
            value="%d{yyyy-MM-dd HH:mm:ss.SSS} %-5level [%thread] [%X{taskId:-no-task}] %logger{36} - %msg%n"/>
  <appender name="CONSOLE" class="ch.qos.logback.core.ConsoleAppender">
    <encoder><pattern>${PATTERN}</pattern></encoder>
  </appender>
  <appender name="FILE" class="ch.qos.logback.core.rolling.RollingFileAppender">
    <file>logs/apitaskhub.log</file>
    <rollingPolicy class="ch.qos.logback.core.rolling.SizeAndTimeBasedRollingPolicy">
      <fileNamePattern>logs/apitaskhub.%d{yyyy-MM-dd}.%i.log</fileNamePattern>
      <maxFileSize>20MB</maxFileSize>
      <maxHistory>7</maxHistory>
      <totalSizeCap>200MB</totalSizeCap>
    </rollingPolicy>
    <encoder><pattern>${PATTERN}</pattern></encoder>
  </appender>
  <root level="INFO">
    <appender-ref ref="CONSOLE"/>
    <appender-ref ref="FILE"/>
  </root>
</configuration>
```

### 2. 消费端：进入方法就 put，`finally` 里 remove

```java
String taskId = msg.taskId();
MDC.put("taskId", taskId);
try {
    // ... 幂等、并发聚合、更新状态，所有日志自动带上 taskId
} finally {
    MDC.remove("taskId");   // 线程池复用线程，不 remove 会串到下一个任务上
}
```

> **必须 `remove`**。Web 线程和消费线程都是复用池里的线程，不清就会把上一个任务的 `taskId` 带到下一批日志里，
> 排查时会被彻底误导。这一条是 MDC 最容易踩的坑。

### 3. HTTP 入口：Filter 里塞同一个 key

`web/TaskIdFilter.java`（`OncePerRequestFilter`）里从请求头 `X-Task-Id`（或生成的 UUID）读出来 `MDC.put`，
`finally` 里 `remove`，这样「接口日志」和「消费日志」能用同一个 `taskId` grep 出来：

```bash
grep "<taskId>" logs/apitaskhub.log
```

---

## 六、打包与 Docker 上线

### 1. 打 jar

```bash
mvn clean package -DskipTests
ls -lh target/*.jar     # 期望 apitaskhub-0.0.1-SNAPSHOT.jar 约 30~60MB（fat jar）
```

### 2. `Dockerfile`

```dockerfile
FROM eclipse-temurin:17-jre-jammy
WORKDIR /app
COPY target/apitaskhub-0.0.1-SNAPSHOT.jar app.jar
ENV JAVA_OPTS="-Xms256m -Xmx512m" \
    TZ=Asia/Shanghai
EXPOSE 8080
# 用 exec 形式 + sh -c，才能让 $JAVA_OPTS 被展开
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
```

`.dockerignore`（避免把 target、日志、.git 打进构建上下文）：

```
target/
logs/
.git/
.idea/
*.iml
```

### 3. 完整 `docker-compose.yml`

```yaml
services:
  mysql:
    image: mysql:8.0
    container_name: apitaskhub-mysql
    ports: ["3306:3306"]
    environment:
      MYSQL_ROOT_PASSWORD: ${DB_ROOT_PASSWORD:-root}
      MYSQL_DATABASE: apitaskhub
      MYSQL_USER: app
      MYSQL_PASSWORD: ${DB_PASSWORD:-app}
    command:
      - --character-set-server=utf8mb4
      - --collation-server=utf8mb4_unicode_ci
    volumes:
      - mysql-data:/var/lib/mysql
      - ./src/main/resources/db/schema.sql:/docker-entrypoint-initdb.d/01-schema.sql:ro
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost", "-uapp", "-papp"]
      interval: 10s
      timeout: 5s
      retries: 10
  redis:
    image: redis:7.2
    container_name: apitaskhub-redis
    ports: ["6379:6379"]
    command: ["redis-server", "--appendonly", "yes"]
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
  rabbitmq:
    image: rabbitmq:3.13-management
    container_name: apitaskhub-rabbitmq
    ports: ["5672:5672", "15672:15672"]
    environment:
      RABBITMQ_DEFAULT_USER: ${MQ_USER:-guest}
      RABBITMQ_DEFAULT_PASS: ${MQ_PASSWORD:-guest}
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
  app:
    build: .
    image: apitaskhub:local
    container_name: apitaskhub-app
    ports: ["8080:8080"]
    environment:
      # 容器内用服务名互联，不是 localhost
      SPRING_DATASOURCE_URL: jdbc:mysql://mysql:3306/apitaskhub?useUnicode=true&characterEncoding=utf8&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Shanghai
      SPRING_DATASOURCE_USERNAME: app
      SPRING_DATASOURCE_PASSWORD: ${DB_PASSWORD:-app}
      SPRING_DATA_REDIS_HOST: redis
      SPRING_RABBITMQ_HOST: rabbitmq
      SPRING_RABBITMQ_USERNAME: ${MQ_USER:-guest}
      SPRING_RABBITMQ_PASSWORD: ${MQ_PASSWORD:-guest}
      JAVA_OPTS: "-Xms256m -Xmx512m"
      TZ: Asia/Shanghai
    depends_on:
      mysql: { condition: service_healthy }
      redis: { condition: service_healthy }
      rabbitmq: { condition: service_healthy }
    restart: unless-stopped
volumes:
  mysql-data:
```

> 三个大坑：
> 1. 容器内的 `localhost` 是容器自己，必须写服务名 `mysql`/`redis`/`rabbitmq`。
> 2. 应用必须等中间件健康，靠 `depends_on.condition: service_healthy`；否则应用先起会连不上直接退出。
> 3. 密码别写死，用 `${DB_PASSWORD}` 从环境变量注入；本地默认值可以留，上线要覆盖。

### 4. 一键起停与验证

```bash
mvn clean package -DskipTests
docker compose up -d --build
docker compose ps
curl -s -X POST http://localhost:8080/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"targetUrl":"http://localhost:8080/mock/data?delayMs=1000","body":{"k":"v"}}'; echo
docker compose logs -f app | grep -i taskid | head -20
docker stats --no-stream apitaskhub-app     # 看 MEM USAGE 上限约 512MiB
docker compose down                          # 加 -v 会连数据卷一起删
```

---

## 七、Python → Java 最后一张对照

| Celery | 本项目最终实现 |
| --- | --- |
| `@app.task` + `.delay()` | `RabbitTemplate.convertAndSend` + `@RabbitListener` |
| `group` / `chord` | `CompletableFuture.supplyAsync` + `allOf` + 自定义线程池 |
| `task.retry` + `max_retries=3` | `RetryTemplate` + 退避，耗尽抛 `AmqpRejectAndDontRequeueException` |
| `result_backend='redis://'` | MySQL `task_record` + `GET /api/tasks/{taskId}` |
| Redis 幂等锁 | `StringRedisTemplate.opsForValue().setIfAbsent(k, v, ttl)` |
| Celery Beat（单点） | `@Scheduled`（单机）/ XXL-JOB（分布式） |
| `loguru.bind(task_id=...)` | Logback + `MDC.put("taskId", ...)` |
| `docker-compose up` | 同一个 `docker-compose.yml`，多了 `app` 服务 |

---

## 八、毕业验收清单

**并发编排**
- [ ] 单个任务并发调 3 个各 1s 的接口，总耗时 ≈ 1s（不是 3s）
- [ ] 日志里能看到线程名是 `ext-call-1/2/3`，不是 `ForkJoinPool.commonPool-*`
- [ ] 3 个接口里有 1 个返回 500 时，另外 2 个结果照常返回，整体仍为 `SUCCESS` 且失败项标记 `FAILED:`
- [ ] 单个接口超 5s 时被 `orTimeout` 切断，不会一直挂着

**定时调度**
- [ ] 每 30 秒自动投递一个任务，`task_record` 表里有对应记录
- [ ] 能说清：`@Scheduled` 在多实例部署下为什么会重复投递
- [ ] 能说清：XXL-JOB 相比 `@Scheduled` 多解决了哪三件事（统一触发、可视化改 cron、执行记录/重跑）

**日志**
- [ ] 每一行日志都带 `[taskId]`，一条任务的所有日志能用一个 grep 全部捞出来
- [ ] 触发 2 个任务后，日志里没有 taskId 串行（确认 `MDC.remove` 生效）
- [ ] `logs/apitaskhub.log` 落盘且按天滚动

**构建与上线**
- [ ] `mvn clean package -DskipTests` 产出可执行 fat jar
- [ ] `docker compose up -d --build` 一条命令起 app + rabbitmq + redis + mysql
- [ ] `docker stats` 看 app 内存上限约 512MiB（`-Xmx512m` 生效）
- [ ] 从容器里的 app 能查到 `GET /api/tasks/{taskId}` 正常返回
- [ ] `docker compose down && docker compose up -d` 后数据仍在（volume 生效）
- [ ] 密码全部来自环境变量，仓库里没有明文生产密码

**整体**
- [ ] 能对着架构图把「提交 → 落库 → 投递 → 幂等 → 并发聚合 → 重试 → DLQ → 状态可查」讲一遍
- [ ] 能说出每一层配错的后果（比如 `default-requeue-rejected: true` 会造成什么）

---

## 九、学习闭环

到这里 ApiTaskHub 完整了。建议做最后一件事：把 6 个阶段的「3 行笔记」翻出来读一遍，
然后用 Python + Celery **重写一遍同样的业务流程**，对比差异。写完你会确认：
Java 这套东西的麻烦点在「显式」（显式类型、显式注入、显式异常、显式事务边界），
而它在排查和并发上省下来的时间，正好覆盖这部分成本。

返回总览：[00-总览与学习路线图](00-总览与学习路线图.md)
