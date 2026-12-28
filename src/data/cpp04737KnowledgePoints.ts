/**
 * 04737 C++程序设计（2019 年版 · 辛运帏 陈朔鹰）逐章「核心知识点总结」
 *
 * 与 src/data/cpp04737StudyPlan.ts 中的考纲四层次互补：
 * 考纲回答「考什么、考到哪个层次」，本文件回答「到底怎么理解、怎么写、哪里会错」。
 * 每章 4~6 个核心知识点，覆盖概念、语法模板、底层机制与自考高频易错点。
 *
 * key 与 cpp04737StudyPlan.ts 中的 chapterId 严格一致（ch1 ~ ch9）。
 */

export interface ChapterKnowledgePoint {
  /** 知识点标题（含小节号，如 "1.2 命名空间与 const / 引用"） */
  topic: string;
  /** 精炼核心知识点总结：直击概念、语法规则与底层机制（2~4 句） */
  summary: string;
  /** 关键语法模板 / 代码示例 / 对比规则（可选，3~6 行以内精简代码） */
  codeOrFormula?: string;
  /** 自考高频易错点 / 考坑（可选，1 句话） */
  examTrap?: string;
}

export const CPP04737_CHAPTER_KNOWLEDGE: Record<string, ChapterKnowledgePoint[]> = {
  ch1: [
    {
      topic: '1.1 程序结构与标准输入输出',
      summary:
        'C++ 程序由预处理指令、主函数 main 与若干函数构成，执行永远从 main 开始、从 main 结束；main 的标准形式为 int main()，正常返回 0。标准输入输出通过 iostream 头文件中的流对象 cin / cout 完成，编译器靠 <<、>> 的运算符重载自动判别数据类型，无需像 printf/scanf 那样写格式串。endl 表示换行并强制刷新缓冲区。',
      codeOrFormula:
        '#include <iostream>\nusing namespace std;\nint main() {\n    int a, b;\n    cin >> a >> b;      // 连续提取，自动跳过空白\n    cout << a + b << endl;\n    return 0;\n}',
      examTrap: '<< 是「插入」到输出流，>> 是「提取」自输入流，方向记反是最常见的送分题失分点。',
    },
    {
      topic: '1.2 命名空间与作用域限定符 ::',
      summary:
        'namespace 用于把标识符划分到独立作用域，解决不同库之间的同名冲突；访问时用「命名空间名::标识符」，或先用 using namespace 声明开放整个命名空间，using 声明则只开放某一个名字。C++ 标准库的所有名字都放在 std 命名空间中。:: 是作用域限定符，也可用于访问全局变量（写作 ::x）与类的静态成员。',
      codeOrFormula:
        'namespace A { int x = 1; }\nnamespace B { int x = 2; }\n// A::x → 1，B::x → 2\nusing namespace std;   // 开放整个 std\nusing std::cout;       // 只开放 cout 一个名字',
      examTrap: '在头文件中写 using namespace std; 会污染包含它的所有文件，工程中应避免；自考简答题常考。',
    },
    {
      topic: '1.3 const 常量与引用 &',
      summary:
        'const 定义的是「只读变量」而非符号常量，有类型、有地址、参与类型检查，作用域与普通变量相同（优于 #define）。引用 & 是变量的别名，必须在定义时初始化且一经绑定不可改绑；对引用的所有操作都是对原变量的操作。引用与指针的区别：引用不是独立对象、不存在空引用、不能做引用数组、不能取「引用的地址」去得到新对象。',
      codeOrFormula:
        'const int N = 10;        // 有类型、可作数组长度\nint a = 5;\nint& r = a;   r = 7;      // a 变成 7\nconst int& cr = a;       // 常引用只读\nint* p = &a;             // 指针需解引用 *p',
      examTrap: '常引用 const int& 可以绑定到表达式/常量，普通引用 int& 只能绑定到左值，否则编译错误。',
    },
    {
      topic: '1.4 函数重载、默认参数与内联函数',
      summary:
        '函数重载要求同名函数参数个数或参数类型不同（仅返回类型不同不能构成重载，因为编译器无法在调用处仅凭返回类型选择版本）。默认参数必须在参数表尾部连续给出，且调用时不能重复指定。inline 内联函数建议编译器直接把函数体展开到调用处，用来消除小函数频繁调用的开销，它只是建议、不是强制，也不做类型检查。',
      codeOrFormula:
        'int max(int a, int b);\nint max(int a, int b, int c);        // 重载\nint max(double a, double b);         // 重载\ndouble f(double x, int n = 2);       // 默认参数放尾部',
      examTrap: '重载二义性：max(1, 2.5) 会让编译器在 int 版与 double 版之间二义，调用必须类型匹配到唯一版本。',
    },
    {
      topic: '1.5 动态内存管理 new / delete',
      summary:
        'new 在堆上分配内存并调用构造函数，返回指向该对象（或数组首元素）的指针；delete 先调用析构函数再释放内存。二者必须配对：new 单个对象用 delete，new T[n] 用 delete[]，否则数组元素只析构第一个，导致内存泄漏。new 失败时抛出 bad_alloc 异常（而非返回 NULL），可配合 nothrow。',
      codeOrFormula:
        'int* p = new int(5);            // 单个，初值 5\nint* arr = new int[10];         // 数组\ndelete p;                       // 配 delete\ndelete[] arr;                   // 配 delete[]',
      examTrap: 'new[] 与 delete[] 不配对、或 delete 后重复 delete，是最典型的程序改错题考点。',
    },
    {
      topic: '1.6 值传递 / 指针传递 / 引用传递',
      summary:
        '值传递拷贝实参，形参改变不影响实参；指针传递拷贝的是地址，可通过解引用修改实参；引用传递形参是实参的别名，直接修改实参且语法比指针简洁、无需判空。三者都只把实参「送进」函数这一层，函数内对形参本身的重新赋值只有引用传递会作用于实参。',
      codeOrFormula:
        'void swap(int a, int b);        // 值传递：无效\nvoid swap(int* a, int* b);      // 指针：swap(&x,&y)\nvoid swap(int& a, int& b);      // 引用：swap(x,y)',
      examTrap: '问「为什么交换失败」一律答：函数内交换的是形参副本，未通过地址或引用回写实参。',
    },
  ],
  ch2: [
    {
      topic: '2.1 面向对象的三大特性',
      summary:
        '封装把数据与操作数据的函数绑定为类，通过访问控制隐藏内部实现、只暴露必要接口；继承允许派生类复用基类的属性与行为并加以扩展，形成类层次；多态指同一消息（成员函数调用）在不同对象上产生不同响应，C++ 通过虚函数与基类指针/引用在运行期实现。三者共同目的是提高可重用性、可维护性与可扩展性。',
      codeOrFormula:
        '封装 → 类 + 访问控制\n继承 → class Derived : public Base\n多态 → 基类指针 + virtual 函数\n（基类指针 → 派生类对象，运行期决定调用谁）',
    },
    {
      topic: '2.2 类的声明与访问控制（class vs struct）',
      summary:
        '类由数据成员（属性）与成员函数（方法）组成，访问控制符有 public（类内外均可访问）、private（仅类内部及友元）、protected（类内部与派生类）。class 的默认访问权限是 private，struct 的默认权限是 public；两者的唯一区别就在于默认权限（传统 C 结构体也可含成员函数）。习惯上对外接口写 public，数据成员写 private。',
      codeOrFormula:
        'class A { int x; public: int get(); };   // x 是 private\nstruct B { int y; private: int z; };      // y 是 public\nclass A { public: int get(); private: int x; };',
      examTrap: '「class 与 struct 的区别」标准答案只有默认访问权限（以及默认继承权限也不同），不要答「struct 不能有函数」。',
    },
    {
      topic: '2.3 对象的创建与成员访问（. 与 ->）',
      summary:
        '对象是类的实例；声明对象时自动为每个数据成员独立分配内存，同类不同对象的成员互不干扰。普通对象（或对象引用）用「对象名.成员」访问；对象指针用「指针->成员」访问，等价于「(*指针).成员」。类本身不占对象内存（只有静态成员在类外单独存储）。',
      codeOrFormula:
        'Point p1, p2;      // 两个独立对象\np1.x = 1;\nPoint* q = &p1;\nq->x = 2;          // 等价于 (*q).x = 2',
      examTrap: '对象指针未指向有效对象（野指针/未 new）就使用 -> 属于严重运行错误，改错题高频。',
    },
    {
      topic: '2.4 构造函数与析构函数',
      summary:
        '构造函数与类同名、无返回值（连 void 都不写），可重载；创建对象时由编译器自动调用一次，负责给数据成员赋初值。若未写任何构造函数，编译器自动生成一个无参默认构造函数；一旦自己写了带参构造函数，系统就不再提供默认无参版本（此时 A a; 会报错，须显式补齐默认构造或用默认参数）。析构函数唯一，写作 ~类名()，无参数、无返回值，在对象生存期结束时（作用域退出、delete 时）自动调用，负责释放资源。',
      codeOrFormula:
        'class A {\npublic:\n  A();  A(int v);       // 构造函数可重载\n  ~A();                  // 析构函数只有一个\n};\nA::A() : x(0) {}         // 用初始化列表赋初值',
      examTrap: '构造函数不能声明为 virtual 且无返回值写法（写成 void A() 是编译错误）；析构函数不能重载。',
    },
    {
      topic: '2.5 对象指针、对象数组与对象引用',
      summary:
        '对象指针指向对象后通过 -> 访问成员，也可用指针数组配合 new 动态创建一批对象；对象数组的每个元素都会各自执行一次构造函数、析构时各执行一次析构函数（顺序与构造相反）。对象引用必须初始化，可作为函数形参以避免拷贝开销，同时保留「.成员」的自然写法。',
      codeOrFormula:
        'A arr[3];                 // 3 次构造，3 次析构\nA* pa = new A[3];\npa[0].f();  (pa+1)->f();\ndelete[] pa;              // 逐个析构',
      examTrap: 'A arr[3]; 需要类提供无参构造函数，否则必须写成 A arr[3] = {A(1), A(2), A(3)};。',
    },
    {
      topic: '2.6 类的抽象与信息隐藏（一定义、两实例、三原则）',
      summary:
        '类是抽象数据类型的机制，纯 OO 观点中「类」是用户自定义类型，「对象」是该类型的实例；一个类可以定义任意多个对象。类把接口与实现分离：接口（public 成员声明）对使用者可见，实现细节（private 数据与函数体）可独立修改，这是信息隐藏与软件可维护性的基础。',
      codeOrFormula:
        'class 类型 {              // 定义类型\n  public: 接口();         // 对外可见\n  private: 数据; 实现();  // 对外隐藏\n};\n类型 对象1, 对象2;        // 实例化',
    },
  ],
  ch3: [
    {
      topic: '3.1 this 指针',
      summary:
        'this 是一个隐含于每个非静态成员函数中的常量指针，指向调用该函数的当前对象（类型为 类名* const），可用来区分同名形参与成员、在成员函数中返回自身（return *this; 支持链式调用）。静态成员函数没有 this 指针；this 只在成员函数内部有效。',
      codeOrFormula:
        'A& A::set(int x) {\n  this->x = x;      // 区分形参与成员\n  return *this;     // 支持链式调用\n}\na.set(1).set(2);',
      examTrap: '静态成员函数不能访问 this 与非静态成员，这是「静态成员函数」必将考到的坑。',
    },
    {
      topic: '3.2 拷贝构造函数与深拷贝 / 浅拷贝',
      summary:
        '拷贝构造函数形如 类名(const 类名&)，用已存在的同类对象初始化新对象；若不写，编译器生成一个按成员逐位拷贝的默认版本。三种调用时机：用对象初始化另一个对象（A b(a);）、对象作为实参值传递、函数以值返回对象（是否拷贝由编译器的 RVO 决定，但语法上计为时机）。默认拷贝只做地址位拷贝，当类中用指针持有动态资源时必须自定义拷贝构造实现深拷贝，否则两个对象指向同一块内存，析构时重复释放。',
      codeOrFormula:
        'A::A(const A& other) {            // 深拷贝\n  len = other.len;\n  p = new int[len];\n  memcpy(p, other.p, sizeof(int) * len);\n}',
      examTrap: '浅拷贝导致「两个对象指向同一内存 → 改一个影响另一个 → 析构二次释放」，是改错题第一高频。',
    },
    {
      topic: '3.3 组合类、初始化列表与构造/析构顺序',
      summary:
        '组合类描述 has-a（整体与部分）关系，其成员是另一个类的对象。构造顺序为：先按「成员在类中的声明顺序」（不是初始化列表书写顺序）构造成员对象，再执行自身构造函数体；析构顺序与之完全相反。成员对象的初始化必须写在初始化列表里，因为进入函数体前成员对象已经构造完毕。const 成员与引用成员不能用赋值方式赋值，必须用初始化列表初始化。',
      codeOrFormula:
        'class Line {  Point a, b;      // 先 a 后 b\npublic:\n  Line() : a(0,0), b(1,1) {}  // 只能这样初始化\n};\n// 构造：a → b → Line；析构：~Line → ~b → ~a',
      examTrap: '初始化列表书写顺序与声明顺序不同时，实际仍按声明顺序构造 —— 经典判断题陷阱。',
    },
    {
      topic: '3.4 static 静态数据成员与静态成员函数',
      summary:
        '静态数据成员属于类而非某个对象，全类共享一份，不计入对象大小，必须在类外进行定义和初始化（类型 类名::成员 = 初值;），类内只能声明。静态成员函数不依附对象、没有 this 指针，只能用 类名::函数() 或对象调用，且只能直接访问静态成员。静态成员的存在使类无需实例化即可使用。',
      codeOrFormula:
        'class Counter {\n  static int n;            // 类内声明\npublic:\n  static int get() { return n; }   // 无 this\n};\nint Counter::n = 0;        // 类外定义，不能带 static',
      examTrap: '类外定义时不能再加 static 关键字；漏写类外定义会报「未定义引用」。',
    },
    {
      topic: '3.5 const 对象、常成员函数与常数据成员',
      summary:
        '常对象 const 类名 obj 只能调用常成员函数（成员函数末尾加 const），且一旦初始化不可修改。常成员函数中不能修改数据成员、只能读；若一定要修改某成员（如计数器），该成员须声明为 mutable。常数据成员只能在初始化列表中初始化。常对象/常引用作为形参是 const 正确性的重要用法。',
      codeOrFormula:
        'class A {\n  const int id;      // 必须在初始化列表初始化\n  mutable int cnt;\npublic:\n  int get() const { return cnt; }  // 常成员函数\n};\nconst A a;          // 只能调 get()',
      examTrap: '常成员函数与非 const 版本可以构成重载，常对象自动选择 const 版本。',
    },
    {
      topic: '3.6 友元函数与友元类',
      summary:
        '友元函数/友元类是在类中用 friend 声明、可以访问该类 private 与 protected 成员的外部函数或类，用来在保持封装的前提下提高访问效率（如运算符重载、访问器）。友元关系是单向的（A 声明 B 是友元，B 未必访问 A）、不能传递（A→B、B→C 不推出 A→C）、不能被继承。友元既不是成员函数，也不是对象，它只是获得了访问特权的普通函数。',
      codeOrFormula:
        'class A {\n  int x;\n  friend void show(const A&);   // 友元函数\n  friend class B;                // 友元类\n};',
      examTrap: '「友元的三个特性（单向、不传递、不继承）」是自考简答/选择的固定考点，必须默写。',
    },
  ],
  ch4: [
    {
      topic: '4.1 运算符重载的规则与不可重载的运算符',
      summary:
        '运算符重载是给已有运算符赋予新的运算含义，实质是函数重载，其函数名固定为 operator@（@ 为运算符）。重载不能改变运算符的优先级、结合性、操作数个数（元数）和原有语法结构，也不能创造新运算符；至少有一个操作数为自定义类型，否则会与内置类型冲突。不可重载的 5 个运算符：::（作用域）、.*（成员指针选择）、.（直接成员选择）、?:（三目条件）、sizeof。',
      codeOrFormula:
        '// 不可重载： ::  .  .*  ?:  sizeof\nclass Complex {\npublic:\n  Complex operator+(const Complex&) const;  // 成员形式，1 个形参\n};',
      examTrap: '「不可重载的 5 个运算符」是必背送分题；=、()、[]、-> 只能重载为成员函数。',
    },
    {
      topic: '4.2 成员函数重载 vs 友元函数重载',
      summary:
        '成员函数形式左侧操作数由 this 隐式提供，因此形参个数比实际操作数少 1；友元函数形式没有 this，形参个数与操作数相同。单目运算符常重载为成员函数；双目运算符若要求「左操作数可隐式转换/为内置类型」（如 2 + 复数），必须用友元函数形式，因为成员形式无法把内置类型放在左侧。',
      codeOrFormula:
        'Complex operator+(const Complex& b) const;        // 成员：a + b\nfriend Complex operator+(const Complex& a, const Complex& b); // 友元：a + b',
      examTrap: '问「为什么 + 常写成友元」→ 为了支持 3 + obj 这种左操作数为内置类型的写法。',
    },
    {
      topic: '4.3 赋值运算符 = 重载（深拷贝）',
      summary:
        '编译器生成的默认 operator= 是浅拷贝，当类含指针成员且指向动态资源时必须重载。标准写法三步：① 判断自赋值 if (this == &rhs) return *this; 防自身赋值时先释放自己的资源后拷贝空指针；② 释放原有资源；③ 重新分配并深拷贝。返回值应为 类名& 并返回 *this，以支持 a = b = c 的连等赋值。',
      codeOrFormula:
        'A& A::operator=(const A& rhs) {\n  if (this == &rhs) return *this;   // 自赋值检查\n  delete[] p;\n  p = new int[len = rhs.len];\n  memcpy(p, rhs.p, sizeof(int) * len);\n  return *this;\n}',
      examTrap: '忘记自赋值检查 → x = x; 时先 delete 再拷贝自己已被释放的内存，程序崩溃。',
    },
    {
      topic: '4.4 自增 / 自减运算符 ++ 与 --',
      summary:
        '前置形式 operator++() 作为单目运算（成员形式无形参），先加再返回引用（返回自身），这样连续 ++ 与对结果赋值都合法；后置形式用哑元 int 区分，写作 operator++(int)，表示「先返回旧值再自增」，必须返回对象的值（不能返回引用，因为返回的是临时旧值）。',
      codeOrFormula:
        'A& operator++() { ++n; return *this; }        // ++a\nA operator++(int) { A t = *this; ++n; return t; } // a++',
      examTrap: '后置重载的形参 int 只是哑元标记，调用时不传实参；前置返回引用、后置返回值是固定答法。',
    },
    {
      topic: '4.5 流插入 << / 流提取 >> 必须用友元函数重载',
      summary:
        '<< 与 >> 的左操作数分别是 ostream / istream 对象（内置类型），不是自定义类对象，因此不能用成员函数重载（成员形式要求左侧是类对象），必须写成全局友元函数。返回类型必须是 ostream& / istream& 并返回流本身，才能支持 cout << a << b 这种链式输出。',
      codeOrFormula:
        'friend ostream& operator<<(ostream& os, const A& a) {\n  os << a.x << a.y;\n  return os;\n}\nfriend istream& operator>>(istream& is, A& a);',
      examTrap: '「为什么必须友元且返回流引用」是简答题固定考点：左操作数是流对象，且要支持连续输出。',
    },
    {
      topic: '4.6 类型转换函数与其他常用重载',
      summary:
        '类型转换函数形如 operator 目标类型()，把本类对象转换为其他类型，无返回值类型声明、无参数、只能为成员函数（常声明为 const）。与之相对的是目标类型的转换构造函数（用其他类型构造本类对象），两者并存可能引起二义。常用重载还有下标 operator[]（返回引用以支持读写）、函数调用 operator()、箭头 operator->。',
      codeOrFormula:
        'operator int() const { return n; }        // A → int\nint& operator[](int i) { return data[i]; } // 需返回引用\nfriend A operator-(const A&, const A&);     // 单目/双目',
      examTrap: '类型转换函数不能指定返回类型（写了 int operator int() 是错误），也「没有」参数列表内容。',
    },
  ],
  ch5: [
    {
      topic: '5.1 三种继承方式的访问权限变化',
      summary:
        '派生方式只影响基类成员在派生类中的访问权限，不影响派生类自身成员的权限。public 继承（最常用，表示 is-a）：基类 public→public、protected→protected、private 不可访问；protected 继承：public 与 protected 都降为 protected；private 继承：public 与 protected 都降为 private。无论哪种方式，基类 private 成员在派生类中始终不可直接访问（只能通过基类的公有/保护成员函数间接访问）。',
      codeOrFormula:
        '继承方式      基类 public  基类 protected  基类 private\npublic        public       protected       不可访问\nprotected     protected    protected       不可访问\nprivate       private      private         不可访问',
      examTrap: '「基类 private 成员在派生类中不可访问」是铁律，说明「它在派生类中变成了私有」是错的。',
    },
    {
      topic: '5.2 派生类构造与析构函数的执行顺序',
      summary:
        '创建派生类对象时构造顺序固定为：基类构造函数 → 成员对象（若组合）构造函数 → 派生类自身构造函数体；析构顺序完全相反：派生类析构体 → 成员对象 → 基类。若派生类构造函数未显式调用基类构造，编译器自动调用基类无参（默认）构造函数，因此基类必须提供默认构造或派生类显式用初始化列表指明。',
      codeOrFormula:
        'Derived::Derived(int x) : Base(x), member(x) {\n  // 基类 → 成员对象 → 自身\n}\n// 析构：~Derived → ~member → ~Base',
      examTrap: '析构顺序与构造「完全相反」；顺序题几乎每年必考，按「基类→成员→自身」背。',
    },
    {
      topic: '5.3 同名成员隐藏与作用域限定',
      summary:
        '派生类中定义与基类同名的数据成员或函数会隐藏（而非覆盖）基类的同名成员，此时直接访问得到的是派生类版本（即作用域遮蔽规则）。要访问被隐藏的基类成员必须用「基类名::成员」显式限定；若同名函数参数不同，则会因隐藏而导致基类版本全部不可见（除非加 using 声明）。与虚函数不同，同名非虚函数不算多态覆盖。',
      codeOrFormula:
        'd.Base::show();        // 访问被隐藏的基类函数\nBase::x                // 访问被隐藏的基类数据\nclass D : public B { using B::f; };  // 解除隐藏',
      examTrap: '派生类定义了同名函数后，基类所有同名重载版本都被隐藏，即使参数不同也无法直接调用。',
    },
    {
      topic: '5.4 赋值兼容规则（类型适应）',
      summary:
        '公有派生类对象可以当作基类对象使用：① 派生类对象赋值给基类对象（只保留基类部分，基类成员被赋值，派生部分丢失）；② 基类指针可以指向派生类对象；③ 基类引用可以绑定派生类对象。反向均不成立（基类对象/指针不能直接当作派生类用，除非用 dynamic_cast 显式转换并检查）。这三条正是多态能实现的前提。',
      codeOrFormula:
        'Derived d;\nBase b = d;     // ① 对象切片：只拷基类部分\nBase* p = &d;   // ② 基类指针指向派生对象\nBase& r = d;    // ③ 基类引用绑定派生对象',
      examTrap: '「派生类对象可以直接赋值给基类对象」正确，但方向反过来就是错误；对象切片后无多态。',
    },
    {
      topic: '5.5 多继承与二义性',
      summary:
        '多继承允许一个派生类同时继承多个基类，声明形式为 class D : public A, public B。若多个基类存在同名成员，派生类对象直接访问该成员会产生二义性，必须用「基类名::成员」限定，或在派生类中重新定义同名成员覆盖之。多个基类构造顺序按继承声明顺序，析构顺序反之。',
      codeOrFormula:
        'class D : public A, public B { };\nD d;  d.show();          // 二义性错误\n      d.A::show();       // 显式限定\n      d.B::show();\n// 构造顺序：A → B → D',
      examTrap: '多继承/多基类下成员访问二义性的解决办法只有两种：加作用域限定符，或在派生类里重定义。',
    },
    {
      topic: '5.6 虚基类 virtual（解决菱形继承）',
      summary:
        '当出现「B、C 都继承 A，D 又继承 B 和 C」的菱形结构时，D 中会有两份 A 的成员，既冗余又造成访问二义。解决办法是 B、C 以虚继承方式继承 A（class B : virtual public A），使 A 成为虚基类，D 中只保留一份 A 的成员。虚基类的构造函数由最派生类直接调用，且要在其后代中保证只被构造一次。',
      codeOrFormula:
        'class A { int x; };\nclass B : virtual public A { };\nclass C : virtual public A { };\nclass D : public B, public C { };  // 只有一份 A',
      examTrap: '虚基类只在「菱形」场景使用；虚继承并不会让 A 变成虚基类以外的其他东西，注意它不是虚函数。',
    },
  ],
  ch6: [
    {
      topic: '6.1 静态联编与动态联编',
      summary:
        '联编（绑定）是把函数调用与函数代码对应起来的过程。静态联编在编译/连接阶段完成，依据指针的静态类型，包括普通函数调用、重载函数（按实参类型选版本）、模板实例化；动态联编在运行阶段完成，依据指针/引用实际指向的对象类型，需要「虚函数 + 基类指针或引用」两个条件。前者效率高但不够灵活，后者灵活但有小额运行开销。',
      codeOrFormula:
        '静态联编：普通函数、重载决议、模板实例化、非虚函数\n动态联编：基类指针/引用 + virtual 函数\n（前提：必须通过基类指针或引用调用）',
      examTrap: '「用基类对象直接调用虚函数不会多态」——多态必须走指针或引用，这是最易忽略的条件。',
    },
    {
      topic: '6.2 虚函数的声明与覆盖（override）',
      summary:
        '在基类成员函数声明前加 virtual 使其成为虚函数，派生类中重新定义它即构成覆盖（override），基类中 virtual 属性会自动沿派生链继承下去。覆盖需满足「三同」：函数名相同、参数个数与类型相同、返回类型相同（协变返回类型可为例外）；仅返回类型不同是错误。派生类中即使不写 virtual，该函数仍是虚函数。',
      codeOrFormula:
        'class Base { public: virtual void show() const; };\nclass D : public Base {\npublic: void show() const override;  // 覆盖\n};',
      examTrap: '参数类型或个数不同 → 不是覆盖而是函数隐藏，虚函数表不生效，多态失效（加 override 可让编译器报错）。',
    },
    {
      topic: '6.3 多态的触发条件与调用方式',
      summary:
        '运行期多态需要四要素：存在继承关系、基类中声明虚函数、派生类中覆盖该虚函数、且通过基类指针或基类引用调用虚函数。满足时编译器在运行期通过虚函数表（vptr→vtable）查表，调用对象的实际类型版本；若用「基类对象」直接调用（对象切片）或通过对象名调用，仍按编译期类型静态绑定。构造函数、析构函数内部调用虚函数也只按当前类的版本执行。',
      codeOrFormula:
        'Base* p = new Derived();\np->show();        // 多态：Derived::show\nBase b = Derived();\nb.show();         // 静态：Base::show（切片）\nDerived d; d.show();  // 静态：Derived::show',
      examTrap: '通过对象名（d.show()）调用也是静态联编，只有「指针或引用」才能体现多态。',
    },
    {
      topic: '6.4 纯虚函数与抽象类',
      summary:
        '纯虚函数是在类中只声明不定义（或定义于类外但不可直接调用）、写作 virtual 返回类型 函数名(参数) = 0; 的虚函数，用来表示基类无法给出有意义的默认实现。含有至少一个纯虚函数的类是抽象类：不能实例化对象，不能作为函数返回值/参数或对象成员，只能派生出具体类并在派生类中全部实现这些纯虚函数后才能实例化。抽象类可以定义指针和引用，用来实现接口编程。',
      codeOrFormula:
        'class Shape {\npublic:\n  virtual double area() const = 0;  // 纯虚函数\n  virtual ~Shape() {}\n};\nShape s;         // 错误：抽象类不能实例化\nShape* p;        // 正确：可定义指针',
      examTrap: '抽象类不能定义对象，但可以定义指针与引用 —— 判断/选择题极高频；抽象类也允许有构造函数。',
    },
    {
      topic: '6.5 虚析构函数的必要性',
      summary:
        '当通过基类指针 delete 一个派生类对象时，若析构函数不是虚函数，编译器只按指针的静态类型调用基类析构函数，派生类特有的资源不会被释放，造成内存泄漏。把基类析构函数声明为 virtual（virtual ~Base()）后，delete 能正确沿派生链调用最派生类析构，再逐级回退到基类析构。凡是打算被继承且通过基类指针管理的类，都应把析构函数设为虚。',
      codeOrFormula:
        'class Base { public: virtual ~Base() {} };\nBase* p = new Derived();\ndelete p;      // 无 virtual：只跑 ~Base\n               // 有 virtual：~Derived → ~Base',
      examTrap: '构造函数不能是虚函数，析构函数可以是虚函数；「delete 基类指针不释放派生部分」就是考虚析构的原题。',
    },
    {
      topic: '6.6 虚函数表（vtable）底层机制',
      summary:
        '编译器为每个含有虚函数的类生成一张虚函数表（vtable），表中存放该类各虚函数的入口地址；每个对象头部增加一个隐藏的虚函数表指针 vptr，指向所属类的 vtable。调用虚函数时先由 vptr 找到表、再按固定偏移取函数地址间接调用，这就是动态联编的实现，代价是每个对象多一个指针空间和一次间接寻址。同一类的所有对象共享同一张 vtable。',
      codeOrFormula:
        '对象 [vptr] → 类 vtable:\n  [0] &Base::f1  →  [1] &Base::f2\n派生类覆盖 f1 后，其 vtable 中 [0] 换成 &Derived::f1',
      examTrap: 'sizeof(含虚函数的类对象) 会比成员总和大（多出 vptr 的 8 字节），这是常考的计算题。',
    },
  ],
  ch7: [
    {
      topic: '7.1 C++ 流类层次结构',
      summary:
        'C++ 流体系以 ios_base → ios 为根基类，ios 分别派生出 istream（输入流）与 ostream（输出流），再由二者多重继承出 iostream（双向流）。普通文件流 ifstream/ofstream/fstream 又分别派生自 istream/ostream/iostream；stringstream 系列用于字符串流。模板版本则将字符集参数化（basic_istream<char> 等）。',
      codeOrFormula:
        'ios_base → ios → istream → ifstream / istringstream\n              ↘ ostream → ofstream / ostringstream\nistream + ostream → iostream → fstream / stringstream',
    },
    {
      topic: '7.2 四个标准流对象 cin / cout / cerr / clog',
      summary:
        'cin 是 istream 对象，标准输入（默认键盘，缓冲）；cout 是 ostream 对象，标准输出（缓冲，遇到 endl、flush、缓冲满或程序结束时真正写出）；cerr 是「无缓冲」标准错误输出，立即显示，用于紧急错误信息；clog 是「带缓冲」的标准错误输出，和 cerr 写同一目标但缓冲。四者在使用前必须包含 iostream 头文件。',
      codeOrFormula:
        'cin  → istream, 缓冲（标准输入）\ncout → ostream, 缓冲（标准输出）\ncerr → ostream, 无缓冲（错误输出，立即显示）\nclog → ostream, 有缓冲（错误输出）',
      examTrap: 'cerr 无缓冲、clog 有缓冲 —— 「cerr 与 clog 区别」只在缓冲上，这是选择题送分点。',
    },
    {
      topic: '7.3 成员函数格式控制（width / fill / precision / setf）',
      summary:
        'ostream 的成员函数可以设置格式：width(n) 设置下一次输出的最小字段宽度（「只对紧接着的一次输出有效」，输出后自动复位为 0）；fill(ch) 设置填充字符（一直有效）；precision(n) 设置浮点数有效数字位数（默认 6 位）；setf/unsetf 设置/清除格式标志位（如 ios::fixed、ios::scientific、ios::left、ios::showpoint）。',
      codeOrFormula:
        'cout.width(8);  cout.fill(\'*\');\ncout << 42;            // ******42\ncout.precision(3);  cout.setf(ios::fixed);\ncout << 3.14159;       // 3.142',
      examTrap: 'width() 只影响一次输出，fill()/precision()/setf() 是持久生效 —— 这是本章最高频的一句话考点。',
    },
    {
      topic: '7.4 <iomanip> 流操纵算子',
      summary:
        '流操纵算子（manipulator）是插入到流中的函数对象，需包含 iomanip 头文件。常用：setw(n)（等价 width，仅一次有效）、setfill(ch)、setprecision(n)、fixed/scientific（定点/科学计数，持久）、dec/oct/hex（进制，持久）、left/right/internal（对齐）、setbase(n)、setiosflags/resetiosflags（等价 setf/unsetf）。',
      codeOrFormula:
        'cout << setw(6) << setfill(\'0\') << 42 << endl;   // 000042\ncout << hex << 255 << endl;                     // ff\ncout << fixed << setprecision(2) << 3.14159;     // 3.14',
      examTrap: 'setw 与 width 一样只对下一次输出有效，而 setfill/hex/fixed/setprecision 都持续生效。',
    },
    {
      topic: '7.5 无格式输入：get / getline / ignore 与换行符残留',
      summary:
        'cin >> 按类型解析、自动跳过空白，但无法读取空格与整行。无格式输入函数：cin.get() 读一个字符（含空格与换行），cin.get(char) 存入变量；cin.getline(buf, n, 结束符) 读入至多 n-1 个字符或遇结束符（默认 \'\\n\'）为止并丢弃结束符；cin.ignore(n, 结束符) 跳过 n 个字符或直到结束符。因为 >> 不读走换行符，若后面紧跟 getline 会读到空串，必须先用 ignore 清掉残留的换行符。',
      codeOrFormula:
        'char ch = cin.get();              // 单个字符\nchar buf[80];  cin.getline(buf, 80);\ncin.ignore(100, \'\\n\');            // 清残留换行\nint n; cin >> n; cin.ignore();   // 之后 getline 才正常',
      examTrap: '「>> 后接 getline 读到空行」是程序改错题经典错误，解决方式就是先 cin.ignore()。',
    },
    {
      topic: '7.6 输出成员函数与自定义 << >> 重载',
      summary:
        'ostream 还提供 put(char) 输出单个字符、write(const char* , int n) 输出指定长度的块（不做类型转换、不含终止符）。若要让自定义类对象直接参与 cout << obj / cin >> obj，必须为它重载 <<、>> 为友元函数，并返回流对象的引用以支持链式调用；这与自定义运算符重载一章完全打通。',
      codeOrFormula:
        'cout.put(\'A\');\ncout.write(buf, 5);\nfriend istream& operator>>(istream& is, A& a) {\n  is >> a.x;  return is;\n}',
      examTrap: 'write 的第二个参数是「字节个数」，不是字符串长度或自动以 \\0 结束，不会自动补结束符。',
    },
  ],
  ch8: [
    {
      topic: '8.1 三个文件流类与 open / close',
      summary:
        '文件操作包含 fstream 头文件，使用 ifstream（只读）、ofstream（只写）、fstream（读写）三个类。打开文件有两种方式：用成员函数 open(文件名, 打开模式)，或构造时直接传入参数（如 ifstream fin("a.txt");）。文件用完必须 close()，虽然流对象析构时也会隐式关闭，但显式关闭可以更早释放资源、避免数据未刷盘。',
      codeOrFormula:
        'ifstream fin("in.txt");\nofstream fout("out.txt", ios::out);\nfstream f("both.txt", ios::in | ios::out);\nif (!fin) { /* 打开失败处理 */ }\nfin.close();   fout.close();',
      examTrap: '打开文件一定要判断是否成功（if (!fin) 或 fin.fail()），否则后续读写全部无效。',
    },
    {
      topic: '8.2 文件打开模式及其组合',
      summary:
        '模式常量属于 ios 基类，用位或 | 组合：ios::in（读）、ios::out（写，对 ofstream 是默认且会截断）、ios::app（追加写，总在文件尾）、ios::ate（打开后定位到文件尾，但仍可任意读写）、ios::trunc（打开时清空原有内容）、ios::binary（二进制方式）。ifstream 默认 in，ofstream 默认 out|trunc，fstream 默认 in|out（不截断）。',
      codeOrFormula:
        'ios::in | ios::binary      // 二进制读\nios::out | ios::app        // 追加写\nios::in | ios::out | ios::trunc  // 清空后读写\nios::ate                   // 打开即定位到文件尾',
      examTrap: 'app 与 ate 区别：app 每次写都强制移到末尾，ate 只在打开时定位、之后可移动指针覆盖写。',
    },
    {
      topic: '8.3 文本文件的读写',
      summary:
        '文本方式下用 << 写、>> 读，也可用 getline(fin, str) 读整行；用 >> 读入时会按空白（空格、制表、换行）分隔字段，读写以文本字符序列进行。文本模式下\n\r\n 在 Windows 上可能被自动转换，跨平台数据交换时应改用 binary 模式。若用 >> 循环读文件，判断条件可用 while (fin >> x)，比 while (!fin.eof()) 更安全。',
      codeOrFormula:
        'ofstream fout("t.txt");\nfout << 1 << " " << 2.5 << endl;\nifstream fin("t.txt");\nint a; double b;\nwhile (fin >> a >> b) { /* ... */ }',
      examTrap: '用 while (!fin.eof()) 循环常会「多读一次」，因为 eof 只有在读失败后才置位。',
    },
    {
      topic: '8.4 二进制文件的块读写（read / write）',
      summary:
        '二进制方式打开后，用成员函数 write((char*)&obj, sizeof(obj)) 与 read((char*)&obj, sizeof(obj)) 连续地按字节块读写整个对象；涉及指针成员里指向的内容无法随对象一起写入文件。参数中的缓冲区要强制转换为 char*（常用 reinterpret_cast<char*>），长度用 sizeof 计算。这是「把对象整体序列化到磁盘」的标准做法。',
      codeOrFormula:
        'ofstream fout("d.bin", ios::binary);\nPerson p("Li", 20);\nfout.write(reinterpret_cast<char*>(&p), sizeof(p));\nifstream fin("d.bin", ios::binary);\nPerson q;  fin.read(reinterpret_cast<char*>(&q), sizeof(q));',
      examTrap: '块读写只能保存对象的「字节映像」，类中若有指针成员，写进文件的是地址而非内容 —— 简答必考。',
    },
    {
      topic: '8.5 随机存取：文件定位指针 seekg / seekp / tellg / tellp',
      summary:
        '每个文件流维护两个文件定位指针（get 读指针、put 写指针）。seekg(偏移量, 基准位置) 定位读指针，seekp 定位写指针；tellg()/tellp() 返回当前位置。基准位置有三个：ios::beg（文件首）、ios::cur（当前位置，默认）、ios::end（文件尾，偏移常为负）。向前移动要用负偏移，如 seekg(-sizeof(rec), ios::cur)。',
      codeOrFormula:
        'fin.seekg(0, ios::end);           // 移到文件尾\nlong size = fin.tellg();          // 文件总字节数\nfin.seekg(i * sizeof(Rec), ios::beg);  // 定位第 i 条\nfout.seekp(0, ios::cur);',
      examTrap: '求文件长度 = seekg(0, ios::end) 后 tellg()；公式是必考小计算题，注意偏移量以字节为单位。',
    },
    {
      topic: '8.6 文件状态与错误判断',
      summary:
        'ios 提供了一组状态检测函数：eof() 读到文件尾后为 true；fail() 在读写操作失败（含 eof 与格式不匹配）时为 true；bad() 表示严重错误（如磁盘错误、不可恢复）；good() 全部正常为 true。此外可用流对象本身作为条件（if (!fin)）等价的「是否失败」。清除错误状态用 clear()，在 eof/fail 后想继续操作文件必须 clear() 再 seekg 复位。',
      codeOrFormula:
        'while (fin.good()) { ... }\nif (fin.eof())   ...       // 已到文件尾\nif (fin.fail())  ...       // 操作失败\nfin.clear();  fin.seekg(0); // 复位后才能继续读',
      examTrap: 'eof() 在「读到文件尾之后」才为 true；发读失败的标志包含 eof，fail() 比 bad() 更常见，不要混淆。',
    },
  ],
  ch9: [
    {
      topic: '9.1 函数模板的语法与实例化',
      summary:
        '函数模板以 template <typename T>（或 template <class T>）开头，后接函数定义，其中 T 是类型参数，函数体对参数的运算必须适用于所有可能的类型。模板本身不是可执行函数，编译器根据调用时实参的类型自动把 T 替换成具体类型，生成对应的模板函数（实例化），这一过程在编译期完成。',
      codeOrFormula:
        'template <typename T>\nT max(T a, T b) { return a > b ? a : b; }\nmax(3, 5);          // T = int → 生成 int 版\nmax(2.5, 1.5);      // T = double',
      examTrap: 'typename 与 class 在模板参数表里等价；模板的声明与定义通常必须放在同一头文件，否则链接不到。',
    },
    {
      topic: '9.2 模板参数的推导：隐式与显式',
      summary:
        '调用函数模板时若未指定类型实参，编译器会从函数实参「推导」出模板参数（隐式实例化）；也可以显式指定，如 max<double>(3, 5.5)，或将 3 强制转换为 double。推导不成功（如两个实参类型冲突、无法匹配）时编译错误，必须显式给出类型参数或强制类型转换以消除二义。',
      codeOrFormula:
        'template <class T>\nT add(T a, T b) { return a + b; }\nadd(1, 2);           // T deduced = int\nadd<double>(1, 2.5); // 显式：都按 double\nadd(1, 2.5);         // 错误：推导冲突',
      examTrap: '「模板不做隐式类型转换」，实参类型必须完全一致或显式指定模板参数，否则报无匹配函数。',
    },
    {
      topic: '9.3 函数模板与普通函数的重载解析优先级',
      summary:
        '函数模板可以与同名的普通函数（或普通函数的重载组）共存，构成重载。优先级：先找「参数完全匹配」的普通函数，若找到就直接调用它；若没有完全匹配的普通函数，才用函数模板生成实例。模板实例化只能做「完全匹配或可接受的转换」，而普通函数允许隐式类型转换，因此在存在隐式转换的场景下普通函数胜出。',
      codeOrFormula:
        'void f(int);                           // 普通函数\n// template <class T> void f(T);        // 函数模板\nf(1);      // 调普通函数（优先匹配非模板）\nf(1.5);    // 无精确匹配 → 模板生成 f<double>',
      examTrap: '「普通函数优先于模板」是选择题母题；「模板不支持隐式类型转换」是简答题母题。',
    },
    {
      topic: '9.4 类模板的声明与使用',
      summary:
        '类模板以 template <typename T> 或 template <class T, int size> 开头 + class 类名，类中用 T 作为成员类型、成员函数的参数或返回值类型。类模板不能自动推导类型，使用时必须显式指定类型实参：类名<具体类型> 对象名;。类模板在编译期按被使用的具体类型实例化，所以同一个类模板可以生成多个互不相同的类。',
      codeOrFormula:
        'template <class T>\nclass Stack {\n  T data[100];  int top;\npublic:\n  void push(const T&);  T pop();\n};\nStack<int> s1;  Stack<double> s2;   // 必须显式指定',
      examTrap: '类模板「必须显式实例化」，不能靠构造实参推导；Stack s; 是典型错误写法。',
    },
    {
      topic: '9.5 类模板成员函数的类外定义',
      summary:
        '类模板的成员函数在类外定义时必须双重「加前缀」：第一行重申 template <类型参数表>，第二行用「类名<类型参数>::函数名」限定作用域，否则编译器无法关联到模板。例如 template <class T> void Stack<T>::push(const T& v) { ... }。多个模板参数时，两个位置的参数表要保持一致。',
      codeOrFormula:
        'template <class T>\nvoid Stack<T>::push(const T& v) {\n  data[top++] = v;\n}\ntemplate <class T>\nT Stack<T>::pop() { return data[--top]; }',
      examTrap: '漏写 template <class T> 或把 Stack<T>:: 写成 Stack::，是类模板程序填空/改错的头号错点。',
    },
    {
      topic: '9.6 多类型参数、非类型参数与模板优势',
      summary:
        '模板参数表可以有多个类型参数（template <class K, class V>）、也可以有非类型参数（如 template <class T, int n>，n 必须为常量表达式）。模板的作用是把「算法与数据结构」和「具体的数据类型」解耦，达到源代码级的代码复用：一份代码适用于多种类型，在编译期实例化，不损失运行效率、也没有继承/虚函数带来的运行开销。',
      codeOrFormula:
        'template <class T, int n>\nclass Array {\n  T a[n];                    // n 为编译期常量\npublic:\n  T& operator[](int i) { return a[i]; }\n};\nArray<double, 10> arr;',
      examTrap: '非类型参数不能是普通变量、浮点数或对象，只能是整数/枚举/指针/引用常量，这是常见判断题。',
    },
  ],
};

/** 取某章的核心知识点列表（无数据时返回空数组，保证组件安全渲染） */
export function getCpp04737KnowledgePoints(chapterId: string): ChapterKnowledgePoint[] {
  return CPP04737_CHAPTER_KNOWLEDGE[chapterId] ?? [];
}
