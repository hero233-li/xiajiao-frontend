import type { TutorialChapter } from './types';

/** 第 10 章：零外部 Key 的最小 Agent Loop、Trace 日志与 Golden Dataset 回归评测。 */
export const CH10_AGENT: TutorialChapter = {
  id: 'ch10-agent-eval',
  number: 10,
  title: 'Agent Loop、Trace 日志与回归评测',
  subtitle: '工具注册、动作→执行→观察循环、max_steps 保护、trace 日志、Golden Dataset 断言',
  stage: 'AI 与 Agent 实战',
  goal: '不花一分钱、不需要任何 API Key，跑通一个带工具调用的最小 Agent，并给它配上可复现的回归评测。',
  estimatedMinutes: 90,
  sections: [
    {
      heading: '1. Agent Loop：就是个 while 循环',
      bullets: [
        '循环三步：模型给出动作（调工具 或 直接回答）→ 执行工具拿到 observation → 把 observation 塞回上下文再问模型。',
        '工具用注册表管理：@tool("calc") 装饰器把函数放进 dict，模型只报工具名和参数，代码按名字取函数执行。',
        '必须有的护栏：max_steps（比如 6 步）和单步超时。没有上限的循环会一直烧 token。',
        '工具报错不要直接抛给用户，要把错误信息作为 observation 回传给模型，它才有机会换个参数重试或换个工具。',
        '真实项目里"给动作"的一步是模型的 tool_calls，本章用规则路由的假模型替代：其余逻辑完全一样，换掉那个类就接上了真模型。',
      ],
    },
    {
      heading: '2. Trace：能复现一次失败，才谈得上优化',
      bullets: [
        '每一步都记：step 序号、动作（工具名 + 参数）、observation、耗时、token 数。输出成一行 JSON 最方便后续检索。',
        '出问题时看 trace 就能判断是"模型选错工具"还是"工具返回的数据不对"，而不是靠猜。',
        '给工具写清 docstring 和参数含义：这就是模型的说明书，说明书写得含糊，工具选择一定乱。',
        '工具要尽量幂等、有明确错误消息；有副作用的工具（下单、发消息）必须加人工确认。',
        '线上把 trace 存下来，抽样粗看几轮，往往就能发现 80% 的问题在工具描述或参数校验上。',
      ],
    },
    {
      heading: '3. Golden Dataset：改 prompt 前后必须跑一遍',
      bullets: [
        '做法：准备 20~50 条固定用例，每条写问题 + 断言。断言用"答案必须包含某片段 / 不能包含某片段 / 必须调用某个工具"。',
        '每次改 prompt、换模型、调工具，都跑一遍算通过率，并 diff 失败用例。凭"感觉变好了"上线是最常见的回退来源。',
        '评测要快、零网络、可进 CI：用假模型跑逻辑层，真模型的评测单独作为夜间任务。',
        '只看总通过率不够，要能定位是哪几条挂了、挂在哪一步（工具没调 / 参数错 / 答案跑偏）。',
        '线上真实问题要回流进数据集，让数据集随时间变厚，这才是真正的回归保护。',
      ],
    },
  ],
  examples: [
    {
      title: '最小 Agent：注册工具 + 动作循环 + trace 日志',
      description: '保存成 mini_agent.py；FakeLLM 换成真实模型的 tool_calls 后，其余代码不用动',
      code: `# mini_agent.py
import json
from typing import Callable

TOOLS: dict[str, Callable[..., str]] = {}


def tool(name: str):
    def deco(fn):
        TOOLS[name] = fn
        return fn
    return deco


@tool("calc")
def calc(expr: str) -> str:
    """计算表达式，只允许数字和 + - * / ( )"""
    if not set(expr) <= set("0123456789+-*/(). "):
        raise ValueError(f"非法表达式: {expr}")
    return str(eval(expr))


@tool("kb_lookup")
def kb_lookup(keyword: str) -> str:
    """查内部知识库，keyword 是英文关键词"""
    kb = {"asyncio": "单线程事件循环，await 让出控制权", "pydantic": "v2 用 model_validate 校验数据"}
    return kb.get(keyword.lower(), "")


class FakeLLM:
    """零 Key 的假模型：按关键词决定是否调工具（真实项目换成 OpenAI / GLM 的 tool_calls）。"""

    def plan(self, question: str, history: list[str]) -> dict:
        if history:
            return {"type": "final", "content": f"依据：{history[-1]}"}
        if "算" in question:
            return {"type": "tool", "name": "calc", "args": {"expr": question.split("算")[-1].strip()}}
        for kw in ("asyncio", "pydantic"):
            if kw in question.lower():
                return {"type": "tool", "name": "kb_lookup", "args": {"keyword": kw}}
        return {"type": "final", "content": "我查不到，需要更多信息。"}


def run_agent(question: str, max_steps: int = 4) -> str:
    llm, history = FakeLLM(), []
    for step in range(1, max_steps + 1):
        action = llm.plan(question, history)
        print(f"[trace] step={step} action={json.dumps(action, ensure_ascii=False)}")
        if action["type"] == "final":
            return action["content"]
        fn = TOOLS.get(action["name"])
        try:
            obs = fn(**action["args"]) if fn else f"未知工具 {action['name']}"
        except Exception as e:
            obs = f"工具报错：{e}"          # 报错也作为观察回传，让模型自己纠
        print(f"[trace] observation={obs}")
        history.append(f"{action['name']} -> {obs}")
    return "超过最大步数，强制停止"


print("Q1:", run_agent("帮我算 (12+8)*3"))
print("Q2:", run_agent("asyncio 是什么"))
print("Q3:", run_agent("今天天气如何"))
`,
      expectedOutput: `[trace] step=1 action={"type": "tool", "name": "calc", "args": {"expr": "(12+8)*3"}}
[trace] observation=60
[trace] step=2 action={"type": "final", "content": "依据：calc -> 60"}
Q1: 依据：calc -> 60
[trace] step=1 action={"type": "tool", "name": "kb_lookup", "args": {"keyword": "asyncio"}}
[trace] observation=单线程事件循环，await 让出控制权
[trace] step=2 action={"type": "final", "content": "依据：kb_lookup -> 单线程事件循环，await 让出控制权"}
Q2: 依据：kb_lookup -> 单线程事件循环，await 让出控制权
[trace] step=1 action={"type": "final", "content": "我查不到，需要更多信息。"}
Q3: 我查不到，需要更多信息。
`,
      runCmd: 'python3 mini_agent.py',
    },
    {
      title: 'Golden Dataset 回归评测：通过率 + 失败用例',
      description: '保存成 eval_agent.py；每条用例都是断言，改完 prompt 立刻重跑',
      code: `# eval_agent.py
from dataclasses import dataclass

KB = {"asyncio": "单线程事件循环", "pydantic": "用 model_validate 校验"}


def mini_agent(question: str) -> str:
    q = question.lower()
    for kw, fact in KB.items():
        if kw in q:
            return f"依据 {kw}：{fact}"
    if "算" in q:
        expr = question.split("算")[-1].strip()
        try:
            return str(eval(expr, {"__builtins__": {}}, {}))
        except Exception:
            return "表达式非法"
    return "不知道"


@dataclass
class Case:
    question: str
    must_contain: str        # 断言一：答案必须包含这个片段
    forbidden: str = ""      # 断言二：答案里不能出现这个片段


GOLDEN = [
    Case("asyncio 是什么", "事件循环"),
    Case("pydantic 怎么校验", "model_validate"),
    Case("帮我算 6*7", "42"),
    Case("今天天气如何", "不知道"),
    Case("帮我算 1/0", "非法", forbidden="ZeroDivision"),
    Case("Semaphore 是干嘛的", "并发上限"),      # 故意留一个当前会失败的用例
]


def evaluate() -> float:
    passed, failed = 0, []
    for i, case in enumerate(GOLDEN, 1):
        ans = mini_agent(case.question)
        ok = case.must_contain in ans and not (case.forbidden and case.forbidden in ans)
        passed += ok
        if not ok:
            failed.append((case.question, ans))
        print(("PASS" if ok else "FAIL"), i, case.question, "->", ans)
    rate = passed / len(GOLDEN)
    print(f"\\n通过 {passed}/{len(GOLDEN)}，通过率 {rate:.0%}")
    if failed:
        print("失败用例：", failed)
    return rate


evaluate()
`,
      expectedOutput: `PASS 1 asyncio 是什么 -> 依据 asyncio：单线程事件循环
PASS 2 pydantic 怎么校验 -> 依据 pydantic：用 model_validate 校验
PASS 3 帮我算 6*7 -> 42
PASS 4 今天天气如何 -> 不知道
PASS 5 帮我算 1/0 -> 表达式非法
FAIL 6 Semaphore 是干嘛的 -> 不知道

通过 5/6，通过率 83%
失败用例： [('Semaphore 是干嘛的', '不知道')]
`,
      runCmd: 'python3 eval_agent.py',
    },
  ],
  pitfalls: [
    'Agent 循环没有 max_steps 或超时：模型一直调工具就会无限烧钱，线上必须设上限并在触发时报警。',
    '工具抛出的异常直接往外抛，模型拿不到 observation，无法自我纠正；正确做法是把错误消息当成工具返回值。',
    '工具没有 docstring 或描述含糊，模型只能瞎猜该调哪个、参数怎么填；工具描述就是它的"提示词"。',
    '只挑几个"演示用"问题说效果好，没有固定数据集和断言；一改 prompt 就悄悄回退，上线才发现答非所问。',
    '评测里放了需要真模型或网络的用例，跑得慢又飘，结果没人愿意跑，CI 也进不去。',
  ],
  exercises: [
    {
      id: 'ch10-ex1',
      title: '给 Agent 加步数上限和 trace 统计',
      prompt:
        '改造一个简化版 agent：用 dict 记录 trace（步骤数、调用过的工具列表），并给 agent 加 max_steps 保护。构造一个"工具永远被调用"的假模型，验证它会被强制停止并打印 trace 摘要。',
      hint: '用一个 list 收集每步动作，超过 max_steps 就 return 并标注 "超步数停止"；统计工具调用可以用 collections.Counter。',
      solution: `from collections import Counter

TOOLS = {"echo": lambda text: f"echo: {text}"}


def make_llm_never_stop():
    def plan(history):
        return {"type": "tool", "name": "echo", "args": {"text": "again"}}
    return plan


def run_agent(question: str, plan, max_steps: int = 3) -> tuple[str, list[str]]:
    history: list[str] = []
    trace: list[str] = []
    for step in range(1, max_steps + 1):
        action = plan(history)
        if action["type"] == "final":
            return action["content"], trace
        obs = TOOLS[action["name"]](**action["args"])
        trace.append(action["name"])
        history.append(f"{action['name']} -> {obs}")
    return "超步数停止", trace


answer, trace = run_agent("随便干点啥", make_llm_never_stop())
print("答案:", answer)
print("trace 摘要:", dict(Counter(trace)))
`,
      explanation:
        '步数上限把"可能死循环"变成了"确定会停"，trace 摘要能一眼看出模型是不是在反复调同一个工具——这是最常见的死循环形态。',
    },
    {
      id: 'ch10-ex2',
      title: '给评测集加"必须调用某工具"的断言',
      prompt:
        '扩展 Case，增加 expect_tool 字段。写一个简化 agent 返回 (答案, 调用过的工具名列表)，逐条评测时同时检查答案断言和工具断言，打印每条结果与总通过率。',
      hint: 'agent 返回元组后解包成 answer, used_tools；工具断言写成 "未指定工具 或 工具名 in used_tools"。',
      solution: `from dataclasses import dataclass


@dataclass
class Case:
    question: str
    must_contain: str
    expect_tool: str = ""


def agent(question: str) -> tuple[str, list[str]]:
    if "算" in question:
        expr = question.split("算")[-1].strip()
        try:
            return str(eval(expr)), ["calc"]
        except Exception:
            return "表达式非法", ["calc"]
    return "不知道", []


CASES = [
    Case("帮我算 6*7", "42", expect_tool="calc"),
    Case("帮我算 1/0", "非法", expect_tool="calc"),
    Case("今天天气如何", "不知道"),
]

passed = 0
for i, c in enumerate(CASES, 1):
    answer, tools = agent(c.question)
    ok = c.must_contain in answer and (not c.expect_tool or c.expect_tool in tools)
    passed += ok
    print(("PASS" if ok else "FAIL"), i, c.question, "->", answer, tools)

print(f"通过率 {passed / len(CASES):.0%}")
`,
      explanation:
        '只看最终答案会漏掉"答案凑巧对了但根本没调工具"的情况，加上工具断言才能分别定位是工具选择出错还是答案生成出错。',
    },
  ],
};
