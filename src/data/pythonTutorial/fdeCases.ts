/**
 * FDE 融合模式（编程学习模式）共享数据：
 * - STORY_DAYS：10 天职场工单剧本（发件人 / 优先级 / 需求 brief / 监控指标 / 主线与加餐题）。
 * - BUG_CASES：10 宗线上事故案件（报错日志 / 带 Bug 代码 / 嫌疑行 / 线索 / 复盘）。
 *
 * 两边按 chapterId 一一配对：同一天 = 同一章知识点。
 */

/* ------------------------------ 工单类型 ------------------------------ */

export type Priority = 'P0' | 'P1' | 'P2';

export interface StoryMetric {
  /** 监控指标名。 */
  name: string;
  /** 上线前的值（告警态）。 */
  beforeVal: string;
  /** 上线后的值（正常态）。 */
  afterVal: string;
}

export interface StoryTask {
  title: string;
  prompt: string;
  starterCode: string;
  testCode: string;
}

export interface StoryDay {
  day: number;
  /** 工单号 TASK-101 ~ TASK-110。 */
  taskNo: string;
  chapterId: string;
  /** 发件人角色 + 花名。 */
  from: string;
  subject: string;
  priority: Priority;
  /** 需求 brief：一句话说清业务要什么。 */
  brief: string;
  metrics: StoryMetric[];
  main: StoryTask;
  bonus: StoryTask;
}

/* ------------------------------ 10 天剧本 ------------------------------ */

export const STORY_DAYS: StoryDay[] = [
  {
    day: 1,
    taskNo: 'TASK-101',
    chapterId: 'ch01-basics',
    from: '运营 · 小满',
    subject: '客户日报的新增人数口径对不上',
    priority: 'P0',
    brief:
      '老板每天早会看的那张客户日报，人数总是少一半。你把用户名字列表统计成 {名字: 出现次数}，日报脚本直接调用你的函数。',
    metrics: [
      { name: '日报生成耗时', beforeVal: '48s', afterVal: '9s' },
      { name: '口径错误告警', beforeVal: '3 条/天', afterVal: '0 条/天' },
    ],
    main: {
      title: '主线工单：统计每个用户出现几次',
      prompt: '补全 count_users，让日报口径恢复：返回 {名字: 出现次数} 的字典。',
      starterCode: `def count_users(names):
    """返回 {名字: 出现次数}，客户日报靠它出数。"""
    result = {}
    # TODO: 遍历 names，把每个名字写进 result
    return result`,
      testCode: `assert count_users(["amy", "ben", "amy"]) == {"amy": 2, "ben": 1}
assert count_users([]) == {}
assert count_users(["amy"])["amy"] == 1
print("TASK-101 已验收：日报口径恢复")`,
    },
    bonus: {
      title: '加餐需求：去重算独立访客',
      prompt: '用 set 记录见过的名字，保持首次出现的顺序返回列表。',
      starterCode: `def unique_visitors(names):
    """返回不重复的名字列表，顺序按首次出现。"""
    # TODO: 用 set 记住已经见过的名字
    return []`,
      testCode: `assert unique_visitors(["amy", "ben", "amy"]) == ["amy", "ben"]
assert unique_visitors([]) == []
print("加餐已验收：UV 口径正确")`,
    },
  },
  {
    day: 2,
    taskNo: 'TASK-102',
    chapterId: 'ch02-control-func',
    from: '产品 · 阿哲',
    subject: '会员等级折扣算错了，客诉堆到 17 单',
    priority: 'P0',
    brief:
      'VIP 打 8 折、PRO 打 9 折、其他等级原价。现在不管什么等级都原价，客诉工单一天 17 单。',
    metrics: [
      { name: '价格投诉工单', beforeVal: '17 单/天', afterVal: '0 单/天' },
      { name: '下单接口 p99', beforeVal: '820ms', afterVal: '410ms' },
    ],
    main: {
      title: '主线工单：按等级返回折扣率',
      prompt: '用 if / elif / else 返回 0.8 / 0.9 / 1.0，注意大小写和未知等级。',
      starterCode: `def discount_rate(level):
    """VIP -> 0.8，PRO -> 0.9，其他一律原价 1.0。"""
    # TODO: 用 if / elif / else 分支写清楚
    return 1.0`,
      testCode: `assert discount_rate("VIP") == 0.8
assert discount_rate("PRO") == 0.9
assert discount_rate("FREE") == 1.0
assert discount_rate("vip") == 1.0, "未知等级也按原价，别抛异常"
print("TASK-102 已验收：价格不再算错")`,
    },
    bonus: {
      title: '加餐需求：筛出大额订单',
      prompt: '用列表推导式挑出金额大于 100 的订单，保持原顺序。',
      starterCode: `def big_orders(amounts):
    """返回金额大于 100 的订单，保持原顺序。"""
    # TODO: 用列表推导式一行搞定
    return list(amounts)`,
      testCode: `assert big_orders([50, 120, 100, 260]) == [120, 260]
assert big_orders([]) == []
print("加餐已验收：大额订单筛选正确")`,
    },
  },
  {
    day: 3,
    taskNo: 'TASK-103',
    chapterId: 'ch03-oop-typing',
    from: '后端 · 老周',
    subject: '工单模型序列化炸了，实例之间还串数据',
    priority: 'P1',
    brief:
      '工单模型要输出带优先级前缀的标题，而且每个实例的 tags 必须互不影响。现在全组共用一个列表，昨天晚上数据全串了。',
    metrics: [
      { name: '工单序列化报错', beforeVal: '42 次/小时', afterVal: '0 次/小时' },
      { name: '内存占用', beforeVal: '1.9GB', afterVal: '620MB' },
    ],
    main: {
      title: '主线工单：工单模型输出 P0 / P2 前缀',
      prompt: '补全 label()，返回 f"P{优先级} {标题}"；顺便确认 tags 用的是 default_factory。',
      starterCode: `from dataclasses import dataclass, field


@dataclass
class Ticket:
    title: str
    priority: int = 2
    tags: list = field(default_factory=list)

    def label(self):
        """返回形如 "P0 线上 500" 的标题。"""
        # TODO: 把优先级拼进标题
        return self.title`,
      testCode: `t = Ticket(title="线上 500", priority=0, tags=["sre"])
assert t.label() == "P0 线上 500"
assert Ticket(title="周报").label() == "P2 周报"
first = Ticket(title="a")
second = Ticket(title="b")
first.tags.append("x")
assert second.tags == [], "每个实例的 tags 必须互相独立"
print("TASK-103 已验收：工单模型回归正常")`,
    },
    bonus: {
      title: '加餐需求：退款金额不能为负',
      prompt: '在 __post_init__ 里校验：金额为负时 raise ValueError。',
      starterCode: `from dataclasses import dataclass


@dataclass
class Refund:
    amount: float

    def __post_init__(self):
        """金额不能是负数，否则 raise ValueError。"""
        # TODO: 补上校验
        pass`,
      testCode: `assert Refund(amount=10).amount == 10
try:
    Refund(amount=-1)
except ValueError:
    print("加餐已验收：负金额被拦住")
else:
    raise AssertionError("负金额没有被拦住")`,
    },
  },
  {
    day: 4,
    taskNo: 'TASK-104',
    chapterId: 'ch04-io-logging',
    from: 'SRE · 大刘',
    subject: '一份坏配置把整个服务拉挂了',
    priority: 'P0',
    brief:
      '配置中心下发了一段坏 JSON，服务直接抛异常退出，重启 11 次。要的是读不出来就用兜底配置，别崩。',
    metrics: [
      { name: '配置加载失败率', beforeVal: '8.5%', afterVal: '0%' },
      { name: '服务重启次数', beforeVal: '11 次/天', afterVal: '0 次/天' },
    ],
    main: {
      title: '主线工单：坏配置走兜底',
      prompt: 'json.loads 失败或拿到空文本时，返回兜底字典 {"max_retry": 3}。',
      starterCode: `import json


def load_limits(raw):
    """读 {"max_retry": N}；读不出来就返回 {"max_retry": 3}。"""
    # TODO: 用 try / except 兜住坏配置
    return json.loads(raw)`,
      testCode: `assert load_limits('{"max_retry": 5}') == {"max_retry": 5}
assert load_limits("not json") == {"max_retry": 3}
assert load_limits("") == {"max_retry": 3}
print("TASK-104 已验收：坏配置不再拖垮服务")`,
    },
    bonus: {
      title: '加餐需求：缺 key 时抛专属异常',
      prompt: 'config 里没有 key 就 raise ConfigError，异常信息里带上 key 名。',
      starterCode: `class ConfigError(ValueError):
    """配置不合法的专属异常。"""


def require_key(config, key):
    """缺 key 就 raise ConfigError，有就返回对应的值。"""
    # TODO: 补上判断与抛出
    return config.get(key)`,
      testCode: `assert require_key({"timeout": 5}, "timeout") == 5
try:
    require_key({}, "timeout")
except ConfigError as exc:
    assert "timeout" in str(exc)
else:
    raise AssertionError("缺 key 时没有抛出 ConfigError")
print("加餐已验收：配置异常能被精准捕获")`,
    },
  },
  {
    day: 5,
    taskNo: 'TASK-105',
    chapterId: 'ch05-eng-tooling',
    from: '平台 · 一鸣',
    subject: '环境变量读出来是字符串，连接池炸了',
    priority: 'P1',
    brief:
      '运维在 .env 里配了 MAX_POOL=8，代码拿到的是字符串 "8"，跟数字比较直接 TypeError。配置读取要统一转成 int。',
    metrics: [
      { name: '环境变量解析异常', beforeVal: '26 次/天', afterVal: '0 次/天' },
      { name: '部署回滚次数', beforeVal: '2 次/周', afterVal: '0 次/周' },
    ],
    main: {
      title: '主线工单：整型配置读取',
      prompt: '读不到、或者不是数字时都返回 default；读到了必须是 int。',
      starterCode: `def get_int_env(env, key, default):
    """从 env 字典里读整型配置，读不到或不是数字时返回 default。"""
    # TODO: 环境变量读出来永远是字符串，注意类型
    return env.get(key, default)`,
      testCode: `assert get_int_env({"MAX_POOL": "8"}, "MAX_POOL", 5) == 8
assert get_int_env({}, "MAX_POOL", 5) == 5
assert get_int_env({"MAX_POOL": "abc"}, "MAX_POOL", 5) == 5
assert isinstance(get_int_env({"MAX_POOL": "8"}, "MAX_POOL", 5), int)
print("TASK-105 已验收：配置类型统一成 int")`,
    },
    bonus: {
      title: '加餐需求：解析 .env 行列表',
      prompt: '每行形如 KEY=VALUE，空行和 # 开头的注释行要跳过。',
      starterCode: `def parse_env(lines):
    """把 ["A=1", "B=2"] 解析成 {"A": "1", "B": "2"}。"""
    # TODO: 逐行解析，跳过空行和注释
    return {}`,
      testCode: `assert parse_env(["A=1", "B=2"]) == {"A": "1", "B": "2"}
assert parse_env(["# 注释", "", "  ", "C=3"]) == {"C": "3"}
assert parse_env([]) == {}
print("加餐已验收：.env 解析正确")`,
    },
  },
  {
    day: 6,
    taskNo: 'TASK-106',
    chapterId: 'ch06-pydantic',
    from: '数据 · 云舒',
    subject: '脏数据一路穿透到数据库',
    priority: 'P0',
    brief:
      '工具入参没校验：空名字、负年龄、999 岁都进了数据库，下游报了 314 条脏数据。要像 Pydantic 一样把脏数据挡在业务之外。',
    metrics: [
      { name: '脏数据入库', beforeVal: '314 条/天', afterVal: '0 条/天' },
      { name: '下游 500 错误率', beforeVal: '6.2%', afterVal: '0.1%' },
    ],
    main: {
      title: '主线工单：手写入参校验',
      prompt: 'name 必须是非空字符串，age 必须是 0~150 的整数，不合法就 raise ValueError。',
      starterCode: `def validate_user(payload):
    """校验入参：name 非空字符串，age 是 0~150 的整数，不合法 raise ValueError。"""
    # TODO: 把脏数据挡在业务之外
    return {"name": payload.get("name"), "age": payload.get("age")}`,
      testCode: `assert validate_user({"name": "阿宝", "age": 20}) == {"name": "阿宝", "age": 20}
bad_payloads = [
    {"name": "", "age": 20},
    {"name": "阿宝", "age": -1},
    {"name": "阿宝", "age": 999},
    {"name": 123, "age": 20},
]
for bad in bad_payloads:
    try:
        validate_user(bad)
    except ValueError:
        pass
    else:
        raise AssertionError(f"脏数据被放行：{bad}")
print("TASK-106 已验收：脏数据挡在业务之外")`,
    },
    bonus: {
      title: '加餐需求：价格自动纠错',
      prompt: '把 "￥99.50"、" 12 " 这类输入洗干净转成 float，转不了返回 0.0。',
      starterCode: `def parse_price(text):
    """把 "￥99.50" / " 12 " 转成 float，转不了返回 0.0。"""
    # TODO: 先洗干净再转，注意异常
    return float(text)`,
      testCode: `assert parse_price("￥99.50") == 99.5
assert parse_price(" 12 ") == 12.0
assert parse_price("abc") == 0.0
assert parse_price(None) == 0.0
print("加餐已验收：价格被自动纠错")`,
    },
  },
  {
    day: 7,
    taskNo: 'TASK-107',
    chapterId: 'ch07-asyncio-httpx',
    from: '算法 · 陈默',
    subject: '批量查价 100 个 SKU 要 11 秒',
    priority: 'P1',
    brief:
      '定价页要一批 SKU 的总价，现在是「发了请求但没等结果」：直接把协程对象塞进 sum，TypeError 直接 500。改成并发 await 拿结果再求和。',
    metrics: [
      { name: '批量查价 p99', beforeVal: '11.4s', afterVal: '0.9s' },
      { name: '事件循环阻塞告警', beforeVal: '9 次/小时', afterVal: '0 次/小时' },
    ],
    main: {
      title: '主线工单：并发查价再求和',
      prompt: '用 asyncio.gather 并发拿到所有结果，再求和。',
      starterCode: `import asyncio


async def fake_query(sku):
    await asyncio.sleep(0)
    return len(sku) * 10


async def total_price(skus):
    """并发查价再求和，别一个等一个。"""
    # TODO: 用 asyncio.gather 真正等到结果
    results = [fake_query(sku) for sku in skus]
    return sum(results)`,
      testCode: `total = await total_price(["a", "bbb"])
assert total == 40, f"并发结果不对：{total!r}"
assert await total_price([]) == 0
print("TASK-107 已验收：100 个请求不再排队")`,
    },
    bonus: {
      title: '加餐需求：任务要真的等回来',
      prompt: 'created 的任务要 gather 回来，返回结果列表，顺序跟 skus 一致。',
      starterCode: `import asyncio


async def fake_query(sku):
    await asyncio.sleep(0)
    return len(sku) * 10


async def collect(skus):
    """并发执行 fake_query，返回结果列表，顺序跟 skus 一致。"""
    tasks = [asyncio.create_task(fake_query(sku)) for sku in skus]
    # TODO: 把任务的结果收回来
    return tasks`,
      testCode: `got = await collect(["a", "bb"])
assert got == [10, 20], f"结果不对：{got!r}"
assert await collect([]) == []
print("加餐已验收：任务都被真正 await 了")`,
    },
  },
  {
    day: 8,
    taskNo: 'TASK-108',
    chapterId: 'ch08-fastapi-sse',
    from: '前端 · 小鹿',
    subject: '流式回答的最后一段总是丢字',
    priority: 'P1',
    brief:
      'SSE 推流按固定长度切片，最后一段不足一片就被丢了，用户看到答案断在半个词上。切片的边界要覆盖到文本结尾。',
    metrics: [
      { name: '流式首字节延迟', beforeVal: '1.6s', afterVal: '0.2s' },
      { name: '回答被截断率', beforeVal: '23%', afterVal: '0%' },
    ],
    main: {
      title: '主线工单：分片推流不丢尾巴',
      prompt: '每 size 个字切一片，最后一片不足 size 也要保留。',
      starterCode: `def chunks(text, size):
    """把文本按 size 切成块，最后一块不足 size 也要保留。"""
    out = []
    # TODO: range 的起点写错了，尾巴会丢
    for i in range(size, len(text), size):
        out.append(text[i - size:i])
    return out`,
      testCode: `assert chunks("abcdefghij", 4) == ["abcd", "efgh", "ij"]
assert chunks("ab", 4) == ["ab"]
assert chunks("abcd", 4) == ["abcd"]
assert chunks("", 4) == []
print("TASK-108 已验收：流式分片完整")`,
    },
    bonus: {
      title: '加餐需求：拼一个 SSE 事件块',
      prompt: '返回以 "data: " 开头、以两个换行结尾的文本块。',
      starterCode: `def sse_event(data):
    """返回 SSE 事件文本："data: <内容>" 后面跟两个换行。"""
    # TODO: 拼出完整的 SSE 块
    return data`,
      testCode: `assert sse_event("hello") == "data: hello\\n\\n"
assert sse_event("") == "data: \\n\\n"
print("加餐已验收：SSE 事件格式正确")`,
    },
  },
  {
    day: 9,
    taskNo: 'TASK-109',
    chapterId: 'ch09-rag-advanced',
    from: '算法 · 陈默',
    subject: '召回结果全是无关文档，命中率只有 41%',
    priority: 'P0',
    brief:
      '相似度算错了：分母少了括号，正交向量算出巨大数值，排序全乱。召回命中率 41%，改完应该能到 88%。',
    metrics: [
      { name: '召回命中率', beforeVal: '41%', afterVal: '88%' },
      { name: 'Top-1 错误率', beforeVal: '35%', afterVal: '6%' },
    ],
    main: {
      title: '主线工单：修好余弦相似度',
      prompt: '分母是 (na * nb)，注意运算符优先级。',
      starterCode: `def cosine(a, b):
    """算余弦相似度：正交向量接近 0，同向向量是 1。"""
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a) ** 0.5
    nb = sum(y * y for y in b) ** 0.5
    # TODO: 分母少了括号
    return dot / na * nb`,
      testCode: `assert abs(cosine([1, 0], [0, 1])) < 1e-9, f"正交向量该接近 0，实际 {cosine([1, 0], [0, 1])}"
assert abs(cosine([1, 2], [1, 2]) - 1.0) < 1e-9
assert abs(cosine([1, 1], [1, 0]) - 0.7071) < 1e-3
print("TASK-109 已验收：召回排序恢复正确")`,
    },
    bonus: {
      title: '加餐需求：Top-K 召回',
      prompt: '按分数从高到低排序，返回前 k 个 (下标, 分数)。',
      starterCode: `def top_k(scores, k):
    """返回分数最高的 k 个 (下标, 分数)，分数从高到低。"""
    # TODO: 先按分数排序，再切前 k 个
    return sorted(scores)[:k]`,
      testCode: `assert top_k([0.2, 0.9, 0.5], 2) == [(1, 0.9), (2, 0.5)]
assert top_k([], 3) == []
assert top_k([0.4, 0.4, 0.1], 2) == [(0, 0.4), (1, 0.4)]
print("加餐已验收：Top-K 召回正确")`,
    },
  },
  {
    day: 10,
    taskNo: 'TASK-110',
    chapterId: 'ch10-agent-eval',
    from: '算法 · 陈默',
    subject: 'Agent 越界崩了，Trace 也断了',
    priority: 'P1',
    brief:
      'Agent Loop 的步数上限和实际动作数不一致，动作只有 2 个时还硬跑 3 步，IndexError 每天 14 次。步数要取两者较小值。',
    metrics: [
      { name: 'Agent 越界崩溃', beforeVal: '14 次/天', afterVal: '0 次/天' },
      { name: '回归评测通过率', beforeVal: '62%', afterVal: '94%' },
    ],
    main: {
      title: '主线工单：步数上限与动作数取小',
      prompt: '循环次数取 max_steps 和 len(actions) 的较小值，trace 不能越界。',
      starterCode: `def run_agent(actions, max_steps=3):
    """按顺序执行动作，最多 max_steps 步，返回 trace 列表。
    动作不够时用多少跑多少，不能越界。"""
    trace = []
    # TODO: 步数上限和动作数要取较小的那个
    for i in range(max_steps):
        trace.append(f"step {i + 1}: {actions[i]}")
    return trace`,
      testCode: `assert run_agent(["检索", "回答"], max_steps=3) == ["step 1: 检索", "step 2: 回答"]
assert run_agent(["a", "b", "c", "d"], max_steps=2) == ["step 1: a", "step 2: b"]
assert run_agent([]) == []
print("TASK-110 已验收：Agent 步数受控")`,
    },
    bonus: {
      title: '加餐需求：回归评测通过率',
      prompt: 'results 是 0/1 列表，返回通过率百分比（保留一位小数），空列表返回 0.0。',
      starterCode: `def pass_rate(results):
    """返回通过率百分比（保留一位小数），空列表返回 0.0。"""
    # TODO: 注意别除以 0
    return 0.0`,
      testCode: `assert pass_rate([1, 1, 1, 0]) == 75.0
assert pass_rate([]) == 0.0
assert pass_rate([1, 0, 0, 0, 0, 0, 0, 0]) == 12.5
print("加餐已验收：评测通过率正确")`,
    },
  },
];

/* ------------------------------ 案件类型 ------------------------------ */

export interface BugCase {
  /** 案件编号 CASE-01 ~ CASE-10。 */
  caseNo: string;
  chapterId: string;
  /** 醒目的事故标题。 */
  incidentTitle: string;
  /** 线上报错 / 异常现象日志，一行一条。 */
  symptom: string[];
  /** 带真实 Bug 的可运行代码，6~12 行。 */
  buggyCode: string;
  /** 真正的罪魁祸首行号，从 1 开始。 */
  suspectLines: number[];
  /** 指认成功后的侦探线索。 */
  clue: string;
  /** 纯标准库判题脚本：修好 Bug 就能过。 */
  testCode: string;
  /** 破案后解锁的 3 句话极简复盘。 */
  takeaways: [string, string, string];
}

/* ------------------------------ 10 宗案件 ------------------------------ */

export const BUG_CASES: BugCase[] = [
  {
    caseNo: 'CASE-01',
    chapterId: 'ch01-basics',
    incidentTitle: '一次 KeyError 把词云接口打成了 500',
    symptom: [
      'KeyError: \'a\'',
      '  File "wordcloud.py", line 4, in count_words',
      '    counts[word] += 1',
      '500 GET /api/wordcloud 1.42s（近 10 分钟 214 次）',
    ],
    buggyCode: `def count_words(text):
    counts = {}
    for word in text.split():
        counts[word] += 1
    return counts`,
    suspectLines: [4],
    clue: 'counts[word] += 1 等价于 counts[word] = counts[word] + 1，第一次见到的词在字典里根本还不存在，读就炸了。',
    testCode: `assert count_words("a b a") == {"a": 2, "b": 1}
assert count_words("") == {}
print("CASE-01 结案：词频统计正确")`,
    takeaways: [
      '字典取值之前先确认键存在，用 in 或 .get() 都行。',
      '第一次写入一个键要用 counts[word] = counts.get(word, 0) + 1。',
      'KeyError 的报错行号往往就是坏掉的那一行，别只盯着调用栈顶部。',
    ],
  },
  {
    caseNo: 'CASE-02',
    chapterId: 'ch02-control-func',
    incidentTitle: '标签串单：昨天的 tag 跑到今天的用户身上',
    symptom: [
      "AssertionError: 第二次调用返回 ['vip', 'new']",
      '  File "tags.py", line 1, in add_tag',
      '    def add_tag(tag, tags=[]):',
      '监控：标签串单 6 次/小时，客服已收到 3 起反馈',
    ],
    buggyCode: `def add_tag(tag, tags=[]):
    tags.append(tag)
    return tags`,
    suspectLines: [1],
    clue: '默认参数只在函数定义时求值一次，所有调用共用同一个列表对象 —— 这就是串单的根源。',
    testCode: `first = add_tag("vip")
second = add_tag("new")
assert first == ["vip"], f"第一次调用就该只有 vip，实际 {first}"
assert second == ["new"], f"第二次调用拿到了上一次的残留：{second}"
print("CASE-02 结案：默认参数不再累积")`,
    takeaways: [
      '默认参数不要写可变对象（list / dict / set），用 None 占位。',
      '函数体里 if tags is None: tags = [] 再返回，每次调用都是新对象。',
      '这类 Bug 单次运行看不出来，只有连续调用两次才会暴露。',
    ],
  },
  {
    caseNo: 'CASE-03',
    chapterId: 'ch03-oop-typing',
    incidentTitle: '结算金额 198 元变成了字符串 "9999"',
    symptom: [
      "AssertionError: 结算金额 = '9999'（应为 198）",
      '  File "order.py", line 10, in total',
      '    return self.price * self.qty',
      '告警：订单金额异常 12 单，其中 1 单多收 9801 元',
    ],
    buggyCode: `from dataclasses import dataclass


@dataclass
class Order:
    price: str
    qty: int

    @property
    def total(self):
        return self.price * self.qty`,
    suspectLines: [10],
    clue: '字符串乘整数在 Python 里是「重复拼接」："99" * 2 得到 "9999"，不是 198。类型标注写着 str，说明脏数据是从 JSON 直接塞进来的。',
    testCode: `order = Order(price="99", qty=2)
assert order.total == 198, f"结算金额 = {order.total!r}"
assert Order(price="0.5", qty=3).total == 1.5
print("CASE-03 结案：金额按数字相乘")`,
    takeaways: [
      'str * int 是重复拼接，不是数学乘法，金额一定要先 float() / Decimal() 转过来。',
      '类型注解是契约：字段声明成 str，就在入口处把它转成数字，别带进业务逻辑。',
      '金额类计算尽量在数据进来时就统一类型，别等到属性里再救。',
    ],
  },
  {
    caseNo: 'CASE-04',
    chapterId: 'ch04-io-logging',
    incidentTitle: '坏配置让整个服务进程直接退出',
    symptom: [
      'UnboundLocalError: cannot access local variable \'data\'',
      '  File "config.py", line 8, in load_config',
      '    return data.get("timeout", 30)',
      '服务重启 11 次/天，配置中心下发了一段非 JSON 文本',
    ],
    buggyCode: `import json


def load_config(raw):
    try:
        data = json.loads(raw)
    except Exception:
        print("配置解析失败")
    return data.get("timeout", 30)`,
    suspectLines: [7],
    clue: 'except 分支里只打了一行日志，没有 return 也没有给 data 兜底，走到第 8 行时 data 还没被赋值。',
    testCode: `assert load_config('{"timeout": 5}') == 5
assert load_config("not json") == 30
assert load_config("") == 30
print("CASE-04 结案：坏配置也有兜底")`,
    takeaways: [
      '异常处理分支一定要有交代：要么 return 兜底值，要么 raise 更清楚的错。',
      'except 里只 print 是最危险的写法 —— 异常被吞了，问题换个地方炸。',
      '先写兜底返回值，再补正常逻辑，坏数据就不会穿透到下游。',
    ],
  },
  {
    caseNo: 'CASE-05',
    chapterId: 'ch05-eng-tooling',
    incidentTitle: 'MAX_POOL=8 让连接池初始化直接 TypeError',
    symptom: [
      'AssertionError: 环境变量读出来是字符串，要转成 int',
      '  File "settings.py", line 6, in get_pool_size',
      '    return raw',
      '部署后连接池创建失败，服务回滚 2 次',
    ],
    buggyCode: `import os


def get_pool_size(env=None):
    env = env if env is not None else os.environ
    raw = env.get("MAX_POOL", 5)
    return raw`,
    suspectLines: [6],
    clue: 'os.environ 里的值永远是字符串，原始值 "5" 直接返回，下游拿它当数字比较就炸了。',
    testCode: `assert get_pool_size({"MAX_POOL": "5"}) == 5, "环境变量读出来是字符串，要转成 int"
assert get_pool_size({}) == 5
assert get_pool_size({"MAX_POOL": "12"}) == 12
print("CASE-05 结案：配置类型统一成 int")`,
    takeaways: [
      '环境变量天生是字符串，读进来立刻 int() / float() 转成目标类型。',
      '默认值用数字 5，和转换后的 int 保持一致，别一个分支 int 一个分支 str。',
      '配置读取集中在一个函数里做，转换只写一遍。',
    ],
  },
  {
    caseNo: 'CASE-06',
    chapterId: 'ch06-pydantic',
    incidentTitle: '年龄 -1 和 999 都进了用户表',
    symptom: [
      "AssertionError: 负年龄没被拦住：-1",
      '  File "user.py", line 3, in parse_user',
      '    age = payload.get("age", 0)',
      '脏数据入库 314 条/天，下游报表出现 -1 岁用户',
    ],
    buggyCode: `def parse_user(payload):
    name = payload["name"].strip()
    age = payload.get("age", 0)
    email = payload["email"].strip().lower()
    return {"name": name, "age": age, "email": email}`,
    suspectLines: [3],
    clue: 'name 和 email 都做了清洗，唯独 age 直接透传 —— 边界校验缺在这一行。',
    testCode: `user = parse_user({"name": "  阿宝 ", "age": -1, "email": "A@X.COM"})
assert user["name"] == "阿宝"
assert user["email"] == "a@x.com"
assert user["age"] == 0, f"负年龄没被拦住：{user['age']}"
print("CASE-06 结案：脏数据挡在业务之外")`,
    takeaways: [
      '入参校验要逐字段过一遍：缺一个字段，脏数据就从那个口子进来。',
      '约定好非法值怎么处理（归零 / 抛错），并在字段旁边写清楚。',
      '校验层的目的就是让业务层可以假设数据是干净的。',
    ],
  },
  {
    caseNo: 'CASE-07',
    chapterId: 'ch07-asyncio-httpx',
    incidentTitle: '批量查价 TypeError：sum() 收到了协程对象',
    symptom: [
      "TypeError: unsupported operand type(s) for +: 'int' and 'coroutine'",
      '  File "pricing.py", line 9, in total_price',
      '    return sum(results)',
      'RuntimeWarning: coroutine \'fetch_price\' was never awaited',
    ],
    buggyCode: `import asyncio


async def fetch_price(sku):
    await asyncio.sleep(0)
    return len(sku) * 10


async def total_price(skus):
    results = [fetch_price(sku) for sku in skus]
    return sum(results)`,
    suspectLines: [8],
    clue: '列表里装的是协程对象，不是价格。协程必须 await（并发就用 asyncio.gather）才会真正跑出结果。',
    testCode: `total = await total_price(["a", "bb"])
assert total == 30, f"总价不对：{total!r}"
assert await total_price([]) == 0
print("CASE-07 结案：协程都被真正 await 了")`,
    takeaways: [
      '调用 async 函数只是造出协程对象，必须 await 才会执行。',
      '批量并发用 asyncio.gather(*tasks)，一次等所有结果，还保持顺序。',
      '看到 “coroutine was never awaited” 就去查所有 async 调用的返回值。',
    ],
  },
  {
    caseNo: 'CASE-08',
    chapterId: 'ch08-fastapi-sse',
    incidentTitle: '流式回答总是缺最后几个字',
    symptom: [
      "AssertionError: 尾部丢了：['abcd', 'efgh']",
      '  File "sse.py", line 3, in chunk_text',
      '    for i in range(size, len(text), size):',
      '用户反馈：答案断在半个词上，截断率 23%',
    ],
    buggyCode: `def chunk_text(text, size):
    chunks = []
    for i in range(size, len(text), size):
        chunks.append(text[i - size:i])
    return chunks`,
    suspectLines: [3],
    clue: 'range 的终点是 len(text)，循环从 size 起，最后一段不足 size 时根本不会走到 —— 尾巴被丢了。',
    testCode: `assert chunk_text("abcdefghij", 4) == ["abcd", "efgh", "ij"], f"尾部丢了：{chunk_text('abcdefghij', 4)}"
assert chunk_text("ab", 4) == ["ab"]
assert chunk_text("", 4) == []
print("CASE-08 结案：流式分片完整")`,
    takeaways: [
      'range(0, len(text), size) 配上 text[i:i + size]，边界自动兜住。',
      '切片的结束下标超出长度不会报错，所以起点写 0 反而更安全。',
      '分段、分页、分批这类逻辑，一定用「长度不是步长整数倍」的输入测一遍。',
    ],
  },
  {
    caseNo: 'CASE-09',
    chapterId: 'ch09-rag-advanced',
    incidentTitle: '召回全是无关文档，相似度算出了天文数字',
    symptom: [
      "AssertionError: 正交向量该接近 0，实际 1.0",
      '  File "retrieval.py", line 5, in cosine',
      '    return dot / na * nb',
      '召回命中率掉到 41%，Top-1 错误率 35%',
    ],
    buggyCode: `def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a) ** 0.5
    nb = sum(y * y for y in b) ** 0.5
    return dot / na * nb`,
    suspectLines: [5],
    clue: '运算符优先级：dot / na * nb 是从左到右算的，等于 (dot / na) * nb。分母必须是 (na * nb)。',
    testCode: `assert abs(cosine([1, 0], [0, 1])) < 1e-9, f"正交向量该接近 0，实际 {cosine([1, 0], [0, 1])}"
assert abs(cosine([1, 2], [1, 2]) - 1.0) < 1e-9
assert abs(cosine([1, 1], [1, 0]) - 0.7071) < 1e-3
print("CASE-09 结案：相似度计算正确")`,
    takeaways: [
      '* 和 / 同优先级，从左往右算，分母是整体就必须加括号。',
      '公式类代码先挑两个手算得出的样例验一遍，别直接上真实数据。',
      '排序算法的错误往往不报错，只让指标悄悄掉下去 —— 靠指标和用例一起发现。',
    ],
  },
  {
    caseNo: 'CASE-10',
    chapterId: 'ch10-agent-eval',
    incidentTitle: 'Agent 只给了 2 个动作，却硬跑 3 步越界崩溃',
    symptom: [
      'IndexError: list index out of range',
      '  File "agent.py", line 4, in run_agent',
      '    trace.append(f"step {i + 1}: {actions[i]}")',
      'Agent 越界崩溃 14 次/天，回归评测通过率 62%',
    ],
    buggyCode: `def run_agent(actions, max_steps=3):
    trace = []
    for i in range(max_steps):
        trace.append(f"step {i + 1}: {actions[i]}")
    return trace`,
    suspectLines: [3],
    clue: 'range(max_steps) 只信上限，不信动作列表的真实长度 —— 动作少于上限就必然越界。',
    testCode: `assert run_agent(["检索", "回答"], max_steps=3) == ["step 1: 检索", "step 2: 回答"]
assert run_agent(["a", "b", "c", "d"], max_steps=2) == ["step 1: a", "step 2: b"]
assert run_agent([]) == []
print("CASE-10 结案：Agent 步数受控")`,
    takeaways: [
      '循环次数要取「上限」和「真实长度」的较小值，别单信其中一个。',
      'Agent 的每一步都应该先判能不能走，再决定走不走、记不记 trace。',
      '边界用例（空列表、动作不足、动作超长）是最便宜的回归测试。',
    ],
  },
];
