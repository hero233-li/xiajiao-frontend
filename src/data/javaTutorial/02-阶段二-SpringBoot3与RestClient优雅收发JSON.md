# 阶段二 · Spring Boot 3 与 RestClient 优雅收发 JSON

> **一句话目标**：建一个真正的 Maven + Spring Boot 3 项目，对外提供本地 HTTP 接口，内部用 `RestClient` 调外部接口，JSON 全靠 Jackson 自动收发 —— 从此不再手写字符串拼接和正则抠字段。

---

## 1. 本阶段目标与产出

**产出物**：`apitaskhub` 项目，能跑起来，对外暴露 5 个接口：

| 你的接口 | 作用 | 内部做什么 |
| --- | --- | --- |
| `GET /api/demo/external-get/{id}` | 转发查询 | `RestClient` GET 外部 → 反序列化成 `record` |
| `POST /api/demo/external-post` | 转发创建 | `RestClient` POST JSON → 反序列化响应 |
| `GET /api/demo/external-get/{id}/raw` | 动态结构解析 | `JsonNode` 不建 DTO 直接取字段 |
| `GET /api/demo/external-get/{id}/safe` | 错误处理演示 | 4xx/5xx 转成自定义异常 + 统一响应 |
| `GET /api/demo/echo` | `@JsonProperty` 演示 | 调 httpbin 回显，看注解怎么映射不匹配的字段名 |

**你要掌握的东西**：

- Maven `pom.xml` 核心依赖 + Spring Boot 3.2.x 项目结构
- 构造器注入（**唯一推荐的注入方式**）
- `application.yml` 配置与 `@Value` / `@ConfigurationProperties`
- `RestClient`：超时、默认 Header、路径参数、`onStatus` 错误处理
- Jackson：`@JsonProperty`、`@JsonIgnoreProperties(ignoreUnknown = true)`、`JsonNode`
- `@RestControllerAdvice` 统一异常处理

---

## 2. 与 Python 的对照

| Python | 本阶段 Java |
| --- | --- |
| `pip install requests flask` | `pom.xml` 里 `spring-boot-starter-web`（一个依赖搞定 HTTP 服务 + 客户端 + Jackson） |
| `Flask`/`FastAPI` 路由 | `@RestController` + `@GetMapping`/`@PostMapping` |
| FastAPI 的 Pydantic model | `record` + Jackson 注解 |
| `requests.Session()`（连接复用、默认 header） | `RestClient` Bean（也是复用的） |
| `Depends()` 注入 | 构造器注入（Spring 自动装配） |
| `settings.py` / `.env` | `application.yml` + `@Value` |
| `@app.exception_handler` | `@RestControllerAdvice` + `@ExceptionHandler` |

> **关键差异**：Java 里的 DTO 是**编译期确定**的类型。字段名拼错、类型不匹配，编译或启动时就报错，不会等到线上某个字段突然变成字符串才炸。这是后面「可靠性」的基石。

---

## 3. 建项目

### 3.1 方式 A：Spring Initializr（推荐）

打开 <https://start.spring.io>，选：

- Project: **Maven**，Language: **Java**，Spring Boot: **3.2.x 或更高**
- Group: `com.apitaskhub`，Artifact: `apitaskhub`
- Packaging: **Jar**，Java: **17**
- Dependencies: **Spring Web**（本阶段够用）

下载解压到 `apitaskhub/` 目录。

### 3.2 方式 B：手动建（完全可控，照抄即可）

目录结构：

```
apitaskhub/
├── pom.xml
└── src/main/
    ├── java/com/apitaskhub/
    │   ├── ApiTaskHubApplication.java
    │   ├── client/ExternalApiClient.java
    │   ├── config/RestClientConfig.java
    │   ├── controller/DemoController.java
    │   ├── dto/ExternalPost.java
    │   ├── dto/HttpBinEcho.java
    │   ├── dto/ErrorResponse.java
    │   └── exception/ExternalApiException.java
    │   └── exception/GlobalExceptionHandler.java
    └── resources/
        └── application.yml
```

---

## 4. 核心代码

### 4.1 `pom.xml`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <!-- 继承 Spring Boot 的依赖版本管理，自己不用写版本号 -->
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>3.2.5</version>
        <relativePath/>
    </parent>

    <groupId>com.apitaskhub</groupId>
    <artifactId>apitaskhub</artifactId>
    <version>0.0.1-SNAPSHOT</version>
    <name>apitaskhub</name>
    <description>ApiTaskHub - 外部接口异步调度器</description>

    <properties>
        <java.version>17</java.version>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>

    <dependencies>
        <!-- Web：内嵌 Tomcat + Spring MVC + Jackson + RestClient（spring-web 6.1+） -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-web</artifactId>
        </dependency>

        <!-- 参数校验：@Valid / @NotBlank，第 5 阶段提交任务时用 -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>

        <!-- 健康检查 /actuator/health，第 6 阶段 Docker 健康检查用 -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-actuator</artifactId>
        </dependency>

        <!-- 后面阶段要加的，先注释掉，用到再打开 -->
        <!--
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-amqp</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-data-redis</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-data-jpa</artifactId>
        </dependency>
        <dependency>
            <groupId>com.mysql</groupId>
            <artifactId>mysql-connector-j</artifactId>
            <scope>runtime</scope>
        </dependency>
        -->

        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <!-- 打可执行 fat jar：mvn package 后 java -jar 直接跑 -->
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

> **`spring-boot-starter-web` 一个依赖里已经包含**：Tomcat、Spring MVC、**Jackson**、以及 `RestClient`（在 `spring-web` 6.1+ 里）。
> 不需要单独引 Jackson，也不需要单独引 HTTP 客户端 —— 这是和 Python 需要 `pip install requests flask pydantic` 最大的体验差异。

### 4.2 启动类

```java
// src/main/java/com/apitaskhub/ApiTaskHubApplication.java
package com.apitaskhub;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ApiTaskHubApplication {

    public static void main(String[] args) {
        SpringApplication.run(ApiTaskHubApplication.class, args);
    }
}
```

> `@SpringBootApplication` = `@Configuration` + `@EnableAutoConfiguration` + `@ComponentScan`。
> 它扫描的是**自己所在包及子包**，所以启动类必须放在最外层包 `com.apitaskhub` 下。

### 4.3 `application.yml`

```yaml
# src/main/resources/application.yml
server:
  port: 8080

spring:
  application:
    name: apitaskhub
  jackson:
    # 值为 null 的字段不输出，响应更干净
    default-property-inclusion: non_null
    serialization:
      write-dates-as-timestamps: false   # 时间输出 ISO-8601 字符串，而不是时间戳数字

# 自定义配置：用 @Value("${apitaskhub.external.base-url}") 读取
apitaskhub:
  external:
    base-url: https://jsonplaceholder.typicode.com
    connect-timeout-ms: 3000
    read-timeout-ms: 5000

logging:
  level:
    com.apitaskhub: DEBUG
    org.springframework.web.client: DEBUG   # 想看 RestClient 实际发出的请求就打开它
```

> **关于 unknown properties**：Spring Boot 默认已经关闭了 Jackson 的 `FAIL_ON_UNKNOWN_PROPERTIES`（外部接口多返回一个字段不会炸）。
> 但**强烈建议**在每个 DTO 上仍写 `@JsonIgnoreProperties(ignoreUnknown = true)`：一是自文档化，二是把 DTO 拿去非 Spring 环境（比如第 1 阶段那种单文件脚本）时行为一致。

### 4.4 DTO（`record` + Jackson 注解）

```java
// src/main/java/com/apitaskhub/dto/ExternalPost.java
package com.apitaskhub.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * 对应 jsonplaceholder 的 /posts/{id}：
 * {"userId":1,"id":1,"title":"...","body":"..."}
 *
 * 字段名和 JSON key 完全一致时，不需要任何注解。
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ExternalPost(
        Long id,
        Long userId,
        String title,
        String body
) { }
```

```java
// src/main/java/com/apitaskhub/dto/HttpBinEcho.java
package com.apitaskhub.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.Map;

/**
 * httpbin.org/post 的响应。
 * 这里演示 @JsonProperty：JSON key 和 Java 字段名不一致时用它桥接。
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record HttpBinEcho(
        @JsonProperty("json") ExternalPost payload,   // JSON 的 "json" 字段 → Java 的 payload
        @JsonProperty("origin") String originIp,      // "origin" → originIp
        @JsonProperty("url") String requestUrl,
        @JsonProperty("headers") Map<String, String> headers
) { }
```

```java
// src/main/java/com/apitaskhub/dto/ErrorResponse.java
package com.apitaskhub.dto;

public record ErrorResponse(
        String code,
        String message,
        Integer upstreamStatus
) { }
```

> **Jackson 注解速查**
>
> | 注解 | 作用 |
> | --- | --- |
> | `@JsonProperty("x_y")` | JSON key ↔ Java 字段名映射（snake_case 场景必备） |
> | `@JsonIgnoreProperties(ignoreUnknown = true)` | 忽略外部多出来的字段，防止解析失败 |
> | `@JsonIgnore` | 序列化/反序列化时完全跳过某字段（比如密码） |
> | `@JsonInclude(JsonInclude.Include.NON_NULL)` | 该字段为 null 时不输出（可替代全局配置） |
> | `@JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")` | 时间格式控制 |

### 4.5 自定义异常

```java
// src/main/java/com/apitaskhub/exception/ExternalApiException.java
package com.apitaskhub.exception;

/**
 * 外部接口调用失败。
 * 第 4 阶段会把它拆成 RetryableApiException / NonRetryableApiException，
 * 因为「要不要重试」取决于状态码。
 */
public class ExternalApiException extends RuntimeException {

    private final int upstreamStatus;

    public ExternalApiException(int upstreamStatus, String message) {
        super(message);
        this.upstreamStatus = upstreamStatus;
    }

    public ExternalApiException(int upstreamStatus, String message, Throwable cause) {
        super(message, cause);
        this.upstreamStatus = upstreamStatus;
    }

    public int getUpstreamStatus() {
        return upstreamStatus;
    }
}
```

### 4.6 `RestClient` 配置（超时 + 默认 Header）

```java
// src/main/java/com/apitaskhub/config/RestClientConfig.java
package com.apitaskhub.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class RestClientConfig {

    /**
     * RestClient 是线程安全的、设计为全局复用的（内部持有连接工厂）。
     * 不要每次请求都 new 一个 —— 那样等于每次新建连接池，性能直接崩。
     */
    @Bean
    public RestClient externalRestClient(
            @Value("${apitaskhub.external.base-url}") String baseUrl,
            @Value("${apitaskhub.external.connect-timeout-ms:3000}") int connectTimeoutMs,
            @Value("${apitaskhub.external.read-timeout-ms:5000}") int readTimeoutMs) {

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        // 建连超时：TCP 握手多久没成功就放弃
        factory.setConnectTimeout(connectTimeoutMs);
        // 读超时：连上之后等响应多久没数据就放弃
        // （Spring Framework 6.1+ 也提供了 setConnectTimeout(Duration) / setReadTimeout(Duration)，
        //   int 毫秒版本兼容性最好，两者任选其一即可）
        factory.setReadTimeout(readTimeoutMs);

        return RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .defaultHeader(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE)
                .defaultHeader(HttpHeaders.USER_AGENT, "ApiTaskHub/1.0")
                .build();
    }
}
```

> **两个超时都必须配。** 只配 `connectTimeout` 的话，对方连上了但不返回数据，你的线程会永远卡住 —— 在异步 Worker 里这就是「消息全部 Unacked 堆积」的经典事故。

### 4.7 外部接口客户端

```java
// src/main/java/com/apitaskhub/client/ExternalApiClient.java
package com.apitaskhub.client;

import com.apitaskhub.dto.ExternalPost;
import com.apitaskhub.dto.HttpBinEcho;
import com.apitaskhub.exception.ExternalApiException;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.nio.charset.StandardCharsets;

@Component
public class ExternalApiClient {

    private static final Logger log = LoggerFactory.getLogger(ExternalApiClient.class);

    private final RestClient restClient;

    // 构造器注入：只有一个构造器时 @Autowired 可以省略（Spring 4.3+）
    public ExternalApiClient(RestClient externalRestClient) {
        this.restClient = externalRestClient;
    }

    /** GET，Jackson 自动反序列化成 record */
    public ExternalPost getPost(long id) {
        log.debug("调用外部接口 GET /posts/{}", id);
        return restClient.get()
                .uri("/posts/{id}", id)          // {id} 是路径占位符，自动做 URI 编码
                .retrieve()
                .body(ExternalPost.class);
    }

    /** POST JSON，body 自动序列化 */
    public ExternalPost createPost(ExternalPost body) {
        return restClient.post()
                .uri("/posts")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)                       // record → JSON，不需要自己转
                .retrieve()
                .body(ExternalPost.class);
    }

    /** 绝对 URL 会覆盖 baseUrl，用来调别的域名 */
    public HttpBinEcho echoPost(ExternalPost body) {
        return restClient.post()
                .uri("https://httpbin.org/post")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(HttpBinEcho.class);
    }

    /** 不建 DTO，直接拿 JsonNode 动态取字段（适合结构不固定/只取几个字段的场景） */
    public JsonNode rawPost(long id) {
        return restClient.get()
                .uri("/posts/{id}", id)
                .retrieve()
                .body(JsonNode.class);
    }

    /**
     * 自定义错误处理：默认 4xx/5xx 会抛 RestClientResponseException，
     * 这里用 onStatus 把它们统一转成业务异常，顺便把响应体带出来。
     */
    public ExternalPost getPostSafe(long id) {
        return restClient.get()
                .uri("/posts/{id}", id)
                .retrieve()
                .onStatus(HttpStatusCode::is4xxClientError, (request, response) -> {
                    String respBody = readBody(response.getBody());
                    int status = response.getStatusCode().value();
                    log.warn("外部接口 4xx: status={}, body={}", status, respBody);
                    throw new ExternalApiException(status, "外部接口返回 4xx：" + respBody);
                })
                .onStatus(HttpStatusCode::is5xxServerError, (request, response) -> {
                    String respBody = readBody(response.getBody());
                    int status = response.getStatusCode().value();
                    log.warn("外部接口 5xx: status={}, body={}", status, respBody);
                    throw new ExternalApiException(status, "外部接口返回 5xx：" + respBody);
                })
                .body(ExternalPost.class);
    }

    private static String readBody(java.io.InputStream in) {
        try {
            return (in == null) ? "" : new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "(读取响应体失败: " + e.getMessage() + ")";
        }
    }
}
```

> **`retrieve()` 的默认行为要记住**：
>
> | 状态码 | 不写 `onStatus` 时 |
> | --- | --- |
> | 2xx / 3xx | 正常返回 body |
> | 4xx | 抛 `HttpClientErrorException`（`RestClientResponseException` 子类） |
> | 5xx | 抛 `HttpServerErrorException`（`RestClientResponseException` 子类） |
> | 连接失败 / 超时 | 抛 `ResourceAccessException`（Spring 包装的 `IOException`） |
>
> 第 4 阶段就是靠区分 `HttpClientErrorException`（不重试）和 `HttpServerErrorException` / `ResourceAccessException`（重试）来决定重试策略的。

### 4.8 Controller

```java
// src/main/java/com/apitaskhub/controller/DemoController.java
package com.apitaskhub.controller;

import com.apitaskhub.client.ExternalApiClient;
import com.apitaskhub.dto.ExternalPost;
import com.apitaskhub.dto.HttpBinEcho;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/demo")
public class DemoController {

    private final ExternalApiClient externalApiClient;

    // 构造器注入：依赖关系一眼可见，也方便写单元测试时 new 出来
    public DemoController(ExternalApiClient externalApiClient) {
        this.externalApiClient = externalApiClient;
    }

    /** 1) 转发 GET：外部 JSON → record → 再序列化成本地 JSON */
    @GetMapping("/external-get/{id}")
    public ExternalPost externalGet(@PathVariable long id) {
        return externalApiClient.getPost(id);
    }

    /** 2) 转发 POST：本地 JSON → record → 外部 JSON → record → 本地 JSON */
    @PostMapping("/external-post")
    public ExternalPost externalPost(@RequestBody ExternalPost body) {
        return externalApiClient.createPost(body);
    }

    /** 3) JsonNode 动态解析：不建 DTO 也能取字段 */
    @GetMapping("/external-get/{id}/raw")
    public Map<String, Object> raw(@PathVariable long id) {
        JsonNode node = externalApiClient.rawPost(id);

        List<String> keys = new ArrayList<>();
        node.fieldNames().forEachRemaining(keys::add);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("外部返回的全部 key", keys);
        result.put("id", node.path("id").asLong());                    // path() 找不到返回 MissingNode，不抛异常
        result.put("title", node.path("title").asText());
        result.put("title长度", node.path("title").asText().length());
        result.put("不存在的字段", node.path("notExist").asText("(默认值)"));
        return result;
    }

    /** 4) 错误处理演示：id 传 99999 触发外部 404 */
    @GetMapping("/external-get/{id}/safe")
    public ResponseEntity<?> safe(@PathVariable long id) {
        return ResponseEntity.ok(externalApiClient.getPostSafe(id));
    }

    /** 5) @JsonProperty 演示：调 httpbin 回显，看 json→payload 的映射 */
    @GetMapping("/echo")
    public HttpBinEcho echo() {
        ExternalPost sample = new ExternalPost(101L, 1L, "ApiTaskHub", "从 Celery 到 Java");
        return externalApiClient.echoPost(sample);
    }
}
```

### 4.9 统一异常处理

```java
// src/main/java/com/apitaskhub/exception/GlobalExceptionHandler.java
package com.apitaskhub.exception;

import com.apitaskhub.dto.ErrorResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.ResourceAccessException;

/**
 * 相当于 FastAPI 的 @app.exception_handler —— 把异常统一转成结构化 JSON，
 * 而不是把 Java 堆栈直接吐给调用方。
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** 我们自己抛的业务异常 */
    @ExceptionHandler(ExternalApiException.class)
    public ResponseEntity<ErrorResponse> handleExternal(ExternalApiException e) {
        log.warn("外部接口调用失败: {}", e.getMessage());
        // 上游 5xx 时给调用方 502，上游 4xx 时给 502（对我们来说都是"依赖方出错"）
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                .body(new ErrorResponse("EXTERNAL_API_ERROR", e.getMessage(), e.getUpstreamStatus()));
    }

    /** 没走 onStatus 时，RestClient 默认抛这个 */
    @ExceptionHandler(RestClientResponseException.class)
    public ResponseEntity<ErrorResponse> handleRestClient(RestClientResponseException e) {
        log.warn("RestClient 收到错误响应: status={}", e.getStatusCode().value());
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                .body(new ErrorResponse("EXTERNAL_API_ERROR", e.getMessage(), e.getStatusCode().value()));
    }

    /** 超时 / 连不上 */
    @ExceptionHandler(ResourceAccessException.class)
    public ResponseEntity<ErrorResponse> handleAccess(ResourceAccessException e) {
        log.warn("外部接口不可达: {}", e.getMessage());
        return ResponseEntity.status(HttpStatus.GATEWAY_TIMEOUT)
                .body(new ErrorResponse("EXTERNAL_API_TIMEOUT", e.getMessage(), null));
    }

    /** 兜底：任何没预料到的异常，返回 500 但不泄露堆栈 */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleOther(Exception e) {
        log.error("未处理的异常", e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new ErrorResponse("INTERNAL_ERROR", e.getMessage(), null));
    }
}
```

---

## 5. 运行与验收

### 5.1 启动

```bash
cd apitaskhub

# 首次会下载依赖，慢是正常的（国内可配 ~/.m2/settings.xml 用阿里云镜像）
mvn -q clean compile

# 启动
mvn spring-boot:run
```

看到 `Started ApiTaskHubApplication in x.xxx seconds` 就是成功了。
也可以在 IDEA 里右键 `ApiTaskHubApplication` → Run。

### 5.2 验收命令（新开一个终端）

```bash
# ① 转发 GET
curl -s http://localhost:8080/api/demo/external-get/1 | python3 -m json.tool
# 期望：{"id":1,"userId":1,"title":"...","body":"..."}

# ② 转发 POST
curl -s -X POST http://localhost:8080/api/demo/external-post \
  -H 'Content-Type: application/json' \
  -d '{"id":null,"userId":1,"title":"ApiTaskHub","body":"hello from curl"}' \
  | python3 -m json.tool
# 期望：返回带 id:101 的对象（jsonplaceholder 的假 id）

# ③ JsonNode 动态解析
curl -s http://localhost:8080/api/demo/external-get/1/raw | python3 -m json.tool
# 期望：能看到 "外部返回的全部 key": ["userId","id","title","body"] 和 不存在的字段: "(默认值)"

# ④ 错误处理：外部 404
curl -s -i http://localhost:8080/api/demo/external-get/99999/safe
# 期望：HTTP/1.1 502 + {"code":"EXTERNAL_API_ERROR","message":"外部接口返回 4xx：{}","upstreamStatus":404}

# ⑤ @JsonProperty 映射
curl -s http://localhost:8080/api/demo/echo | python3 -m json.tool
# 期望：payload 字段里能看到你刚发的对象，而不是 json

# ⑥ 超时验证（可选）：把 application.yml 的 read-timeout-ms 改成 500，
#    然后调一个慢接口（需要临时改 base-url 或用 /delay），观察 504 GATEWAY_TIMEOUT

# ⑦ 健康检查
curl -s http://localhost:8080/actuator/health
# 期望：{"status":"UP"}
```

> `python3 -m json.tool` 只是为了格式化输出好看，没有也能验收。

### 5.3 验收步骤（按顺序做）

1. 上面 ①~⑤ 五条 curl 全部符合预期。
2. **看日志**：打开 `org.springframework.web.client: DEBUG` 后，日志里能看到实际发出的请求。
3. **故意让 DTO 对不上**：把 `ExternalPost` 的 `title` 改名为 `titleX`（不加注解），重启后再调 ① —— 结果 `titleX` 为 null。这证明了：Jackson 按**名字**匹配，匹配不上就置 null，不报错。所以**外部字段名一定要核对**。
4. **加一个未知字段**：在 `ExternalPost` 里加 `String notExistField`，重启调 ① —— 值为 null，不报错（`ignoreUnknown` 生效）。
5. **验证注入**：在 `ExternalApiClient` 构造器里打一行日志，启动时能看到只打一次 —— 说明它是单例（`@Component` 默认单例）。

---

## 6. 阶段自测清单

- [ ] `@RestController` 和 `@Controller` 的区别是什么？
- [ ] `@Component` / `@Service` / `@Repository` / `@Configuration` 有什么区别？（功能上基本等价，语义不同）
- [ ] 为什么推荐构造器注入而不是 `@Autowired` 字段注入？
- [ ] `RestClient` Bean 为什么应该是单例？每次请求 new 会有什么问题？
- [ ] `connectTimeout` 和 `readTimeout` 分别管什么？只配一个会出什么事？
- [ ] `restClient.get().uri("/posts/{id}", id)` 里 `{id}` 的好处是什么？（自动 URL 编码 + 防止注入）
- [ ] `retrieve().body(Class)` 遇到 4xx 会怎样？遇到连接超时会怎样？
- [ ] `onStatus` 的 lambda 里两个参数分别是什么？`response.getBody()` 能读几次？
- [ ] `@JsonIgnoreProperties(ignoreUnknown = true)` 解决什么问题？Spring Boot 里不写会怎样？
- [ ] `JsonNode.path("x")` 和 `JsonNode.get("x")` 的区别？（`path` 返回 MissingNode，`get` 返回 null）
- [ ] `record` 能做 JPA 实体吗？（不能，JPA 实体需要无参构造器和可变字段 —— 第 5 阶段会讲）
- [ ] 配置项为什么写在 `application.yml` 而不是硬编码在 Java 里？

---

## 7. 常见坑

| 坑 | 现象 | 解法 |
| --- | --- | --- |
| 启动类不在最外层包 | `@RestController` 不生效，接口 404 | 启动类放 `com.apitaskhub` 根包 |
| 忘了 `@Component` | 启动报 `NoSuchBeanDefinitionException` | 客户端/服务类要标 `@Component`/`@Service` |
| `@Value` 的 key 写错 | 启动报 `Could not resolve placeholder` | 检查 yml 缩进和拼写，加 `:默认值` 兜底 |
| yml 用了 Tab | 解析失败 | yml 只能用空格 |
| record 字段名和 JSON 不一致 | 字段是 null，不报错 | 加 `@JsonProperty`，或直接改字段名 |
| 只配 connectTimeout | 线程永久卡住，日志无输出 | 必须同时配 readTimeout |
| 端口 8080 被占 | `Port 8080 was already in use` | `server.port: 8081` 或杀掉占用进程 |
| 依赖下载卡住 | `mvn` 一直不动 | 配 `~/.m2/settings.xml` 镜像（阿里云/腾讯云） |
| 用 `@Autowired` 字段注入 | 单测困难、循环依赖难发现 | 改用构造器注入 |

---

## 8. 进阶小练习

1. **加 `@ConfigurationProperties`**：把 `apitaskhub.external.*` 三个配置改成 `record ExternalApiProperties(String baseUrl, int connectTimeoutMs, int readTimeoutMs)` + `@ConfigurationProperties(prefix = "apitaskhub.external")` + `@EnableConfigurationProperties`，对比 `@Value` 哪个更好维护。
2. **加一个请求日志拦截器**：`RestClient.builder().requestInterceptor((request, body, execution) -> { ... })`，打印「请求方法 + URL + 耗时」，这就是第 6 阶段链路日志的雏形。
3. **加一个 `MockExternalController`**：自己在本项目里加 `/mock/external/{status}` 接口，可指定返回任意状态码和延迟（`Thread.sleep`），把 `base-url` 指向 `http://localhost:8080/mock` —— 后面几个阶段的故障模拟全靠它，比依赖公网接口稳得多。
4. **给 `ExternalPost` 加校验**：`@NotBlank` 在 record 上怎么用？（提示：校验 record 需要在 Controller 上 `@Valid @RequestBody`，字段注解写在 record 组件上）。
5. **写一个单元测试**：`@SpringBootTest` + `@AutoConfigureMockMvc`，用 `MockRestServiceServer` 模拟外部接口返回，验证 `ExternalApiClient` 的解析逻辑。

---

## 9. 小结

- **一个 `spring-boot-starter-web` 就把 HTTP 服务、客户端、JSON 序列化全带齐了** —— 不需要自己拼依赖。
- **`RestClient` 是 Spring 6.1 的现代同步 HTTP 客户端**，API 是链式流式的：`method() → uri() → headers() → body() → retrieve() → body(Class)`。比老的 `RestTemplate` 清爽得多，新项目不要再用 `RestTemplate`。
- **超时是可靠性第一课**：两个超时都必须设，否则异步 Worker 会被慢接口拖死。
- **状态码不会自动抛异常**（不写 `onStatus` 时 4xx/5xx 会抛 `RestClientResponseException`，但那不是业务语义）—— 要把「可重试」和「不可重试」分开，这个区分在第 4 阶段直接决定消息进不进 DLQ。
- **DTO 用 `record`**：不可变、短、语义清晰。注意它不能当 JPA 实体（第 5 阶段讲原因）。
- **构造器注入 + 单例 Bean** 是 Spring 的基本盘：依赖关系显式，对象全局复用。

---

下一站：[阶段三 · RabbitMQ 替代 Celery 实现异步任务队列](03-阶段三-RabbitMQ替代Celery实现异步任务队列.md)
