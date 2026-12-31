# 阶段五 · 任务状态追踪 + Redis 幂等 + MySQL 落库

> 前置：阶段四已完成（重试 3 次 + 死信队列可用）。
> 本阶段补齐 Celery 的 **Result Backend** 能力：任务状态可查、重复投递不重复执行、外部 Token 带缓存。
> 全部代码放在 `apitaskhub/src/main/java/com/apitaskhub/` 下，包名按阶段二起用的 `com.apitaskhub.*`。

---

## 一、阶段目标与产出

| 目标 | 对应产出 |
| --- | --- |
| 任务状态可查（替代 `AsyncResult(task_id).status`） | MySQL `task_record` 表 + `GET /api/tasks/{taskId}` |
| 重复投递只执行一次 | Redis `setIfAbsent` 幂等键 |
| 外部接口 Token 不重复申请 | Redis Token 缓存 + TTL |
| 查不到返回 404 而不是 500 | Controller 用 `ResponseEntity` 显式返回 |

状态机（只有这 4 个值，别乱加）：

```
PENDING ──消费开始──► RUNNING ──成功──► SUCCESS
                        └────失败（重试耗尽）──► FAILED
```

---

## 二、新增依赖与配置

### 1. `pom.xml` 追加三个依赖

```xml
<!-- 阶段五新增：Result Backend（MySQL）+ 幂等/缓存（Redis） -->
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-data-jpa</artifactId>
</dependency>
<dependency>
  <groupId>com.mysql</groupId>
  <artifactId>mysql-connector-j</artifactId>
  <scope>runtime</scope>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-data-redis</artifactId>
</dependency>
```

> 版本不用写，`spring-boot-starter-parent` 统一管理。写完 `mvn -q dependency:tree | grep -E "mysql|redis|jpa"` 确认都拉到了。

### 2. `src/main/resources/application.yml` 追加配置

```yaml
spring:
  datasource:
    url: jdbc:mysql://localhost:3306/apitaskhub?useUnicode=true&characterEncoding=utf8&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Shanghai
    username: app
    password: app
    hikari:
      maximum-pool-size: 10
      connection-timeout: 3000
  jpa:
    hibernate:
      ddl-auto: validate     # 表由 SQL 建，程序只校验，不自动改表
    open-in-view: false
    properties:
      hibernate:
        jdbc:
          time_zone: Asia/Shanghai
  data:
    redis:
      host: localhost
      port: 6379
      timeout: 2s
      lettuce:
        pool:
          max-active: 8
```

> `open-in-view: false` 必配，否则接口层容易触发懒加载，线程被长时间占用。

---

## 三、建表 SQL

`src/main/resources/db/schema.sql`（也可以直接灌进数据库）：

```sql
CREATE TABLE IF NOT EXISTS task_record (
  task_id       VARCHAR(36)  NOT NULL COMMENT '任务ID（UUID）',
  status        VARCHAR(16)  NOT NULL COMMENT 'PENDING/RUNNING/SUCCESS/FAILED',
  request_url   VARCHAR(500) NOT NULL COMMENT '目标外部接口',
  request_body  TEXT         NULL     COMMENT '投递时的原始入参 JSON',
  retry_count   INT          NOT NULL DEFAULT 0 COMMENT '已重试次数',
  result        MEDIUMTEXT   NULL     COMMENT '成功时的响应体',
  error_msg     VARCHAR(1000) NULL    COMMENT '失败原因',
  cost_ms       BIGINT       NULL     COMMENT '执行耗时(ms)',
  created_at    DATETIME(3)  NOT NULL,
  started_at    DATETIME(3)  NULL,
  finished_at   DATETIME(3)  NULL,
  PRIMARY KEY (task_id),
  KEY idx_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

```bash
docker exec -i apitaskhub-mysql mysql -uapp -papp apitaskhub < src/main/resources/db/schema.sql
```

---

## 四、Entity / 枚举 / Repository

### 1. `task/TaskStatus.java`

```java
package com.apitaskhub.task;
public enum TaskStatus {
    PENDING, RUNNING, SUCCESS, FAILED
}
```

### 2. `task/TaskRecord.java`

```java
package com.apitaskhub.task;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "task_record")
public class TaskRecord {
    @Id
    @Column(name = "task_id", length = 36)
    private String taskId;
    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 16, nullable = false)
    private TaskStatus status = TaskStatus.PENDING;
    @Column(name = "request_url", length = 500, nullable = false)
    private String requestUrl;
    @Column(name = "request_body", columnDefinition = "TEXT")
    private String requestBody;
    @Column(name = "retry_count", nullable = false)
    private int retryCount;
    @Column(name = "result", columnDefinition = "MEDIUMTEXT")
    private String result;
    @Column(name = "error_msg", length = 1000)
    private String errorMsg;
    @Column(name = "cost_ms")
    private Long costMs;
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
    @Column(name = "started_at")
    private LocalDateTime startedAt;
    @Column(name = "finished_at")
    private LocalDateTime finishedAt;
    @PrePersist
    void prePersist() {
        if (createdAt == null) createdAt = LocalDateTime.now();
    }
    /** 状态流转统一走下面三个方法，别在业务代码里裸调 setStatus */
    public void markRunning() {
        this.status = TaskStatus.RUNNING;
        this.startedAt = LocalDateTime.now();
    }
    public void markSuccess(String result, long costMs) {
        this.status = TaskStatus.SUCCESS;
        this.result = result;
        this.errorMsg = null;
        this.costMs = costMs;
        this.finishedAt = LocalDateTime.now();
    }
    public void markFailed(String errorMsg, long costMs) {
        this.status = TaskStatus.FAILED;
        this.errorMsg = errorMsg != null && errorMsg.length() > 1000 ? errorMsg.substring(0, 1000) : errorMsg;
        this.costMs = costMs;
        this.finishedAt = LocalDateTime.now();
    }
    // getter/setter 省略 setter 亦可，按需补齐（Hibernate 用字段访问，JPA 需要无参构造，默认就有）
    public String getTaskId() { return taskId; }
    public void setTaskId(String taskId) { this.taskId = taskId; }
    public TaskStatus getStatus() { return status; }
    public String getRequestUrl() { return requestUrl; }
    public void setRequestUrl(String requestUrl) { this.requestUrl = requestUrl; }
    public String getRequestBody() { return requestBody; }
    public void setRequestBody(String requestBody) { this.requestBody = requestBody; }
    public int getRetryCount() { return retryCount; }
    public void setRetryCount(int retryCount) { this.retryCount = retryCount; }
    public String getResult() { return result; }
    public String getErrorMsg() { return errorMsg; }
    public Long getCostMs() { return costMs; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getStartedAt() { return startedAt; }
    public LocalDateTime getFinishedAt() { return finishedAt; }
}
```

### 3. `task/TaskRecordRepository.java`

```java
package com.apitaskhub.task;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TaskRecordRepository extends JpaRepository<TaskRecord, String> {
    List<TaskRecord> findTop20ByOrderByCreatedAtDesc();
    List<TaskRecord> findByStatus(TaskStatus status);
}
```

### 4. `task/TaskRecordService.java`

```java
package com.apitaskhub.task;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.Optional;

@Service
public class TaskRecordService {
    private static final Logger log = LoggerFactory.getLogger(TaskRecordService.class);
    private final TaskRecordRepository repo;
    public TaskRecordService(TaskRecordRepository repo) {
        this.repo = repo;
    }
    /** 接单时落库 PENDING，提交消息前调用 */
    @Transactional
    public void createPending(String taskId, String url, String body) {
        TaskRecord r = new TaskRecord();
        r.setTaskId(taskId);
        r.setRequestUrl(url);
        r.setRequestBody(body);
        repo.save(r);
    }
    @Transactional
    public void markRunning(String taskId) {
        repo.findById(taskId).ifPresent(r -> { r.markRunning(); repo.save(r); });
    }
    @Transactional
    public void markSuccess(String taskId, String result, long costMs) {
        repo.findById(taskId).ifPresentOrElse(r -> {
            r.markSuccess(result, costMs);
            repo.save(r);
            log.info("任务成功 taskId={} cost={}ms", taskId, costMs);
        }, () -> log.warn("任务记录不存在 taskId={}", taskId));
    }
    @Transactional
    public void markFailed(String taskId, String errorMsg, long costMs) {
        repo.findById(taskId).ifPresent(r -> {
            r.markFailed(errorMsg, costMs);
            repo.save(r);
            log.warn("任务失败 taskId={} cost={}ms err={}", taskId, costMs, errorMsg);
        });
    }
    @Transactional(readOnly = true)
    public Optional<TaskRecord> find(String taskId) {
        return repo.findById(taskId);
    }
}
```

> 关键点：`markFailed` 是**独立事务**，所以监听器里 `throw` 之前先调它，状态能落库不回滚。
> 如果你把两个方法写在同一个类里又互相调用，`@Transactional` 会失效（代理不生效）——这是 Java 事务最经典的坑。

---

## 五、Redis 幂等防重

思路和 Celery 里「先 `redis.set(lock_key, 1, nx=True, ex=600)` 再执行」完全一致。

### 1. `idempotent/IdempotentGuard.java`

```java
package com.apitaskhub.idempotent;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import java.time.Duration;

@Component
public class IdempotentGuard {
    private static final String PREFIX = "idem:task:";
    private final StringRedisTemplate redis;
    public IdempotentGuard(StringRedisTemplate redis) {
        this.redis = redis;
    }
    /**
     * 抢占幂等键：抢到返回 true（本次应该执行），已存在返回 false（重复消息，直接 ack 丢弃）。
     * SET key value NX EX ttl —— 原子操作，多实例并发消费也只有一个能抢到。
     */
    public boolean tryAcquire(String taskId, Duration ttl) {
        Boolean ok = redis.opsForValue().setIfAbsent(PREFIX + taskId, "1", ttl);
        return Boolean.TRUE.equals(ok);
    }
    /** 任务确认失败进 DLQ 后想允许人工重放，可主动释放 */
    public void release(String taskId) {
        redis.delete(PREFIX + taskId);
    }
}
```

| 组合 | Redis 命令 | 语义 |
| --- | --- | --- |
| `setIfAbsent(k, v)` | `SETNX` | 不加过期，永远锁死，别这样用 |
| `setIfAbsent(k, v, ttl)` | `SET k v NX EX ttl` | 原子加锁 + 自动过期，**用这个** |

TTL 建议 = 任务最长执行时间 + 余量（比如 10 分钟）。

---

## 六、外部接口 Token 缓存

### `token/ExternalTokenProvider.java`

```java
package com.apitaskhub.token;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import java.time.Duration;
import java.util.Map;

@Service
public class ExternalTokenProvider {
    private static final Logger log = LoggerFactory.getLogger(ExternalTokenProvider.class);
    private static final String CACHE_KEY = "cache:external:token";
    private static final Duration TTL = Duration.ofMinutes(25); // 比服务端 30 分钟略短
    private final StringRedisTemplate redis;
    private final RestClient restClient;
    private final String tokenUrl;
    public ExternalTokenProvider(StringRedisTemplate redis,
                                 RestClient restClient,
                                 @Value("${external.token-url:https://httpbin.org/post}") String tokenUrl) {
        this.redis = redis;
        this.restClient = restClient;
        this.tokenUrl = tokenUrl;
    }
    public String getToken() {
        String cached = redis.opsForValue().get(CACHE_KEY);
        if (cached != null) {
            return cached;
        }
        String fresh = fetchNewToken();
        redis.opsForValue().set(CACHE_KEY, fresh, TTL);
        log.info("Token 已刷新并写入缓存，TTL={}s", TTL.toSeconds());
        return fresh;
    }
    private String fetchNewToken() {
        Map<?, ?> resp = restClient.post()
                .uri(tokenUrl)
                .body(Map.of("appId", "apitaskhub", "secret", "***"))
                .retrieve()
                .body(Map.class);
        Object token = resp == null ? null : resp.get("token");
        if (token == null) {
            throw new IllegalStateException("获取 token 失败，响应缺少 token 字段");
        }
        return token.toString();
    }
}
```

验收缓存是否生效：`redis-cli TTL cache:external:token` 应该从 1500 递减，第一次调用时日志有「Token 已刷新」。

> 高并发下会出现多个线程同时「缓存已过期 → 都去刷新」，这就是缓存击穿。
> 想彻底避免，用 `setIfAbsent("lock:token", "1", Duration.ofSeconds(5))` 让只有一个线程去刷新，其余短暂等待重读缓存。

---

## 七、消费时更新状态 + 查询接口

### 1. 监听器接入（阶段三的 `@RabbitListener` 改造）

```java
@RabbitListener(queues = "api.task.queue", concurrency = "2-8")
public void onMessage(TaskMessage msg) {
    String taskId = msg.taskId();
    // 幂等：抢不到说明这条消息被重复投递了，什么都不做直接返回 = ack
    if (!idempotentGuard.tryAcquire(taskId, Duration.ofMinutes(10))) {
        log.warn("重复投递，跳过执行 taskId={}", taskId);
        return;
    }
    taskRecordService.markRunning(taskId);
    long start = System.currentTimeMillis();
    try {
        String result = externalCaller.callWithRetry(msg, tokenProvider.getToken()); // 阶段四的重试逻辑
        taskRecordService.markSuccess(taskId, result, System.currentTimeMillis() - start);
    } catch (Exception e) {
        long cost = System.currentTimeMillis() - start;
        taskRecordService.markFailed(taskId, e.getMessage(), cost);
        idempotentGuard.release(taskId);           // 允许人工重放
        throw new AmqpRejectAndDontRequeueException("外部调用最终失败，进 DLQ", e);
    }
}
```

> `TaskMessage` 的包名/字段名按你阶段三实际写的来，这里只依赖 `taskId()` 一个字段，不影响逻辑。

### 2. `web/TaskView.java` + `web/TaskQueryController.java`

```java
package com.apitaskhub.web;
import com.apitaskhub.task.TaskRecord;
import com.apitaskhub.task.TaskStatus;
import java.time.LocalDateTime;

public record TaskView(String taskId, TaskStatus status, String result, String errorMsg,
                       int retryCount, Long costMs, LocalDateTime createdAt, LocalDateTime finishedAt) {
    public static TaskView from(TaskRecord r) {
        return new TaskView(r.getTaskId(), r.getStatus(), r.getResult(), r.getErrorMsg(),
                r.getRetryCount(), r.getCostMs(), r.getCreatedAt(), r.getFinishedAt());
    }
}
```

```java
package com.apitaskhub.web;
import com.apitaskhub.task.TaskRecordService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tasks")
public class TaskQueryController {
    private final TaskRecordService service;
    public TaskQueryController(TaskRecordService service) {
        this.service = service;
    }
    @GetMapping("/{taskId}")
    public ResponseEntity<TaskView> get(@PathVariable String taskId) {
        return service.find(taskId)
                .map(r -> ResponseEntity.ok(TaskView.from(r)))
                .orElseGet(() -> ResponseEntity.notFound().build());  // 404 而不是 500
    }
}
```

> 记得在 `POST /api/tasks` 的接单逻辑里，**先** `taskRecordService.createPending(taskId, url, body)` 再 `convertAndSend`，
> 顺序反了会出现「消息先被消费、记录还不存在」的时序问题。

---

## 八、验收步骤

```bash
# 1. 提交任务，记下 taskId
TASK_ID=$(curl -s -X POST http://localhost:8080/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"targetUrl":"http://localhost:8080/mock/data?delayMs=1000","body":{"k":"v"}}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["taskId"])')
echo $TASK_ID
# 2. 立刻查一次 → 期望 PENDING 或 RUNNING
curl -s http://localhost:8080/api/tasks/$TASK_ID ; echo
# 3. 等 3 秒再查 → 期望 SUCCESS，result 有内容，costMs > 0
sleep 3 && curl -s http://localhost:8080/api/tasks/$TASK_ID ; echo
# 4. 查不存在的 id → 期望 HTTP 404
curl -o /dev/null -w '%{http_code}\n' http://localhost:8080/api/tasks/not-exist-id
# 5. 看落库结果
docker exec -it apitaskhub-mysql mysql -uapp -papp apitaskhub \
  -e "select task_id,status,retry_count,cost_ms,started_at,finished_at from task_record order by created_at desc limit 5"
# 6. 幂等验收：手动把同一条消息再投一次（RabbitMQ 后台 Queues → Publish message，
#    payload 填 {"taskId":"<上面的TASK_ID>","targetUrl":"..."}）
#    期望：日志出现「重复投递，跳过执行」，mock 接口的调用次数不增加
docker exec -it apitaskhub-redis redis-cli --scan --pattern 'idem:task:*'
docker exec -it apitaskhub-redis redis-cli ttl idem:task:$TASK_ID
# 7. Token 缓存
docker exec -it apitaskhub-redis redis-cli ttl cache:external:token
```

---

## 九、阶段自测清单

- [ ] `GET /api/tasks/{taskId}` 能返回 `PENDING / RUNNING / SUCCESS / FAILED` 与结果
- [ ] `task_record` 表能看到 `created_at → started_at → finished_at` 与 `cost_ms`
- [ ] 同一 `taskId` 重复投递，日志出现「重复投递，跳过执行」，外部调用只发生一次
- [ ] `redis-cli ttl idem:task:<id>` 有值且>0（说明是 NX + EX 而不是纯 SETNX）
- [ ] Token 缓存在 Redis 里带 TTL，过期后会自动重新获取
- [ ] 不存在的 taskId 返回 404，不是 500
- [ ] 失败任务在 `task_record` 里是 `FAILED` 且 `error_msg` 有原因（不是空白）
- [ ] 能说清：`@Transactional` 同类内部自调用为什么会失效
- [ ] 能说清：`setIfAbsent(k,v,ttl)` 和 `setIfAbsent(k,v)` 的区别

**写 3 行笔记**：本阶段最反直觉的一点 / 踩到的一个坑 / 下阶段要确认的一件事。

---

下一站：[阶段六 · 并发编排、定时调度与 Docker 上线](06-阶段六-并发编排-定时调度与Docker上线.md)
