/** 工作级验收数据（第 1~5 关）：ch01-basics ~ ch05-eng-tooling。
 *  scratch.testCode / referenceSolution 全部只用标准库，保证在浏览器 Pyodide 里直接跑通。
 */
import type { DayWorkReadiness } from './workReadinessTypes';

export const WORK_READINESS_PART1: DayWorkReadiness[] = [
  /* ------------------------------ 第 1 关 ------------------------------ */
  {
    chapterId: 'ch01-basics',
    scratch: {
      title: '订单汇总器：把脏数据挡在统计之外',
      spec:
        '电商后台每天要汇总一批订单行，原始数据来自三个上游系统，字段缺失、类型写错、负数价格都很常见。' +
        '请实现 summarize_orders(orders)：接收订单行列表，只把合法行计入统计，脏行计数丢弃。' +
        '合法行定义：是一个 dict，且 sku 是非空字符串（strip 后不为空）、price 是大于 0 的数字、qty 是大于 0 的整数。' +
        '返回 {"total_amount": 合法行 price*qty 之和（round 到 2 位小数）, "sku_counts": {sku: 该 sku 的总件数}, "skipped": 脏行条数}。',
      requirements: [
        'orders 为 None 或空列表时，返回 {"total_amount": 0.0, "sku_counts": {}, "skipped": 0}，不许抛异常。',
        '非 dict 元素（字符串、数字、None）一律计入 skipped，不能让它把整个汇总打断。',
        'sku 必须是字符串且 strip() 后非空；price 必须是 int/float 且 > 0；qty 必须是 int 且 > 0。',
        '注意 bool 是 int 的子类：qty=True / price=True 必须算脏数据，不能当 1 计入。',
        '返回 dict 的键必须正好是 total_amount / sku_counts / skipped 三个。',
        '不允许修改传入的 orders（不要就地 pop / 排序 / 改元素）。',
        'total_amount 用 round(x, 2) 收尾，避免浮点尾巴。',
      ],
      signatureHint: 'def summarize_orders(orders) -> dict:  # 返回 {"total_amount": float, "sku_counts": dict, "skipped": int}',
      testCode: `import copy

sample = [
    {"sku": "A1", "price": 19.9, "qty": 2},
    {"sku": "A1", "price": 19.9, "qty": 1},
    {"sku": "B2", "price": 8.5, "qty": 3},
    {"sku": "", "price": 5.0, "qty": 1},        # sku 空
    {"sku": "C3", "price": -1, "qty": 1},       # 负价格
    {"sku": "C3", "price": 5.0, "qty": 0},      # 数量 0
    {"sku": "C3", "price": "5.0", "qty": 1},    # price 是字符串
    {"sku": "C3", "qty": 1},                    # 缺 price
    "not-a-dict",
]
frozen = copy.deepcopy(sample)

got = summarize_orders(sample)
assert isinstance(got, dict), f"必须返回 dict，实际 {type(got).__name__}"
assert set(got.keys()) == {"total_amount", "sku_counts", "skipped"}, (
    f"返回的键必须正好是 total_amount/sku_counts/skipped，实际 {sorted(got.keys())}"
)
assert got["skipped"] == 6, f"上面有 6 行脏数据，skipped 应为 6，实际 {got['skipped']}"
assert got["sku_counts"] == {"A1": 3, "B2": 3}, f"sku 汇总不对：{got['sku_counts']}"
assert abs(got["total_amount"] - 85.2) < 0.005, f"总金额应为 85.20，实际 {got['total_amount']}"

# 边界：None / 空列表
zero = {"total_amount": 0.0, "sku_counts": {}, "skipped": 0}
assert summarize_orders(None) == zero, f"orders=None 要按空订单处理，实际 {summarize_orders(None)}"
assert summarize_orders([]) == zero, f"空列表要返回零值结构，实际 {summarize_orders([])}"

# 不改入参
assert sample == frozen, "summarize_orders 不允许改动传入的 orders"

# bool 陷阱
assert summarize_orders([{"sku": "X", "price": 1.0, "qty": True}])["skipped"] == 1, "qty=True 是 bool 不是数量，要算脏数据"
assert summarize_orders([{"sku": "X", "price": True, "qty": 1}])["skipped"] == 1, "price=True 也要算脏数据"

# sku 只有空格
assert summarize_orders([{"sku": "   ", "price": 1.0, "qty": 1}])["skipped"] == 1, "sku 全是空格要算脏数据"

# 单行合法
one = summarize_orders([{"sku": "Z9", "price": 0.1, "qty": 3}])
assert one["sku_counts"] == {"Z9": 3} and one["skipped"] == 0, f"单行合法时统计不对：{one}"
assert abs(one["total_amount"] - 0.3) < 1e-9, f"0.1*3 应该被 round 成 0.3，实际 {one['total_amount']}"

print("✅ 判题通过：脏数据过滤 + 累加 + 空值保护 + 不改入参全对")`,
      referenceSolution: `def summarize_orders(orders) -> dict:
    result = {"total_amount": 0.0, "sku_counts": {}, "skipped": 0}
    if not orders:
        return result

    for row in orders:
        if not isinstance(row, dict):
            result["skipped"] += 1
            continue
        sku = row.get("sku")
        price = row.get("price")
        qty = row.get("qty")
        if not isinstance(sku, str) or not sku.strip():
            result["skipped"] += 1
            continue
        if isinstance(price, bool) or not isinstance(price, (int, float)) or price <= 0:
            result["skipped"] += 1
            continue
        if isinstance(qty, bool) or not isinstance(qty, int) or qty <= 0:
            result["skipped"] += 1
            continue
        result["sku_counts"][sku] = result["sku_counts"].get(sku, 0) + qty
        result["total_amount"] += price * qty

    result["total_amount"] = round(result["total_amount"], 2)
    return result


orders = [
    {"sku": "A1", "price": 19.9, "qty": 2},
    {"sku": "B2", "price": 8.5, "qty": 3},
    {"sku": "C3", "price": -1, "qty": 1},
]
print(summarize_orders(orders))`,
    },
    interviews: [
      {
        question: 'dict 取值什么时候用 d["k"]，什么时候用 d.get("k", 默认值)？线上因此出过什么事故？',
        keyPoints: [
          'd["k"] 是「必须存在」语义，键不在就抛 KeyError，用它可以表达「这是不变量，缺了就是数据源坏了」。',
          'd.get("k", default) 是「允许缺失」语义，读上游脏数据、读配置项、统计计数（counts.get(w, 0) + 1）必须用它。',
          '两者的区别不是风格问题而是契约问题：用错会把可预期的缺失变成 500。',
          '真实事故典型场景：上游某天少返回一个字段，d["phone"] 直接让整个批处理任务挂掉，而统计任务本该跳过这一行。',
          '更严格的做法是先用 schema（Pydantic）在入口把「哪些字段必须有」显式声明，业务代码里就不用到处猜。',
        ],
        badAnswerTrap:
          '「我都用 get，安全一点」——面试官会立刻反问：那字段本该存在却丢了，你的程序会静默算出错误结果还是报警？一味用 get 会把数据源故障吞成错误业务数字，比崩掉更难查。',
      },
      {
        question: 'list、dict、set、tuple 你在业务里分别拿它们干什么？为什么 set 的 in 判断比 list 快？',
        keyPoints: [
          'list：有序可重复，需要顺序和下标时用（分页结果、日志流）。',
          'dict：按 key 取值 + O(1) 查找，做映射、计数、去重表；Python 3.7+ 保插入顺序。',
          'set：去重 + 交并差；list 的 in 是 O(n) 逐个比，set 靠哈希表平均 O(1)。',
          'tuple：不可变，适合当 dict 的 key、函数返回多值、表示「一条不可改的记录」。',
          '元素可哈希才能进 set / 当 dict key：list 不行，tuple（内部元素也可哈希）可以。',
        ],
        badAnswerTrap:
          '「set 就是会自动去重的 list，所以我都用 set 代替 list」——丢了顺序和下标，还丢了重复次数；统计「每个词出现几次」必须用 dict 计数，用 set 会直接把次数丢掉。',
      },
    ],
    realWorldLab: {
      title: '用 uv 建隔离环境，把订单汇总脚本真正跑起来',
      setupCmd:
        'mkdir -p ~/py-day01 && cd ~/py-day01 && uv venv && source .venv/bin/activate && python -V',
      taskSteps: [
        '在 ~/py-day01 下新建 orders.py，把 summarize_orders 的参考实现粘进去，并写一个 if __name__ == "__main__": 入口读取 orders.json。',
        '手写一份 orders.json：故意放 3 条合法订单 + 2 条脏数据（price 为字符串、qty 为 0），确认 skipped 恰好是 2。',
        '运行 python orders.py，把汇总结果用 json.dump(..., ensure_ascii=False, indent=2) 写到 orders_report.json。',
        '再开一个终端执行 python -c "import sys; print(sys.prefix)"，确认它指向 .venv 而不是系统 Python。',
        '执行 deactivate 后重复第 4 步，对比两次输出，亲眼看到环境隔离生效。',
      ],
      checklist: [
        'sys.prefix 指向 ~/py-day01/.venv，且 deactivate 之后变回系统路径。',
        'orders.json 里 2 条脏数据全部被跳过，orders_report.json 的 skipped 字段等于 2、total_amount 与手算一致。',
        '报告文件里的中文没有变成 \\uXXXX 转义（证明写了 ensure_ascii=False）。',
      ],
      verifyCmd:
        'python orders.py && python -m json.tool orders_report.json && python -c "import sys; print(sys.prefix)"',
    },
  },

  /* ------------------------------ 第 2 关 ------------------------------ */
  {
    chapterId: 'ch02-control-func',
    scratch: {
      title: '阶梯折扣 + 分页切片：把边界和异常一次写对',
      spec:
        '两个函数一起交：① tiered_discount(total, level="normal") 按金额档位和会员等级算折扣率；' +
        '② paginate(items=None, page=1, size=10) 做通用分页。' +
        '折扣档位：total < 200 → 0.0；200 <= total < 500 → 0.03；500 <= total < 1000 → 0.05；total >= 1000 → 0.08。' +
        '等级加成：normal 0、silver 0.02、gold 0.05、vip 0.15，折扣率封顶 0.2，返回值 round 到 4 位小数。',
      requirements: [
        'tiered_discount：total 不是 int/float（含 bool）或小于 0 → raise ValueError，消息里要出现「金额」。',
        'tiered_discount：level 不在 normal/silver/gold/vip 里 → raise ValueError，消息里必须出现那个非法 level 值。',
        'tiered_discount：折扣率封顶 0.2（例如 1000 元 vip = 0.08 + 0.15 = 0.23 → 返回 0.2）。',
        'tiered_discount：档位用「从严到宽」的 if 链条 + 命中即 return，不要写重叠区间。',
        'paginate：page < 1 或 size < 1 或 size > 100 → raise ValueError。',
        'paginate：items 为 None 时按空列表处理；total_pages 用向上取整，空列表时 total_pages=0、has_next=False。',
        'paginate：page 超出总页数时返回空 items 且 has_next=False，不能抛 IndexError。',
        'paginate：返回 {"items", "page", "size", "total", "total_pages", "has_next"}，且每次返回的 items 都是新列表（默认参数不能是可变对象，禁止共享同一个 list）。',
      ],
      signatureHint:
        'def tiered_discount(total, level: str = "normal") -> float\n' +
        'def paginate(items=None, page: int = 1, size: int = 10) -> dict',
      testCode: `import math

# ---------- tiered_discount ----------
assert tiered_discount(0) == 0.0, f"0 元应该是 0 折扣，实际 {tiered_discount(0)}"
assert tiered_discount(199.99) == 0.0, f"199.99 属于第一档，实际 {tiered_discount(199.99)}"
assert tiered_discount(200) == 0.03, f"200 元刚好进第二档，实际 {tiered_discount(200)}"
assert tiered_discount(499.99) == 0.03, f"499.99 还在第二档，实际 {tiered_discount(499.99)}"
assert tiered_discount(500) == 0.05, f"500 元进第三档，实际 {tiered_discount(500)}"
assert tiered_discount(1000) == 0.08, f"1000 元进最高档，实际 {tiered_discount(1000)}"
assert tiered_discount(1000, "silver") == 0.1, f"1000 + silver 应为 0.10，实际 {tiered_discount(1000, 'silver')}"
assert tiered_discount(1000, "gold") == 0.13, f"1000 + gold 应为 0.13，实际 {tiered_discount(1000, 'gold')}"
assert tiered_discount(1000, "vip") == 0.2, f"0.08+0.15=0.23 必须封顶到 0.2，实际 {tiered_discount(1000, 'vip')}"
assert tiered_discount(200, "vip") == 0.18, f"200 + vip 应为 0.18，实际 {tiered_discount(200, 'vip')}"
assert tiered_discount(1000, level="normal") == 0.08, "level 必须支持关键字传参"

for bad_total in (-1, -0.01, "100", None, True):
    try:
        tiered_discount(bad_total)
        raise AssertionError(f"total={bad_total!r} 必须抛 ValueError")
    except ValueError as e:
        assert "金额" in str(e), f"错误消息里要出现「金额」，实际 {e!r}"

try:
    tiered_discount(300, "diamond")
    raise AssertionError("非法 level 必须抛 ValueError")
except ValueError as e:
    assert "diamond" in str(e), f"错误消息里要出现非法 level 值，实际 {e!r}"

# ---------- paginate ----------
data = list(range(25))

p1 = paginate(data, 1, 10)
assert set(p1.keys()) == {"items", "page", "size", "total", "total_pages", "has_next"}, f"返回键不对：{sorted(p1.keys())}"
assert p1["items"] == list(range(10)), f"第 1 页应为 0~9，实际 {p1['items']}"
assert p1["total"] == 25 and p1["total_pages"] == 3, f"25 条 10 条一页应为 3 页，实际 {p1['total_pages']}"
assert p1["has_next"] is True

p3 = paginate(data, 3, 10)
assert p3["items"] == [20, 21, 22, 23, 24], f"最后一页应为 5 条，实际 {p3['items']}"
assert p3["has_next"] is False, "最后一页 has_next 必须是 False"

p4 = paginate(data, 9, 10)
assert p4["items"] == [] and p4["has_next"] is False, f"越界页应返回空列表且 has_next=False，实际 {p4}"

empty = paginate([], 1, 10)
assert empty["items"] == [] and empty["total"] == 0 and empty["total_pages"] == 0 and empty["has_next"] is False, f"空列表分页不对：{empty}"

none_page = paginate()
assert none_page["items"] == [] and none_page["total"] == 0, f"items 缺省要按空列表处理，实际 {none_page}"

# 默认参数陷阱：两次调用返回的 items 不能是同一个 list 对象
a = paginate(data, 1, 5)
a["items"].append("脏数据")
b = paginate(data, 1, 5)
assert len(b["items"]) == 5, f"上一次调用被改脏了，说明 items 列表被复用：{b['items']}"
assert a["items"] is not b["items"], "每次调用必须返回新的 list 对象"

for bad in ({"page": 0}, {"page": -3}, {"size": 0}, {"size": 101}):
    try:
        paginate(data, **bad)
        raise AssertionError(f"paginate(data, **{bad}) 必须抛 ValueError")
    except ValueError:
        pass

print("✅ 判题通过：折扣档位 + 封顶 + 参数校验 + 分页边界 + 默认参数陷阱全对")`,
      referenceSolution: `import math

LEVEL_BONUS = {"normal": 0.0, "silver": 0.02, "gold": 0.05, "vip": 0.15}
MAX_DISCOUNT = 0.2


def tiered_discount(total, level: str = "normal") -> float:
    if isinstance(total, bool) or not isinstance(total, (int, float)) or total < 0:
        raise ValueError(f"金额必须是非负数字，收到 {total!r}")
    if level not in LEVEL_BONUS:
        raise ValueError(f"未知会员等级 level={level!r}，只支持 {sorted(LEVEL_BONUS)}")

    if total >= 1000:
        base = 0.08
    elif total >= 500:
        base = 0.05
    elif total >= 200:
        base = 0.03
    else:
        base = 0.0

    return round(min(base + LEVEL_BONUS[level], MAX_DISCOUNT), 4)


def paginate(items=None, page: int = 1, size: int = 10) -> dict:
    if page < 1:
        raise ValueError(f"page 必须 >= 1，收到 {page}")
    if size < 1 or size > 100:
        raise ValueError(f"size 必须在 1~100 之间，收到 {size}")

    rows = list(items) if items else []
    total = len(rows)
    total_pages = math.ceil(total / size) if total else 0
    start = (page - 1) * size
    chunk = rows[start:start + size]
    return {
        "items": chunk,
        "page": page,
        "size": size,
        "total": total,
        "total_pages": total_pages,
        "has_next": page < total_pages,
    }


print(tiered_discount(1200, "vip"), paginate(list(range(25)), 3, 10))`,
    },
    interviews: [
      {
        question: '默认参数写成 def f(bucket=[])，连续调两次会发生什么？为什么？',
        keyPoints: [
          '默认参数在 def 执行的那一刻求值一次，之后所有调用共用同一个对象，所以第二次调用能看到第一次塞进去的数据。',
          '正解是 bucket=None，函数体内 if bucket is None: bucket = []，或者干脆要求调用方必传。',
          '根因是 Python 里 list 是可变对象，函数默认值是「对象引用」而不是「每次新建」。',
          '同理适用于 dict、set 和任何自定义可变实例；不可变的 None/数字/字符串/tuple 没这个问题。',
          '这也解释了为什么 paginate 每次必须返回新的 list：返回共享列表等于把内部状态漏给调用方。',
        ],
        badAnswerTrap:
          '「Python 每次调用都会重新算默认参数」——直接把考点答反了。也有人背了「要用 None」却答不出为什么，面试官追问一句「dict 默认参数有没有同样的问题」就露馅。',
      },
      {
        question: 'if / elif 链条和「命中就 return」的写法，你选哪个？条件顺序怎么排？',
        keyPoints: [
          '写「早返回」的卫语句：非法输入、边界校验放最前面，命中即 return，函数体少一层缩进。',
          '区间判断必须从严到宽（或从宽到严）单向排列，不能出现重叠区间，否则前面的分支会吃掉后面的。',
          'elif 和连续 if 的区别：elif 命中后整条链短路，连续 if 会继续判；多个互斥条件用 elif 或早返回都行，但绝不要用连续 if 判区间。',
          '函数末尾没有 return 会返回 None，这是「忘记写 return」类 bug 的根源；用类型注解 -> str 加上 mypy 能提前抓到。',
          '校验前置的价值：所有分支都不用重复判断范围，逻辑只有一份。',
        ],
        badAnswerTrap:
          '「都一样，反正每个分支都写全了」——重叠区间时结果直接错（比如先判 score >= 60 再判 score >= 90，90 分永远被算成及格）；面试官最爱拿这个反问。',
      },
    ],
    realWorldLab: {
      title: '把折扣与分页写成模块，用 pdb 真的断点调一次',
      setupCmd:
        'cd ~/py-day01 && source .venv/bin/activate && mkdir -p day02 && cd day02 && python -V',
      taskSteps: [
        '新建 pricing.py，写入 tiered_discount 与 paginate 两个函数，再加一个 if __name__ == "__main__": 自测入口，用断言覆盖 199.99 / 200 / 1000+vip 三个边界。',
        '运行 python pricing.py，确认所有断言通过、没有任何输出报错。',
        '执行 python -m pdb pricing.py，在 pdb 里敲 b tiered_discount、c、p total、p level、n、q，亲手看一次变量值。',
        '故意把 min(base + bonus, 0.2) 里的 0.2 改成 0.3，再跑一次，观察断言失败时打印的实际值。',
        '改回来，然后执行 git init && git add pricing.py && git commit -m "feat: tiered discount and paginate" 留档。',
      ],
      checklist: [
        'python pricing.py 退出码为 0，三个边界断言（199.99 / 200 / 1000+vip）全部通过。',
        '能用 pdb 说清 total 和 level 在命中分支时的取值，并给出 b/c/p/n/q 的实际用法。',
        '把封顶值改错时，断言失败信息能明确打印出「期望 0.2 实际 0.3」这类可读内容（而不是裸 AssertionError）。',
      ],
      verifyCmd: 'python pricing.py && echo "exit=$?" && git log --oneline -1',
    },
  },

  /* ------------------------------ 第 3 关 ------------------------------ */
  {
    chapterId: 'ch03-oop-typing',
    scratch: {
      title: '带校验的库存模型 + Protocol 仓储契约',
      spec:
        '给仓储系统写一个 Product 数据模型和一套仓储契约。' +
        'Product 用 @dataclass 定义字段 sku: str、price: float、stock: int = 0，实例化时就要校验；' +
        '提供 restock(n) 与 take(n) 两个方法维护库存。' +
        '再定义一个 @runtime_checkable 的 Protocol 叫 Repository，声明 save(product) 和 get(sku) 两个方法；' +
        '实现 InMemoryRepo 作为内存实现，最后提供 total_value(products) 统计库存总价值。',
      requirements: [
        'Product 必须是 @dataclass：字段校验放在 __post_init__ 里，sku 非空字符串、price 是 > 0 的数字、stock 是 >= 0 的整数，不合法 raise ValueError。',
        '定义 class StockError(ValueError)：库存不足时抛它，而不是普通 ValueError。',
        'take(n)：n <= 0 → raise ValueError（注意不能是 StockError）；n > stock → raise StockError 且 stock 必须保持不变（失败要原子，不能先扣再报错）。',
        'restock(n)：n <= 0 → raise ValueError；返回加完后的库存数。',
        'take(n) 成功时返回扣完后的库存数。',
        'Repository 是 Protocol 且必须加 @runtime_checkable，这样 isinstance(repo, Repository) 才能在运行时判断。',
        'InMemoryRepo 实现 save(product) / get(sku)：save 后 get 能取回相等的对象，get 未知 sku 返回 None。',
        'total_value(products) 返回 round(sum(p.price * p.stock), 2)，空列表返回 0.0。',
      ],
      signatureHint:
        'class StockError(ValueError): ...\n' +
        '@dataclass\nclass Product:\n    sku: str\n    price: float\n    stock: int = 0\n' +
        '    def restock(self, n: int) -> int\n    def take(self, n: int) -> int\n' +
        '@runtime_checkable\nclass Repository(Protocol):\n    def save(self, product: "Product") -> None: ...\n    def get(self, sku: str) -> "Product | None": ...\n' +
        'class InMemoryRepo:\n    def save(self, product) -> None\n    def get(self, sku: str)\n' +
        'def total_value(products: list) -> float',
      testCode: `from dataclasses import is_dataclass, fields

# ---------- Product 结构与校验 ----------
assert is_dataclass(Product), "Product 必须用 @dataclass 定义"
names = [f.name for f in fields(Product)]
assert names == ["sku", "price", "stock"], f"字段必须是 sku/price/stock，实际 {names}"

ok = Product(sku="A1", price=19.9, stock=5)
assert ok.stock == 5 and ok.price == 19.9
assert Product("A1", 19.9) == Product(sku="A1", price=19.9, stock=0), "stock 默认值必须是 0，且 dataclass 要自动生成 __eq__"
assert Product("A1", 1) == Product("A1", 1.0), "price 传 int 也应该被接受"
assert "Product" in repr(ok), f"dataclass 应该自动生成可读的 __repr__，实际 {repr(ok)}"

for kwargs in ({"sku": "", "price": 1.0}, {"sku": "   ", "price": 1.0}, {"sku": "A", "price": 0}, {"sku": "A", "price": -2.5}, {"sku": "A", "price": 1.0, "stock": -1}):
    try:
        Product(**kwargs)
        raise AssertionError(f"Product(**{kwargs}) 必须抛 ValueError")
    except ValueError:
        pass

assert issubclass(StockError, ValueError), "StockError 必须是 ValueError 的子类，方便上层统一捕获"

# ---------- restock / take ----------
p = Product("A1", 10.0, 2)
assert p.restock(3) == 5 and p.stock == 5, f"restock(3) 后库存应为 5，实际 {p.stock}"
assert p.take(5) == 0 and p.stock == 0, f"take(5) 后库存应为 0，实际 {p.stock}"

try:
    p.take(1)
    raise AssertionError("库存 0 时 take(1) 必须抛 StockError")
except StockError:
    assert p.stock == 0, "抛 StockError 时库存不能变成负数"

p2 = Product("B2", 3.0, 4)
try:
    p2.take(10)
    raise AssertionError("库存不足必须抛 StockError")
except StockError as e:
    assert p2.stock == 4, f"失败时必须保持原子性，库存仍应是 4，实际 {p2.stock}"

for bad in (0, -1):
    try:
        p2.take(bad)
        raise AssertionError(f"take({bad}) 必须抛 ValueError")
    except StockError:
        raise AssertionError(f"take({bad}) 是参数非法，应该抛普通 ValueError，不要抛 StockError")
    except ValueError:
        pass
    try:
        p2.restock(bad)
        raise AssertionError(f"restock({bad}) 必须抛 ValueError")
    except ValueError:
        pass

# ---------- Protocol 契约 ----------
assert isinstance(InMemoryRepo(), Repository), "InMemoryRepo 必须满足 Repository 契约（记得给 Protocol 加 @runtime_checkable）"

class NotARepo:
    pass

assert not isinstance(NotARepo(), Repository), "没有任何方法的空类不该通过 Repository 检查"

repo = InMemoryRepo()
repo.save(ok)
assert repo.get("A1") == ok, f"save 之后 get 应取回相等的对象，实际 {repo.get('A1')}"
assert repo.get("不存在的sku") is None, "get 未知 sku 必须返回 None"
repo.save(Product("A1", 20.0, 1))
assert repo.get("A1") == Product("A1", 20.0, 1), "同一个 sku 再 save 应该覆盖旧值"

# ---------- total_value ----------
assert total_value([]) == 0.0, "空列表要返回 0.0"
items = [Product("A1", 19.9, 2), Product("B2", 8.5, 3)]
assert abs(total_value(items) - 65.3) < 0.005, f"库存总价值应为 65.30，实际 {total_value(items)}"

print("✅ 判题通过：dataclass 校验 + 原子扣减 + Protocol 契约 + 汇总全对")`,
      referenceSolution: `from dataclasses import dataclass
from typing import Protocol, runtime_checkable


class StockError(ValueError):
    """库存不足：和「参数非法」区分开，上层可以只捕这一种。"""


@dataclass
class Product:
    sku: str
    price: float
    stock: int = 0

    def __post_init__(self) -> None:
        if not isinstance(self.sku, str) or not self.sku.strip():
            raise ValueError(f"sku 必须是非空字符串，收到 {self.sku!r}")
        if isinstance(self.price, bool) or not isinstance(self.price, (int, float)) or self.price <= 0:
            raise ValueError(f"price 必须是大于 0 的数字，收到 {self.price!r}")
        if isinstance(self.stock, bool) or not isinstance(self.stock, int) or self.stock < 0:
            raise ValueError(f"stock 必须是 >= 0 的整数，收到 {self.stock!r}")

    def restock(self, n: int) -> int:
        if n <= 0:
            raise ValueError(f"入库数量必须 > 0，收到 {n}")
        self.stock += n
        return self.stock

    def take(self, n: int) -> int:
        if n <= 0:
            raise ValueError(f"出库数量必须 > 0，收到 {n}")
        if n > self.stock:
            raise StockError(f"{self.sku} 库存不足：要出 {n}，只剩 {self.stock}")
        self.stock -= n
        return self.stock


@runtime_checkable
class Repository(Protocol):
    def save(self, product: Product) -> None: ...

    def get(self, sku: str) -> "Product | None": ...


class InMemoryRepo:
    def __init__(self) -> None:
        self._items: dict[str, Product] = {}

    def save(self, product: Product) -> None:
        self._items[product.sku] = product

    def get(self, sku: str) -> "Product | None":
        return self._items.get(sku)


def total_value(products: list[Product]) -> float:
    return round(sum(p.price * p.stock for p in products), 2)


p = Product("A1", 19.9, 2)
repo = InMemoryRepo()
repo.save(p)
print(repo.get("A1"), total_value([p]))`,
    },
    interviews: [
      {
        question: '函数签名写了 name: str，调用时传 123 会报错吗？类型注解到底有什么用？',
        keyPoints: [
          '不会报错。类型注解运行时完全不检查，只是给人和静态检查器（mypy / pyright / IDE）看的说明书。',
          '运行时校验只能靠 Pydantic、dataclass 的 __post_init__ 里手写 if，或者 attrs 之类库。',
          '注解的真实价值：把「契约」写在代码里，mypy 能在提交前抓出 str/int 混用、None 未处理等一整类 bug。',
          '鸭子类型：运行时只看有没有对应属性和方法，不看继承关系；Protocol 就是把鸭子类型写成可被 mypy 检查的显式契约。',
          'Protocol 加 @runtime_checkable 之后才能 isinstance 判断，但它只检查方法是否存在、不检查签名，且比继承检查慢。',
        ],
        badAnswerTrap:
          '「加了注解 Python 就会自动校验类型」——这是最常见的错。面试官接着问「那为什么我的 mypy 报了错，程序还是跑起来了？」就是在考这个点。',
      },
      {
        question: '为什么 take() 库存不足时要先判断再扣减？抛异常时对象状态为什么必须保持干净？',
        keyPoints: [
          '先校验再修改（check-then-act）保证失败原子性：抛异常时对象内部状态没被改脏，调用方 catch 之后还能继续用这个对象。',
          '反例 self.stock -= n 之后再判断为负再 raise，库存已经变成负数了，日志和账对不上。',
          '把「参数非法」（ValueError）和「业务规则不满足」（StockError）分成两类异常，上层可以精确捕获并决定重试还是提示。',
          '自定义异常继承 ValueError 的好处：粗粒度的 except ValueError 能兜住，细粒度也能单独捕。',
          '更严格的业务场景要在数据库层用事务/条件更新（UPDATE ... WHERE stock >= n）保证，内存对象只是同一思想的缩小版。',
        ],
        badAnswerTrap:
          '「反正抛异常了，状态脏了也没人用」——并发场景下同一个对象会被别的请求读到，脏状态就是超卖；面试官会立刻把话题引到「数据库怎么防超卖」。',
      },
    ],
    realWorldLab: {
      title: '用 mypy --strict 把注解变成真正的检查',
      setupCmd:
        'cd ~/py-day01 && source .venv/bin/activate && mkdir -p day03 && cd day03 && uv pip install mypy && mypy --version',
      taskSteps: [
        '新建 models.py，写入 Product / StockError / Repository / InMemoryRepo / total_value，并给所有函数加完整注解。',
        '执行 mypy --strict models.py，把报出来的每一条（比如缺少返回类型、Protocol 方法缺 self）都改掉，直到 Success: no issues found。',
        '故意写一行 total_value([1, 2, 3]) 或 p.take("3")，再跑 mypy，观察它如何在运行前就指出类型错误。',
        '再故意写 StockError 但 except ValueError 之外的窄捕获，确认 mypy 不会报错但运行时行为不同——用 python -c 亲手验证异常层级。',
        '写一个 tests.py 用 assert 覆盖 take 的三种路径（成功 / 参数非法 / 库存不足），python tests.py 跑通。',
      ],
      checklist: [
        'mypy --strict models.py 输出 Success: no issues found，且没有用 # type: ignore 蒙过去。',
        'isinstance(InMemoryRepo(), Repository) 返回 True，isinstance(object(), Repository) 返回 False。',
        'take(0) 抛的是普通 ValueError、take(超量) 抛的是 StockError，且两种失败后 stock 都没有被改。',
      ],
      verifyCmd: 'mypy --strict models.py && python tests.py && echo "ALL GREEN"',
    },
  },

  /* ------------------------------ 第 4 关 ------------------------------ */
  {
    chapterId: 'ch04-io-logging',
    scratch: {
      title: 'JSONL 事件管道：坏行不中断，日志能落地',
      spec:
        '日志平台每天要处理 JSONL 事件文件。请实现 read_events(path) 和 write_report(events, errors, out_path, logger=None)。' +
        'read_events 逐行读取 JSONL：空行跳过，解析失败或不是 JSON 对象的行收进 errors（消息里必须带 1-based 行号），' +
        '合法行收进 events，坏行绝不能中断整个读取。' +
        'write_report 生成汇总报告 {"total", "failed", "by_level", "first_error"} 并以 UTF-8 写盘。',
      requirements: [
        'read_events(path) 返回 (events, errors)：events 是 dict 列表，errors 是字符串列表。',
        '文件不存在必须让 FileNotFoundError 自然抛出，不许 try/except 吞掉。',
        '空行和只有空白的行直接跳过，不算错。',
        'JSON 解析失败 → errors 里追加一条含行号的说明；解析成功但不是 dict（比如 list、数字）→ 也要进 errors。',
        '必须用 encoding="utf-8" 打开文件，中文内容读出来不能乱码。',
        'write_report：by_level 按 event.get("level", "UNKNOWN") 计数；first_error 是 errors[0]（没有错就是 None）。',
        'write_report：out_path 的父目录不存在时要自动 os.makedirs(..., exist_ok=True)。',
        'write_report：传了 logger 就对每条 error 调一次 logger.warning(...)；不传 logger 也要能正常跑。',
        '写盘用 json.dump(..., ensure_ascii=False, indent=2) + encoding="utf-8"，并返回报告 dict。',
      ],
      signatureHint:
        'def read_events(path: str) -> tuple[list, list]\n' +
        'def write_report(events: list, errors: list, out_path: str, logger=None) -> dict',
      testCode: `import json
import logging
import os
import shutil

work = "wr_ch04_tmp"
shutil.rmtree(work, ignore_errors=True)
os.makedirs(work, exist_ok=True)
src = os.path.join(work, "events.jsonl")

lines = [
    '{"level": "INFO", "msg": "启动服务"}',
    '',
    '   ',
    '{"level": "ERROR", "msg": "查询失败"}',
    '{"level": "WARN"',
    '[1, 2, 3]',
    '{"msg": "没有 level 字段"}',
]
with open(src, "w", encoding="utf-8") as fh:
    fh.write("\\n".join(lines) + "\\n")

events, errors = read_events(src)
assert isinstance(events, list) and isinstance(errors, list), f"必须返回 (list, list)，实际 {(type(events), type(errors))}"
assert len(events) == 3, f"3 条合法事件，实际 {len(events)} 条：{events}"
assert len(errors) == 2, f"第 5 行坏 JSON、第 6 行不是对象，共 2 条错，实际 {errors}"
assert "5" in errors[0], f"错误消息必须带行号 5，实际 {errors[0]!r}"
assert "6" in errors[1], f"错误消息必须带行号 6，实际 {errors[1]!r}"
assert events[0]["msg"] == "启动服务", f"中文读出来乱码了：{events[0]}"
assert events[1]["level"] == "ERROR"

try:
    read_events(os.path.join(work, "nope.jsonl"))
    raise AssertionError("文件不存在必须抛 FileNotFoundError")
except FileNotFoundError:
    pass

# ---------- logger 捕获 ----------
records = []


class Capture(logging.Handler):
    def emit(self, record):
        records.append(record)


logger = logging.getLogger("wr_ch04")
logger.setLevel(logging.DEBUG)
logger.handlers = [Capture()]

out = os.path.join(work, "deep", "report.json")
report = write_report(events, errors, out, logger=logger)

assert report == {"total": 3, "failed": 2, "by_level": {"INFO": 1, "ERROR": 1, "UNKNOWN": 1}, "first_error": errors[0]}, (
    f"报告内容不对：{report}"
)
assert len(records) == 2, f"2 条错误要各打一条 warning，实际 {len(records)} 条"
assert all(r.levelno == logging.WARNING for r in records), "错误必须用 logger.warning 级别记录"
assert os.path.exists(out), "父目录不存在时也要自动创建并写出文件"

with open(out, encoding="utf-8") as fh:
    raw = fh.read()
assert json.loads(raw) == report, "写盘内容和返回的 report 必须一致"
assert "行" in raw, f"中文必须原样写入（ensure_ascii=False），实际文件内容：{raw}"

# 不传 logger 也要能跑
out2 = os.path.join(work, "report2.json")
assert write_report([], [], out2)["total"] == 0, "空输入的报告 total 必须是 0"
with open(out2, encoding="utf-8") as fh:
    assert json.load(fh)["first_error"] is None, "没有错误时 first_error 必须是 None"

shutil.rmtree(work, ignore_errors=True)
print("✅ 判题通过：JSONL 容错解析 + 行号定位 + 结构化日志 + UTF-8 落盘全对")`,
      referenceSolution: `import json
import logging
import os


def read_events(path: str) -> tuple[list, list]:
    events: list = []
    errors: list = []
    with open(path, encoding="utf-8") as fh:
        for lineno, line in enumerate(fh, start=1):
            text = line.strip()
            if not text:
                continue
            try:
                payload = json.loads(text)
            except json.JSONDecodeError as exc:
                errors.append(f"第 {lineno} 行: JSON 解析失败 ({exc.msg})")
                continue
            if not isinstance(payload, dict):
                errors.append(f"第 {lineno} 行: 不是 JSON 对象，收到 {type(payload).__name__}")
                continue
            events.append(payload)
    return events, errors


def write_report(events: list, errors: list, out_path: str, logger=None) -> dict:
    by_level: dict = {}
    for event in events:
        level = event.get("level", "UNKNOWN")
        by_level[level] = by_level.get(level, 0) + 1

    if logger is not None:
        for message in errors:
            logger.warning("事件解析失败: %s", message)

    report = {
        "total": len(events),
        "failed": len(errors),
        "by_level": by_level,
        "first_error": errors[0] if errors else None,
    }

    parent = os.path.dirname(os.path.abspath(out_path))
    if parent:
        os.makedirs(parent, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    return report


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("event-pipeline")
events, errors = read_events("events.jsonl") if os.path.exists("events.jsonl") else ([], ["第 1 行: 文件还没生成"])
print(write_report(events, errors, "report.json", logger=log))`,
    },
    interviews: [
      {
        question: 'try / except Exception 一把梭和精准捕获，线上排查问题时的差别有多大？',
        keyPoints: [
          'except Exception 会把 KeyError、TypeError 这类「代码写错了」的 bug 一起吞掉，程序继续跑，产出错误结果还不出错，最难查。',
          '精准捕获：只捕可预期的（FileNotFoundError、json.JSONDecodeError、TimeoutError），其余让它冒泡，由最外层统一记录。',
          '必须留痕：except 里至少 logger.exception(...) 或 raise NewError(...) from exc，绝不能 except: pass。',
          '自定义异常（class ConfigError(ValueError)）能把「业务语义」带出去，上层按异常类型决定重试 / 降级 / 报警。',
          'raise ... from exc 保留异常链，traceback 里能看到根因，这是排查效率的关键。',
        ],
        badAnswerTrap:
          '「加个 try/except 保证程序不崩，用户体验更好」——面试官会问：那数据没写进去，你的接口返回的是成功还是失败？把失败吞成成功是线上最贵的一类 bug。',
      },
      {
        question: '为什么用 logging 而不是 print？多线程 / 生产环境里日志要怎么配？',
        keyPoints: [
          'logging 有级别（DEBUG/INFO/WARNING/ERROR），可以用一个开关控制输出量，print 做不到；上线后不用改代码就能调级别。',
          'logging 自带时间、级别、logger 名、行号等上下文，排查时能还原现场；还支持 handler 分流（控制台 + 文件 + 采集器）。',
          '库代码里只能用 logging.getLogger(__name__)，绝不能 basicConfig，否则会污染宿主程序的日志配置。',
          '文件 handler 要配 rotation（RotatingFileHandler）防打爆磁盘；多进程要用 QueueHandler 或直接输出到 stdout 交给容器采集。',
          '写文件要 encoding="utf-8"，否则中文在某些平台会变成乱码或抛 UnicodeEncodeError。',
        ],
        badAnswerTrap:
          '「print 加个时间戳就是日志了」——追问「怎么只在上线环境打 WARNING 以上」「怎么把日志同时写文件和控制台」「多进程写同一个文件会怎样」，三个问题基本都会卡住。',
      },
    ],
    realWorldLab: {
      title: '真实 JSONL 落盘 + 日志文件 + json.tool 验收',
      setupCmd:
        'cd ~/py-day01 && source .venv/bin/activate && mkdir -p day04 && cd day04 && printf \'{"level":"INFO","msg":"启动"}\\n\\n{"level":"ERROR","msg":"查询失败"}\\n{"bad json\\n\' > events.jsonl && cat -A events.jsonl | head',
      taskSteps: [
        '新建 pipeline.py，写入 read_events / write_report，并在 __main__ 里用 logging.basicConfig(filename="run.log", encoding="utf-8", level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s") 配置真实文件日志。',
        '运行 python pipeline.py，确认控制台没有 traceback，且生成了 report.json 与 run.log。',
        '执行 cat run.log 与 python -m json.tool report.json，核对日志里有 WARNING 行、报告里 failed=1。',
        '把 events.jsonl 里的一行改成中文，重跑，确认 report.json 里中文原样显示（不是 \\uXXXX）。',
        '故意 rm events.jsonl 再跑一次，确认 FileNotFoundError 被 __main__ 捕获并打印成可读提示，而不是整段 traceback。',
      ],
      checklist: [
        'run.log 里能看到带时间戳和级别 WARNING 的一行，且中文没乱码。',
        'python -m json.tool report.json 能通过（说明是合法 JSON），failed 与手数坏行数一致。',
        '删掉输入文件后脚本给出明确提示且不抛裸 traceback；补回文件后又能正常跑完。',
      ],
      verifyCmd: 'python pipeline.py && python -m json.tool report.json > /dev/null && tail -n 3 run.log',
    },
  },

  /* ------------------------------ 第 5 关 ------------------------------ */
  {
    chapterId: 'ch05-eng-tooling',
    scratch: {
      title: '配置加载 + 密钥脱敏：把 .env 里的坑提前踩一遍',
      spec:
        '服务启动时要读环境变量：必填 API_KEY 与 DATABASE_URL，可选 PORT（默认 8000）、DEBUG（默认 "0"）、TIMEOUT_SECONDS（默认 30）。' +
        '请实现 load_settings(env=None) 与 redact(data)。' +
        'load_settings 在 env 为 None 时读 os.environ，否则用传入的 dict（方便测试，也便于将来换成配置中心）。' +
        'redact 递归把敏感字段的值替换成 "***"，用于打日志前脱敏。',
      requirements: [
        '定义 class ConfigError(ValueError)，所有配置问题都抛它。',
        '必填项缺失时一次性报全部：错误消息里按字母序列出所有缺失变量名（如 "API_KEY, DATABASE_URL"），不能只报第一个。',
        '字符串类配置要 .strip()；API_KEY 只有空白字符也要算缺失。',
        'PORT 必须是 1~65535 的整数，TIMEOUT_SECONDS 必须是正整数，转不了或越界 → ConfigError，消息里出现原始环境变量名（大写）。',
        'DEBUG 只有 "1"/"true"/"True" 视为 True，其余视为 False，缺省 False。',
        'load_settings 返回 {"api_key", "database_url", "port", "debug", "timeout_seconds"}，键名全小写，且不允许修改传入的 env。',
        'redact(data)：key 小写后包含 secret / token / password / api_key / apikey / authorization 中任意一个 → 值替换为 "***"。',
        'redact(data)：嵌套 dict 和 list[dict] 都要递归处理，普通字段原样保留，且不能修改入参（返回新对象）。',
      ],
      signatureHint:
        'class ConfigError(ValueError): ...\n' +
        'def load_settings(env: dict | None = None) -> dict\n' +
        'def redact(data: dict) -> dict',
      testCode: `base = {"API_KEY": " sk-abc ", "DATABASE_URL": "postgres://localhost/db"}

# ---------- 必填缺失一次性报全 ----------
try:
    load_settings({})
    raise AssertionError("缺必填项必须抛 ConfigError")
except ConfigError as e:
    msg = str(e)
    assert "API_KEY" in msg and "DATABASE_URL" in msg, f"错误消息要一次列出所有缺失项，实际 {msg!r}"
    assert msg.index("API_KEY") < msg.index("DATABASE_URL"), f"缺失项要按字母序排列，实际 {msg!r}"

# ---------- 默认值 + 类型转换 ----------
got = load_settings(dict(base))
assert got == {
    "api_key": "sk-abc",
    "database_url": "postgres://localhost/db",
    "port": 8000,
    "debug": False,
    "timeout_seconds": 30,
}, f"默认值与 strip 处理不对：{got}"
assert isinstance(got["port"], int) and isinstance(got["timeout_seconds"], int), "port / timeout_seconds 必须是 int"
assert got["debug"] is False, "debug 必须是 bool"

custom = load_settings({**base, "PORT": "9000", "DEBUG": "1", "TIMEOUT_SECONDS": "5"})
assert custom["port"] == 9000 and custom["debug"] is True and custom["timeout_seconds"] == 5, f"自定义值没生效：{custom}"
assert load_settings({**base, "DEBUG": "0"})["debug"] is False, "DEBUG=0 必须解析成 False"

frozen_env = {**base, "PORT": "8080"}
snapshot = dict(frozen_env)
load_settings(frozen_env)
assert frozen_env == snapshot, "load_settings 不允许修改传入的 env"

# ---------- 非法值 ----------
for bad_key, bad_value in (("PORT", "abc"), ("PORT", "0"), ("PORT", "70000"), ("TIMEOUT_SECONDS", "abc"), ("TIMEOUT_SECONDS", "0")):
    env = {**base, bad_key: bad_value}
    try:
        load_settings(env)
        raise AssertionError(f"{bad_key}={bad_value!r} 必须抛 ConfigError")
    except ConfigError as e:
        assert bad_key in str(e), f"错误消息要出现环境变量名 {bad_key}，实际 {e!r}"

try:
    load_settings({**base, "API_KEY": "   "})
    raise AssertionError("API_KEY 全是空白必须算缺失")
except ConfigError as e:
    assert "API_KEY" in str(e), f"错误消息要出现 API_KEY，实际 {e!r}"

# ---------- redact ----------
payload = {
    "user": "alice",
    "API_KEY": "sk-1",
    "nested": {"db_password": "p@ss", "list": [{"Authorization": "Bearer x"}, "plain"], "count": 3},
    "PORT": 8000,
}
import copy

frozen = copy.deepcopy(payload)
out = redact(payload)
assert out["user"] == "alice", "普通字段必须原样保留"
assert out["API_KEY"] == "***", f"API_KEY 必须被脱敏，实际 {out['API_KEY']!r}"
assert out["nested"]["db_password"] == "***", "嵌套 dict 里的 password 也要脱敏"
assert out["nested"]["list"][0]["Authorization"] == "***", "list 里的 dict 也要递归脱敏"
assert out["nested"]["list"][1] == "plain", "list 里的普通字符串要保留"
assert out["nested"]["count"] == 3, "非敏感数字要保留"
assert out["PORT"] == 8000, "PORT 不含敏感词，不能被误杀"
assert payload == frozen, "redact 不允许修改入参"

print("✅ 判题通过：必填校验 + 类型转换 + 全量报错 + 递归脱敏 + 不改入参全对")`,
      referenceSolution: `import os

REQUIRED = ("API_KEY", "DATABASE_URL")
SENSITIVE = ("secret", "token", "password", "api_key", "apikey", "authorization")


class ConfigError(ValueError):
    """配置不合法：消息里必须写清是哪个环境变量。"""


def load_settings(env: dict | None = None) -> dict:
    source = os.environ if env is None else env

    missing = sorted(name for name in REQUIRED if not str(source.get(name, "")).strip())
    if missing:
        raise ConfigError("缺少必填环境变量: " + ", ".join(missing))

    port_raw = str(source.get("PORT", "8000")).strip()
    try:
        port = int(port_raw)
    except ValueError:
        raise ConfigError(f"PORT 必须是整数，收到 {port_raw!r}") from None
    if not 1 <= port <= 65535:
        raise ConfigError(f"PORT 必须在 1~65535 之间，收到 {port}")

    timeout_raw = str(source.get("TIMEOUT_SECONDS", "30")).strip()
    try:
        timeout = int(timeout_raw)
    except ValueError:
        raise ConfigError(f"TIMEOUT_SECONDS 必须是整数，收到 {timeout_raw!r}") from None
    if timeout <= 0:
        raise ConfigError(f"TIMEOUT_SECONDS 必须大于 0，收到 {timeout}")

    debug_raw = str(source.get("DEBUG", "0")).strip().lower()

    return {
        "api_key": str(source["API_KEY"]).strip(),
        "database_url": str(source["DATABASE_URL"]).strip(),
        "port": port,
        "debug": debug_raw in ("1", "true"),
        "timeout_seconds": timeout,
    }


def _is_sensitive(key: str) -> bool:
    lowered = str(key).lower()
    return any(word in lowered for word in SENSITIVE)


def redact(data: dict) -> dict:
    if isinstance(data, dict):
        return {
            key: ("***" if _is_sensitive(key) else redact(value))
            for key, value in data.items()
        }
    if isinstance(data, list):
        return [redact(item) for item in data]
    return data


settings = load_settings({"API_KEY": " sk-demo ", "DATABASE_URL": "postgres://localhost/db"})
print(redact({"settings": settings, "API_KEY": "sk-demo"}))`,
    },
    interviews: [
      {
        question: '配置为什么不能硬编码在代码里？.env、环境变量、配置中心各自解决什么问题？',
        keyPoints: [
          '硬编码密钥进 Git 就永远在历史里，即使后面删掉也能被翻出来，必须视为已泄漏并立刻轮换。',
          '本地用 .env（.env 必须进 .gitignore，只提交 .env.example 做模板），容器用环境变量，生产用配置中心/密钥管理服务。',
          '优先级要写清楚：命令行参数 > 环境变量 > .env > 代码默认值，否则排查时根本不知道生效的是哪个值。',
          '启动时一次性校验配置（缺必填就 fail fast），别等到第一个请求才报 KeyError。',
          '类型转换要在入口做掉（PORT 转 int、DEBUG 转 bool），业务代码里就不该再出现 os.environ。',
        ],
        badAnswerTrap:
          '「我写在 .env 里就没问题了」——追问：.env 提交了吗？密钥泄漏了怎么轮换？测试怎么覆盖环境变量？三个问题就会暴露只是把硬编码换了个文件。',
      },
      {
        question: 'pytest 和 unittest 你选哪个？怎么测「读环境变量的函数」这种带外部依赖的代码？',
        keyPoints: [
          'pytest 用裸 assert、fixture 做依赖注入、参数化用 parametrize，样板代码比 unittest 少得多，是事实标准。',
          '测环境变量用 monkeypatch.setenv / monkeypatch.delenv，pytest 会自动在用例结束后还原，不用手写 try/finally。',
          '更好的设计是把 env 作为参数传进来（load_settings(env)），这样纯函数式可测，monkeypatch 只是兜底。',
          '测文件用 tmp_path fixture，测网络用 monkeypatch 替换 httpx 客户端或 respx，测试里绝不能打真网络。',
          'CI 里 pytest -q 全绿才算通过；覆盖率不是目标，「每个边界和异常路径都有用例」才是。',
        ],
        badAnswerTrap:
          '「测试里直接 os.environ["API_KEY"]="x"，跑完再删掉」——一旦断言失败就没机会删，后续用例互相污染；面试官会追问「用例执行顺序变了还过吗」。',
      },
    ],
    realWorldLab: {
      title: '完整工程骨架：git + .env + pytest + Docker 一条龙',
      setupCmd:
        'cd ~ && uv venv py-day05 && cd py-day05 && source .venv/bin/activate && uv pip install pytest python-dotenv && git init && printf ".venv/\\n.env\\n__pycache__/\\n.pytest_cache/\\n" > .gitignore',
      taskSteps: [
        '新建 config.py 写入 ConfigError / load_settings / redact，再新建 .env.example（含 API_KEY= / DATABASE_URL= 占位）和本地 .env（填假值）。',
        '新建 test_config.py：用 monkeypatch.setenv 测 os.environ 路径、用 monkeypatch.delenv 测缺失报错、用 parametrize 测 PORT 的三种非法值。',
        '跑 pytest -q，确认全绿；再跑 pytest -q -k "port" 确认参数化用例都在。',
        '写 Dockerfile：FROM python:3.12-slim、COPY requirements.txt、RUN pip install -r requirements.txt、CMD ["python","config.py"]；构建 docker build -t py-day05 .，运行 docker run --rm -e API_KEY=sk-demo -e DATABASE_URL=postgres://x py-day05。',
        'git add . && git commit，然后执行 git status 确认 .env 与 .venv 没有被跟踪（git check-ignore -v .env 能打印忽略规则）。',
      ],
      checklist: [
        'pytest -q 全绿，且测试里没有任何一行真的去读本机 .env（改掉 .env 内容后测试结果不变）。',
        'git check-ignore -v .env 有输出，git ls-files 里没有 .env、没有 .venv、没有 __pycache__。',
        'docker run --rm -e API_KEY=sk-demo -e DATABASE_URL=postgres://x py-day05 能打印脱敏后的配置；去掉 -e API_KEY 时容器以非 0 退出并打印「缺少必填环境变量: API_KEY」。',
      ],
      verifyCmd:
        'pytest -q && git check-ignore -v .env && docker build -q -t py-day05 . && docker run --rm -e API_KEY=sk-demo -e DATABASE_URL=postgres://x py-day05',
    },
  },
];
