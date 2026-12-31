/** 第 6~10 章的交互数据：悬念 Hook + 逐帧图解 + 浏览器内可判题的练习。
 *  starterCode / testCode 全部只用标准库（Pyodide 里没有 pydantic / fastapi），
 *  所以用等价的最小实现来还原同一套知识点，点一下就能跑通判题。
 *  注意：判题引擎把代码编译成协程执行（允许顶层 await），所以异步示例一律写 `await xxx()`，
 *  不要写 asyncio.run()（在已运行的事件循环里调用会直接 RuntimeError）。
 */
import type { ChapterInteractive } from './interactiveTypes';

export const INTERACTIVE_PART2: ChapterInteractive[] = [
  /* ------------------------------ 第 6 章 ------------------------------ */
  {
    chapterId: 'ch06-pydantic',
    hook: {
      question: '字段声明成 qty: int = Field(ge=1)，外部传来 {"qty": "3"}（字符串），会怎样？',
      codeSnippet: `class Item(BaseModel):
    qty: int = Field(ge=1)

print(Item(qty="3").qty)`,
      options: [
        '报错：int 字段收到 str 就是不合法',
        '通过校验，qty 被自动转换成整数 3',
        '通过校验，但 qty 仍然是字符串 "3"',
        '转换成 0，因为没有默认值',
      ],
      correctIndex: 1,
      reveal:
        'Pydantic v2 默认是 lax（宽松）模式：能无损转换的输入会先转类型再校验，所以 "3" → 3 直接过；想禁止就上 StrictInt / Field(strict=True)。真正被拦下来的是 "0"、""、"abc" 这种转完仍不满足 Field(ge=1) 的值。要记住的是：模型层拦住脏数据之后，要把 e.errors() 里「哪个字段、错在哪」翻译成人话回传给 LLM，它才能自己把参数改对——这就是工具参数自纠错。',
    },
    stepper: {
      title: '模型的参数先过校验，报错回传后它自己改对',
      subtitle: '校验失败不是终点，而是喂给模型的「纠错材料」',
      code: `raw = '{"query": "讲下 GIL", "style": "verbose"}'   # 模型第 1 次给的参数

try:                                                  # ① 入口先校验
    args = ChatArgs.model_validate_json(raw)
    print("参数合法，去调工具:", args)
except ValidationError as e:                           # ② 拦住脏数据
    msg = fmt(e.errors())                              # style 不在 Literal 里
    raw = ask_model_again(msg)                         # ③ 错误翻译成人话回传
    args = ChatArgs.model_validate_json(raw)            # ④ 第 2 次通过
    print("自纠错成功:", args)`,
      frames: [
        {
          title: '第 1 步：模型给的原始参数，先别急着用',
          caption: 'LLM 产出的结构化数据一律当成「不可信输入」，在进业务逻辑之前先过一遍模型校验。',
          activeLines: [1, 3],
          state: [
            { label: 'raw', value: 'style = "verbose"', accent: 'warn' },
            { label: '模型意图', value: '查 GIL，想要详细风格' },
          ],
        },
        {
          title: '第 2 步：model_validate_json 把它拦在门外',
          caption: 'Literal["brief", "detail"] 会直接指出 "verbose" 不是合法取值，错误里带字段路径 loc。',
          activeLines: [4, 5, 6, 7],
          state: [
            { label: 'ValidationError', value: '1 个字段失败', accent: 'err' },
            { label: 'loc', value: "('style',)" },
            { label: 'msg', value: "Input should be 'brief' or 'detail'", accent: 'err' },
            { label: '工具是否被调用', value: '没有，脏参数没进函数' },
          ],
        },
        {
          title: '第 3 步：把错误清单翻译成模型能改的话',
          caption: '别写 "invalid"，要写清哪个字段、取值范围是什么；这条消息作为一条新消息追加进对话。',
          activeLines: [8, 9],
          state: [
            { label: '回传给模型', value: 'style 只能是 brief 或 detail', accent: 'brand' },
            { label: '重试次数', value: '1 / 2', accent: 'warn' },
          ],
        },
        {
          title: '第 4 步：第 2 次参数通过校验，工具才真正执行',
          caption: '重试必须有次数上限，否则模型可能反复给同样的错参数，陷入烧 token 的死循环。',
          activeLines: [10, 11],
          state: [
            { label: 'raw（第 2 次）', value: 'style = "detail"', accent: 'ok' },
            { label: 'args', value: 'ChatArgs(query="讲下 GIL", style="detail")', accent: 'ok' },
            { label: '重试次数', value: '1 / 2，未超上限' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch06-ex1',
        starterCode: `class ValidationError(Exception):
    """模拟 pydantic.ValidationError：errors() 返回 [(字段路径, 说明), ...]。"""

    def __init__(self, errors):
        super().__init__(f"{len(errors)} 个字段校验失败")
        self._errors = list(errors)

    def errors(self):
        return self._errors


def validate_order(raw: dict) -> dict:
    """校验订单，返回 {"order_id": str, "items": [...], "coupon": str|None, "total": float}。

    规则：order_id 非空；items 非空；每个 item 的 sku 非空、qty 在 1~99、price > 0；
    coupon 缺省补 None。任何一条不满足就 raise ValidationError，
    并且要把所有错误一次收齐（别遇到第一个错就返回）；字段路径里要能看出是哪一层，
    比如 "items[0].qty"。total = round(sum(qty * price), 2)。
    """
    # TODO: 写校验逻辑，先收集 errors 列表，最后统一 raise
    raise NotImplementedError


good = validate_order({
    "order_id": "A1001",
    "items": [{"sku": "TEA-01", "qty": 2, "price": 19.9}, {"sku": "BREAD", "qty": 1, "price": 8.5}],
})
print("total =", good["total"], "| coupon =", good["coupon"])`,
        testCode: `good = validate_order({
    "order_id": "A1001",
    "items": [{"sku": "TEA-01", "qty": 2, "price": 19.9}, {"sku": "BREAD", "qty": 1, "price": 8.5}],
})
assert abs(good["total"] - 48.3) < 1e-6, f"total 应为 48.3，实际 {good['total']!r}"
assert good["coupon"] is None, f"coupon 缺省应补 None，实际 {good['coupon']!r}"
assert len(good["items"]) == 2, "items 应原样保留 2 条"

try:
    validate_order({"order_id": "A1002", "items": [{"sku": "TEA-01", "qty": 0, "price": 19.9}]})
    raise AssertionError("qty=0 应该抛 ValidationError")
except ValidationError as e:
    locs = [str(loc) for loc, _ in e.errors()]
    assert any("qty" in loc for loc in locs), f"错误路径里要能看到 qty，实际 {locs}"
    assert any("items[0]" in loc for loc in locs), f"嵌套路径应精确到 items[0].qty，实际 {locs}"

try:
    validate_order({"order_id": "", "items": []})
    raise AssertionError("空订单号 + 空 items 应该抛 ValidationError")
except ValidationError as e:
    assert len(e.errors()) >= 2, f"所有错误要一次收齐（至少 2 条），实际 {len(e.errors())} 条"

try:
    validate_order({"order_id": "A1003", "items": [{"sku": "", "qty": 500, "price": -1}]})
    raise AssertionError("sku 空、qty 越界、price 为负都应该被抓到")
except ValidationError as e:
    assert len(e.errors()) == 3, f"三个字段都错就要报 3 条，实际 {len(e.errors())} 条"

print("✅ 判题通过：字段约束 + 嵌套路径 + 多错并报全对")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch06-ex2',
        starterCode: `import json

ALLOWED_STYLE = ("brief", "detail")


class ArgsError(ValueError):
    """校验失败：消息里要写清哪个字段、错在哪。"""


def check_args(raw: str) -> dict:
    """把一条 JSON 字符串校验成 {"query": str, "style": "brief"|"detail"}。

    query 必须是非空字符串；style 只能是 ALLOWED_STYLE 里的一个，缺省补 "brief"。
    不合法就 raise ArgsError，消息里要出现出错的字段名。
    """
    # TODO: json.loads → 逐字段检查 → 有问题 raise ArgsError
    raise NotImplementedError


def parse_tool_args(raw_list: list, attempts: int = 2):
    """前 attempts 条里逐条试 check_args：
    第一条成功就返回 (args, 用掉第几次)；全部失败返回 (None, 每次的错误消息列表)。
    """
    # TODO: for + enumerate 控制次数，成功立刻 return
    raise NotImplementedError


raws = ['{"query": "讲下 GIL", "style": "verbose"}', '{"query": "讲下 GIL", "style": "detail"}']
print("成功参数:", parse_tool_args(raws)[0])
print("用掉次数:", parse_tool_args(raws)[1])
print("全失败时:", parse_tool_args(['{"query": "", "style": "verbose"}']))`,
        testCode: `raws = ['{"query": "讲下 GIL", "style": "verbose"}', '{"query": "讲下 GIL", "style": "detail"}']
args, used = parse_tool_args(raws)
assert args == {"query": "讲下 GIL", "style": "detail"}, f"参数不对：{args!r}"
assert used == 2, f"第 2 条才成功，应该用掉 2 次，实际 {used!r}"

args, used = parse_tool_args(['{"query": "x", "style": "brief"}'])
assert args == {"query": "x", "style": "brief"} and used == 1, f"第 1 条就对只需 1 次：{(args, used)!r}"

args, used = parse_tool_args(['{"query": "q"}'])
assert args == {"query": "q", "style": "brief"}, f"style 缺省应补 brief：{args!r}"

args, errs = parse_tool_args(['{"query": "", "style": "verbose"}'])
assert args is None, f"全失败应返回 None，实际 {args!r}"
assert isinstance(errs, list) and len(errs) == 1, f"失败时要返回错误消息列表，实际 {errs!r}"
assert "style" in errs[0] or "query" in errs[0], f"错误消息要点明字段名：{errs[0]!r}"

args, errs = parse_tool_args(['{"query": "q", "style": "verbose"}', '{"query": "q", "style": "nope"}'], attempts=2)
assert args is None and len(errs) == 2, f"两条都错应收集 2 条消息，实际 {errs!r}"
assert "style" in errs[0], f"错误消息要点明 style 字段：{errs[0]!r}"

args, used = parse_tool_args(['{"query": "q", "style": "nope"}', '{"query": "q", "style": "detail"}'], attempts=1)
assert args is None, f"attempts=1 时只试第一条，应该失败，实际 {args!r}"

print("✅ 判题通过：JSON 参数校验 + 次数上限 + 错误消息列表全对")`,
        runnableInBrowser: true,
      },
    ],
  },

  /* ------------------------------ 第 7 章 ------------------------------ */
  {
    chapterId: 'ch07-asyncio-httpx',
    hook: {
      question: '把 requests.get 换成 async_get，然后在 for 循环里一个个 await，并发数是多少？',
      codeSnippet: `for url in urls:            # 3 个 url，每个耗时 1s
    html = await async_get(url)
    print(len(html))`,
      options: [
        '3：用了 async/await 就是并发',
        '1：await 会等这一个回来才发下一个，一个都不会重叠',
        '0：await 在循环里不合法',
        '不确定，看事件循环心情',
      ],
      correctIndex: 1,
      reveal:
        'await 的语义是「这个协程等结果时把控制权交回事件循环」，而循环里没有任何别的协程在跑，所以它一个接一个串行，总耗时 3 秒。并发来自把多个协程同时挂到事件循环上——asyncio.gather / TaskGroup。再往上加 Semaphore(2) 就把「同时最多 2 个在飞」写成了明确约束。另外别忘了：async 函数里一旦混进 requests.get 或 time.sleep，整个事件循环会被独占，并发直接退化成 1。',
    },
    stepper: {
      title: '同步串行 3.0s vs gather + Semaphore(2) 的 2.0s',
      subtitle: '并发不看代码里有几个 await，只看同一时刻有几个协程挂在循环上',
      code: `URLS = ["a", "b", "c"]            # 3 个接口，每个耗时 1s

for u in URLS:                    # 同步版：t=0 → 3.0s
    sync_get(u)

sem = asyncio.Semaphore(2)        # 异步版：同时最多 2 个在飞

async def guarded(u):
    async with sem:               # 拿不到名额就在这里排队
        return await async_get(u)

res = await asyncio.gather(*(guarded(u) for u in URLS))`,
      frames: [
        {
          title: '同步串行 t=0 → 1.0s：只有一个请求在路上',
          caption: 'for 循环里每个调用都要等前一个返回，时间轴上三段完全不重叠。',
          activeLines: [3, 4],
          state: [
            { label: '在飞请求', value: 'a（1/3）', accent: 'brand' },
            { label: '当前时间', value: 't = 1.0s' },
            { label: '已完成', value: '1 / 3' },
          ],
        },
        {
          title: '同步串行结束：总耗时 3.0s',
          caption: '换成 async_get + 顺序 await 也一样，因为 await 处没有任何其他协程在跑。',
          activeLines: [4],
          state: [
            { label: '总耗时', value: '3.0s = 3 × 1s', accent: 'err' },
            { label: '并发峰值', value: '1' },
            { label: '结论', value: 'async 不等于并发', accent: 'warn' },
          ],
        },
        {
          title: 'gather 同时起 3 个协程，Semaphore(2) 只放 2 个进去',
          caption: 'gather 把三个协程一起挂到事件循环上；sem 挡住第 3 个，它在 async with 处排队等人释放名额。',
          activeLines: [6, 8, 9, 10, 12],
          state: [
            { label: '在飞', value: 'a、b（2/2 满额）', accent: 'brand' },
            { label: '排队', value: 'c', accent: 'warn' },
            { label: '当前时间', value: 't = 1.0s' },
            { label: '已完成', value: '2 / 3', accent: 'ok' },
          ],
        },
        {
          title: '名额释放，c 立刻启动：总耗时 2.0s',
          caption: 'Semaphore 是限流的正确工具：并行度写成一个可见的数字，而不是靠猜；结果顺序仍与传入顺序一致。',
          activeLines: [12],
          state: [
            { label: '总耗时', value: '2.0s', accent: 'ok' },
            { label: '并发峰值', value: '2（被 sem 钉住）', accent: 'ok' },
            { label: '提速', value: '3.0s → 2.0s，1.5 倍' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch07-ex1',
        starterCode: `import asyncio

LIMIT = 3


async def fetch(i: int) -> str:
    """偶数成功返回 "ok-i"，奇数抛 RuntimeError（接口挂了）。"""
    await asyncio.sleep(0.01)
    if i % 2 == 1:
        raise RuntimeError(f"接口 {i} 挂了")
    return f"ok-{i}"


async def run_batch():
    """并发抓 1~8 号：用 asyncio.Semaphore(LIMIT) 限并发，
    用 asyncio.gather(..., return_exceptions=True) 收结果，
    最后返回 (成功结果列表（按序号顺序）, 失败条数)。
    """
    # TODO: sem = asyncio.Semaphore(LIMIT)，每个任务套一层 async with sem
    # TODO: gather(..., return_exceptions=True)，再用 isinstance(x, Exception) 区分成功失败
    raise NotImplementedError


ok, bad = await run_batch()   # 判题脚本会用顶层 await 再跑一次
print("成功:", ok)
print("成功数:", len(ok), "失败数:", bad)`,
        testCode: `import asyncio

inflight = {"now": 0, "max": 0}
_real_fetch = fetch


async def fetch(i):           # 覆写全局 fetch，用来统计并发峰值
    inflight["now"] += 1
    inflight["max"] = max(inflight["max"], inflight["now"])
    try:
        return await _real_fetch(i)
    finally:
        inflight["now"] -= 1


ok, bad = await run_batch()
assert ok == ["ok-2", "ok-4", "ok-6", "ok-8"], f"成功结果应按序号顺序收集，实际 {ok!r}"
assert bad == 4, f"1/3/5/7 共 4 个失败，实际 {bad!r}"
assert inflight["max"] <= 3, f"并发上限是 LIMIT=3，实际峰值 {inflight['max']}（Semaphore 没生效？）"
assert inflight["max"] >= 2, f"应该真的并发（峰值 ≥2），实际峰值 {inflight['max']}（是不是一个个 await 了？）"

print("✅ 判题通过：gather 并发 + Semaphore 限流 + return_exceptions 统计全对")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch07-ex2',
        starterCode: `import asyncio


async def with_retry(coro_factory, attempts: int = 3, base: float = 0.01, timeout: float = 0.05):
    """每次尝试都重新调用 coro_factory() 拿一个新协程（协程对象只能 await 一次，不能重复用）。

    单次超时 timeout 用 asyncio.wait_for；失败（超时或 ConnectionError）后退避
    base * 2 ** (i - 1) 秒再试；attempts 次全失败就把最后一次异常抛出去。
    """
    # TODO: for i in range(1, attempts + 1) → wait_for → except → sleep 退避
    raise NotImplementedError


calls = {"n": 0}


async def flaky() -> str:
    calls["n"] += 1
    if calls["n"] == 1:
        await asyncio.sleep(0.2)      # 第一次必然超时
    return "res-ok"


print("结果:", await with_retry(flaky))`,
        testCode: `import time

calls["n"] = 0
t0 = time.perf_counter()
res = await with_retry(flaky)
cost = time.perf_counter() - t0
assert res == "res-ok", f"重试后应该成功，实际 {res!r}"
assert calls["n"] == 2, f"第一次超时后要重试一次，实际调用了 {calls['n']} 次"
assert cost < 0.19, f"不能等第一次那 0.2s 跑完（超时 0.05 + 退避 0.01 就该重试），实际 {cost:.3f}s"


async def boom() -> str:
    raise ConnectionError("连不上")


try:
    await with_retry(boom, attempts=2, base=0.001)
    raise AssertionError("全部失败时必须抛出最后一次异常")
except ConnectionError as e:
    assert "连不上" in str(e), f"应把最后一次异常原样抛出，实际 {e!r}"

seen = {"n": 0}


async def always_slow() -> str:
    seen["n"] += 1
    await asyncio.sleep(0.5)
    return "never"


try:
    await with_retry(always_slow, attempts=2, base=0.001, timeout=0.02)
    raise AssertionError("每次都超时，最终必须抛异常")
except asyncio.TimeoutError:
    pass
assert seen["n"] == 2, f"attempts=2 就要试 2 次，实际 {seen['n']} 次"

print("✅ 判题通过：wait_for 超时 + 工厂函数重试 + 指数退避 + 异常上抛全对")`,
        runnableInBrowser: true,
      },
    ],
  },

  /* ------------------------------ 第 8 章 ------------------------------ */
  {
    chapterId: 'ch08-fastapi-sse',
    hook: {
      question: '接口返回 StreamingResponse(gen_reply())，前端第一个字是什么时候到的？',
      codeSnippet: `@app.get("/chat/stream")
async def chat_stream():
    return StreamingResponse(gen_reply(), media_type="text/event-stream")`,
      options: [
        '等 gen_reply() 全部跑完，一次性把整段文本发过去',
        '响应头一返回连接就开着，生成器每 yield 一帧就 flush 一次',
        '每次 yield 都会新建一个 HTTP 请求',
        '必须等连接超时才会收到内容',
      ],
      correctIndex: 1,
      reveal:
        'StreamingResponse 拿到的是生成器本身，它会边迭代边把每一块写进连接并 flush，所以函数里第一次 yield 之后前端就能渲染了——这就是「打字机效果」的全部原理。反过来，如果你写成 return PlainTextResponse("".join(gen_reply()))，就退化成等全部算完一次性返回，首字延迟等于总耗时。工程细节：帧格式固定 `data: {json}\\n\\n`，最后补一行 `data: [DONE]` 让前端知道可以关连接。',
    },
    stepper: {
      title: 'Depends 先鉴权，再一帧一帧把答案推出去',
      subtitle: '依赖注入在进函数体之前跑，SSE 在函数体里一行行往外写',
      code: `def get_user(authorization: str = Header(None)):
    if authorization != "Bearer demo":                # ① 鉴权
        raise HTTPException(status_code=401, detail="token 无效")
    return "alice"

@app.get("/chat/stream")
async def chat_stream(user: str = Depends(get_user)): # ② 依赖先跑完
    return StreamingResponse(gen_reply(), media_type="text/event-stream")

async def gen_reply():
    for piece in ["你好", "流式"]:
        await asyncio.sleep(0.01)                     # ③ 边算边发
        yield f"data: {json.dumps({'delta': piece})}\\n\\n"
    yield "data: [DONE]\\n\\n"                        # ④ 终止标记`,
      frames: [
        {
          title: '第 1 步：请求进路由之前，Depends 先把鉴权跑一遍',
          caption: '鉴权写在依赖里而不是每个路由里复制粘贴；失败就抛 HTTPException，让状态码真的是 401。',
          activeLines: [1, 2, 3],
          state: [
            { label: 'Authorization', value: 'Bearer 空 token', accent: 'err' },
            { label: '鉴权结果', value: '401 token 无效', accent: 'err' },
            { label: 'chat_stream 执行了吗', value: '没有，根本没进函数' },
          ],
        },
        {
          title: '第 2 步：token 正确，依赖返回 user="alice" 注入进函数',
          caption: '依赖的返回值直接变成路由函数的参数，测试时还能用 dependency_overrides 换掉真鉴权。',
          activeLines: [1, 4, 7],
          state: [
            { label: 'user（注入）', value: 'alice', accent: 'ok' },
            { label: '状态码', value: '200', accent: 'ok' },
            { label: '业务代码改动', value: '一行鉴权都没写' },
          ],
        },
        {
          title: '第 3 步：响应头立刻返回，此刻还一帧内容都没有',
          caption: 'StreamingResponse 拿到的是生成器对象，函数体还没开始迭代——连接已经开着，前端在等第一帧。',
          activeLines: [8, 10, 11],
          state: [
            { label: 'Content-Type', value: 'text/event-stream', accent: 'brand' },
            { label: '已发送帧', value: '0', accent: 'warn' },
            { label: '前端状态', value: '连接已建立，等首字' },
          ],
        },
        {
          title: '第 4 步：每 yield 一帧就 flush 一次，最后 [DONE] 收尾',
          caption: 'await asyncio.sleep 让出事件循环，所以多个流可以同时进行；[DONE] 是约定的终止标记，前端见到就关连接。',
          activeLines: [12, 13, 14],
          state: [
            { label: '已发送帧', value: '3（你好 / 流式 / [DONE]）', accent: 'ok' },
            { label: '前端拼接结果', value: '你好流式', accent: 'ok' },
            { label: '连接', value: '关闭' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch08-ex1',
        starterCode: `def parse_query(params: dict):
    """模拟 FastAPI 的自动校验：params 是 query 参数字典（值都是字符串）。

    规则：q 必填且至少 1 个字符；top_k 缺省为 "3"，转成 int 后必须在 1~20 之间，
    不是数字也算校验失败。
    校验通过返回 (200, {"q": q, "top_k": int, "hits": [f"doc-{i}-{q}" for i in 1..top_k]})；
    校验失败返回 (422, {"detail": [出错的字段名, ...]})。
    （对应 FastAPI 里 q: str = Query(min_length=1), top_k: int = Query(3, ge=1, le=20)）
    """
    # TODO: 先收集 detail 列表，全通过才返回 200
    raise NotImplementedError


print(parse_query({"q": "asyncio", "top_k": "2"}))
print(parse_query({"q": "asyncio", "top_k": "0"}))`,
        testCode: `code, body = parse_query({"q": "asyncio", "top_k": "2"})
assert code == 200, f"合法请求应返回 200，实际 {code}：{body}"
assert body["top_k"] == 2 and isinstance(body["top_k"], int), f"top_k 应转成 int 2，实际 {body['top_k']!r}"
assert body["hits"] == ["doc-1-asyncio", "doc-2-asyncio"], f"hits 不对：{body['hits']!r}"

code, body = parse_query({"q": "asyncio"})
assert code == 200 and body["top_k"] == 3 and len(body["hits"]) == 3, f"top_k 缺省应为 3：{body!r}"

for bad_params, field in [
    ({"q": "asyncio", "top_k": "0"}, "top_k"),
    ({"q": "asyncio", "top_k": "21"}, "top_k"),
    ({"q": "asyncio", "top_k": "abc"}, "top_k"),
    ({"q": ""}, "q"),
    ({"top_k": "5"}, "q"),
]:
    code, body = parse_query(bad_params)
    assert code == 422, f"{bad_params} 应该返回 422，实际 {code}：{body}"
    assert field in str(body["detail"]), f"{bad_params} 的 detail 里要指出 {field}，实际 {body['detail']!r}"

code, body = parse_query({"q": "", "top_k": "0"})
assert code == 422 and len(body["detail"]) == 2, f"两个字段都错应报 2 条：{body['detail']!r}"

print("✅ 判题通过：必填 + 缺省值 + 范围校验 + 422 状态码全对")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch08-ex2',
        starterCode: `import asyncio
import json

PIECES = ["你好", "，", "这是", "流式", "输出"]


async def gen_reply(pieces):
    """异步生成器：每块先 await asyncio.sleep(0.01)，
    再 yield f'data: {json.dumps({"delta": piece}, ensure_ascii=False)}\\n\\n'；
    所有块发完之后，再 yield 一行 'data: [DONE]\\n\\n'。
    """
    # TODO: async def + yield 就是异步生成器，别用 return 一次性拼好
    raise NotImplementedError
    yield  # 占位：真实现里这里一条条 yield 帧


async def collect(pieces):
    """把 gen_reply 吐出来的帧按顺序收成列表（判题脚本会调用它）。"""
    frames = []
    async for frame in gen_reply(pieces):
        frames.append(frame)
    return frames


for line in await collect(PIECES):
    print(line.rstrip())`,
        testCode: `frames = await collect(["你好", "，", "流式"])
assert len(frames) == 4, f"3 个块 + 1 个 [DONE] 共 4 帧，实际 {len(frames)} 帧：{frames!r}"
for f in frames:
    assert f.startswith("data: ") and f.endswith("\\n\\n"), f"帧格式必须是 'data: xxx\\n\\n'，实际 {f!r}"

payloads = [f[len("data: "):].strip() for f in frames]
assert payloads[-1] == "[DONE]", f"最后一帧必须是 data: [DONE]，实际 {payloads[-1]!r}"
assert all(p != "[DONE]" for p in payloads[:-1]), f"[DONE] 只能出现在最后一帧：{payloads!r}"

deltas = [json.loads(p)["delta"] for p in payloads[:-1]]
assert "".join(deltas) == "你好，流式", f"delta 拼起来要和原文一致，实际 {''.join(deltas)!r}"
assert "你好" in payloads[0], f"要用 ensure_ascii=False 保留中文，实际 {payloads[0]!r}"

frames2 = await collect(["只有一块"])
assert len(frames2) == 2 and frames2[-1].strip() == "data: [DONE]", f"单个块也应有 1 帧 + [DONE]：{frames2!r}"

print("✅ 判题通过：SSE 帧格式 + [DONE] 终止标记 + 中文不转义全对")`,
        runnableInBrowser: true,
      },
    ],
  },

  /* ------------------------------ 第 9 章 ------------------------------ */
  {
    chapterId: 'ch09-rag-advanced',
    hook: {
      question: '把向量相似度分（0~1）和 BM25 分（十几到几十）直接相加排序，会怎样？',
      codeSnippet: `scores = {d: vec_score[d] + bm25_score[d] for d in docs}   # 真的这么写会出事`,
      options: [
        '没问题，两路分数都是「越大越好」，加起来就是更靠谱',
        'BM25 分数没有上界，相加后排序几乎完全被它主导，向量检索形同虚设',
        '会报错：float 不能和 float 相加',
        'Pydantic 会自动把两个分数归一化到 0~1',
      ],
      correctIndex: 1,
      reveal:
        '两路分数的量纲根本不可比：余弦相似度最多 1.0，BM25 能到 20 以上，直接相加等于让 BM25 一票否决向量检索的结果。正确做法是 RRF（Reciprocal Rank Fusion）：只看名次，每个文档得分 Σ 1/(k + 名次)，量纲天然统一、不需要归一化。融合完再拿 Rerank（交叉编码器逐对打分）精排前 5~20 条——召回要全，精排要准。',
    },
    stepper: {
      title: '两路召回 → RRF 融合 → Rerank 精排',
      subtitle: '召回阶段宁多勿少，融合只看名次，最后一步才逐条精算相关性',
      code: `q = "asyncio 阻塞 事件循环"

vec_hits = vector_search(q, k=3)              # ["d0", "d2", "d1"]
bm25_hits = bm25_search(q, k=3)               # ["d2", "d0", "d3"]

fused = rrf_fuse([vec_hits, bm25_hits], k=60) # 只看名次，不看原始分
top = fused[:5]

final = rerank(q, top)                        # 交叉编码器逐对打分，精排
print(final[:2])`,
      frames: [
        {
          title: '第 1 步：两路召回各给一份名单',
          caption: '向量抓语义（说法不同也能召回），BM25 抓关键词（报错码、函数名一击必中），两路互补。',
          activeLines: [3, 4],
          state: [
            { label: 'vec_hits', value: 'd0, d2, d1', accent: 'brand' },
            { label: 'bm25_hits', value: 'd2, d0, d3', accent: 'brand' },
            { label: '共同候选', value: 'd0、d2 两路都在' },
          ],
        },
        {
          title: '第 2 步：RRF 只按名次累加 1/(60+名次)',
          caption: 'd0、d2 两路都排前两名，所以得分并列最高；d3 只被一路召回，分数只有一半左右。',
          activeLines: [6],
          state: [
            { label: 'd0', value: '1/62 + 1/61 ≈ 0.0325', accent: 'ok' },
            { label: 'd2', value: '1/61 + 1/62 ≈ 0.0325', accent: 'ok' },
            { label: 'd1 / d3', value: '1/63 ≈ 0.0159', accent: 'warn' },
          ],
        },
        {
          title: '第 3 步：取前 5 条进 Rerank',
          caption: 'rerank 把「问题 + 每条文档」拼在一起逐对打分，成本高但准，所以只跑在少量候选上。',
          activeLines: [7, 9],
          state: [
            { label: '候选数', value: '5 条（融合后的前 5）' },
            { label: 'rerank 输入', value: 'q + doc 逐对', accent: 'brand' },
          ],
        },
        {
          title: '第 4 步：精排重新排序，d2 反超 d0',
          caption: 'RRF 只是「谁被两路都认可」，rerank 才看「谁真的回答了问题」；最终只把前 2~3 段放进上下文。',
          activeLines: [10],
          state: [
            { label: 'final[:2]', value: 'd2, d0', accent: 'ok' },
            { label: '放进上下文的条数', value: '2~3 条，别塞满' },
            { label: '引用来源', value: 'chunk id 可溯源', accent: 'brand' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch09-ex1',
        starterCode: `DOCS = [
    {"title": "并发", "content": "asyncio 用事件循环。await 会交出控制权。阻塞调用要用 to_thread。"},
    {"title": "检索", "content": "向量抓语义。BM25 抓关键词。两路用 RRF 融合。"},
]


def split_chunks(docs, size: int = 2):
    """按句子切片并带上 metadata。

    每个 doc 的 content 用 "。" 切句（过滤空串，切完把 "。" 补回去），
    每 size 句拼成一个 chunk，返回
    [{"id": f"{title}#{序号}", "title": title, "text": 拼好的句子}, ...]，序号从 1 开始。
    """
    # TODO: 先 sents = [s + "。" for s in content.split("。") if s]，再按 size 分批
    raise NotImplementedError


for c in split_chunks(DOCS):
    print(c["id"], "|", c["title"], "|", c["text"])`,
        testCode: `chunks = split_chunks(DOCS)
assert len(chunks) == 4, f"2 篇各 3 句、每块 2 句 → 每篇 2 块，共 4 块，实际 {len(chunks)}"
assert [c["id"] for c in chunks] == ["并发#1", "并发#2", "检索#1", "检索#2"], \\
    f"id 应从 1 开始编号，实际 {[c['id'] for c in chunks]}"
assert [c["title"] for c in chunks] == ["并发", "并发", "检索", "检索"], "metadata 里的 title 要跟着 chunk 走"
assert chunks[0]["text"] == "asyncio 用事件循环。await 会交出控制权。", f"第 1 块内容不对：{chunks[0]['text']!r}"
assert chunks[1]["text"] == "阻塞调用要用 to_thread。", f"第 2 块内容不对：{chunks[1]['text']!r}"
assert all(c["text"].endswith("。") for c in chunks), "切句后要把句号补回去"
assert split_chunks([], 2) == [], "空输入应返回空列表"

one = split_chunks([{"title": "T", "content": "一句。二句。"}], size=1)
assert len(one) == 2 and one[1]["id"] == "T#2", f"size=1 时每句一块：{one!r}"

print("✅ 判题通过：切片 + metadata + id 编号全对")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch09-ex2',
        starterCode: `def rrf_fuse(rankings, k: int = 60):
    """Reciprocal Rank Fusion：rankings 是若干路排序结果（每个是 doc_id 列表，可能重叠）。

    每个文档得分 = Σ 1 / (k + 名次)，名次从 1 开始；返回按得分降序的 doc_id 列表，
    得分相同时按 doc_id 升序，保证输出稳定。
    """
    # TODO: 用 dict 累加分，再 sorted(key=lambda kv: (-kv[1], kv[0]))
    raise NotImplementedError


vec = ["d2", "d0", "d3"]
bm = ["d0", "d2", "d4"]
print(rrf_fuse([vec, bm]))
print(rrf_fuse([vec, bm], k=1))`,
        testCode: `vec = ["d2", "d0", "d3"]
bm = ["d0", "d2", "d4"]

fused = rrf_fuse([vec, bm])
assert fused == ["d0", "d2", "d3", "d4"], f"融合结果不对（并列时按 doc_id 升序）：{fused!r}"
assert set(fused) == {"d0", "d2", "d3", "d4"}, f"两路出现过的文档都要保留：{fused!r}"

solo = rrf_fuse([["x", "y"], ["x", "z"]])
assert solo == ["x", "y", "z"], f"两路都排第一的 x 应该最强，y/z 并列按 id 排：{solo!r}"

assert rrf_fuse([]) == [] and rrf_fuse([[], []]) == [], "空输入应返回空列表"
assert rrf_fuse([["a", "b"]], k=1) == ["a", "b"], "单路输入应保持原顺序"

scores = {}
for ranking in [["a", "b"], ["a", "b"]]:
    for pos, d in enumerate(ranking, 1):
        scores[d] = scores.get(d, 0.0) + 1 / (60 + pos)
assert rrf_fuse([["a", "b"], ["a", "b"]]) == sorted(scores, key=lambda d: -scores[d]), "得分应与 1/(k+名次) 累加一致"

print("✅ 判题通过：RRF 名次融合 + 并列排序稳定全对")`,
        runnableInBrowser: true,
      },
    ],
  },

  /* ------------------------------ 第 10 章 ------------------------------ */
  {
    chapterId: 'ch10-agent-eval',
    hook: {
      question: '一个只会调工具的模型（永远返回 tool 动作），agent loop 会自己停下来吗？',
      codeSnippet: `while True:
    action = llm.plan(question, history)   # 永远返回 {"type": "tool", ...}
    obs = TOOLS[action["name"]](**action["args"])
    history.append(obs)`,
      options: [
        '会，模型知道自己已经调过了，下一轮会改主意',
        '不会：模型没有「我在重复」的自觉，必须用 max_steps 上限强制停止，并把 trace 打出来',
        '不会，但 Python 会自己抛 RecursionError 帮你停下来',
        '会，while True 里 history 变长后自动 break',
      ],
      correctIndex: 1,
      reveal:
        '循环的终止条件从来不是模型「想通了」，而是代码写死的 max_steps：步数用完就 return，并标注「超步数停止」。同时用 trace 记录每步动作——用 collections.Counter 统计工具调用次数，就能一眼看出模型是不是在反复调同一个工具，这是最常见的死循环形态。再往上一层，用 Golden Dataset 跑回归评测：断言最终答案，也断言「该调的工具到底调没调」，否则 prompt 一改就会悄悄回退。',
    },
    stepper: {
      title: 'Agent Loop 状态机：Thought → Tool → 观察 → Done',
      subtitle: '每一轮都是「模型给动作 → 代码执行 → 观察写回 history」，靠 max_steps 兜底',
      code: `for step in range(1, max_steps + 1):
    action = llm.plan(question, history)           # Thought
    if action["type"] == "final":
        return action["content"], trace            # Done
    name, args = action["name"], action["args"]
    try:
        obs = TOOLS[name](**args)                  # Tool 执行
    except Exception as e:
        obs = f"参数有误：{e}"                      # 观察：错误也是一条信息
    history.append(f"{name} -> {obs}")
    trace.append(name)
return "超步数停止", trace`,
      frames: [
        {
          title: '第 1 轮 · Thought：模型决定调 calc',
          caption: '模型只输出动作（tool / final），执行权在代码手里——这是 agent 和「让模型自由发挥」的分界线。',
          activeLines: [1, 2],
          state: [
            { label: 'step', value: '1 / 3', accent: 'brand' },
            { label: 'action', value: 'tool calc(expr="6*")', accent: 'brand' },
            { label: 'history', value: '[]（空）' },
          ],
        },
        {
          title: '第 1 轮 · Tool 抛异常，被 except 接住变成一条观察',
          caption: '工具报错不中断循环：把错误原文写进 history，下一轮模型就能看到自己错在哪。',
          activeLines: [5, 6, 7, 8],
          state: [
            { label: 'obs', value: '参数有误：非法表达式 6*', accent: 'err' },
            { label: 'history', value: '["calc -> 参数有误：…"]', accent: 'warn' },
            { label: 'trace', value: '["calc"]' },
          ],
        },
        {
          title: '第 2 轮 · 模型看到报错，自己把参数改对',
          caption: '这就是 Agent 的自纠错：不靠人重试，靠把错误观察喂回下一轮 Thought。',
          activeLines: [2, 6, 7, 9],
          state: [
            { label: 'step', value: '2 / 3', accent: 'brand' },
            { label: 'action', value: 'tool calc(expr="6*7")' },
            { label: 'obs', value: '42', accent: 'ok' },
          ],
        },
        {
          title: '第 3 轮 · Done：给答案，同时把 trace 一起交出去',
          caption: '如果这里还没 final，步数用完就返回「超步数停止」；trace 摘要（Counter 统计）是排查死循环的第一手材料。',
          activeLines: [3, 4, 11],
          state: [
            { label: '答案', value: '6 × 7 = 42', accent: 'ok' },
            { label: 'trace 摘要', value: "{'calc': 2}", accent: 'brand' },
            { label: '终止原因', value: '模型给出 final' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch10-ex1',
        starterCode: `from collections import Counter

TOOLS = {"echo": lambda text: f"echo: {text}", "add": lambda a, b: str(a + b)}


def plan_forever(history):
    """假模型：每步都只会调 echo，永远不会给 final。"""
    return {"type": "tool", "name": "echo", "args": {"text": "again"}}


def run_agent(question, plan, max_steps: int = 3):
    """最多跑 max_steps 步的 agent loop。

    每步先 action = plan(history)：
    - action["type"] == "final" → 立刻返回 (action["content"], trace 摘要)；
    - 否则按 action["name"] / action["args"] 调 TOOLS 里的工具，
      把观测以 f"{name} -> {obs}" 追加进 history，并把工具名记进 trace。
    步数用完还没 final 就返回 ("超步数停止", trace 摘要)。
    trace 摘要用 Counter 统计每个工具的调用次数，返回 dict 形式（如 {"echo": 3}）。
    """
    # TODO: for step in range(1, max_steps + 1) + try/except 兜住工具异常
    raise NotImplementedError


answer, trace = run_agent("随便干点啥", plan_forever)
print("答案:", answer)
print("trace 摘要:", trace)`,
        testCode: `answer, trace = run_agent("随便干点啥", plan_forever, max_steps=3)
assert answer == "超步数停止", f"永远调工具的模型必须被强制停止，实际 {answer!r}"
assert trace == {"echo": 3}, f"3 步都在调 echo，trace 摘要应为 {{'echo': 3}}，实际 {trace!r}"
assert isinstance(trace, dict), f"trace 摘要应是 dict（Counter 转 dict），实际 {type(trace).__name__}"

answer, trace = run_agent("随便干点啥", plan_forever, max_steps=1)
assert answer == "超步数停止" and trace == {"echo": 1}, f"max_steps=1 时只跑 1 步：{(answer, trace)!r}"


def plan_final(history):
    if not history:
        return {"type": "tool", "name": "echo", "args": {"text": "hi"}}
    return {"type": "final", "content": "完成：" + history[0]}


answer, trace = run_agent("q", plan_final, max_steps=5)
assert answer == "完成：echo -> echo: hi", f"final 分支要能提前结束，history 里应记 '工具名 -> 观测'，实际 {answer!r}"
assert trace == {"echo": 1}, f"只调了 1 次工具，实际 {trace!r}"


def plan_two(history):
    if len(history) == 0:
        return {"type": "tool", "name": "add", "args": {"a": 2, "b": 3}}
    if len(history) == 1:
        return {"type": "tool", "name": "add", "args": {"a": 4, "b": 5}}
    return {"type": "final", "content": history[-1]}


answer, trace = run_agent("算两下", plan_two, max_steps=5)
assert answer == "add -> 9", f"最后一步的观测应是 add -> 9，实际 {answer!r}"
assert trace == {"add": 2}, f"trace 摘要不对：{trace!r}"

print("✅ 判题通过：状态机 + max_steps 保护 + trace 摘要全对")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch10-ex2',
        starterCode: `from dataclasses import dataclass


@dataclass
class Case:
    question: str
    must_contain: str
    expect_tool: str = ""


def agent(question: str):
    """简化 agent，返回 (答案, 调用过的工具名列表)。

    问题里有 "算" 就用 calc 工具算 "算" 后面的表达式（1/0 这种非法表达式返回 "表达式非法"，
    工具名照样记为 calc）；其余问题返回 ("不知道", [])。
    """
    # TODO: 用 question.split("算")[-1].strip() 取表达式，套 try/except 兜住非法表达式
    raise NotImplementedError


CASES = [
    Case("帮我算 6*7", "42", expect_tool="calc"),
    Case("帮我算 1/0", "非法", expect_tool="calc"),
    Case("今天天气如何", "不知道"),
]


def run_eval(cases):
    """逐条评测：答案里包含 must_contain，并且（没写 expect_tool 或 该工具真的被调用过）才算通过。

    返回 (通过率, [(question, "PASS"/"FAIL"), ...])。
    """
    # TODO: 解包 answer, used = agent(...)，两项断言都过才算 PASS
    raise NotImplementedError


rate, rows = run_eval(CASES)
for q, verdict in rows:
    print(verdict, q)
print(f"通过率 {rate:.0%}")`,
        testCode: `answer, used = agent("帮我算 6*7")
assert answer == "42" and used == ["calc"], f"agent 应返回 (答案, 工具列表)，实际 {(answer, used)!r}"

answer, used = agent("帮我算 1/0")
assert "非法" in answer and used == ["calc"], f"非法表达式也要记下 calc 调用：{(answer, used)!r}"

answer, used = agent("今天天气如何")
assert "不知道" in answer and used == [], f"无关问题不该调工具：{(answer, used)!r}"

rate, rows = run_eval(CASES)
assert len(rows) == 3, f"每条用例都要有一行结果，实际 {len(rows)} 行"
assert rate == 1.0, f"三条用例都该通过，通过率应为 1.0，实际 {rate!r}"
assert all(verdict == "PASS" for _, verdict in rows), f"结果里应写 PASS/FAIL，实际 {rows!r}"

rate, rows = run_eval([Case("帮我算 6*7", "42", expect_tool="search")])
assert rate == 0.0 and rows[0][1] == "FAIL", f"答案对了但没调 search，必须判 FAIL：{rows!r}"

rate, rows = run_eval([Case("帮我算 6*7", "99", expect_tool="calc")])
assert rate == 0.0, f"答案不满足 must_contain 也要判 FAIL：{rows!r}"

rate, rows = run_eval([Case("今天天气如何", "不知道")])
assert rate == 1.0, f"不写 expect_tool 时只看答案断言：{rows!r}"

print("✅ 判题通过：答案断言 + 工具断言 + 通过率统计全对")`,
        runnableInBrowser: true,
      },
    ],
  },
];
