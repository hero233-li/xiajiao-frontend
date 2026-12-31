/** 第 1~5 章的交互数据：悬念 Hook + 逐帧图解 + 浏览器内可判题的练习。
 *  code / starterCode / testCode 全部只用标准库，保证在 Pyodide 里能直接跑通。
 */
import type { ChapterInteractive } from './interactiveTypes';

export const INTERACTIVE_PART1: ChapterInteractive[] = [
  /* ------------------------------ 第 1 章 ------------------------------ */
  {
    chapterId: 'ch01-basics',
    hook: {
      question: '把 student.get("phone", "没填") 改成 student["phone"]，运行会发生什么？',
      codeSnippet: `student = {"name": "小明", "age": 22}
print(student["phone"])`,
      options: [
        '打印 None，字典会给不存在的键补个默认值',
        '打印「没填」',
        "KeyError: 'phone' 直接崩掉，程序停在这一行",
        '打印空字符串',
      ],
      correctIndex: 2,
      reveal:
        'dict 用下标取值是「必须存在」语义，键不在就抛 KeyError 把程序打断；只有 .get(键, 默认值) 才会在缺失时返回默认值。本章的四大容器各有脾气：list 有序可重复、dict 按 key 取值、set 自动去重、tuple 建好就不许改。记住它们分别解决什么问题，比背方法名重要得多。',
    },
    stepper: {
      title: '一个小循环怎么算出购物车总价',
      subtitle: '跟着高亮看：累加器在循环外归零，每轮把「单价 × 数量」加进去',
      code: `cart = [("奶茶", 19.9, 2), ("面包", 8.5, 3)]

total = 0.0
for name, price, count in cart:
    subtotal = price * count
    total += subtotal
    print(f"{name} x {count} = {subtotal:.2f}")

print(f"总计 {total:.2f} 元，共 {len(cart)} 种商品")`,
      frames: [
        {
          title: '第 0 步：准备好数据，累加器归零',
          caption: 'cart 是一个 list，里面每个元素是 tuple；total 必须在循环外面先归零，写在循环里每轮都会被重置。',
          activeLines: [1, 3],
          state: [
            { label: 'cart', value: '2 个 tuple，共 2 种商品', accent: 'brand' },
            { label: 'total', value: '0.0' },
          ],
        },
        {
          title: '第 1 轮：奶茶 19.9 × 2',
          caption: 'for 里的三元解包把 tuple 直接拆成三个变量；算完小计后累加进 total，再打印这一行。',
          activeLines: [4, 5, 6, 7],
          state: [
            { label: 'name / price / count', value: '奶茶 / 19.9 / 2', accent: 'brand' },
            { label: 'subtotal', value: '39.80' },
            { label: 'total', value: '39.80', accent: 'ok' },
          ],
        },
        {
          title: '第 2 轮：面包 8.5 × 3',
          caption: '同一段代码再跑一遍，subtotal 被重新赋值，total 在老值上继续加。',
          activeLines: [4, 5, 6, 7],
          state: [
            { label: 'name / price / count', value: '面包 / 8.5 / 3', accent: 'brand' },
            { label: 'subtotal', value: '25.50' },
            { label: 'total', value: '65.30', accent: 'ok' },
          ],
        },
        {
          title: '循环结束：打印汇总',
          caption: '循环跑完后 total 里是累计值，len(cart) 直接给出商品种类数；f-string 里 :.2f 顺手控住小数位。',
          activeLines: [9],
          state: [
            { label: 'total', value: '65.30', accent: 'ok' },
            { label: 'len(cart)', value: '2' },
            { label: '最终输出', value: '总计 65.30 元，共 2 种商品', accent: 'brand' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch01-ex1',
        starterCode: `cart = [
    {"name": "奶茶", "price": 19.9, "count": 2},
    {"name": "面包", "price": 8.5, "count": 3},
    {"name": "咖啡", "price": 15.0, "count": 1},
]

total = 0.0  # 累加器必须在循环外归零

for item in cart:
    # TODO: 算小计 price * count
    # TODO: 累加到 total
    # TODO: 打印 f'{name} x {count} = {小计:.2f}'
    pass

print(f"总价 {total:.2f} 元，共 {len(cart)} 种商品")`,
        testCode: `assert 'total' in dir(), "没有找到 total 变量，先在循环里把总价算出来"
assert isinstance(total, (int, float)), f"total 应该是数字，现在是 {type(total).__name__}"
assert abs(total - 80.3) < 0.01, f"总价应为 80.30，实际是 {total}"
assert len(cart) == 3, "不要删改 cart 里的商品"
assert abs(cart[0]["price"] * cart[0]["count"] - 39.8) < 0.01, "第一项小计应为 39.80"
print("✅ 判题通过：总价累加正确，商品种类数也没问题")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch01-ex2',
        starterCode: `words = ["python", "sql", "python", "git", "sql", "python"]

counts = {}
# TODO: 遍历 words，用 counts.get(w, 0) + 1 累加

# TODO: 按次数从高到低打印，每行形如 python: 3
for word, n in sorted(counts.items(), key=lambda kv: kv[1], reverse=True):
    print(f"{word}: {n}")`,
        testCode: `assert 'counts' in dir(), "没有找到 counts 变量"
assert isinstance(counts, dict), f"counts 应该是 dict，现在是 {type(counts).__name__}"
expected = {"python": 3, "sql": 2, "git": 1}
assert counts == expected, f"统计结果不对：应为 {expected}，实际 {counts}"
order = [k for k, _ in sorted(counts.items(), key=lambda kv: kv[1], reverse=True)]
assert order == ["python", "sql", "git"], f"降序key应为 python/sql/git，实际 {order}"
print("✅ 判题通过：计数正确，降序排名也对")`,
        runnableInBrowser: true,
      },
    ],
  },

  /* ------------------------------ 第 2 章 ------------------------------ */
  {
    chapterId: 'ch02-control-func',
    hook: {
      question: '连续调用两次 add_tag()，第二次调用会打印什么？',
      codeSnippet: `def add_tag(tag, bucket=[]):
    bucket.append(tag)
    return bucket

print(add_tag("a"))
print(add_tag("b"))`,
      options: [
        "['a'] 和 ['b']，每次调用都拿到新的 list",
        "['a'] 和 ['a', 'b']，上一次的数据还在里面",
        "报错，默认参数不能是 list",
        "['a', 'b'] 和 ['a', 'b']",
      ],
      correctIndex: 1,
      reveal:
        '默认参数只在 def 执行的那一刻求值一次，之后所有调用共用同一个 list 对象，于是「上一轮的数据」被带进了下一轮。改成 bucket=None 再在函数里 if bucket is None: bucket = [] 才是正解。本章要练的就是这种「看起来能跑其实有坑」的地方：条件从严到宽写、命中就 return、默认参数别放可变对象。',
    },
    stepper: {
      title: '函数里的 if 链条怎么一行一行往下判',
      subtitle: '条件从严到宽排，命中立刻 return，后面的分支根本不会执行',
      code: `def grade(score: int) -> str:
    if score < 0 or score > 100:
        return "分数无效"
    if score >= 90:
        return "优秀"
    if score >= 60:
        return "及格"
    return "不及格"

print(grade(95), grade(72), grade(120))`,
      frames: [
        {
          title: '调用 grade(95)：函数对象只是被调用，没有返回值前什么都不算完',
          caption: '调用一次函数就开一个新的局部作用域，score 是这次调用专属的变量。',
          activeLines: [1, 9],
          state: [
            { label: 'score', value: '95', accent: 'brand' },
            { label: '返回值', value: '还没决定' },
          ],
        },
        {
          title: '第一个判断没过，第二个命中，立刻 return',
          caption: 'score >= 90 为真，return "优秀" 直接结束函数；即使后面还有两个 if 也不会执行。',
          activeLines: [4, 5],
          state: [
            { label: 'score < 0 or score > 100', value: 'False', accent: 'warn' },
            { label: 'score >= 90', value: 'True', accent: 'ok' },
            { label: '返回值', value: '优秀', accent: 'ok' },
          ],
        },
        {
          title: 'grade(72)：一路往下，停在 score >= 60',
          caption: '严的条件先判、宽的条件后判，就不用写一堆 elif 也不会判错区间。',
          activeLines: [6, 7],
          state: [
            { label: 'score', value: '72', accent: 'brand' },
            { label: 'score >= 90', value: 'False', accent: 'warn' },
            { label: 'score >= 60', value: 'True', accent: 'ok' },
            { label: '返回值', value: '及格', accent: 'ok' },
          ],
        },
        {
          title: 'grade(120)：非法输入在最前面就被挡掉',
          caption: '把边界校验放在最前面，后面所有分支就不用重复判断范围；函数没有 return 语句时会返回 None，这是另一个坑。',
          activeLines: [2, 3],
          state: [
            { label: 'score', value: '120', accent: 'brand' },
            { label: 'score > 100', value: 'True', accent: 'err' },
            { label: '返回值', value: '分数无效', accent: 'err' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch02-ex1',
        starterCode: `def grade(score: int) -> str:
    # 90 及以上「优秀」；75~89「良好」；60~74「及格」；60 以下「不及格」；
    # 超出 0~100 一律「分数无效」（记得先挡住非法输入）
    # TODO: 用 if + return 实现，条件从严到宽
    return ""


for s in [95, 80, 60, 45, 120]:
    print(f"{s} -> {grade(s)}")`,
        testCode: `assert 'grade' in dir(), "没有找到 grade 函数"
cases = [
    (95, "优秀"), (90, "优秀"),
    (89, "良好"), (75, "良好"),
    (74, "及格"), (60, "及格"),
    (59, "不及格"), (0, "不及格"),
    (-1, "分数无效"), (101, "分数无效"),
]
for score, want in cases:
    got = grade(score)
    assert got == want, f"grade({score}) 应返回 {want!r}，实际 {got!r}"
print("✅ 判题通过：四个档位 + 非法输入全部判对")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch02-ex2',
        starterCode: `students = [
    {"name": "小明", "score": 92},
    {"name": "小红", "score": 58},
    {"name": "小刚", "score": 76},
    {"name": "小美", "score": 88},
]


def pass_rate(students: list[dict], line: int = 60) -> float:
    # TODO: 空列表返回 0.0；否则返回及格率，round 保留两位
    return 0.0


# TODO: 用列表推导式取出所有不及格（< 60）学生的名字
failed = []

print("及格率", pass_rate(students))
print("不及格：", failed)
print("按 80 分算及格率", pass_rate(students, line=80))`,
        testCode: `assert 'pass_rate' in dir(), "没有找到 pass_rate 函数"
assert pass_rate(students) == 0.75, f"及格率应为 0.75（3/4），实际 {pass_rate(students)}"
assert pass_rate(students, line=80) == 0.5, f"按 80 分算应为 0.5（2/4），实际 {pass_rate(students, line=80)}"
assert pass_rate([]) == 0.0, f"空列表必须返回 0.0，实际 {pass_rate([])}"
assert pass_rate([{"name": "a", "score": 100}]) == 1.0, "全及格时及格率应为 1.0"
assert failed == ["小红"], f"不及格名单应为 ['小红']，实际 {failed}"
print("✅ 判题通过：及格率、默认参数、空列表保护和推导式都对")`,
        runnableInBrowser: true,
      },
    ],
  },

  /* ------------------------------ 第 3 章 ------------------------------ */
  {
    chapterId: 'ch03-oop-typing',
    hook: {
      question: '函数签名写着 name: str，但调用时传了 123，会发生什么？',
      codeSnippet: `def greet(name: str) -> str:
    return f"你好 {name}"

print(greet(123))`,
      options: [
        'TypeError：参数类型不对',
        '正常运行，打印「你好 123」',
        '打印 None',
        '自动把 123 转成字符串再校验，通过',
      ],
      correctIndex: 1,
      reveal:
        '类型注解只是给人和 mypy 看的说明书，Python 运行时完全不检查，运行时校验要靠 pydantic 或自己写 if。真正会在运行时生效的是「属性访问」和「方法调用」：只要对象有对应属性，鸭子类型就能过。本章的 Protocol 就是把这种鸭子类型写成可被静态检查的契约。',
    },
    stepper: {
      title: 'dataclass 加校验：先校验再改值',
      subtitle: '抛异常时对象状态必须保持干净，这是写业务类的第一条纪律',
      code: `@dataclass
class BankAccount:
    owner: str
    balance: float = 0.0

    def withdraw(self, amount: float) -> float:
        if amount > self.balance:
            raise ValueError("余额不足")
        self.balance -= amount
        return self.balance

acc = BankAccount(owner="小明", balance=100)
acc.withdraw(30)`,
      frames: [
        {
          title: '创建实例：@dataclass 自动生成 __init__',
          caption: '写两行字段声明，dataclass 就帮你生成 __init__ / __repr__ / __eq__，不用手写样板代码。',
          activeLines: [1, 2, 3, 4, 12],
          state: [
            { label: 'acc.owner', value: "'小明'", accent: 'brand' },
            { label: 'acc.balance', value: '100.0' },
          ],
        },
        {
          title: 'acc.withdraw(30)：进入方法，先过校验',
          caption: 'self 就是 acc 本身；30 > 100 不成立，校验通过，才允许往下改状态。',
          activeLines: [6, 7],
          state: [
            { label: 'self', value: 'acc（同一个对象）', accent: 'brand' },
            { label: 'amount', value: '30.0' },
            { label: 'amount > self.balance', value: 'False', accent: 'ok' },
          ],
        },
        {
          title: '扣减余额并返回新余额',
          caption: '改完属性再 return，调用方拿到的是扣减后的余额，而不是 None。',
          activeLines: [9, 10],
          state: [
            { label: 'self.balance', value: '70.0', accent: 'ok' },
            { label: '返回值', value: '70.0' },
          ],
        },
        {
          title: '再取 500：校验失败，对象保持干净',
          caption: '校验写在改值之前，所以 raise 的那一刻 acc.balance 还是 70.0，不会出现「钱扣了但没给」的脏状态。',
          activeLines: [7, 8],
          state: [
            { label: 'amount', value: '500.0', accent: 'err' },
            { label: 'amount > self.balance', value: 'True', accent: 'err' },
            { label: 'acc.balance', value: '仍是 70.0（没被改脏）', accent: 'ok' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch03-ex1',
        starterCode: `from dataclasses import dataclass


@dataclass
class BankAccount:
    owner: str
    balance: float = 0.0

    def __post_init__(self) -> None:
        # TODO: balance < 0 时 raise ValueError("余额不能为负")
        pass

    def deposit(self, amount: float) -> float:
        # TODO: amount <= 0 抛 ValueError；否则加到余额并返回新余额
        return self.balance

    def withdraw(self, amount: float) -> float:
        # TODO: amount <= 0 或超过余额都抛 ValueError；否则扣减并返回新余额
        return self.balance


acc = BankAccount(owner="小明", balance=100)
print("存入 50 后：", acc.deposit(50))
print("取出 30 后：", acc.withdraw(30))

try:
    acc.withdraw(500)
except ValueError as e:
    print("取款失败：", e)

print("最终余额：", acc.balance)`,
        testCode: `assert 'BankAccount' in dir(), "没有找到 BankAccount 类"

def expect_value_error(fn, hint):
    try:
        fn()
    except ValueError:
        return
    raise AssertionError(hint)

acc2 = BankAccount(owner="测试", balance=100)
got = acc2.deposit(50)
assert got == 150, f"deposit(50) 应返回新余额 150，实际 {got!r}"
got = acc2.withdraw(30)
assert got == 120, f"withdraw(30) 应返回新余额 120，实际 {got!r}"

expect_value_error(lambda: acc2.deposit(0), "deposit(0) 应该 raise ValueError")
expect_value_error(lambda: acc2.deposit(-10), "deposit(-10) 应该 raise ValueError")
expect_value_error(lambda: acc2.withdraw(0), "withdraw(0) 应该 raise ValueError")
expect_value_error(lambda: acc2.withdraw(9999), "余额不足应该 raise ValueError")
expect_value_error(lambda: BankAccount(owner="负", balance=-1), "balance 为负数时应在 __post_init__ 抛 ValueError")
assert acc2.balance == 120, f"抛异常时余额不能被改动，现在变成 {acc2.balance}"
print("✅ 判题通过：校验 + 存取款 + 异常时状态干净")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch03-ex2',
        starterCode: `from typing import Protocol


class Repo(Protocol):
    # TODO: 只写两个方法签名 add(name: str) -> None 和 all() -> list[str]
    ...


class ListRepo:
    # TODO: 内部用 list，保留顺序和重复；all() 要返回副本
    ...


class DedupRepo:
    # TODO: 内部用 set，all() 返回去重后按字母序排序的 list
    ...


def run(repo: Repo, names: list[str]) -> list[str]:
    # TODO: 逐个 add 后返回 repo.all()
    return []


print(run(ListRepo(), ["小明", "小红", "小明"]))
print(run(DedupRepo(), ["小明", "小红", "小明"]))`,
        testCode: `assert 'Repo' in dir(), "没有找到 Repo 协议"
assert getattr(Repo, "_is_protocol", False) is True, "Repo 应该用 typing.Protocol 定义"
for name in ("ListRepo", "DedupRepo", "run"):
    assert name in dir(), f"没有找到 {name}"

assert run(ListRepo(), ["小明", "小红", "小明"]) == ["小明", "小红", "小明"], "ListRepo 应保留顺序和重复"
assert run(DedupRepo(), ["小明", "小红", "小明"]) == ["小明", "小红"], "DedupRepo 应去重并按字母序返回"

lr = ListRepo()
lr.add("a")
snapshot = lr.all()
snapshot.append("X")
assert lr.all() == ["a"], "ListRepo.all() 必须返回副本，外部改它不能影响仓库内部"

dr = DedupRepo()
for n in ["b", "a", "b"]:
    dr.add(n)
assert dr.all() == ["a", "b"], f"DedupRepo.all() 应返回按字母序排好的列表，实际 {dr.all()}"
assert run(ListRepo(), []) == [], "没有名字时 run 应返回空列表"
print("✅ 判题通过：协议声明 + 两个实现 + 副本安全都对")`,
        runnableInBrowser: true,
      },
    ],
  },

  /* ------------------------------ 第 4 章 ------------------------------ */
  {
    chapterId: 'ch04-io-logging',
    hook: {
      question: 'json.dump(users, f) 不写 ensure_ascii=False，文件里的中文会变成什么？',
      codeSnippet: `with open("users.json", "w", encoding="utf-8") as f:
    json.dump(users, f)   # 没有 ensure_ascii=False`,
      options: [
        '原样中文，文件里就是「小明」',
        '变成 \\u5c0f\\u660e 这样的转义串',
        '直接报 UnicodeEncodeError',
        '中文被丢掉，只剩英文和数字',
      ],
      correctIndex: 1,
      reveal:
        'json.dump 默认 ensure_ascii=True，会把所有非 ASCII 字符转成 \\uXXXX 转义，文件本身是合法 JSON 但人完全没法看、排查问题时也很难受。加上 ensure_ascii=False 并始终显式写 encoding="utf-8"，才是不坑未来的自己。本章还有一个重点：异常要收窄、finally 一定执行。',
    },
    stepper: {
      title: 'try / except / else / finally 的执行顺序',
      subtitle: '把坏 JSON 读进来看：只有 except 里声明的那类异常会被捕获，finally 无论如何都跑',
      code: `import json
from pathlib import Path

bad = Path("bad.json")
bad.write_text('{"timeout": 5', encoding="utf-8")   # 故意少一个右括号

try:
    cfg = json.loads(bad.read_text(encoding="utf-8"))
except json.JSONDecodeError as e:
    print("格式错误：", e)
else:
    print("读取成功：", cfg)
finally:
    print("读取结束")`,
      frames: [
        {
          title: '先把一个坏 JSON 写进文件',
          caption: 'pathlib 的 write_text 一行搞定「创建 + 写入 + 关文件」，encoding 一定要显式写。',
          activeLines: [1, 2, 4, 5],
          state: [
            { label: 'bad', value: 'Path("bad.json")', accent: 'brand' },
            { label: '文件内容', value: '{"timeout": 5', accent: 'warn' },
          ],
        },
        {
          title: '进入 try：读文件再解析',
          caption: 'read_text 正常返回字符串，问题出在 json.loads 这一步——它发现结构不完整就抛异常。',
          activeLines: [7, 8],
          state: [
            { label: 'read_text()', value: '{"timeout": 5', accent: 'warn' },
            { label: 'json.loads()', value: 'raise JSONDecodeError', accent: 'err' },
          ],
        },
        {
          title: '只捕获 JSONDecodeError',
          caption: '异常类型对上了，打印原因；同时 else 分支被跳过，因为 else 只在 try 没抛异常时执行。',
          activeLines: [9, 10],
          state: [
            { label: 'e', value: "Expecting ',' delimiter: line 1 column 14", accent: 'err' },
            { label: 'else 分支', value: '未执行', accent: 'warn' },
          ],
        },
        {
          title: 'finally 无条件执行',
          caption: '不管是成功、失败还是被捕获，finally 都会跑；把「关闭资源」放进 finally（或直接 with）才不会泄漏。',
          activeLines: [13, 14],
          state: [
            { label: 'finally', value: '无论成功失败都执行', accent: 'ok' },
            { label: '打印内容', value: '读取结束', accent: 'brand' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch04-ex1',
        starterCode: `import json
from pathlib import Path

users = [
    {"name": "小明", "age": 22},
    {"name": "小红", "age": 25},
    {"name": "小刚", "age": 19},
]

out_dir = Path("output")
# TODO: 建目录（parents=True, exist_ok=True）
path = out_dir / "users.json"
# TODO: 写入 JSON：ensure_ascii=False, indent=2

# TODO: 读回来，算平均年龄（保留一位小数）存进 avg_age
avg_age = 0.0

print(f"共 {len(users)} 人，平均年龄 {avg_age:.1f} 岁")
print("文件位置：", path.resolve())`,
        testCode: `import json
from pathlib import Path

path = Path("output") / "users.json"
assert path.exists(), "没有找到 output/users.json，请确认用 Path('output').mkdir(parents=True, exist_ok=True) 建了目录并写入文件"
raw = path.read_text(encoding="utf-8")
data = json.loads(raw)
assert isinstance(data, list), f"users.json 顶层应是 JSON 数组，实际是 {type(data).__name__}"
assert len(data) == 3, f"应该存 3 个用户，实际 {len(data)} 个"
assert data[0] == {"name": "小明", "age": 22}, f"第一个用户内容不对：{data[0]}"
assert "小明" in raw, "文件里没有中文原文，说明 json.dump 少了 ensure_ascii=False"
assert "\\n  " in raw, "看不到缩进，说明 json.dump 少了 indent=2"
assert 'avg_age' in dir(), "没有找到 avg_age 变量"
assert abs(avg_age - 22.0) < 0.05, f"平均年龄应为 22.0，实际 {avg_age}"
print("✅ 判题通过：写文件读回来都正确，中文没乱码，平均值也对")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch04-ex2',
        starterCode: `import json
from pathlib import Path


class ConfigError(Exception):
    """配置读取相关的业务异常。"""


def load_config(path: Path) -> dict:
    # TODO: 文件不存在 -> raise ConfigError(f"配置文件不存在: {path}")
    # TODO: JSON 解析失败 -> raise ConfigError(...) from e
    # TODO: 顶层不是 JSON 对象 -> raise ConfigError(...)
    return {}


good = Path("good.json")
good.write_text('{"timeout": 5, "retry": 3}', encoding="utf-8")

for p in [good, Path("missing.json")]:
    try:
        cfg = load_config(p)
    except ConfigError as e:
        print("读取失败：", e)
    else:
        print("读取成功：", cfg)
    finally:
        print("读取结束：", p.name)`,
        testCode: `import json
from pathlib import Path

assert 'ConfigError' in dir(), "没有找到 ConfigError 异常类"
assert issubclass(ConfigError, Exception), "ConfigError 应该继承 Exception"
assert 'load_config' in dir(), "没有找到 load_config 函数"

good = Path("_grader_good.json")
good.write_text('{"timeout": 5, "retry": 3}', encoding="utf-8")
cfg = load_config(good)
assert cfg == {"timeout": 5, "retry": 3}, f"合法配置应返回 dict，实际 {cfg!r}"

bad = Path("_grader_bad.json")
bad.write_text('{"timeout": 5', encoding="utf-8")
try:
    load_config(bad)
except ConfigError:
    pass
else:
    raise AssertionError("JSON 解析失败时应该 raise ConfigError")

arr = Path("_grader_arr.json")
arr.write_text('[1, 2, 3]', encoding="utf-8")
try:
    load_config(arr)
except ConfigError:
    pass
else:
    raise AssertionError("顶层不是 JSON 对象时应该 raise ConfigError")

try:
    load_config(Path("_grader_missing.json"))
except ConfigError:
    pass
else:
    raise AssertionError("文件不存在时应该 raise ConfigError")

print("✅ 判题通过：四种情况都按预期抛出了 ConfigError")`,
        runnableInBrowser: true,
      },
    ],
  },

  /* ------------------------------ 第 5 章 ------------------------------ */
  {
    chapterId: 'ch05-eng-tooling',
    hook: {
      question: '环境里 DEBUG=false，那么 bool(os.environ.get("DEBUG")) 的结果是？',
      codeSnippet: `# .env.example
# DEBUG=false

import os
print(bool(os.environ.get("DEBUG")))`,
      options: [
        'False —— 字符串 "false" 会被自动识别成假值',
        'True —— 非空字符串在 Python 里都是真',
        '报错：需要先转成 bool 类型',
        'None',
      ],
      correctIndex: 1,
      reveal:
        'bool("false") 是 True，因为「真值」判断只看对象是否为空，不看你写的是不是那个英文单词。读布尔型配置必须显式比对：raw.lower() in {"1", "true", "yes"}。本章还有两个工程习惯：配置只从环境变量进（代码里不许出现密钥），以及用 pytest 把「我记得要这么写」变成「每次都自动验证」。',
    },
    stepper: {
      title: 'slugify：strip → lower → split → join',
      subtitle: '四步走完，空格、大小写、空输入三种边界全部自动处理',
      code: `def slugify(title: str) -> str:
    cleaned = title.strip()
    parts = cleaned.lower().split()
    return "-".join(parts)

print(slugify("  Hello   World "))`,
      frames: [
        {
          title: '第 1 步：strip() 去掉首尾空格',
          caption: '用户输入常带前后空格，先 strip 掉，中间的空格留给下一步处理。',
          activeLines: [1, 2],
          state: [
            { label: 'title', value: '"  Hello   World "', accent: 'brand' },
            { label: 'cleaned', value: '"Hello   World"' },
          ],
        },
        {
          title: '第 2 步：lower() + split() 切词',
          caption: 'split() 不带参数时按任意连续空白切分，还会丢掉空串——这就是「多个空格压成一个分隔符」的来源。',
          activeLines: [3],
          state: [
            { label: 'cleaned.lower()', value: '"hello   world"' },
            { label: 'parts', value: "['hello', 'world']（长度 2）", accent: 'ok' },
          ],
        },
        {
          title: '第 3 步：join 拼回字符串',
          caption: 'join 是 list → str 的标准写法，比在循环里 += 拼字符串快得多。',
          activeLines: [4],
          state: [
            { label: '"-".join(parts)', value: '"hello-world"', accent: 'ok' },
            { label: '返回值', value: 'hello-world', accent: 'brand' },
          ],
        },
        {
          title: '边界：全是空格时返回空字符串',
          caption: '"   ".split() 得到 []，"-".join([]) 得到 ""，空输入不用写特判；这正是这四步顺序的妙处。',
          activeLines: [1, 2, 3, 4, 6],
          state: [
            { label: 'title', value: '"   "', accent: 'warn' },
            { label: 'parts', value: '[]' },
            { label: '返回值', value: '""（空字符串，不是 "-"）', accent: 'ok' },
          ],
        },
      ],
    },
    challenges: [
      {
        exerciseId: 'ch05-ex1',
        starterCode: `def slugify(title: str) -> str:
    # TODO: 去掉首尾空格 -> 转小写 -> 连续空白压成一个 "-"
    # 全是空格或空字符串时返回 ""
    return title


# 浏览器里没有 pytest，先用等价断言自测；
# 在本地把同样四类输入写进 test_utils.py，用 pytest 再跑一遍
assert slugify("Hello World") == "hello-world"
assert slugify("  Hello   World ") == "hello-world"
assert slugify("   ") == ""
assert slugify("PYTHON TUTORIAL") == "python-tutorial"
print("本地四类输入全部通过")`,
        testCode: `assert 'slugify' in dir(), "没有找到 slugify 函数"
cases = [
    ("Hello World", "hello-world"),
    ("  Hello   World ", "hello-world"),
    ("   ", ""),
    ("", ""),
    ("PYTHON TUTORIAL", "python-tutorial"),
    ("a b c", "a-b-c"),
    ("FastAPI  SSE 流式", "fastapi-sse-流式"),
]
for raw, want in cases:
    got = slugify(raw)
    assert got == want, f"slugify({raw!r}) 应返回 {want!r}，实际 {got!r}"
print("✅ 判题通过：普通句子、多余空格、空输入、全大写全对")`,
        runnableInBrowser: true,
      },
      {
        exerciseId: 'ch05-ex2',
        starterCode: `import os


def load_config() -> dict:
    # TODO: DATABASE_URL 必填，缺失 raise RuntimeError("缺少环境变量 DATABASE_URL")
    # TODO: APP_ENV 默认 "dev"
    # TODO: DEBUG："1" / "true" / "yes" 视为 True，其它为 False
    return {}


# .env.example 的内容（本地项目里写成文件，代码里绝不出现真实密钥）：
# APP_ENV=dev
# DATABASE_URL=postgresql://user:password@localhost:5432/app
# DEBUG=false

os.environ["APP_ENV"] = "prod"
os.environ["DATABASE_URL"] = "postgresql://localhost/app"
os.environ["DEBUG"] = "true"
print(load_config())`,
        testCode: `import os

assert 'load_config' in dir(), "没有找到 load_config 函数"

def unset(key):
    if key in os.environ:
        del os.environ[key]

saved = {k: os.environ.get(k) for k in ("APP_ENV", "DATABASE_URL", "DEBUG")}
try:
    os.environ["APP_ENV"] = "prod"
    os.environ["DATABASE_URL"] = "postgresql://localhost/app"
    os.environ["DEBUG"] = "true"
    cfg = load_config()
    assert cfg.get("app_env") == "prod", f"app_env 应取 APP_ENV，实际 {cfg.get('app_env')!r}"
    assert cfg.get("database_url") == "postgresql://localhost/app", "database_url 应返回环境变量原值"
    assert cfg.get("debug") is True, f"DEBUG=true 时 debug 应为 True，实际 {cfg.get('debug')!r}"

    os.environ["DEBUG"] = "false"
    assert load_config().get("debug") is False, "DEBUG=false 时 debug 必须是 False（别用 bool(字符串)）"

    os.environ["DEBUG"] = "1"
    assert load_config().get("debug") is True, "DEBUG=1 时 debug 应为 True"

    unset("DATABASE_URL")
    try:
        load_config()
    except RuntimeError as e:
        assert "DATABASE_URL" in str(e), f"RuntimeError 消息里要写明 DATABASE_URL，实际：{e}"
    else:
        raise AssertionError("缺少 DATABASE_URL 时应该 raise RuntimeError")

    unset("APP_ENV")
    os.environ["DATABASE_URL"] = "sqlite:///:memory:"
    os.environ["DEBUG"] = "no"
    cfg = load_config()
    assert cfg.get("app_env") == "dev", f"APP_ENV 没设时应默认 dev，实际 {cfg.get('app_env')!r}"
    assert cfg.get("debug") is False, "DEBUG=no 时 debug 应为 False"
finally:
    for k, v in saved.items():
        if v is None:
            unset(k)
        else:
            os.environ[k] = v

print("✅ 判题通过：必填校验 + 布尔解析 + 默认值全对")`,
        runnableInBrowser: true,
      },
    ],
  },
];
