# 阶段一 · Java 17 单文件调接口与 JSON 入门

> **一句话目标**：不装框架、不建 Maven 项目、不打开 IDEA，只用 JDK 17 自带能力，写一个 `.java` 文件直接跑起来，调通外部 GET / POST JSON 接口。
>
> 这相当于 Python 里的「写个 `requests` 脚本验证一下接口通不通」。

---

## 1. 本阶段目标与产出

**产出物**：`notes/HttpDemo.java` 一个文件，执行 `java HttpDemo.java` 后能打印出：

```
=== GET https://httpbin.org/get?lang=java&from=python ===
状态码: 200
耗时  : 412 ms
响应体: {...}
解析出 lang = java

=== POST https://httpbin.org/post ===
状态码: 200
耗时  : 528 ms
外部返回的 id = 12
...

=== GET https://httpbin.org/delay/5 (超时 2 秒) ===
超时了：HttpTimeoutException ...
```

**你要掌握的东西**：

| 知识点 | 对应 Python 经验 |
| --- | --- |
| JDK 17 环境验证 | `python --version` |
| `java Xxx.java` 单文件运行 | 直接 `python xxx.py`，不用建工程 |
| `java.net.http.HttpClient` | `requests` |
| 文本块 `"""` + `.formatted()` | 三引号 + f-string |
| `record` | `@dataclass(frozen=True)` |
| `var` | 只是省了类型标注，**不是**动态类型 |
| 异常处理 | `try/except`，但 Java 有「受检异常」 |

---

## 2. 与 Python 的第一处关键差异：Java 的「受检异常」

Python 里 `requests.get()` 抛不抛异常你不管也行，`try/except Exception` 兜住就好。
Java 里，`HttpClient.send()` 声明了 `throws IOException, InterruptedException`，编译器**强制**你要么 `try/catch`，要么在方法签名上 `throws`。这类异常叫**受检异常（checked exception）**。

本阶段你会遇到三个异常，含义必须分清：

| 异常 | 什么时候抛 | Python 类比 |
| --- | --- | --- |
| `HttpTimeoutException` | 请求超时（`HttpRequest.timeout(...)` 到期） | `requests.exceptions.Timeout` |
| `IOException`（含 `ConnectException`） | 连不上、DNS 失败、连接被重置 | `requests.exceptions.ConnectionError` |
| `InterruptedException` | 线程被中断（并发场景下 `Thread.interrupt()`） | `KeyboardInterrupt` 的线程版 |

> **记住一条**：捕获 `InterruptedException` 后，如果没法往上抛，就调 `Thread.currentThread().interrupt()` 把中断标志补回去。忘了这行，优雅停机的代码会失灵。这个习惯在第 6 阶段线程池里会救你。

---

## 3. 环境验证

```bash
# 1) JDK 版本必须是 17
java -version
# 期望：openjdk version "17.0.x" ... 

# 2) 编译工具也要在（虽然单文件模式用不到 javac，但 Maven 后面要用）
javac -version

# 3) 确认 JAVA_HOME 指向 17（macOS/Linux）
echo $JAVA_HOME
```

如果 `java -version` 输出的是 8 / 11，先解决这个再往下走：

```bash
# macOS 装 Temurin 17
brew install --cask temurin@17
# 或
brew install openjdk@17
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
export PATH=$JAVA_HOME/bin:$PATH
```

Windows 装完 Temurin 17 后，在「环境变量」里确认 `JAVA_HOME` 指向 `C:\Program Files\Eclipse Adoptium\jdk-17.x.x`，并确认 `%JAVA_HOME%\bin` 在 `Path` 里。

---

## 4. 完整可运行代码

建目录 `apitaskhub/notes`，把下面内容存成 `HttpDemo.java`（**注意：文件名必须和 `public class` 的名字完全一致**，这和 Python 不一样）。

```java
// notes/HttpDemo.java
// 运行方式（JDK 11+ 单文件源码启动，不需要 javac、不需要 Maven）：
//   java HttpDemo.java
//   java HttpDemo.java https://jsonplaceholder.typicode.com    # 可选：换一个 base url

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.regex.Pattern;

public class HttpDemo {

    // ---------- 1. record：相当于 Python 的 @dataclass(frozen=True) ----------
    // 一行代码得到：不可变字段 + 构造器 + 访问器(title()/body()/userId()) + equals/hashCode/toString
    record PostPayload(String title, String body, int userId) { }

    // ---------- 2. HttpClient 是线程安全的、可复用的，全应用只建一个 ----------
    private static final HttpClient CLIENT = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3))     // 建连超时
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    public static void main(String[] args) {
        // var 只是"局部变量类型推断"，编译期就确定是 String，不是动态类型
        var base = (args.length > 0) ? args[0] : "https://httpbin.org";

        doGet(base + "/get?lang=java&from=python");
        doPost(base + "/post");
        doGetWithShortTimeout(base + "/delay/5");
    }

    // ========== GET ==========
    static void doGet(String url) {
        System.out.println("=== GET " + url + " ===");

        var request = HttpRequest.newBuilder()
                .uri(URI.create(url))                  // URI 不合法会抛 IllegalArgumentException
                .timeout(Duration.ofSeconds(5))        // 整个请求（含读响应）的超时
                .header("Accept", "application/json")
                .header("User-Agent", "ApiTaskHub-Stage1/1.0")
                .GET()
                .build();

        long start = System.currentTimeMillis();
        try {
            // BodyHandlers.ofString() 等价于 requests 的 resp.text
            var response = CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
            long cost = System.currentTimeMillis() - start;

            System.out.println("状态码: " + response.statusCode());
            System.out.println("耗时  : " + cost + " ms");
            System.out.println("响应体: " + response.body());
            // 没有 Jackson 的时候，先用正则抠字段，够用就行（阶段二会换成 Jackson）
            System.out.println("解析出 lang = " + extractField(response.body(), "lang"));
            System.out.println();

        } catch (HttpTimeoutException e) {
            // 超时是 IOException 的子类，必须先于 IOException 捕获
            System.out.println("超时了：" + e);
        } catch (InterruptedException e) {
            // 线程被中断：恢复中断标志，再往外抛语义
            Thread.currentThread().interrupt();
            System.out.println("被中断：" + e);
        } catch (IOException e) {
            // 连不上、DNS 失败、连接被重置……
            System.out.println("网络异常：" + e);
        }
    }

    // ========== POST JSON ==========
    static void doPost(String url) {
        System.out.println("=== POST " + url + " ===");

        var payload = new PostPayload(
                "ApiTaskHub",
                "从 Python Celery 到 Java 17 的第一课",
                1);

        // 文本块 """ 写 JSON 模板，比一长串字符串拼接可读得多。
        // .formatted() 用的是 printf 风格占位符 %s / %d，不是 Python 的 {}。
        // 注意：文本块里如果真要出现百分号，得写 %% 转义。
        String json = """
                {
                  "title": "%s",
                  "body": "%s",
                  "userId": %d
                }
                """.formatted(payload.title(), payload.body(), payload.userId())
                .strip();   // strip() 去掉首尾空白，避免结束符位置带来的多余换行

        var request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(5))
                .header("Content-Type", "application/json; charset=utf-8")
                // 等价于 requests.post(url, json=payload)
                .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                .build();

        long start = System.currentTimeMillis();
        try {
            var response = CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
            long cost = System.currentTimeMillis() - start;

            System.out.println("状态码: " + response.statusCode());
            System.out.println("耗时  : " + cost + " ms");
            // 检查 4xx/5xx —— Java 的 HttpClient 不会因为状态码报错，必须自己判断
            if (response.statusCode() >= 400) {
                System.out.println("外部接口返回错误，响应体：" + response.body());
                return;
            }
            System.out.println("外部返回的 id = " + extractField(response.body(), "id"));
            System.out.println("外部回显的 title = " + extractField(response.body(), "title"));
            System.out.println();

        } catch (HttpTimeoutException e) {
            System.out.println("超时了：" + e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            System.out.println("被中断：" + e);
        } catch (IOException e) {
            System.out.println("网络异常：" + e);
        }
    }

    // ========== 超时演示 ==========
    static void doGetWithShortTimeout(String url) {
        System.out.println("=== GET " + url + " (超时 2 秒) ===");

        var request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(2))
                .GET()
                .build();

        try {
            var response = CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
            System.out.println("居然没超时，状态码: " + response.statusCode());
        } catch (HttpTimeoutException e) {
            System.out.println("超时了：" + e.getClass().getSimpleName() + " - " + e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (IOException e) {
            System.out.println("网络异常：" + e);
        }
        System.out.println();
    }

    // ---------- 极简 JSON 字段提取（阶段二换成 Jackson 后就没用了） ----------
    static String extractField(String json, String field) {
        var pattern = Pattern.compile(
                "\"" + Pattern.quote(field) + "\"\\s*:\\s*(\"([^\"]*)\"|-?\\d+(?:\\.\\d+)?)");
        var matcher = pattern.matcher(json);
        if (!matcher.find()) {
            return "(未找到字段 " + field + ")";
        }
        return (matcher.group(2) != null) ? matcher.group(2) : matcher.group(1);
    }
}
```

---

## 5. 动手运行

```bash
cd apitaskhub/notes
java HttpDemo.java
```

**不需要 `javac`，不需要 `mvn`，不需要 `pom.xml`。** JDK 11 引入的单文件源码启动会先在内存里编译再执行。

想换个靶子接口（比如 httpbin 被墙/挂了）：

```bash
java HttpDemo.java https://jsonplaceholder.typicode.com
```

> 注意：`jsonplaceholder` 没有 `/get` 和 `/post` 这种路径，第二次换靶子时第一个 GET 会返回 404 —— 这正好用来观察「状态码 ≥ 400 时 Java 不会自动抛异常」这件事。

---

## 6. 阶段验收步骤

按顺序做，每条都要亲眼看到输出：

1. **单文件跑通**：`java HttpDemo.java` 输出 GET 段 状态码 200。
2. **POST 跑通**：POST 段状态码 200，`外部回显的 title = ApiTaskHub`。
3. **超时被捕获**：超时段打印 `超时了：HttpTimeoutException ...`，程序**没有崩溃**，正常结束。
4. **故意制造网络异常**：把 base 改成 `https://httpbin.org` → `https://httpbin.invalid`（不存在的域名），再跑一次，应该打印 `网络异常：java.net.UnknownHostException...`（`UnknownHostException` 是 `IOException` 的子类）。
5. **故意制造 URI 错误**：把某个 url 改成 `"ht!tp://bad url"`，观察 `IllegalArgumentException` —— 这是**非受检异常**，编译器不强制你处理，但会直接把程序打挂。想清楚为什么它不要求 catch。
6. **看一眼编译产物**：`java HttpDemo.java` 后，`notes/` 目录下**没有** `.class` 文件（内存编译）。对比一下传统方式：`javac HttpDemo.java && java HttpDemo` 会生成 `HttpDemo.class`。

---

## 7. 阶段自测清单

不看代码，能回答下面每一题再进下一阶段：

- [ ] `java Xxx.java` 和 `javac Xxx.java && java Xxx` 有什么区别？为什么前者要求文件名和类名一致？
- [ ] `HttpClient` 应该每次请求都 new 一个吗？为什么？
- [ ] `HttpRequest` 是不可变的吗？那「同一个 URL 换不同 Header」要怎么实现？
- [ ] `HttpRequest.timeout(...)` 和 `HttpClient.Builder.connectTimeout(...)` 分别管什么？只设一个够不够？
- [ ] `HttpClient` 遇到 500 会抛异常吗？（答案：不会。那你怎么判断成功？）
- [ ] `record PostPayload(...)` 生成的访问器方法叫什么？（是 `title()` 而不是 `getTitle()`）
- [ ] `var x = 1; x = "a";` 能编译吗？为什么？
- [ ] 文本块 `"""` 里出现 `%` 会怎样？要怎么处理？
- [ ] `catch (InterruptedException e)` 里为什么要写 `Thread.currentThread().interrupt();`？
- [ ] `HttpTimeoutException`、`IOException`、`InterruptedException` 三个 catch 的顺序为什么不能随便换？

---

## 8. 常见坑（踩过的都在这）

| 坑 | 现象 | 解法 |
| --- | --- | --- |
| 文件名和类名不一致 | `error: class HttpDemo is public, should be declared in a file named HttpDemo.java` | 改名，大小写敏感 |
| 单文件里有 `package` 声明 | 单文件模式对包有约束，容易报找不到类 | 阶段一不写 `package` |
| 文本块结束符位置 | 多出一行空行 / 少了换行 | 用 `.strip()` 兜住 |
| JSON 里出现 `%` | `.formatted()` 抛 `UnknownFormatConversionException` | 写成 `%%` |
| 中文乱码 | 响应体打印成问号 | `BodyHandlers.ofString(StandardCharsets.UTF_8)`；POST 用 `ofString(json, UTF_8)` |
| `URI.create` 传了带空格/中文的 URL | `IllegalArgumentException` | 先做 URL 编码，或直接用 `uri(String, Object...)` 构造 |
| 以为 500 会抛异常 | 静默拿到错误响应体 | 自己判断 `statusCode() >= 400` |
| 用 `==` 比较字符串 | 结果时对时错 | 用 `.equals()` |

---

## 9. 进阶小练习

1. **加一个 PUT 和 DELETE**：用 `HttpRequest.BodyPublishers.noBody()` 发 DELETE，用 `.PUT(...)` 发 PUT，看 httpbin 回显。
2. **加 Header 打印**：GET 成功后，把 `response.headers().map()` 打印出来，找出 `content-type`（key 是小写）。
3. **并发发 5 个请求**：用 `CLIENT.sendAsync(request, BodyHandlers.ofString())` 拿到 `CompletableFuture`，5 个一起发，用 `CompletableFuture.allOf(...)` 等全部结束，打印总耗时。对比串行耗时，感受差异 —— 这就是第 6 阶段 `CompletableFuture` 并发聚合的雏形。
4. **改造 `PostPayload` 支持嵌套**：加一个 `record Meta(String source, int version) { }` 字段，手写 JSON 时注意嵌套对象的缩进。
5. **自己写一个极简 JSON 转义**：`title` 里如果含 `"` 或换行，上面的 `.formatted()` 会拼出非法 JSON。写个 `escape(String)` 方法处理。想清楚为什么正式项目要用 Jackson（提示：不止这两个字符）。

---

## 10. 小结：这一阶段你真正学到的

- **JDK 17 单文件运行**让 Java 有了「写脚本验证想法」的能力，不需要为了一次性验证去建工程。
- **`HttpClient` 是标准库自带的**，不需要第三方依赖 —— 这在只做简单调用时很有用；但一旦要处理超时、重试、拦截器、错误体，就该上第 2 阶段的 `RestClient` 了。
- **Java 的 HTTP 客户端不会因为 4xx/5xx 抛异常**，这是和 `requests.raise_for_status()` 最大的行为差异，后面每一层都要自己判断状态码。
- **强类型的代价与收益**：`record` + `var` 让代码比老 Java 短很多，同时字段错、类型错在编译期就被拦住。
- **受检异常是设计而非麻烦**：它逼你在写代码时就想清楚「这个失败我要不要处理、要不要往上抛、要不要重试」—— 这正是第 4 阶段可靠性设计的思维前提。

---

下一站：[阶段二 · Spring Boot 3 与 RestClient 优雅收发 JSON](02-阶段二-SpringBoot3与RestClient优雅收发JSON.md)
