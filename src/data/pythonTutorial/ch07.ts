import type { TutorialChapter } from './types';

/** 第 7 章：asyncio 并发、Semaphore 限流、超时与重试。 */
export const CH07_ASYNCIO: TutorialChapter = {
  id: 'ch07-asyncio-httpx',
  number: 7,
  title: 'asyncio 并发：一次发出 100 个请求也不卡',
  subtitle: '协程与事件循环、gather、Semaphore 限并发、wait_for 超时、指数退避重试',
  stage: '后端与并发',
  goal: '把"一个接一个"的循环改成并发执行，用 Semaphore 控制并发上限，并给请求加上超时和重试。',
  estimatedMinutes: 75,
  sections: [
    {
      heading: '1. 协程最小知识：await 就是"先让给别人"',
      bullets: [
        'async def 定义协程函数，调用它不会立刻执行，只是拿到一个协程对象，必须用 await 或交给 asyncio.gather 才会跑。',
        'await 的含义：当前任务挂起，把控制权交回事件循环，循环去跑别的任务。所以单线程也能同时挂着几千个等待 IO 的连接。',
        '入口用 asyncio.run(main())，一个进程里只调一次；Python 3.11+ 有 asyncio.TaskGroup 做更安全的并发分组。',
        '致命错误：在 async 函数里调 requests.get 或 time.sleep，它们不会让出，整个事件循环被卡死，并发全部退化成串行。异步里用 httpx.AsyncClient 和 asyncio.sleep。',
        '必须调用阻塞函数时用 await asyncio.to_thread(同步函数, 参数)，丢到线程池里跑。',
      ],
    },
    {
      heading: '2. 并发控制：gather 与 Semaphore',
      bullets: [
        'asyncio.gather(*tasks) 并发跑一批协程，结果顺序和传入顺序一致（不是完成顺序）。加 return_exceptions=True 时单个失败不会打断整批。',
        '不限并发是灾难：一次开 500 个请求会被对端限流或打崩。asyncio.Semaphore(10) 表示最多 10 个同时进入临界区，用 async with sem: 包住。',
        '限制并发不等于加速取消：Semaphore 只是排队，拿不到许可的任务会挂在那里等，不会阻塞其他任务。',
        '超时用 await asyncio.wait_for(coro, timeout=10)，超时会抛 asyncio.TimeoutError；Python 3.11+ 也可以用 async with asyncio.timeout(10):。',
        '别在 for 循环里 await 一个请求：那是串行。要并发就先构造任务列表，再一次性 gather。',
      ],
    },
    {
      heading: '3. httpx.AsyncClient：超时、重试和连接复用',
      bullets: [
        '用 async with httpx.AsyncClient(timeout=10.0) as client: 包住整批请求，连接池才能复用，不要每发一个请求都新建 client。',
        'timeout 一定要显式写，默认值在慢接口上等于挂死；细粒度可以传 httpx.Timeout(10, connect=3)。',
        '重试只针对可重试的失败：连接错误、超时、429 和 5xx。4xx（除 429）重试没有意义。',
        '退避策略：等待时间 = base * 2 ** (第几次-1)，再加一点随机抖动，避免一堆客户端在同一毫秒内一起重试。',
        '按状态码判断要显式 raise_for_status() 或检查 res.status_code，否则 500 的错误页会被当成正常结果往下传。',
      ],
    },
  ],
  examples: [
    {
      title: 'Semaphore 限并发：对比 limit=2 和 limit=6',
      description: '保存成 async_sem.py，观察最大并发数被 Semaphore 压住',
      code: `# async_sem.py
import asyncio


async def run(limit: int) -> None:
    sem = asyncio.Semaphore(limit)      # 同时最多 limit 个任务进入
    running = 0
    peak = 0

    async def fetch(i: int) -> str:
        nonlocal running, peak
        async with sem:                 # 拿不到许可就在这里排队
            running += 1
            peak = max(peak, running)
            await asyncio.sleep(0.05)   # 模拟网络 IO，注意不是 time.sleep
            running -= 1
            return f"ok-{i}"

    results = await asyncio.gather(*(fetch(i) for i in range(1, 7)))
    print(f"limit={limit} 结果={results} 最大并发={peak}")


async def main() -> None:
    await run(2)
    await run(6)


asyncio.run(main())
`,
      expectedOutput: `limit=2 结果=['ok-1', 'ok-2', 'ok-3', 'ok-4', 'ok-5', 'ok-6'] 最大并发=2
limit=6 结果=['ok-1', 'ok-2', 'ok-3', 'ok-4', 'ok-5', 'ok-6'] 最大并发=6
`,
      runCmd: 'python3 async_sem.py',
    },
    {
      title: '超时 + 指数退避重试（换成 httpx 就是真实请求）',
      description: '这里用假的 fetcher 模拟接口连续超时，真实项目里把它换成 client.get(url)',
      code: `# retry_timeout.py
import asyncio


class Boom(Exception):
    """模拟一次网络超时。真实项目里换成 httpx.TimeoutException。"""


def make_fake(plan: list):
    """按 plan 依次返回结果或抛异常，模拟一个不稳定的接口。"""
    idx = 0

    async def _get(url: str) -> str:
        nonlocal idx
        item = plan[idx] if idx < len(plan) else plan[-1]
        idx += 1
        await asyncio.sleep(0.01)
        if isinstance(item, Exception):
            raise item
        return item

    return _get


async def get_with_retry(url: str, fetcher, attempts: int = 3, timeout: float = 1.0) -> str:
    last: Exception | None = None
    for i in range(1, attempts + 1):
        try:
            res = await asyncio.wait_for(fetcher(url), timeout=timeout)
            print(f"第{i}次成功 -> {res}")
            return res
        except Exception as e:                      # 超时 / 连接错误 / 5xx 都走这里
            last = e
            wait = 0.1 * 2 ** (i - 1)               # 指数退避
            print(f"第{i}次失败({e!r})，等 {wait:.1f}s 再试")
            await asyncio.sleep(wait)
    raise RuntimeError(f"重试 {attempts} 次仍失败：{last!r}")


async def main() -> None:
    print("== 第 3 次才成功 ==")
    ok_plan = [Boom("timeout"), Boom("502"), "200 OK"]
    print("最终结果：", await get_with_retry("https://api.x.com/chat", make_fake(ok_plan)))

    print("== 重试用完仍失败 ==")
    try:
        await get_with_retry("https://api.x.com/chat", make_fake([Boom("timeout")]), attempts=2)
    except RuntimeError as e:
        print("抛错：", e)


asyncio.run(main())
`,
      expectedOutput: `== 第 3 次才成功 ==
第1次失败(Boom('timeout'))，等 0.1s 再试
第2次失败(Boom('502'))，等 0.2s 再试
第3次成功 -> 200 OK
最终结果： 200 OK
== 重试用完仍失败 ==
第1次失败(Boom('timeout'))，等 0.1s 再试
第2次失败(Boom('timeout'))，等 0.2s 再试
抛错： 重试 2 次仍失败：Boom('timeout')
`,
      runCmd: 'python3 retry_timeout.py',
    },
  ],
  pitfalls: [
    '在 async 函数里写 requests.get 或 time.sleep：事件循环被独占，并发数直接归 1。异步里一律用 httpx.AsyncClient 和 asyncio.sleep。',
    '每个请求都新建一个 httpx.AsyncClient：连接池复用失效、TLS 反复握手。用 async with 包住整个批次，共用一个 client。',
    'gather 不加 return_exceptions=True 时，一个任务抛异常会掩盖其他任务的结果，排查时看不出到底哪几个失败。',
    '所有错误都无脑重试：参数错误 400、鉴权失败 401 重试只会更慢，还可能被风控；并且不退避地狂重试会把对端打崩。',
    'asyncio.run() 在同一个程序里调用多次（或在已运行的事件循环里调用）会报 RuntimeError: asyncio.run() cannot be called from a running event loop。',
  ],
  exercises: [
    {
      id: 'ch07-ex1',
      title: '限并发批量抓取并统计成功失败',
      prompt:
        '给定 8 个"接口"，用 asyncio.gather 并发调用 fetch(i)（偶数成功返回 "ok-i"，奇数抛异常），并发上限设为 3。最后统计成功条数、失败条数，并按序号顺序打印成功结果。',
      hint: '用 Semaphore(3) 控制并发，gather(..., return_exceptions=True) 让异常变成返回值，再用 isinstance(x, Exception) 区分。',
      solution: `import asyncio

LIMIT = 3


async def fetch(i: int) -> str:
    await asyncio.sleep(0.01)
    if i % 2 == 1:
        raise RuntimeError(f"接口 {i} 挂了")
    return f"ok-{i}"


async def main() -> None:
    sem = asyncio.Semaphore(LIMIT)

    async def guarded(i: int):
        async with sem:
            return await fetch(i)

    results = await asyncio.gather(*(guarded(i) for i in range(1, 9)), return_exceptions=True)
    ok = [r for r in results if not isinstance(r, Exception)]
    bad = [r for r in results if isinstance(r, Exception)]
    print("成功:", ok)
    print("成功数:", len(ok), "失败数:", len(bad))


asyncio.run(main())
`,
      explanation:
        'return_exceptions=True 让每个任务的异常变成结果列表里的一个对象，不会互相打断；成功列表的顺序和传入顺序一致，因为 gather 按传入顺序收集结果。',
    },
    {
      id: 'ch07-ex2',
      title: '带超时和退避的重试装饰器',
      prompt:
        '写 async def with_retry(coro_factory, attempts=3, base=0.01)，每次都重新调用 coro_factory() 拿一个新协程（协程不能重复 await），超时设为 0.05 秒；全部失败时抛出最后一次异常。用它包住一个第一次慢、第二次正常的假请求验证一下。',
      hint: '接收工厂函数而不是协程对象，是为了失败后能重新创建一个；超时用 asyncio.wait_for，等待用 base * 2 ** (i - 1)。',
      solution: `import asyncio


async def with_retry(coro_factory, attempts: int = 3, base: float = 0.01, timeout: float = 0.05):
    last: Exception | None = None
    for i in range(1, attempts + 1):
        try:
            return await asyncio.wait_for(coro_factory(), timeout=timeout)
        except (asyncio.TimeoutError, ConnectionError) as e:
            last = e
            print(f"第{i}次失败({type(e).__name__})，退避 {base * 2 ** (i - 1):.2f}s")
            await asyncio.sleep(base * 2 ** (i - 1))
    if last:
        raise last
    raise RuntimeError("全部失败")


calls = {"n": 0}


async def flaky() -> str:
    calls["n"] += 1
    if calls["n"] == 1:
        await asyncio.sleep(0.2)        # 第一次超时
    return "res-ok"


async def main() -> None:
    print("结果:", await with_retry(flaky))


asyncio.run(main())
`,
      explanation:
        '传工厂函数是重试的关键，因为协程对象只能 await 一次；超时和退避都包在这一层，业务代码里只写一次 with_retry(flaky)。',
    },
  ],
};
