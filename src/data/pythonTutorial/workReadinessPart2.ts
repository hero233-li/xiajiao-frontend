import type { DayWorkReadiness } from './workReadinessTypes';

/** 第 6–10 天工作级验收包：Pydantic、异步并发、FastAPI/SSE、RAG、Agent 与评测。 */
export const WORK_READINESS_PART2: DayWorkReadiness[] = [
  {
    chapterId: 'ch06-pydantic',
    scratch: {
      title: '从 0 写一个带错误收集的 Tool 参数校验器',
      spec: '实现 `validate_order_payload(raw: dict)`：校验并清洗大模型输出的下单参数，返回规范化后的 dict；若存在任何字段错误，必须一次性收集全部错误并抛出 `ValueError`，错误信息中要包含出错字段名。',
      requirements: [
        'item: 必须是去首尾空格后长度 >= 2 的字符串，保留清洗后的字符串',
        'qty: 必须是可转为 int 的值（拒绝 bool，如 True/False），且 1 <= qty <= 99',
        'price: 必须是可转为 float 的值（拒绝 bool），且 > 0，四舍五入保留 2 位小数',
        '不允许出现除 item/qty/price 以外的多余字段（extra forbidden），多余字段也要记录错误',
        '若有多处错误，一次性全部收集并用 "; " 拼接后抛出 ValueError',
      ],
      signatureHint: 'def validate_order_payload(raw: dict) -> dict:',
      testCode: `ok = validate_order_payload({"item": "  机械键盘  ", "qty": "3", "price": "299.995"})
assert ok == {"item": "机械键盘", "qty": 3, "price": 300.0}, f"清洗结果不对: {ok}"

try:
    validate_order_payload({"item": "a", "qty": True, "price": -5, "hack": 1})
    assert False, "脏数据必须抛出 ValueError"
except ValueError as exc:
    msg = str(exc)
    for field in ("item", "qty", "price", "hack"):
        assert field in msg, f"错误信息缺少字段 {field}: {msg}"

try:
    validate_order_payload({"item": "鼠标", "qty": 100, "price": 50})
    assert False, "qty 超上限应报错"
except ValueError as exc:
    assert "qty" in str(exc)

print("ALL_PASSED")`,
      referenceSolution: `ALLOWED_KEYS = {"item", "qty", "price"}


def validate_order_payload(raw: dict) -> dict:
    if not isinstance(raw, dict):
        raise ValueError("payload: 必须是字典")

    errors: list[str] = []
    extra = sorted(set(raw.keys()) - ALLOWED_KEYS)
    for key in extra:
        errors.append(f"{key}: 不允许的额外字段")

    item = raw.get("item")
    clean_item = ""
    if not isinstance(item, str) or len(item.strip()) < 2:
        errors.append("item: 必须是长度至少为 2 的字符串")
    else:
        clean_item = item.strip()

    qty = raw.get("qty")
    clean_qty = 0
    if isinstance(qty, bool):
        errors.append("qty: 不能是布尔值")
    else:
        try:
            clean_qty = int(qty)
            if not (1 <= clean_qty <= 99):
                errors.append("qty: 必须在 1 到 99 之间")
        except (TypeError, ValueError):
            errors.append("qty: 必须是整数")

    price = raw.get("price")
    clean_price = 0.0
    if isinstance(price, bool):
        errors.append("price: 不能是布尔值")
    else:
        try:
            clean_price = round(float(price), 2)
            if clean_price <= 0:
                errors.append("price: 必须大于 0")
        except (TypeError, ValueError):
            errors.append("price: 必须是数字")

    if errors:
        raise ValueError("; ".join(errors))

    return {"item": clean_item, "qty": clean_qty, "price": clean_price}`,
    },
    interviews: [
      {
        question: '为什么 Agent 的 Tool Calling 一定要配 Pydantic 校验，而不是只靠 Prompt 让模型按 JSON 输出？',
        keyPoints: [
          'Prompt 是概率约束不是确定性约束，模型依然可能漏字段、吐错类型（如把 int 写成 "3件"）或编造多余字段',
          'Pydantic 能自动导出 JSON Schema 喂给模型，又能在回调时用确定性代码兜底拦截脏数据',
          '最关键的是 `ValidationError.errors()` 可以结构化回传给模型，触发 1 轮“参数自纠错”闭环，而不是直接 500 崩溃',
        ],
        badAnswerTrap: '只答“Pydantic 写起来方便”——面试官更看重“概率输出转确定性契约 + 错误回传自纠错”的工程闭环。',
      },
      {
        question: 'Pydantic v2 默认会做类型隐式转换（比如 `"3"` 转成 `3`），生产环境里什么时候要开 `strict=True` 或 `extra="forbid"`？',
        keyPoints: [
          '金额、状态码、布尔开关等敏感字段若被宽松转换（如 `"false"` 或 `1` 转 bool）容易埋下静默 Bug，需开启严格模式或写 `field_validator`',
          'Tool 参数与对外写接口建议设 `model_config = ConfigDict(extra="forbid")`，防止模型或调用方拼错字段名被静默忽略',
        ],
        badAnswerTrap: '答“默认就行不需要管”——一旦字段拼错（如 `userId` 写成 `userid`）被默认 ignore，线上会查半天查不出原因。',
      },
    ],
    realWorldLab: {
      title: '用真实 Pydantic v2 批量校验脏 JSON 并导出 Schema',
      setupCmd: 'uv venv .venv && source .venv/bin/activate && uv pip install pydantic',
      taskSteps: [
        '在本地新建 `order_schema.py`，定义 `OrderArgs(BaseModel)` 并设 `ConfigDict(extra="forbid")` 与 `Field(ge=1, le=99)`',
        '准备 10 条包含正常数据与各类脏数据的 JSON 列表，循环调用 `OrderArgs.model_validate_json()` 并统计通过率与每条 `err["loc"]` 错误原因',
        '打印 `OrderArgs.model_json_schema()`，核对它能否直接放进 OpenAI / Gemini 的 tools parameters 字段',
      ],
      checklist: [
        '10 条脏/正常数据全部得到预期拦截或放行，没有任何未捕获异常',
        '拼错字段名（extra 字段）被明确拦截并报出字段名',
        '成功打印出合法的 JSON Schema（含 properties、required、minimum/maximum）',
      ],
      verifyCmd: 'python3 order_schema.py',
    },
  },
  {
    chapterId: 'ch07-asyncio-httpx',
    scratch: {
      title: '从 0 写一个带并发限流与超时重试的异步调度器',
      spec: '实现异步函数 `run_batch(items, worker, max_concurrency, timeout_s, retries)`：并发执行 `await worker(item)`，严格限制最大并发数不超过 `max_concurrency`；单个任务超时或抛异常时最多重试 `retries` 次，最终按输入顺序返回结果列表（彻底失败的项返回 `None` 而不拖垮整批）。',
      requirements: [
        '必须使用 asyncio.Semaphore(max_concurrency) 限制同时运行中的协程数',
        '单次尝试使用 asyncio.wait_for(..., timeout=timeout_s) 控制超时',
        '失败或超时后最多再重试 retries 次（总共最多执行 1 + retries 次）',
        '返回值顺序必须与输入 items 顺序严格一致；最终仍失败的项返回 None',
      ],
      signatureHint: 'async def run_batch(items, worker, max_concurrency=2, timeout_s=0.1, retries=1) -> list:',
      testCode: `import asyncio

active = 0
peak = 0
attempts = {}

async def fake_worker(x):
    global active, peak
    active += 1
    peak = max(peak, active)
    attempts[x] = attempts.get(x, 0) + 1
    try:
        if x == "slow_once" and attempts[x] == 1:
            await asyncio.sleep(0.15)
        elif x == "always_fail":
            await asyncio.sleep(0.01)
            raise RuntimeError("boom")
        else:
            await asyncio.sleep(0.02)
        return f"ok:{x}"
    finally:
        active -= 1

res = await run_batch(
    ["a", "slow_once", "b", "always_fail", "c"],
    fake_worker,
    max_concurrency=2,
    timeout_s=0.06,
    retries=1,
)
assert res == ["ok:a", "ok:slow_once", "ok:b", None, "ok:c"], f"返回结果不对: {res}"
assert peak <= 2, f"并发峰值超限: {peak}"
assert attempts["slow_once"] == 2, f"slow_once 应重试 1 次: {attempts}"
assert attempts["always_fail"] == 2, f"always_fail 应最多尝试 2 次: {attempts}"
print("ALL_PASSED")`,
      referenceSolution: `import asyncio


async def run_batch(items, worker, max_concurrency=2, timeout_s=0.1, retries=1) -> list:
    sem = asyncio.Semaphore(max_concurrency)

    async def run_one(item):
        for attempt in range(retries + 1):
            try:
                async with sem:
                    return await asyncio.wait_for(worker(item), timeout=timeout_s)
            except Exception:
                if attempt == retries:
                    return None
        return None

    return await asyncio.gather(*(run_one(item) for item in items))`,
    },
    interviews: [
      {
        question: '为什么在 `async def` 协程里调用同步 `requests.get()` 或 `time.sleep()` 是严重事故？',
        keyPoints: [
          'asyncio 是单线程事件循环，遇到 `await` 才会让出控制权给其他协程',
          '同步阻塞调用（`requests`/`time.sleep`/重 CPU 计算）会卡死整个事件循环，导致并发数退化为 1、健康检查超时',
          'IO 请求必须换 `httpx.AsyncClient` / `aiohttp`，实在绕不开的同步库要用 `asyncio.to_thread()` 丢到线程池',
        ],
        badAnswerTrap: '答“只是慢一点而已”——在 FastAPI 线上服务里，一个同步 `requests.get` 会把所有并发用户的请求全部卡住。',
      },
      {
        question: '直接 `asyncio.gather` 并发 500 个请求会出什么问题？线上应该怎么控流？',
        keyPoints: [
          '瞬间打满本地连接池/文件描述符，或直接触发下游 API 的 429 限流甚至把自家数据库打挂',
          '必须配 `asyncio.Semaphore(N)` 限制并发上限，配合 `httpx.AsyncClient` 复用连接池、设置 connect/read 超时与指数退避重试',
        ],
        badAnswerTrap: '只答“用 gather 就行，越快越好”——没有限流和超时兜底的并发在生产环境就是自我 DDoS。',
      },
    ],
    realWorldLab: {
      title: '用真实 httpx.AsyncClient 实测串行 vs 限流并发耗时对比',
      setupCmd: 'uv pip install httpx',
      taskSteps: [
        '写一个脚本向 12 个测试接口（可用 `https://httpbin.org/delay/1` 或本地 mock 服务）发请求',
        '先用同步循环跑一遍记录总耗时，再用 `httpx.AsyncClient` + `asyncio.Semaphore(4)` 跑一遍记录总耗时',
        '把超时设为 0.5s 验证捕获 `httpx.TimeoutException` 并触发带退避的重试日志',
      ],
      checklist: [
        '控制台打印出清晰的串行 vs 并发耗时对比（并发提速约 3–4 倍）',
        '确认复用了同一个 `httpx.AsyncClient` 实例而不是每次请求新建客户端',
        '超时异常被优雅捕获并重试，进程正常退出不崩溃',
      ],
      verifyCmd: 'python3 bench_async.py',
    },
  },
  {
    chapterId: 'ch08-fastapi-sse',
    scratch: {
      title: '从 0 写一个 SSE 事件流打包器与鉴权校验器',
      spec: '实现两个函数：`verify_bearer(auth_header, valid_tokens)` 校验 Bearer Token（缺失或无效抛 `PermissionError`）；`build_sse_stream(chunks)` 把文本片段列表打包为标准 SSE 帧列表（每条为 `data: {"delta": "..."}\\n\\n` 的 JSON，末尾追加 `data: [DONE]\\n\\n`，跳过空字符串片段）。',
      requirements: [
        'verify_bearer: auth_header 必须以 "Bearer " 开头且 token 在 valid_tokens 中，通过则返回 token，否则抛 PermissionError',
        'build_sse_stream: 过滤掉 "" 空片段，非空片段用 json.dumps({"delta": chunk}, ensure_ascii=False) 封装成 `data: ...\\n\\n`',
        'build_sse_stream: 无论 chunks 是否为空，最后都必须以 `data: [DONE]\\n\\n` 结尾',
      ],
      signatureHint: 'def verify_bearer(auth_header: str | None, valid_tokens: set[str]) -> str:\ndef build_sse_stream(chunks: list[str]) -> list[str]:',
      testCode: `import json

assert verify_bearer("Bearer tok-123", {"tok-123"}) == "tok-123"
for bad in (None, "", "Basic tok-123", "Bearer wrong"):
    try:
        verify_bearer(bad, {"tok-123"})
        assert False, f"无效头应拒绝: {bad}"
    except PermissionError:
        pass

frames = build_sse_stream(["你好", "", "世界"])
assert len(frames) == 3, f"应有 3 帧: {frames}"
assert frames[0].startswith("data: ") and frames[0].endswith("\\n\\n")
assert json.loads(frames[0][6:].strip()) == {"delta": "你好"}
assert json.loads(frames[1][6:].strip()) == {"delta": "世界"}
assert frames[-1] == "data: [DONE]\\n\\n"
assert build_sse_stream([]) == ["data: [DONE]\\n\\n"]
print("ALL_PASSED")`,
      referenceSolution: `import json


def verify_bearer(auth_header: str | None, valid_tokens: set[str]) -> str:
    if not auth_header or not auth_header.startswith("Bearer "):
        raise PermissionError("missing or invalid bearer prefix")
    token = auth_header[len("Bearer "):].strip()
    if token not in valid_tokens:
        raise PermissionError("invalid token")
    return token


def build_sse_stream(chunks: list[str]) -> list[str]:
    frames: list[str] = []
    for chunk in chunks:
        if not chunk:
            continue
        payload = json.dumps({"delta": chunk}, ensure_ascii=False)
        frames.append(f"data: {payload}\\n\\n")
    frames.append("data: [DONE]\\n\\n")
    return frames`,
    },
    interviews: [
      {
        question: '大模型对话流式输出为什么普遍用 SSE（Server-Sent Events）而不是 WebSocket？',
        keyPoints: [
          'AI 问答本质是“客户端发一次请求、服务端单向持续推送 token”，SSE 基于普通 HTTP 协议，天然契合',
          'SSE 兼容现有 Nginx/CDN/鉴权头/负载均衡，自带断线重连，运维和调试成本远低于有状态的 WebSocket',
          '只有实时语音双向流或多人协同编辑这类高频全双工场景才需要 WebSocket/WebRTC',
        ],
        badAnswerTrap: '答“因为 WebSocket 太老了”——真正原因是单向推送场景下 SSE 无状态、HTTP 生态兼容性更好。',
      },
      {
        question: '本地调试 SSE 逐字输出正常，但一上 Nginx 生产环境就变成等 10 秒一次性吐出来，怎么排查？',
        keyPoints: [
          'Nginx 默认开启 `proxy_buffering on`，会把上游小块响应攒满缓冲区才发给浏览器',
          '解决方法：后端响应头加 `X-Accel-Buffering: no` 和 `Cache-Control: no-cache`，或在 Nginx 对应 location 配 `proxy_buffering off;`',
        ],
        badAnswerTrap: '只怀疑前端代码写错了——90% 线上 SSE 变整块返回都是反向代理缓冲导致的。',
      },
    ],
    realWorldLab: {
      title: '本机起 FastAPI + uvicorn 服务并用 curl -N 实测逐字 SSE 流',
      setupCmd: 'uv pip install fastapi uvicorn',
      taskSteps: [
        '创建 `sse_server.py`，写一个带 `Depends` Bearer 鉴权的 `POST /chat/stream` 接口，用 `StreamingResponse(..., media_type="text/event-stream")` 逐字推送',
        '用 `uvicorn sse_server:app --reload --port 8099` 启动服务',
        '另开终端用 `curl -N` 分别测试不带 Token（应返回 401）和带合法 Token（应逐行实时吐出 `data: ...` 直到 `[DONE]`）',
      ],
      checklist: [
        '无 Token 请求返回 401，合法 Token 请求看到肉眼可见的逐行流式输出',
        '响应头包含 `content-type: text/event-stream` 与 `x-accel-buffering: no`',
        '打开 `http://127.0.0.1:8099/docs` 能看到自动生成的 Swagger 接口文档',
      ],
      verifyCmd: 'curl -N -H "Authorization: Bearer demo-key" -X POST http://127.0.0.1:8099/chat/stream',
    },
  },
  {
    chapterId: 'ch09-rag-advanced',
    scratch: {
      title: '从 0 写重叠切片与 RRF 混合检索融合函数',
      spec: '实现 `chunk_text(text, size, overlap)`（按字符滑窗切分，保证相邻块重叠 `overlap` 字符，且 `0 <= overlap < size`）和 `rrf_fuse(rank_lists, k=60)`（对多路排序文档 ID 列表计算 Reciprocal Rank Fusion 分数 `sum(1 / (k + rank))`，rank 从 1 开始，按总分降序返回文档 ID 列表）。',
      requirements: [
        'chunk_text: 若 overlap < 0 或 overlap >= size 抛 ValueError；空文本返回 []；最后一块不遗漏尾部字符',
        'rrf_fuse: 每个排序列表中第 i 个文档（0-based）的贡献为 1 / (k + i + 1)，多路累加',
        'rrf_fuse: 返回按总分降序排列的去重 doc_id 列表（同分按 doc_id 升序稳定排序）',
      ],
      signatureHint: 'def chunk_text(text: str, size: int, overlap: int) -> list[str]:\ndef rrf_fuse(rank_lists: list[list[str]], k: int = 60) -> list[str]:',
      testCode: `assert chunk_text("", 5, 1) == []
chunks = chunk_text("abcdefghij", 4, 1)
assert chunks == ["abcd", "defg", "ghij"], f"切片结果不对: {chunks}"

try:
    chunk_text("hello", 4, 4)
    assert False, "overlap >= size 必须抛 ValueError"
except ValueError:
    pass

fused = rrf_fuse([["d1", "d2", "d3"], ["d3", "d2", "d4"]], k=60)
assert fused[0] == "d2" or fused[0] == "d3"
assert set(fused[:2]) == {"d2", "d3"}, f"d2 和 d3 双路命中应排前二: {fused}"
assert fused[-1] in {"d1", "d4"} and len(fused) == 4
print("ALL_PASSED")`,
      referenceSolution: `def chunk_text(text: str, size: int, overlap: int) -> list[str]:
    if size <= 0 or overlap < 0 or overlap >= size:
        raise ValueError("invalid size or overlap")
    if not text:
        return []
    step = size - overlap
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = start + size
        chunks.append(text[start:end])
        if end >= len(text):
            break
        start += step
    return chunks


def rrf_fuse(rank_lists: list[list[str]], k: int = 60) -> list[str]:
    scores: dict[str, float] = {}
    for docs in rank_lists:
        for idx, doc_id in enumerate(docs):
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + idx + 1)
    return [doc_id for doc_id, _ in sorted(scores.items(), key=lambda x: (-x[1], x[0]))]`,
    },
    interviews: [
      {
        question: '为什么混合检索（向量 + BM25）要用 RRF 融合，而不是直接把向量余弦相似度和 BM25 分数相加？',
        keyPoints: [
          '两路分数的量纲和分布完全不同：余弦相似度在 [0, 1]，BM25 分数无上限（可能 15.8），直接相加会被 BM25 碾压',
          'RRF 只看各路内部的排名 `1 / (k + rank)`，天然量纲无关、无需调归一化权重，且对双路共同命中的文档有显著加权',
        ],
        badAnswerTrap: '答“直接加权 0.5 + 0.5 就行”——不同 Query 下 BM25 分数方差极大，静态线性加权极易翻车。',
      },
      {
        question: '为什么做完向量召回之后还要加一层 Rerank（精排）？直接多取向量 Top-K 喂给大模型不行吗？',
        keyPoints: [
          'Embedding 属于双塔（Bi-Encoder）编码，Query 和文档各自独立编码，丢失了细粒度词间交互，排序精度有限',
          'Reranker 属于交叉编码器（Cross-Encoder），把 Query 和候选文档拼在一起算注意力相关性，精排准确度远高于纯向量',
          '粗排 Top-20 → Rerank 精排 Top-5 既省大模型 Token，又大幅降低上下文噪音导致的幻觉',
        ],
        badAnswerTrap: '答“模型上下文很大，全塞进去就行”——上下文越长，“Lost in the Middle” 现象越严重，延迟和费用也暴涨。',
      },
    ],
    realWorldLab: {
      title: '本机对比纯向量 vs BM25+向量 RRF 在专有名词查询上的召回率',
      setupCmd: 'uv pip install rank-bm25',
      taskSteps: [
        '准备 20 条包含型号/报错码/人名等精确关键词的中文技术文档片段',
        '设计 10 条测试 Query（5 条语义问法 + 5 条精确报错码问法），分别统计纯 BM25、纯语义、RRF 混合检索的 Top-3 命中率（Recall@3）',
        '把 3 组 Recall@3 对比结果打印成表格，沉淀为面试可讲的量化数据',
      ],
      checklist: [
        '精确报错码 Query 在混合检索下命中率明显高于纯语义检索',
        '输出了清晰的 3 组 Recall@3 量化对比表',
        '切片逻辑保留了上下文重叠，没有把关键句子从中间硬截断',
      ],
      verifyCmd: 'python3 eval_rag_recall.py',
    },
  },
  {
    chapterId: 'ch10-agent-eval',
    scratch: {
      title: '从 0 写一个带步数兜底与 Trace 统计的最小 Agent 调度器',
      spec: '实现 `run_agent(prompt, decide, tools, max_steps=5)`：循环调用 `decide(history)` 获取下一步动作（`{"type": "final", "answer": ...}` 或 `{"type": "tool", "name": ..., "args": {...}}`）；若调用未知工具或工具抛异常，不崩溃而是把错误信息作为 observation 追加进 history 让下一轮自纠错；超过 `max_steps` 强制返回兜底结果并标明 `status="max_steps"`。',
      requirements: [
        '返回 dict 必须包含 status ("ok" | "max_steps")、answer (str)、steps (int)、trace (list[dict])',
        '每次调用工具都要在 trace 中记录 {"step": i, "tool": name, "ok": bool}',
        '工具不存在或执行抛异常时，不向上抛出，而是把 error 写入 history 供下一轮修正',
        '到达 max_steps 仍未返回 final 时必须强制停止，status 为 "max_steps"',
      ],
      signatureHint: 'def run_agent(prompt: str, decide, tools: dict, max_steps: int = 5) -> dict:',
      testCode: `calls = 0
def decide_self_heal(history):
    global calls
    calls += 1
    if calls == 1:
        return {"type": "tool", "name": "div", "args": {"a": 10, "b": 0}}
    if calls == 2:
        return {"type": "tool", "name": "div", "args": {"a": 10, "b": 2}}
    return {"type": "final", "answer": "5.0"}

tools = {"div": lambda a, b: a / b}
res = run_agent("10除以2", decide_self_heal, tools, max_steps=4)
assert res["status"] == "ok" and res["answer"] == "5.0" and res["steps"] == 3
assert len(res["trace"]) == 2 and res["trace"][0]["ok"] is False and res["trace"][1]["ok"] is True

loop_res = run_agent("死循环", lambda h: {"type": "tool", "name": "missing", "args": {}}, tools, max_steps=3)
assert loop_res["status"] == "max_steps" and loop_res["steps"] == 3
assert len(loop_res["trace"]) == 3 and all(t["ok"] is False for t in loop_res["trace"])
print("ALL_PASSED")`,
      referenceSolution: `def run_agent(prompt: str, decide, tools: dict, max_steps: int = 5) -> dict:
    history: list[dict] = [{"role": "user", "content": prompt}]
    trace: list[dict] = []

    for step in range(1, max_steps + 1):
        action = decide(history)
        if action.get("type") == "final":
            return {
                "status": "ok",
                "answer": str(action.get("answer", "")),
                "steps": step,
                "trace": trace,
            }

        name = str(action.get("name", ""))
        args = action.get("args") or {}
        fn = tools.get(name)
        if fn is None:
            err = f"unknown tool: {name}"
            trace.append({"step": step, "tool": name, "ok": False})
            history.append({"role": "tool", "name": name, "error": err})
            continue

        try:
            obs = fn(**args)
            trace.append({"step": step, "tool": name, "ok": True})
            history.append({"role": "tool", "name": name, "result": obs})
        except Exception as exc:
            trace.append({"step": step, "tool": name, "ok": False})
            history.append({"role": "tool", "name": name, "error": str(exc)})

    return {
        "status": "max_steps",
        "answer": "达到最大步数限制，已安全终止。",
        "steps": max_steps,
        "trace": trace,
    }`,
    },
    interviews: [
      {
        question: '线上 Agent 最常见的 3 类生产事故是什么？你在架构上怎么兜底？',
        keyPoints: [
          '① 死循环烧干 Token：设置 `max_steps`、单请求 Token/费用上限与重复工具调用检测',
          '② 工具入参幻觉/脏数据：Pydantic 强校验 + 错误回传自纠错（限重试次数）',
          '③ 慢工具拖垮或越权操作：异步超时 + 限流 + 高危工具（删库/发消息）走人工审批确认（HITL）',
        ],
        badAnswerTrap: '只讲“换个更强的模型”——工程稳定性必须靠代码层的确定性护栏，而不是赌模型不犯错。',
      },
      {
        question: '改了一版 Prompt 后怎么证明 Agent 变好了，而不是“修了 A 坏了 B”？',
        keyPoints: [
          '建立 30–50 条覆盖正常、边界、工具报错和注入攻击的 Golden Dataset，每次改动自动跑全量回归',
          '确定性指标（工具调用准确率、JSON 合规率、步数、P95 延迟）用脚本硬断言，开放回答质量用 LLM-as-a-Judge 打分并保留 Trace 对比基线',
        ],
        badAnswerTrap: '答“手动聊两句觉得挺好就上线了”——没有自动化回归评测的 Agent 迭代就是盲飞。',
      },
    ],
    realWorldLab: {
      title: '本机跑通真实大模型 API 的最小 Agent + 30 条 Golden Set 评测脚本',
      setupCmd: 'uv pip install openai pydantic pytest',
      taskSteps: [
        '在 `.env` 配置一个可用的大模型 API Key（绝不提交进 Git），接入你的最小 Agent Loop 和 2 个本地工具',
        '把每次调用的 step、tool、耗时（ms）、prompt/completion tokens 写成 JSONL Trace 日志',
        '准备至少 10–30 条 Golden Case，写 `eval_agent.py` 跑完并输出总体通过率、平均步数和 P95 耗时',
      ],
      checklist: [
        'JSONL Trace 日志清晰记录了每一步的工具入参、出参与耗时',
        '故意触发一次参数错误时，日志证明模型成功完成了自纠错而非直接崩溃',
        'Golden Set 评测脚本可重复运行并输出量化汇总报告',
      ],
      verifyCmd: 'python3 eval_agent.py --dataset golden_set.jsonl',
    },
  },
];
