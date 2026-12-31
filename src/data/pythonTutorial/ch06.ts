import type { TutorialChapter } from './types';

/** 第 6 章：Pydantic v2 数据校验，以及给 LLM 工具参数做自纠错。 */
export const CH06_PYDANTIC: TutorialChapter = {
  id: 'ch06-pydantic',
  number: 6,
  title: 'Pydantic v2 校验：把脏数据挡在业务之外',
  subtitle: 'BaseModel、Field 约束、field_validator、ValidationError，以及 Tool 参数自纠错',
  stage: '后端与并发',
  goal: '用 Pydantic v2 定义数据模型，让非法输入在入口就报错；并把校验错误回传给模型，让它自己把参数改对。',
  estimatedMinutes: 60,
  sections: [
    {
      heading: '1. BaseModel：数据进程序的第一道关卡',
      bullets: [
        '定义模型：class User(BaseModel): name: str / age: int，实例化时自动校验并类型转换。',
        '约束写在 Field 里：Field(min_length=2, max_length=20)、Field(ge=0, le=120)、Field(default=3)。',
        '导出数据用 model_dump()（变 dict）和 model_dump_json()（变 JSON 字符串）；从外部数据进用 model_validate(dict) 或 model_validate_json(str)。',
        '注意 v2 改名：parse_obj / parse_raw → model_validate / model_validate_json，.dict() → model_dump()，validator → field_validator 且必须加 @classmethod。',
        '校验失败抛 ValidationError，用 e.errors() 拿到每条的 loc（出错字段）和 msg（原因），这就是给用户或模型看的错误清单。',
        '嵌套模型直接声明类型即可：class Order(BaseModel): items: list[Item]，pydantic 会递归校验整个结构。',
      ],
    },
    {
      heading: '2. 自定义规则：field_validator 与默认值',
      bullets: [
        '字段级校验用 @field_validator("字段名") + @classmethod，抛 ValueError 就是校验失败，返回清洗后的值。',
        'mode="before" 在类型转换前跑，适合先加工输入（比如把 "a,b,c" 拆成 list）；默认 mode="after"。',
        '校验失败时，错误消息就是给模型看的纠错材料，所以要写人话：raise ValueError("邮箱必须包含 @")，别写 "invalid"。',
        '默认值用 Field(default_factory=list) 更安全，别在多个函数参数里共用同一个 list 对象。',
        '类型是有弹性的：int 字段收到 "3" 会自动转成 3；想禁止这种转换用 StrictInt 或 Field(strict=True)。',
      ],
    },
    {
      heading: '3. Tool 参数自纠错：把报错翻译成模型能改的话',
      bullets: [
        'LLM 调工具时给的 JSON 参数经常不合法：少了必填项、top_k 给成 99、枚举值拼错。直接用会炸，直接抛给用户更糟。',
        '标准套路：model_validate_json 校验 → 失败就把 e.errors() 拼成一句话，作为一条 user 消息追加进对话 → 让模型重发参数，最多重试 2~3 次。',
        '用 Literal["keyword", "vector"] 收窄取值，比在函数里手写 if 判断更早拦住错误。',
        '一定要有尝试次数上限，否则模型可能反复给出同样的错误参数，陷入死循环烧 token。',
        '这套逻辑对"工具参数"和"模型返回的 JSON 结构"完全通用：凡是模型产出的结构化数据，都要过一遍 Pydantic。',
      ],
    },
  ],
  examples: [
    {
      title: '模型 + 约束 + 校验错误清单',
      description: '需要先 pip install pydantic；保存成 pydantic_basic.py 后运行',
      code: `# pydantic_basic.py
from pydantic import BaseModel, Field, ValidationError, field_validator


class User(BaseModel):
    name: str = Field(min_length=2, max_length=20)
    age: int = Field(ge=0, le=120)
    email: str
    tags: list[str] = Field(default_factory=list)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        if "@" not in v:
            raise ValueError("邮箱必须包含 @")
        return v.lower()

    @field_validator("tags", mode="before")
    @classmethod
    def split_tags(cls, v):
        if isinstance(v, str):
            return [t.strip() for t in v.split(",") if t.strip()]
        return v


ok = User(name="小明", age=22, email="XM@Test.com", tags="python, sql")
print(ok.model_dump())
print(ok.model_dump_json())

try:
    User(name="小", age=-1, email="bad", tags="")
except ValidationError as e:
    for err in e.errors():
        print(err["loc"], err["msg"])
`,
      expectedOutput: `{'name': '小明', 'age': 22, 'email': 'xm@test.com', 'tags': ['python', 'sql']}
{"name":"小明","age":22,"email":"xm@test.com","tags":["python","sql"]}
('name',) String should have at least 2 characters
('age',) Input should be greater than or equal to 0
('email',) Value error, 邮箱必须包含 @
`,
      runCmd: 'python3 pydantic_basic.py',
    },
    {
      title: 'Tool 参数校验失败后让模型自己改对',
      description: '用一个假的 LLM 返回两次参数，第一次非法，第二次被自动纠正',
      code: `# tool_self_heal.py
from typing import Literal

from pydantic import BaseModel, Field, ValidationError


class SearchArgs(BaseModel):
    query: str = Field(min_length=1)
    top_k: int = Field(default=3, ge=1, le=10)
    mode: Literal["keyword", "vector"] = "vector"


FAKE_LLM_OUTPUTS = [
    '{"query": "", "top_k": 99}',                 # 第 1 次：参数不合法
    '{"query": "Python 异步", "top_k": 2}',       # 第 2 次：被纠错后重发
]


def run_tool(args: SearchArgs) -> str:
    return f"检索[{args.mode}] {args.query!r} 前{args.top_k}条"


corrections: list[str] = []
for attempt, raw in enumerate(FAKE_LLM_OUTPUTS, 1):
    try:
        args = SearchArgs.model_validate_json(raw)
    except ValidationError as e:
        brief = "; ".join(f"{x['loc'][0]}: {x['msg']}" for x in e.errors())
        print(f"第{attempt}次 参数非法 -> {brief}")
        corrections.append(f"参数校验失败，请修正后重新调用：{brief}")
        continue
    print(f"第{attempt}次 参数合法 -> {run_tool(args)}")
    break

print("回传给模型的纠错消息：", corrections)
`,
      expectedOutput: `第1次 参数非法 -> query: String should have at least 1 character; top_k: Input should be less than or equal to 10
第2次 参数合法 -> 检索[vector] 'Python 异步' 前2条
回传给模型的纠错消息： ['参数校验失败，请修正后重新调用：query: String should have at least 1 character; top_k: Input should be less than or equal to 10']
`,
      runCmd: 'python3 tool_self_heal.py',
    },
  ],
  pitfalls: [
    'v1 和 v2 写法混着抄：validator / parse_obj / .dict() 在 v2 已经废弃或报错，统一换成 field_validator（带 @classmethod）/ model_validate / model_dump。',
    '只写 try: ... except Exception 把校验错误吞掉，结果脏数据一路流到数据库才崩；应该只捕获 ValidationError 并把 e.errors() 打印或回传。',
    '模型返回的 JSON 直接 json.loads 就用，不做 Pydantic 校验：模型少给字段、给错枚举值是常态，一定要过模型层。',
    '自定义校验里写 raise ValueError("invalid") 这种没信息量的消息，模型看不懂也不知道怎么改；错误消息要写清楚缺什么、取值范围是什么。',
  ],
  exercises: [
    {
      id: 'ch06-ex1',
      title: '给订单模型加上约束',
      prompt:
        '定义 OrderItem（sku: str 非空、qty: int 范围 1~99、price: float 大于 0）和 Order（order_id: str、items: list[OrderItem]、coupon: str | None = None，并加一个计算属性 total）。构造一个合法订单打印 total，再构造一个数量为 0 的订单，捕获 ValidationError 打印出错字段。',
      hint: '计算属性用 @property；出错字段从 err["loc"] 里取，嵌套模型的 loc 会是 ("items", 0, "qty") 这种元组。',
      solution: `from pydantic import BaseModel, Field, ValidationError


class OrderItem(BaseModel):
    sku: str = Field(min_length=1)
    qty: int = Field(ge=1, le=99)
    price: float = Field(gt=0)


class Order(BaseModel):
    order_id: str
    items: list[OrderItem]
    coupon: str | None = None

    @property
    def total(self) -> float:
        return round(sum(i.qty * i.price for i in self.items), 2)


order = Order(
    order_id="A1001",
    items=[{"sku": "TEA-01", "qty": 2, "price": 19.9}, {"sku": "BREAD", "qty": 1, "price": 8.5}],
)
print("total =", order.total)

try:
    Order(order_id="A1002", items=[{"sku": "TEA-01", "qty": 0, "price": 19.9}])
except ValidationError as e:
    for err in e.errors():
        print(err["loc"], "->", err["msg"])
`,
      explanation:
        'Field(ge=1) 直接在模型层拦住 0 件这种脏数据，不用在业务里写 if；嵌套结构的 loc 是完整路径，能精确定位到第几个商品。',
    },
    {
      id: 'ch06-ex2',
      title: '给工具参数加纠错重试',
      prompt:
        '写一个 parse_tool_args(raw_list, attempts=2) 函数：raw_list 是一串模型给的 JSON 字符串，逐个用 model_validate_json 校验 ChatArgs(query: str, style: Literal["brief", "detail"])；一旦成功就返回 (args, 用掉的次数)，全部失败返回 (None, 错误消息列表)。',
      hint: '用 for + enumerate 控制次数，把每次的 ValidationError 转成字符串收进列表，成功后立刻 return。',
      solution: `from typing import Literal

from pydantic import BaseModel, Field, ValidationError


class ChatArgs(BaseModel):
    query: str = Field(min_length=1)
    style: Literal["brief", "detail"] = "brief"


def parse_tool_args(raw_list: list[str], attempts: int = 2):
    errors: list[str] = []
    for i, raw in enumerate(raw_list[:attempts], 1):
        try:
            return ChatArgs.model_validate_json(raw), i
        except ValidationError as e:
            errors.append(f"第{i}次：" + "; ".join(f"{x['loc'][0]} {x['msg']}" for x in e.errors()))
    return None, errors


raws = ['{"query": "讲下 GIL", "style": "verbose"}', '{"query": "讲下 GIL", "style": "detail"}']
args, info = parse_tool_args(raws)
print("成功参数:", args)
print("用掉次数:", info)

args, info = parse_tool_args(['{"query": "", "style": "verbose"}'])
print("失败信息:", info)
`,
      explanation:
        'Literal 会枚举不合法取值（"verbose" 不在枚举里）并指出错在哪，省掉手写判断；限制 attempts 是防止模型一直给错参数导致死循环。',
    },
  ],
};
