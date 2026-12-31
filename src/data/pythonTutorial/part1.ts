import type { TutorialChapter } from './types';

/** 第 1 到 5 章：环境与语法底座，面向零基础，只讲干活要用的 80/20。 */
export const PYTHON_TUTORIAL_PART1: TutorialChapter[] = [
  {
    id: 'ch01-basics',
    number: 1,
    title: '把 Python 跑起来，认识变量和四大容器',
    subtitle: 'uv/venv 隔离环境、python3 运行脚本、f-string、list/dict/set/tuple',
    stage: '零基础入门',
    goal: '在自己电脑上建一个干净的虚拟环境，跑通第一个 .py 脚本，并且会用 list / dict / set / tuple 存取数据。',
    estimatedMinutes: 70,
    sections: [
      {
        heading: '1. 装环境：三步跑通第一个脚本',
        bullets: [
          '装 Python：官网下 3.12，装完在终端敲 python3 --version，能打印版本号就成。',
          '建项目目录：mkdir my-python && cd my-python，后面所有练习都放这里面。',
          '建虚拟环境：python3 -m venv .venv，再 source .venv/bin/activate（Windows 敲 .venv\\Scripts\\activate）。提示符前出现 (.venv) 才算进环境。',
          '更省事用 uv：curl -LsSf https://astral.sh/uv/install.sh | sh 装好，uv venv 建环境，uv pip install requests 装包，比 pip 快很多。',
          '依赖只装在当前虚拟环境里，删掉 .venv 文件夹等于一键重置，不会污染系统 Python。',
          '运行脚本：python3 hello.py。别在交互式 python3 里敲长代码，写完存成文件再跑。',
        ],
      },
      {
        heading: '2. 变量和 f-string：就是给值起个名字',
        bullets: [
          '变量不用声明类型：name = "小明" 直接赋值，Python 自己判断这是字符串。',
          '常用类型就几个：str 文本、int 整数、float 小数、bool 真假（True / False，首字母大写）、None 空。',
          '拼字符串一律用 f-string：f"你好{name}"，花括号里能直接算，f"{price * 2:.2f}" 顺手保留两位小数。',
          '类型转换：int("18")、str(18)、float("3.5")。input()、文件、接口拿到的都是字符串，要算数先转。',
          '变量名用小写下划线 user_name，别写 userName，也别拿 list、type、id 这些内置名当变量名。',
        ],
      },
      {
        heading: '3. 四大容器：先记住各自干啥用',
        bullets: [
          'list 列表：有序、可改、可重复，[1, 2, 3]。用得最多，append 加、remove 删、[0] 取第一个、[-1] 取最后一个、[1:3] 切片。',
          'dict 字典：键值对，{"name": "小明"}。取值用 d["name"]，键可能不存在时用 d.get("phone", "没填") 给默认值，不报错。',
          'set 集合：自动去重、没有顺序，{"a", "b"}。适合去重和判断在不在，"python" in tags 比 list 快得多。',
          'tuple 元组：有序但不可改，(3, 5)。适合固定不变的一组值，比如坐标、函数返回多个值。',
          '打印 set 的顺序不固定，每次运行都可能不一样；要稳定输出就 print(sorted(tags))。',
        ],
      },
      {
        heading: '4. 每天都要用到的容器小抄',
        bullets: [
          'list：append 加末尾、insert 插位置、pop 取末尾、remove 按值删、len 求长度、sum/max/min 做统计。',
          'dict：d.keys() / d.values() / d.items() 拿三视图，for k, v in d.items() 是遍历字典的标准写法。',
          'dict 里塞 list 是最常见的数据形状：{"name": "小明", "skills": ["python", "sql"]}，接口返回基本都是这样。',
          'in 判断对四种容器和字符串都能用：if "python" in skills。',
        ],
      },
    ],
    examples: [
      {
        title: '第一个脚本：变量、f-string 和 list',
        description: '保存成 hello.py，终端执行 python3 hello.py',
        code: `# hello.py
name = "小明"
age = 22
city = "上海"
price = 19.9

print(f"我叫{name}，{age}岁，在{city}")
print(f"明年我{age + 1}岁")
print(f"两杯奶茶 {price * 2:.2f} 元")

skills = ["python", "sql", "git"]
skills.append("fastapi")
skills.remove("git")
print(skills)
print(f"一共 {len(skills)} 个技能，第一个是 {skills[0]}，最后一个是 {skills[-1]}")
print("python" in skills)
`,
        expectedOutput: `我叫小明，22岁，在上海
明年我23岁
两杯奶茶 39.80 元
['python', 'sql', 'fastapi']
一共 3 个技能，第一个是 python，最后一个是 fastapi
True
`,
        runCmd: 'python3 hello.py',
      },
      {
        title: 'dict / set / tuple 一把过',
        description: '保存成 containers.py，重点看 get、sorted 和 items 遍历',
        code: `# containers.py
student = {"name": "小明", "age": 22, "city": "上海"}
student["age"] = 23                  # 改
student["email"] = "xm@test.com"     # 增
print(student)
print(student.get("phone", "没填"))  # 键不存在也不报错
print(list(student.keys()))

tags = {"python", "sql", "python"}   # 重复的 python 自动去掉
tags.add("git")
print(sorted(tags))
print("sql" in tags)

point = (3, 5)
x, y = point                         # 解包
print(f"x={x}, y={y}")

scores = [88, 92, 75, 92]
print(sum(scores), max(scores), len(scores))
print(scores[1:3])

for k, v in student.items():
    print(k, "->", v)
`,
        expectedOutput: `{'name': '小明', 'age': 23, 'city': '上海', 'email': 'xm@test.com'}
没填
['name', 'age', 'city', 'email']
['git', 'python', 'sql']
True
x=3, y=5
347 92 4
[92, 75]
name -> 小明
age -> 23
city -> 上海
email -> xm@test.com
`,
        runCmd: 'python3 containers.py',
      },
    ],
    pitfalls: [
      '在交互式 python3 里敲代码，退出就没了；练习一律写文件再 python3 xxx.py 运行。',
      'pip install 报 externally-managed-environment：说明没进虚拟环境，先 source .venv/bin/activate。',
      'd["phone"] 键不存在会直接 KeyError 崩掉，拿不准的键用 d.get("phone", "默认值")。',
      'set 不能下标取值也没有顺序，需要按顺序就用 list 或 sorted()。',
      '只有一个元素的 tuple 要写 (5,)，写成 (5) 只是一个带括号的数字 5。',
      'input() 和接口里的数字都是字符串，"18" + 1 会报错，要先 int("18") + 1。',
    ],
    exercises: [
      {
        id: 'ch01-ex1',
        title: '统计购物车总价',
        prompt:
          '给定 cart = [{"name": "奶茶", "price": 19.9, "count": 2}, {"name": "面包", "price": 8.5, "count": 3}, {"name": "咖啡", "price": 15.0, "count": 1}]。遍历它，每行打印「商品 x 数量 = 小计」（小计保留两位小数），最后打印总价和商品种类数。',
        hint: '用 for 遍历 list，每项用 item["price"] * item["count"] 算小计，累加到一个在循环外归零的变量里。',
        solution: `cart = [
    {"name": "奶茶", "price": 19.9, "count": 2},
    {"name": "面包", "price": 8.5, "count": 3},
    {"name": "咖啡", "price": 15.0, "count": 1},
]

total = 0.0
for item in cart:
    subtotal = item["price"] * item["count"]
    total += subtotal
    print(f'{item["name"]} x {item["count"]} = {subtotal:.2f}')

print(f"总价 {total:.2f} 元，共 {len(cart)} 种商品")
`,
        explanation:
          '累加变量必须在循环外先归零；f-string 里用 {subtotal:.2f} 控制小数位，不然价格会出现 39.800000000000004 这种脏数据。',
      },
      {
        id: 'ch01-ex2',
        title: '用 dict 数出每个词出现几次',
        prompt:
          '给定 words = ["python", "sql", "python", "git", "sql", "python"]，用 dict 统计每个词出现次数，最后按次数从高到低打印，每行形如 python: 3。',
        hint: '用 counts.get(w, 0) + 1 累加；排序用 sorted(counts.items(), key=lambda kv: kv[1], reverse=True)。',
        solution: `words = ["python", "sql", "python", "git", "sql", "python"]

counts = {}
for w in words:
    counts[w] = counts.get(w, 0) + 1

for word, n in sorted(counts.items(), key=lambda kv: kv[1], reverse=True):
    print(f"{word}: {n}")
`,
        explanation:
          'counts.get(w, 0) 保证第一次见到某个词时不会 KeyError；sorted 的 key 决定按什么排，reverse=True 就是降序。',
      },
    ],
  },
  {
    id: 'ch02-control-func',
    number: 2,
    title: '流程控制和函数：让代码会判断、能复用',
    subtitle: 'if/elif/else、for/while、列表与字典推导式、函数、默认参数坑、*args/**kwargs',
    stage: '零基础入门',
    goal: '会写判断和循环，能把重复代码收成函数，并且知道默认参数为什么不能写可变对象。',
    estimatedMinutes: 80,
    sections: [
      {
        heading: '1. 判断：if / elif / else',
        bullets: [
          '条件不用括号，冒号不能少：if score >= 60: 换行后缩进 4 个空格写要执行的事。',
          '缩进就是语法，同一层必须对齐；Tab 和空格混用会报 IndentationError。',
          '多分支用 elif 从上往下判断，命中一个就不再往下走，所以条件从严到宽排。',
          '判空写 if not data:（空 list、空 dict、空字符串、None 都算假），比 if data == [] 省事。',
          '逻辑运算直接用 and / or / not，别写 && || !。',
        ],
      },
      {
        heading: '2. 循环：for 处理一批，while 处理不知道转几次',
        bullets: [
          'for item in items 能遍历 list / dict / set / 字符串，是绝对主力。',
          '要下标用 enumerate(items, start=1)，别自己维护计数器。',
          'while 一定要让条件最终变假，否则死循环只能 Ctrl+C 停。',
          'break 跳出整个循环，continue 跳过这一次；for 的 else 子句很少用，知道有这回事就行。',
        ],
      },
      {
        heading: '3. 推导式：一行替代 5 行 append',
        bullets: [
          '过滤：[x for x in nums if x > 10]；转换：[x * 2 for x in nums]。',
          '字典推导：{name: score for name, score in pairs}。',
          '嵌套超过两层就老实写 for 循环，可读比短更重要。',
        ],
      },
      {
        heading: '4. 函数：把重复代码收起来',
        bullets: [
          'def 函数名(参数): 换行缩进写逻辑，return 返回结果；不写 return 就返回 None。',
          '类型注解随手加：def total_price(price: float, count: int) -> float:，不影响运行，但 IDE 会帮你查错。',
          '默认参数必须写在最后：def greet(name: str, greeting: str = "你好") 可以，反过来不行。',
          '默认参数别写可变对象：def add(item, bucket=[]) 里的 bucket 是所有调用共用的同一个 list，要写 bucket=None 再在函数里判空新建。',
          '*args 收多余的位置参数（元组），**kwargs 收多余的关键字参数（字典），写工具函数时常用。',
          '函数只做一件事，超过 30 行就该拆；函数里别 print，把结果 return 出去让调用方决定怎么输出。',
        ],
      },
    ],
    examples: [
      {
        title: '判断、循环和推导式',
        description: '保存成 control.py 运行，注意 if/elif 的从严到宽顺序',
        code: `# control.py
scores = {"小明": 92, "小红": 58, "小刚": 76, "小美": 88}

passed = []
for name, score in scores.items():
    if score >= 90:
        level = "优秀"
    elif score >= 75:
        level = "良好"
    elif score >= 60:
        level = "及格"
    else:
        level = "不及格"
    print(f"{name} {score} 分 -> {level}")
    if score >= 60:
        passed.append(name)

print("及格人数：", len(passed))
print("及格名单：", passed)

high = [name for name, s in scores.items() if s >= 80]
print("80 分以上：", high)

doubled = [s * 2 for s in scores.values()]
print("分数翻倍：", doubled)

total = 0
while total < 100:
    total += 40
print("while 累加到：", total)
`,
        expectedOutput: `小明 92 分 -> 优秀
小红 58 分 -> 不及格
小刚 76 分 -> 良好
小美 88 分 -> 良好
及格人数： 3
及格名单： ['小明', '小刚', '小美']
80 分以上： ['小明', '小美']
分数翻倍： [184, 116, 152, 176]
while 累加到： 120
`,
        runCmd: 'python3 control.py',
      },
      {
        title: '函数、默认参数坑和 *args/**kwargs',
        description: '保存成 funcs.py 运行，重点看 add_tag 为什么用 None 而不是 []',
        code: `# funcs.py
def avg(numbers: list[float]) -> float:
    """求平均数，空列表返回 0.0。"""
    if not numbers:
        return 0.0
    return sum(numbers) / len(numbers)


print(avg([80, 90, 100]))
print(avg([]))


def add_tag(tag: str, tags: list[str] | None = None) -> list[str]:
    """默认参数写 None，避免多次调用共用同一个 list。"""
    if tags is None:
        tags = []
    tags.append(tag)
    return tags


print(add_tag("python"))
print(add_tag("sql"))


def order_summary(*items: str, **extra: str) -> str:
    parts = ["、".join(items)]
    for k, v in extra.items():
        parts.append(f"{k}={v}")
    return " | ".join(parts)


print(order_summary("奶茶", "面包", user="小明", note="少冰"))
`,
        expectedOutput: `90.0
0.0
['python']
['sql']
奶茶、面包 | user=小明 | note=少冰
`,
        runCmd: 'python3 funcs.py',
      },
    ],
    pitfalls: [
      '缩进错了：同一层统一用 4 个空格，别和 Tab 混用。',
      '默认参数写 bucket=[]：第一次调用塞进去的数据第二次还在，改成 bucket=None。',
      '函数里 print 完不 return，调用方拿到的永远是 None。',
      'list[float] | None 这种写法要 Python 3.10 以上；老环境用 from typing import Optional 写 Optional[list[float]]。',
      'while 里忘了改条件，程序卡死，只能 Ctrl+C。',
      '循环里反复 += 拼大字符串很慢，收集到 list 再 "".join(...) 一次拼完。',
    ],
    exercises: [
      {
        id: 'ch02-ex1',
        title: '给成绩打等级的函数',
        prompt:
          '写函数 grade(score: int) -> str：90 及以上返回「优秀」，75 到 89 返回「良好」，60 到 74 返回「及格」，60 以下返回「不及格」，超出 0 到 100 返回「分数无效」。然后遍历 [95, 80, 60, 45, 120]，每行打印形如 95 -> 优秀。',
        hint: '用 if 从上往下从严到宽判断，命中就 return；非法输入先用一个 if 挡掉。',
        solution: `def grade(score: int) -> str:
    if score < 0 or score > 100:
        return "分数无效"
    if score >= 90:
        return "优秀"
    if score >= 75:
        return "良好"
    if score >= 60:
        return "及格"
    return "不及格"


for s in [95, 80, 60, 45, 120]:
    print(f"{s} -> {grade(s)}")
`,
        explanation:
          '条件从严到宽排、命中就 return，省掉一串 elif；先把非法输入挡在前面，后面的边界判断就不用重复写。',
      },
      {
        id: 'ch02-ex2',
        title: '用函数和推导式统计及格率',
        prompt:
          '给定 students 列表（4 个 dict，含 name 和 score）。写函数 pass_rate(students, line=60) 返回及格率（0 到 1 的小数，用 round 保留两位，空列表返回 0.0），再用推导式取出所有不及格学生的名字，打印及格率和不及格名单。',
        hint: '函数里用 len([s for s in students if s["score"] >= line]) / len(students)，空列表要提前 return 0.0 防止除以 0。',
        solution: `students = [
    {"name": "小明", "score": 92},
    {"name": "小红", "score": 58},
    {"name": "小刚", "score": 76},
    {"name": "小美", "score": 88},
]


def pass_rate(students: list[dict], line: int = 60) -> float:
    if not students:
        return 0.0
    passed = [s for s in students if s["score"] >= line]
    return round(len(passed) / len(students), 2)


failed = [s["name"] for s in students if s["score"] < 60]
print("及格率", pass_rate(students))
print("不及格：", failed)
print("按 80 分算及格率", pass_rate(students, line=80))
`,
        explanation:
          '默认参数 line=60 让调用方想改分数线时只传一个数字就行；空列表先返回 0.0，避免 ZeroDivisionError。',
      },
    ],
  },
  {
    id: 'ch03-oop-typing',
    number: 3,
    title: '面向对象和类型注解：脚本变大后的秩序',
    subtitle: 'class、@dataclass、方法与封装、str | None、list[dict]、Protocol 类型契约',
    stage: '工程化底座',
    goal: '把散落的一堆 dict 和函数收成 class，并用类型注解让 IDE 和 mypy 在运行前就拦下低级错误。',
    estimatedMinutes: 90,
    sections: [
      {
        heading: '1. 什么时候该用 class',
        bullets: [
          '数据和操作数据的行为总是成对出现时：一堆 user 字典加一堆操作 user 的函数，就该收成 User 类。',
          '数据形状固定时用 @dataclass：不用手写 __init__，自动带 __repr__，打印出来一眼看清内容。',
          '方法第一个参数永远是 self，它就是这个对象自己。',
          '__init__ 只负责初始化属性，别在里面做网络请求、读大文件这类慢事。',
        ],
      },
      {
        heading: '2. @dataclass：九成场景够用',
        bullets: [
          'from dataclasses import dataclass，类上加 @dataclass，字段直接写类型注解：name: str、age: int = 0。',
          '有默认值的字段必须排在没默认值的后面。',
          'frozen=True 变成不可修改，order=True 让对象可以比较大小。',
          '校验逻辑放进 __post_init__，对象一创建出来就是合法的，省掉到处 if 判断。',
        ],
      },
      {
        heading: '3. 封装：不是什么都往外露',
        bullets: [
          '下划线开头 _cache 表示内部用别碰，这是团队约定不是语法强制。',
          '先别学继承和抽象基类，组合（一个类里放另一个类的实例）能解决大部分问题。',
          '一个类超过 300 行、方法十几二十个，就是该拆的信号。',
        ],
      },
      {
        heading: '4. 类型注解：写给人看，也给工具看',
        bullets: [
          '基础写法：def f(items: list[dict[str, str]], limit: int = 10) -> list[str]:。',
          '可能为空写 str | None，函数里先 if x is None: 处理掉再往下用。',
          '内置容器直接写 list[str] / dict[str, int]（Python 3.9 以上），不用再从 typing 里 import List。',
          'Protocol 定义「只要有这个方法就算合格」的契约，比继承松：class Notifier(Protocol): 里面只写方法签名。',
          '写完跑 mypy src 或 pyright，能提前发现传错类型；注解不影响运行速度，也不做运行时校验。',
        ],
      },
    ],
    examples: [
      {
        title: '@dataclass 建模：字段校验加方法',
        description: '保存成 models.py 运行，注意 field(default_factory=list) 的写法',
        code: `# models.py
from dataclasses import dataclass, field


@dataclass
class Task:
    title: str
    priority: int = 3
    tags: list[str] = field(default_factory=list)
    done: bool = False

    def __post_init__(self) -> None:
        if not 1 <= self.priority <= 5:
            raise ValueError(f"priority 必须在 1-5 之间，收到 {self.priority}")

    def finish(self) -> None:
        self.done = True

    def summary(self) -> str:
        state = "已完成" if self.done else "待办"
        tag_text = ", ".join(self.tags) if self.tags else "无"
        return f"[{state}] {self.title} P{self.priority} 标签: {tag_text}"


task = Task(title="写周报", priority=1, tags=["工作"])
print(task)
task.finish()
print(task.summary())

other = Task(title="背单词")
print(other.summary())

try:
    Task(title="瞎填", priority=9)
except ValueError as e:
    print("创建失败：", e)
`,
        expectedOutput: `Task(title='写周报', priority=1, tags=['工作'], done=False)
[已完成] 写周报 P1 标签: 工作
[待办] 背单词 P3 标签: 无
创建失败： priority 必须在 1-5 之间，收到 9
`,
        runCmd: 'python3 models.py',
      },
      {
        title: '类型注解和 Protocol：不继承也能对上契约',
        description: '保存成 typing_demo.py 运行，重点看 list[Notifier] 和 str | None',
        code: `# typing_demo.py
from typing import Protocol


class Notifier(Protocol):
    """只要实现了 send，就算符合这个契约。"""

    def send(self, text: str) -> None: ...


class ConsoleNotifier:
    def send(self, text: str) -> None:
        print("[控制台]", text)


class ListNotifier:
    def __init__(self) -> None:
        self.messages: list[str] = []

    def send(self, text: str) -> None:
        self.messages.append(text)


def notify_all(notifiers: list[Notifier], text: str) -> int:
    for n in notifiers:
        n.send(text)
    return len(notifiers)


def find_user(users: list[dict[str, str]], name: str) -> dict[str, str] | None:
    for u in users:
        if u["name"] == name:
            return u
    return None


console = ConsoleNotifier()
collector = ListNotifier()
count = notify_all([console, collector], "部署完成")
print("通知了", count, "个渠道")
print("收集到：", collector.messages)

users = [{"name": "小明", "role": "admin"}, {"name": "小红", "role": "user"}]
found = find_user(users, "小明")
if found is not None:
    print(f"找到 {found['name']}，角色 {found['role']}")
print("查不到时返回：", find_user(users, "小刚"))
`,
        expectedOutput: `[控制台] 部署完成
通知了 2 个渠道
收集到： ['部署完成']
找到 小明，角色 admin
查不到时返回： None
`,
        runCmd: 'python3 typing_demo.py',
      },
    ],
    pitfalls: [
      '@dataclass 的默认值别写 list：tags: list[str] = [] 会让所有实例共用同一个 list，要用 field(default_factory=list)。',
      '方法里忘写 self：访问属性写成 name 会 NameError，必须 self.name。',
      '返回可能为空时别不处理：标注了 str | None，调用方就必须判 None，否则后面 .upper() 直接崩。',
      '类型注解运行时不做校验：写了 int 也拦不住传字符串，边界数据要靠 pydantic 或手写校验。',
      '给每个函数都硬套 class 是过度设计，只有数据和行为确实绑在一起才用。',
    ],
    exercises: [
      {
        id: 'ch03-ex1',
        title: '写一个带校验的 BankAccount',
        prompt:
          '定义 @dataclass class BankAccount：owner: str、balance: float = 0.0。__post_init__ 里校验 balance >= 0，否则 raise ValueError("余额不能为负")。写 deposit(amount) 和 withdraw(amount)，金额小于等于 0 或余额不足都 raise ValueError，成功时返回操作后的余额。创建账户存 100 取 30 并打印余额，再试着取 500 并捕获异常打印原因。',
        hint: '所有校验都写在改值之前，改完记得 self.balance 更新再 return；这样抛异常时对象还是干净的。',
        solution: `from dataclasses import dataclass


@dataclass
class BankAccount:
    owner: str
    balance: float = 0.0

    def __post_init__(self) -> None:
        if self.balance < 0:
            raise ValueError("余额不能为负")

    def deposit(self, amount: float) -> float:
        if amount <= 0:
            raise ValueError("存款金额必须大于 0")
        self.balance += amount
        return self.balance

    def withdraw(self, amount: float) -> float:
        if amount <= 0:
            raise ValueError("取款金额必须大于 0")
        if amount > self.balance:
            raise ValueError("余额不足")
        self.balance -= amount
        return self.balance


acc = BankAccount(owner="小明", balance=100)
acc.deposit(50)
print("取 30 后余额：", acc.withdraw(30))

try:
    acc.withdraw(500)
except ValueError as e:
    print("取款失败：", e)

print("最终余额：", acc.balance)
`,
        explanation:
          '先校验再改值，抛异常时对象状态不会被改脏；__post_init__ 让不合法的账户根本创建不出来。',
      },
      {
        id: 'ch03-ex2',
        title: '用 Protocol 定义一个可替换的存储接口',
        prompt:
          '定义 Protocol Repo，要求有 add(name: str) -> None 和 all() -> list[str]。实现两个版本：ListRepo（内部 list，保留顺序和重复）和 DedupRepo（内部 set，去重后按字母序返回）。写函数 run(repo: Repo, names: list[str]) -> list[str]，逐个 add 后返回 repo.all()。用 ["小明", "小红", "小明"] 分别跑两个仓库并打印结果。',
        hint: 'Protocol 里只写方法签名；两个实现类不需要继承 Repo，只要方法名和参数对上就符合契约。',
        solution: `from typing import Protocol


class Repo(Protocol):
    def add(self, name: str) -> None: ...

    def all(self) -> list[str]: ...


class ListRepo:
    def __init__(self) -> None:
        self._items: list[str] = []

    def add(self, name: str) -> None:
        self._items.append(name)

    def all(self) -> list[str]:
        return list(self._items)


class DedupRepo:
    def __init__(self) -> None:
        self._seen: set[str] = set()

    def add(self, name: str) -> None:
        self._seen.add(name)

    def all(self) -> list[str]:
        return sorted(self._seen)


def run(repo: Repo, names: list[str]) -> list[str]:
    for name in names:
        repo.add(name)
    return repo.all()


print(run(ListRepo(), ["小明", "小红", "小明"]))
print(run(DedupRepo(), ["小明", "小红", "小明"]))
`,
        explanation:
          'run 只依赖 Repo 的两个方法签名，换实现不用改 run；Protocol 让鸭子类型也能被 mypy 静态检查。',
      },
    ],
  },
  {
    id: 'ch04-io-logging',
    number: 4,
    title: '文件、JSON、异常和 logging：和外界打交道',
    subtitle: 'pathlib、with open、json 读写、自定义异常、精准 try/except、结构化日志',
    stage: '工程化底座',
    goal: '会读写本地文件和 JSON 配置，能自定义业务异常并把出错原因打清楚，用 logging 代替 print 留下排查线索。',
    estimatedMinutes: 90,
    sections: [
      {
        heading: '1. 路径和文件：用 pathlib，别拼字符串',
        bullets: [
          'from pathlib import Path，p = Path("data/notes.json")，p.parent.mkdir(parents=True, exist_ok=True) 先把目录建好。',
          '小文件两行搞定：p.read_text(encoding="utf-8") 读，p.write_text(text, encoding="utf-8") 写。',
          '要逐行处理或文件较大就用 with open(p, "r", encoding="utf-8") as f:，with 结束自动关文件。',
          'encoding 永远显式写 utf-8，Windows 默认是 gbk，中文会乱码。',
          '相对路径是相对你运行命令时所在的目录，不是相对脚本；不确定就用 Path(__file__).parent 定位。',
        ],
      },
      {
        heading: '2. JSON：接口和配置的通用格式',
        bullets: [
          'json.loads(text) 把字符串变 dict，json.dumps(obj, ensure_ascii=False, indent=2) 变字符串，中文不乱码。',
          '读写文件用 json.load(f) / json.dump(obj, f, ensure_ascii=False, indent=2)。',
          'JSON 只认 dict / list / str / int / float / bool / null，datetime 和 set 不能直接存，要先转成字符串或 list。',
          '外部来的 JSON 一定要 try 住，坏文件会抛 json.JSONDecodeError。',
        ],
      },
      {
        heading: '3. 异常：只抓你抓得住的',
        bullets: [
          'try 里放可能出错的代码，except 指定具体异常类型，别写裸 except:，它会把 Ctrl+C 和内存不足一起吞掉。',
          '自定义业务异常：class OrderError(Exception): pass，抛出时带人能看懂的信息 raise OrderError(f"订单 {oid} 不存在")。',
          'except 顺序从具体到宽泛：先 FileNotFoundError、ValueError，最后才 Exception。',
          'finally 放无论成败都要做的事；raise 重新抛出时直接写 raise，保留原始堆栈。',
        ],
      },
      {
        heading: '4. logging：print 是调试，logging 是留证据',
        bullets: [
          '入口处配一次：logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")。',
          '按级别用：debug 细节、info 正常流程、warning 能继续但要留意、error 出错了、exception 在 except 里连堆栈一起打。',
          'logger = logging.getLogger(__name__)，别直接用 root logger，也别把密码、token、身份证号写进日志。',
          '日志要带上下文：logger.error("下单失败 order_id=%s user=%s", oid, uid)，用 %s 占位符而不是 f-string，级别不够时不会白拼字符串。',
        ],
      },
    ],
    examples: [
      {
        title: 'pathlib 加 json 读写',
        description: '保存成 json_io.py 运行，会在当前目录建一个 demo_data 文件夹',
        code: `# json_io.py
import json
from pathlib import Path

data_dir = Path("demo_data")
data_dir.mkdir(parents=True, exist_ok=True)
path = data_dir / "notes.json"

notes = [
    {"id": 1, "title": "第一节课", "done": False},
    {"id": 2, "title": "第二节课", "done": True},
]

# 写：中文不乱码，缩进 2 格方便人看
with open(path, "w", encoding="utf-8") as f:
    json.dump(notes, f, ensure_ascii=False, indent=2)

print("文件已生成：", path.exists(), path.stat().st_size > 0)

# 读回来
with open(path, "r", encoding="utf-8") as f:
    loaded = json.load(f)

print("读回", len(loaded), "条")
for note in loaded:
    print(note["id"], note["title"], "已完成" if note["done"] else "待办")

text = json.dumps(loaded[0], ensure_ascii=False)
print("转成字符串：", text)
print("再转回来：", json.loads(text)["title"])
`,
        expectedOutput: `文件已生成： True True
读回 2 条
1 第一节课 待办
2 第二节课 已完成
转成字符串： {"id": 1, "title": "第一节课", "done": false}
再转回来： 第一节课
`,
        runCmd: 'python3 json_io.py',
      },
      {
        title: '自定义异常加 logging：把失败原因打清楚',
        description: '保存成 order.py 运行，注意 except/else/finally 的执行顺序；logging 默认打到 stderr，终端里直接能看到',
        code: `# order.py
import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger(__name__)


class OrderError(Exception):
    """订单相关的业务异常。"""


def pay(order_id: str, amount: float, balance: float) -> float:
    logger.info("开始支付 order_id=%s amount=%.2f", order_id, amount)
    if amount <= 0:
        raise OrderError(f"金额非法 amount={amount}")
    if amount > balance:
        raise OrderError(f"余额不足 需要={amount} 现有={balance}")
    return round(balance - amount, 2)


def run(order_id: str, amount: float, balance: float) -> None:
    try:
        left = pay(order_id, amount, balance)
    except OrderError as e:
        logger.error("支付失败 order_id=%s 原因=%s", order_id, e)
    except Exception:
        logger.exception("未知错误 order_id=%s", order_id)
    else:
        logger.info("支付成功 order_id=%s 余额=%.2f", order_id, left)
    finally:
        logger.info("订单处理结束 order_id=%s", order_id)


run("A001", 30, 100)
run("A002", 500, 100)
`,
        expectedOutput: `INFO __main__ 开始支付 order_id=A001 amount=30.00
INFO __main__ 支付成功 order_id=A001 余额=70.00
INFO __main__ 订单处理结束 order_id=A001
INFO __main__ 开始支付 order_id=A002 amount=500.00
ERROR __main__ 支付失败 order_id=A002 原因=余额不足 需要=500 现有=100
INFO __main__ 订单处理结束 order_id=A002
`,
        runCmd: 'python3 order.py',
      },
    ],
    pitfalls: [
      'open 不写 encoding，Windows 下中文乱码或直接 UnicodeDecodeError。',
      '路径用字符串加 "/" 硬拼，换个系统就找不到文件；统一用 Path 的 / 运算符。',
      '裸 except: 把所有错误吞掉，出错时啥也看不到，排查地狱。',
      'except Exception 之后忘了 logger.exception，日志里没有堆栈，等于没打。',
      'json.dump 不写 ensure_ascii=False，中文全变成 \\u5c0f\\u660e 这种转义串。',
      '把密码、token、完整手机号打进日志，上线后就是安全事故。',
    ],
    exercises: [
      {
        id: 'ch04-ex1',
        title: '把用户列表存成 JSON 再读回来统计',
        prompt:
          '给定 users 列表（3 个 dict，含 name 和 age）。用 pathlib 在当前目录建 output 文件夹，把 users 写到 output/users.json（中文不乱码、缩进 2 格）；再从文件读回来，打印总人数和平均年龄（保留一位小数）。',
        hint: '先 Path("output").mkdir(parents=True, exist_ok=True) 建目录；读回来是 list，用 sum(u["age"] for u in loaded) / len(loaded) 算平均。',
        solution: `import json
from pathlib import Path

users = [
    {"name": "小明", "age": 22},
    {"name": "小红", "age": 25},
    {"name": "小刚", "age": 19},
]

out_dir = Path("output")
out_dir.mkdir(parents=True, exist_ok=True)
path = out_dir / "users.json"

with open(path, "w", encoding="utf-8") as f:
    json.dump(users, f, ensure_ascii=False, indent=2)

with open(path, "r", encoding="utf-8") as f:
    loaded = json.load(f)

avg_age = sum(u["age"] for u in loaded) / len(loaded)
print(f"共 {len(loaded)} 人，平均年龄 {avg_age:.1f} 岁")
print("文件位置：", path.resolve())
`,
        explanation:
          '写文件前先确保目录存在，否则 FileNotFoundError；读回来的数据形状和写进去完全一致，直接按下标取值就行。',
      },
      {
        id: 'ch04-ex2',
        title: '带自定义异常的配置读取',
        prompt:
          '写函数 load_config(path: Path) -> dict：文件不存在就 raise ConfigError("配置文件不存在: 路径")，JSON 解析失败就 raise ConfigError("配置格式错误: 路径")，顶层不是 JSON 对象也 raise ConfigError，成功返回 dict。先写一个 good.json（内容 {"timeout": 5, "retry": 3}），再分别读 good.json 和不存在的 missing.json，用 try/except 捕获 ConfigError 打印原因，用 finally 打印读取结束。',
        hint: '把 json.JSONDecodeError 转成自己的 ConfigError 并用 raise ... from e 保留原始堆栈；else 分支只在没出错时执行。',
        solution: `import json
from pathlib import Path


class ConfigError(Exception):
    """配置读取相关的业务异常。"""


def load_config(path: Path) -> dict:
    if not path.exists():
        raise ConfigError(f"配置文件不存在: {path}")
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except json.JSONDecodeError as e:
        raise ConfigError(f"配置格式错误: {path} ({e})") from e
    if not isinstance(data, dict):
        raise ConfigError(f"配置必须是 JSON 对象: {path}")
    return data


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
        print("读取结束：", p.name)
`,
        explanation:
          '把底层 JSONDecodeError 转成自己的 ConfigError 并 from e 保留堆栈，调用方只需要认一种异常；else 分支只在 try 没抛异常时执行。',
      },
    ],
  },
  {
    id: 'ch05-eng-tooling',
    number: 5,
    title: '工程规范：配置隔离、Git、pytest 和 Docker',
    subtitle: '.env 配置隔离、Git 协作习惯、pytest 加 monkeypatch、Dockerfile 与 docker-compose 最小模板',
    stage: '工程化底座',
    goal: '把脚本变成别人能接手的项目：配置不写死在代码里、改动有 Git 记录、核心逻辑有 pytest 兜底、一条命令在容器里跑起来。',
    estimatedMinutes: 90,
    sections: [
      {
        heading: '1. 配置隔离：代码里不许出现密钥',
        bullets: [
          '会变的、敏感的（API Key、数据库地址、超时时间）全放 .env，代码里只读 os.environ。',
          '.env 写进 .gitignore 永不提交；同目录放一份 .env.example 写假值，告诉同事需要哪些变量。',
          '读环境变量统一走一个 config.py，给默认值并校验必填项，别在每个文件里到处 os.getenv。',
          '本地开发装 python-dotenv，一行 load_dotenv() 把 .env 灌进环境变量；容器里用 env_file 注入，不需要 dotenv。',
        ],
      },
      {
        heading: '2. Git 协作习惯',
        bullets: [
          '.gitignore 至少写：.venv/、__pycache__/、.env、*.pyc、.pytest_cache/、.DS_Store。',
          '一个提交只干一件事，message 写清做了什么：fix: 修复余额校验漏判负数。',
          '提交前跑 pytest 和 ruff check，别把跑不起来的代码推上去。',
          '开分支干活，别直接在 main 上改；pull 前先提交或 stash，避免冲突。',
        ],
      },
      {
        heading: '3. pytest：测试是给自己买保险',
        bullets: [
          '文件名 test_*.py、函数名 test_*，pytest 自动发现；断言直接写 assert，不用记一堆 assertXxx。',
          '一个测试只验证一件事，名字写清场景：test_withdraw_raises_when_balance_not_enough。',
          'fixture 复用准备和清理工作：@pytest.fixture 定义，测试函数的参数名对上就能拿到。',
          'monkeypatch 替换环境变量和外部调用，测配置和接口不用真连网络：monkeypatch.setenv("API_KEY", "test")。',
          'pytest.raises(ValueError) 用来断言这里必须报错，还能用 match 匹配报错信息。',
        ],
      },
      {
        heading: '4. Docker：一条命令在任何机器上跑',
        bullets: [
          'Dockerfile 用官方 python:3.12-slim 做基础镜像，先 COPY requirements.txt 再 RUN pip install，改代码不用重装依赖。',
          'CMD 用 exec 形式 ["python", "main.py"]，信号才能正确传给进程。',
          'docker-compose.yml 用 env_file 注入 .env，用 volumes 挂载数据目录，用 ports 暴露端口。',
          '本地开发 docker compose up --build，上线把代码 COPY 进镜像、不挂载卷。',
        ],
      },
    ],
    examples: [
      {
        title: '配置模块加 pytest 测试（含 monkeypatch）',
        description: '两个文件放同一目录：config.py 和 test_config.py，然后在目录里执行 pytest -q（耗时每次略有不同）',
        code: `# ---------- config.py ----------
import os


def get_api_key() -> str:
    key = os.environ.get("API_KEY", "")
    if not key:
        raise RuntimeError("缺少环境变量 API_KEY")
    return key


def get_timeout() -> int:
    raw = os.environ.get("TIMEOUT", "10")
    try:
        return int(raw)
    except ValueError:
        raise RuntimeError(f"TIMEOUT 必须是整数，收到 {raw!r}") from None


# ---------- test_config.py ----------
import pytest

from config import get_api_key, get_timeout


def test_get_api_key_ok(monkeypatch):
    monkeypatch.setenv("API_KEY", "sk-test")
    assert get_api_key() == "sk-test"


def test_get_api_key_missing(monkeypatch):
    monkeypatch.delenv("API_KEY", raising=False)
    with pytest.raises(RuntimeError, match="API_KEY"):
        get_api_key()


def test_get_timeout_default(monkeypatch):
    monkeypatch.delenv("TIMEOUT", raising=False)
    assert get_timeout() == 10


def test_get_timeout_bad(monkeypatch):
    monkeypatch.setenv("TIMEOUT", "abc")
    with pytest.raises(RuntimeError, match="必须是整数"):
        get_timeout()
`,
        expectedOutput: `....                                                                     [100%]
4 passed in 0.03s
`,
        runCmd: 'pytest -q',
      },
      {
        title: 'Dockerfile 加 docker-compose 最小打包模板',
        description: '三个文件放同一目录：main.py、Dockerfile、docker-compose.yml，然后执行 docker compose up --build（容器名带目录名，输出略有差异）',
        code: `# ---------- main.py ----------
import os

port = os.environ.get("PORT", "8000")
print(f"服务启动，监听 {port}")

# ---------- Dockerfile ----------
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \\
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

CMD ["python", "main.py"]

# ---------- docker-compose.yml ----------
services:
  app:
    build: .
    env_file:
      - .env
    environment:
      - PORT=8000
    ports:
      - "8000:8000"
    volumes:
      - ./data:/app/data
    restart: unless-stopped
`,
        expectedOutput: `[+] Building 12.4s (11/11) FINISHED
[+] Running 1/1
 ✔ Container app-app-1  Started
app-app-1  | 服务启动，监听 8000
`,
        runCmd: 'docker compose up --build',
      },
    ],
    pitfalls: [
      'API Key 写死在代码里还推到了 GitHub，等于公开泄露；发现后立刻去平台吊销重发。',
      '.env 已经提交过，光加进 .gitignore 没用，历史里还在；要 git rm --cached .env 并考虑重写历史。',
      'Dockerfile 里 COPY . . 之前没写 .dockerignore，把 .venv 和 .env 一起打进镜像，又大又泄密。',
      '测试里连真实数据库和真实第三方接口，跑一次慢还时好时坏；外部依赖用 monkeypatch 或假数据替掉。',
      'pytest 报 ModuleNotFoundError：在项目根目录运行，别在子目录里跑。',
      'monkeypatch 改的环境变量只在当前测试函数里生效，测试结束自动恢复，不用手动清理。',
    ],
    exercises: [
      {
        id: 'ch05-ex1',
        title: '给函数写 4 个 pytest 用例',
        prompt:
          '写 utils.py 里的函数 slugify(title: str) -> str：去掉首尾空格、转小写、把连续空格换成一个 "-"，例如 "  Hello   World " 变成 "hello-world"，全是空格则返回空字符串。再写 test_utils.py，至少 4 个用例覆盖普通句子、多余空格、空字符串、全大写输入。',
        hint: '实现用 "-".join(title.strip().lower().split())，split() 不带参数会自动把连续空格当成一个分隔符。',
        solution: `# ---------- utils.py ----------
def slugify(title: str) -> str:
    return "-".join(title.strip().lower().split())


# ---------- test_utils.py ----------
from utils import slugify


def test_slugify_normal():
    assert slugify("Hello World") == "hello-world"


def test_slugify_extra_spaces():
    assert slugify("  Hello   World ") == "hello-world"


def test_slugify_empty():
    assert slugify("   ") == ""


def test_slugify_upper():
    assert slugify("PYTHON TUTORIAL") == "python-tutorial"
`,
        explanation:
          'split() 不带参数时按任意空白切分并丢掉空串，连续空格天然被压成一个；一个用例只验证一种输入，失败时一眼看出是哪类情况坏了。',
      },
      {
        id: 'ch05-ex2',
        title: '配好 .env.example 并测配置加载',
        prompt:
          '写 config.py 里的 load_config() -> dict：读环境变量 APP_ENV（默认 dev）、DATABASE_URL（必填，缺失 raise RuntimeError("缺少环境变量 DATABASE_URL")）、DEBUG（"1"、"true"、"yes" 视为 True，其它为 False）。再写出配套的 .env.example 内容（用注释形式给出三个变量示例值）。写 2 个 pytest 用例：变量齐全时返回正确 dict；缺 DATABASE_URL 时报错。',
        hint: '读布尔值别用 bool(os.environ.get("DEBUG"))，字符串 "false" 也是真；要用 value.lower() in {"1", "true", "yes"} 判断。',
        solution: `# ---------- config.py ----------
import os


def load_config() -> dict:
    database_url = os.environ.get("DATABASE_URL", "")
    if not database_url:
        raise RuntimeError("缺少环境变量 DATABASE_URL")
    debug_raw = os.environ.get("DEBUG", "false").lower()
    return {
        "app_env": os.environ.get("APP_ENV", "dev"),
        "database_url": database_url,
        "debug": debug_raw in {"1", "true", "yes"},
    }


# ---------- .env.example ----------
# APP_ENV=dev
# DATABASE_URL=postgresql://user:password@localhost:5432/app
# DEBUG=false


# ---------- test_config.py ----------
import pytest

from config import load_config


def test_load_config_ok(monkeypatch):
    monkeypatch.setenv("APP_ENV", "prod")
    monkeypatch.setenv("DATABASE_URL", "postgresql://localhost/app")
    monkeypatch.setenv("DEBUG", "true")
    cfg = load_config()
    assert cfg["app_env"] == "prod"
    assert cfg["debug"] is True


def test_load_config_missing_db(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        load_config()
`,
        explanation:
          '布尔值必须显式比对字符串，否则 "false" 也会被当成真；必填项在加载配置时立刻失败，比跑到一半连不上数据库再报错好查得多。',
      },
    ],
  },
];
