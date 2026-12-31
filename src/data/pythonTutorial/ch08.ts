import type { TutorialChapter } from './types';

/** 第 8 章：FastAPI 路由 / Depends 依赖注入 / SSE 流式输出。 */
export const CH08_FASTAPI: TutorialChapter = {
  id: 'ch08-fastapi-sse',
  number: 8,
  title: 'FastAPI：写一个能流式返回的 AI 接口',
  subtitle: '路由与自动校验、Depends 依赖注入、HTTPException、StreamingResponse 与 SSE 帧格式',
  stage: '后端与并发',
  goal: '起一个 FastAPI 服务，用 Depends 抽出鉴权逻辑，并写出一个边生成边推送的 SSE 流式接口。',
  estimatedMinutes: 80,
  sections: [
    {
      heading: '1. 最小服务：路由 + 自动校验 + 自动文档',
      bullets: [
        '启动：pip install fastapi uvicorn httpx，代码存 app.py，跑 uvicorn app:app --reload，浏览器打开 http://127.0.0.1:8000/docs 就能看到交互文档。',
        '@app.get("/items/{item_id}") 定义路由；路径参数直接写在函数签名里并标注类型，int 会自动转换。',
        '请求体用 Pydantic 模型声明（def chat(req: ChatReq)），不合法自动返回 422，不用自己写 if 校验。',
        '查询参数在函数里声明普通类型即可（top_k: int = 3）；Header 用 x_token: str = Header(default="")，下划线会自动转成 x-token。',
        '报错一律抛 HTTPException(status_code=401, detail="...")，千万别自己 return {"code": 500}，那样状态码还是 200，前端和监控都被骗了。',
        '本地验证不用起服务：fastapi.testclient.TestClient(app) 直接构造请求，写断言很方便。',
      ],
    },
    {
      heading: '2. Depends：把鉴权、数据库连接这类横切逻辑抽出去',
      bullets: [
        '写一个普通函数（同步异步都行）当依赖，然后在路由参数上写 user: str = Depends(get_user)，FastAPI 会自动调用并把返回值注入。',
        '好处是复用和可测：多个路由共用同一个依赖，测试时用 app.dependency_overrides[get_user] = lambda: "test" 替换掉。',
        '依赖还能依赖别的依赖，形成链条：get_current_user 依赖 get_db，路由只写 Depends(get_current_user)。',
        '需要清理资源的依赖用 yield：yield 之前是建立连接，finally 之后是关闭，请求结束自动执行。',
        '同步 def 路由会被 FastAPI 丢进线程池跑，不会阻塞事件循环；async def 路由里必须只调用异步库（httpx / asyncpg）。',
      ],
    },
    {
      heading: '3. SSE 流式输出：一个字一个字推给前端',
      bullets: [
        '返回 StreamingResponse(generator(), media_type="text/event-stream")，函数返回普通生成器即可逐帧推送。',
        'SSE 帧格式很简单：一行 data: 内容，然后一个空行（也就是 \\n\\n）结束；漏掉空行浏览器不会触发事件。需要区分类型就加一行 event: token。',
        '每帧内容建议是 JSON 字符串，避免正文里的换行破坏 SSE 协议：yield f"data: {json.dumps(...)}\\n\\n"。',
        '收尾要发一个结束标记（data: [DONE] 或 event: done），前端才知道流结束了，否则要等连接超时。',
        '反向代理（nginx）默认会缓冲，需要在响应头加 X-Accel-Buffering: no，否则用户看不到流式效果。',
      ],
    },
  ],
  examples: [
    {
      title: '路由 + 请求体校验 + Depends 鉴权',
      description: '需要 pip install fastapi httpx；用 TestClient 本地直接验证，不用起服务',
      code: `# app_depends.py
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel

app = FastAPI(title="AI 后端 Demo")


class ChatReq(BaseModel):
    question: str
    top_k: int = 3


def get_user(x_token: str = Header(default="")) -> str:
    """一个依赖：校验 token 并返回用户名，所有需要登录的路由都复用它。"""
    if not x_token.startswith("sk-"):
        raise HTTPException(status_code=401, detail="缺少或非法的 x-token")
    return x_token.removeprefix("sk-")


@app.post("/chat")
def chat(req: ChatReq, user: str = Depends(get_user)) -> dict:
    return {"user": user, "question": req.question, "top_k": req.top_k}


client = TestClient(app)

r1 = client.post("/chat", json={"question": "什么是 RAG"})
print(r1.status_code, r1.json())

r2 = client.post("/chat", json={"question": "什么是 RAG", "top_k": 5}, headers={"x-token": "sk-alice"})
print(r2.status_code, r2.json())

r3 = client.post("/chat", json={"top_k": 5}, headers={"x-token": "sk-alice"})
print(r3.status_code, r3.json()["detail"][0]["loc"])
`,
      expectedOutput: `401 {'detail': '缺少或非法的 x-token'}
200 {'user': 'alice', 'question': '什么是 RAG', 'top_k': 5}
422 ['body', 'question']
`,
      runCmd: 'python3 app_depends.py',
    },
    {
      title: 'SSE 流式返回：边生成边推',
      description: '保存成 sse.py 运行；真实项目里把 fake_llm 换成候选词生成器即可',
      code: `# sse.py
import json

from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient

app = FastAPI()


def fake_llm(prompt: str):
    """假的模型：真实项目里换成 OpenAI / 本地模型的流式输出。"""
    for piece in ["Python ", "异步 ", "就是 ", "挂着等 IO。"]:
        yield piece


@app.get("/stream")
def stream(q: str) -> StreamingResponse:
    def event_gen():
        for piece in fake_llm(q):
            payload = json.dumps({"delta": piece}, ensure_ascii=False)
            yield f"event: token\\ndata: {payload}\\n\\n"
        yield "event: done\\ndata: {\\"ok\\": true}\\n\\n"

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"X-Accel-Buffering": "no", "Cache-Control": "no-cache"},
    )


client = TestClient(app)
with client.stream("GET", "/stream", params={"q": "什么是异步"}) as r:
    print("状态码:", r.status_code, r.headers["content-type"])
    for line in r.iter_lines():
        if line.startswith("data:"):
            print(line)
`,
      expectedOutput: `状态码: 200 text/event-stream; charset=utf-8
data: {"delta": "Python "}
data: {"delta": "异步 "}
data: {"delta": "就是 "}
data: {"delta": "挂着等 IO。"}
data: {"ok": true}
`,
      runCmd: 'python3 sse.py',
    },
  ],
  pitfalls: [
    '在 async def 路由里调用同步阻塞库（requests、time.sleep、同步数据库驱动）：整个 worker 被卡住，所有请求一起变慢。要么把函数写成 def（交给线程池），要么换异步客户端。',
    'SSE 帧忘记用空行结束，或者直接在 data 里塞带换行的原始文本，前端一直收不到事件；一律 json.dumps 后单行输出并以 \\n\\n 结尾。',
    '鉴权逻辑复制在每个路由里：加十个接口就写十遍 token 判断。抽成 Depends 依赖，顺便获得 dependency_overrides 这个测试后门。',
    '出错误就 return {"code": 500, "msg": ...}，HTTP 状态码还是 200，网关和监控全部感知不到失败；抛 HTTPException 让状态码正确。',
  ],
  exercises: [
    {
      id: 'ch08-ex1',
      title: '加一个带校验的检索接口',
      prompt:
        '在 FastAPI app 上新增 GET /search，参数 q: str（最少 1 个字符）和 top_k: int（Query(ge=1, le=20)，默认 3），返回 {"q": ..., "top_k": ..., "hits": [...]}（hits 用假数据即可）。用 TestClient 验证正常请求返回 200，top_k=0 时返回 422。',
      hint: 'from fastapi import Query，签名写 q: str = Query(min_length=1), top_k: int = Query(default=3, ge=1, le=20)。',
      solution: `from fastapi import FastAPI, Query
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/search")
def search(
    q: str = Query(min_length=1),
    top_k: int = Query(default=3, ge=1, le=20),
) -> dict:
    hits = [f"doc-{i}-{q}" for i in range(1, top_k + 1)]
    return {"q": q, "top_k": top_k, "hits": hits}


client = TestClient(app)
print(client.get("/search", params={"q": "asyncio", "top_k": 2}).json())
print(client.get("/search", params={"q": "asyncio"}).status_code)
print(client.get("/search", params={"q": "asyncio", "top_k": 0}).status_code)
print(client.get("/search", params={"q": ""}).status_code)
`,
      explanation:
        'Query(...) 把约束写进签名，FastAPI 自动做区间和长度校验，越界直接 422；不用在函数体里写一串 if 判断。',
    },
    {
      id: 'ch08-ex2',
      title: '写一个带 [DONE] 结束标记的异步 SSE 接口',
      prompt:
        '用 async def 写 GET /chat/stream，用 async 生成器每 0.01 秒吐出一个字符块，帧格式为 data: {"delta": "..."}，最后发送一行 data: [DONE]。用 TestClient 的 stream 方法把收到的 data 行打印出来。',
      hint: '异步生成器用 async def + yield；StreamingResponse 同时支持同步和异步生成器，asyncio.sleep 才是在异步生成器里等待的正确方式。',
      solution: `import asyncio
import json

from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient

app = FastAPI()


async def gen_reply():
    for piece in ["你好", "，", "这是", "流式", "输出"]:
        await asyncio.sleep(0.01)
        yield f"data: {json.dumps({'delta': piece}, ensure_ascii=False)}\\n\\n"
    yield "data: [DONE]\\n\\n"


@app.get("/chat/stream")
async def chat_stream() -> StreamingResponse:
    return StreamingResponse(gen_reply(), media_type="text/event-stream")


client = TestClient(app)
with client.stream("GET", "/chat/stream") as r:
    for line in r.iter_lines():
        if line.startswith("data:"):
            print(line)
`,
      explanation:
        '异步生成器 + asyncio.sleep 不会阻塞事件循环，多路流可以同时跑；[DONE] 是约定的终止标记，前端见到它就关连接。',
    },
  ],
};
