/**
 * 04737 C++程序设计（2019 年版 · 辛运帏 陈朔鹰）考纲逐章学习方案
 *
 * 依据《C++程序设计自学考试大纲》「III. 课程内容与考核要求」（教材第 12–21 页）整理：
 * 每章给出预习要点、学习目的与要求、考纲四层次（识记 / 领会 / 简单应用 / 综合应用）、
 * 本章重点、本章难点与备考建议。
 *
 * chapterId 与 src/data/exercises/cpp04737.json 中 chapters[].id 严格一致，
 * 组件按 chapterId 动态读取该章教材原题数量与题型分布，保证方案与题库不脱节。
 */

export type OutlineLevel = '识记' | '领会' | '简单应用' | '综合应用';
export type ChapterPriority = '核心' | '重点' | '常规';
export type ExamFrequency = '高频' | '中频' | '低频';

export interface OutlineItem {
  /** 考纲条目编号，与大纲正文一致（如 2.3、5.1） */
  code: string;
  text: string;
  level: OutlineLevel;
}

export interface Cpp04737ChapterPlan {
  /** 与 cpp04737.json 中 chapters[].id 对应：ch1 ~ ch9 */
  chapterId: string;
  no: number;
  title: string;
  shortTitle: string;
  /** 教材正文页码范围（与 cpp04737.json 的 pdfPages 同步） */
  textbookPages: string;
  /** 考纲页码范围 */
  outlinePages: string;
  priority: ChapterPriority;
  frequency: ExamFrequency;
  suggestedHours: number;
  /** 预习要点：翻开教材前先建立的框架认知 */
  previewPoints: string[];
  /** 学习目的与要求（取自考纲「二、学习目的与要求」） */
  objectives: string[];
  /** 考核知识点与考核要求（四层次） */
  outline: OutlineItem[];
  keyPoints: string[];
  hardPoints: string[];
  studyAdvice: string[];
}

export const CPP04737_OUTLINE_LEVELS: OutlineLevel[] = ['识记', '领会', '简单应用', '综合应用'];

export const CPP04737_CHAPTER_PLANS: Cpp04737ChapterPlan[] = [
  {
    chapterId: 'ch1',
    no: 1,
    title: '第一章 C++语言简介',
    shortTitle: '第1章 C++简介',
    textbookPages: '教材第 56–60 页',
    outlinePages: '考纲第 12–13 页',
    priority: '常规',
    frequency: '中频',
    suggestedHours: 4,
    previewPoints: [
      '先分清 C++ 相对 C 的新增点：类与对象、引用、函数重载、默认参数、内联函数、new/delete、命名空间。',
      '记住 C++ 程序的标准骨架：头文件 → 命名空间 → 函数 → main 返回 0。',
      '把 IDE（Dev C++）的操作过一遍：新建项目、编译、运行、打断点调试。',
    ],
    objectives: [
      '熟悉 C++ 的基本程序结构。',
      '自行学习并熟练掌握一种集成开发环境（IDE）的使用方法。',
      '初步理解面向对象程序设计的思想。',
    ],
    outline: [
      { code: '1.1', text: '了解 C++ 语言的发展历史', level: '识记' },
      { code: '1.2', text: '理解 C++ 语言与 C 语言的关系', level: '识记' },
      { code: '2.1', text: '了解 C++ 语言与 C 语言之间的主要异同点', level: '识记' },
      { code: '2.2', text: '掌握 C++ 基本输入/输出语句，熟悉程序的输入/输出方法', level: '简单应用' },
      {
        code: '2.3',
        text: '掌握函数的声明、参数传递方式、参数默认值、内联函数，并在程序中灵活运用',
        level: '综合应用',
      },
      { code: '2.4', text: '理解函数重载的概念', level: '识记' },
      { code: '2.5', text: '理解引用的含义及作用', level: '领会' },
      { code: '2.6', text: '理解指针概念，掌握 new/delete 动态内存分配与释放并在程序中灵活运用', level: '简单应用' },
      { code: '2.7', text: '理解引用的基本概念，掌握引用的定义与使用', level: '简单应用' },
      { code: '2.8', text: '掌握 string 类的基本功能，能够声明 string 对象并调用成员函数', level: '简单应用' },
      { code: '3.1', text: '掌握 C++ 程序结构', level: '识记' },
      { code: '3.2', text: '能够正确使用头文件及命名空间', level: '识记' },
    ],
    keyPoints: [
      'C++ 语言的基本概念及特点',
      'C++ 与 C 语言的不同之处（I/O、引用、重载、默认参数、new/delete）',
      'C++ 语言的重要语法（函数参数传递、内联函数、命名空间）',
    ],
    hardPoints: [
      '值传递、地址传递、引用传递三者的区别与适用场景',
      '引用的定义与使用（引用必须初始化、引用与指针的差别）',
      'new/delete 与 malloc/free 的区别，动态数组的释放',
      'string 对象与字符数组的操作差异',
    ],
    studyAdvice: [
      '本章是全书的语法地基，层次以「识记 + 简单应用」为主，不必深挖，但要能默写 C++ 程序框架。',
      '把教材第 36–61 页的示例程序亲手敲一遍并运行，尤其注意 iostream 与 std 命名空间。',
      '配套刷本章 33 道原题，单选与填空重点检查「引用」「重载」「默认参数」的易错说法。',
    ],
  },
  {
    chapterId: 'ch2',
    no: 2,
    title: '第二章 面向对象的基本概念',
    shortTitle: '第2章 面向对象基本概念',
    textbookPages: '教材第 84–90 页',
    outlinePages: '考纲第 13–14 页',
    priority: '重点',
    frequency: '中频',
    suggestedHours: 5,
    previewPoints: [
      '结构化程序设计的局限：数据与操作分离、难以复用与扩展。',
      '面向对象的三大特性：封装、继承、多态——本章先把「封装」立住。',
      '类的定义：class 类名 { 访问范围说明符: 成员变量; 成员函数; };',
      '对象是类的实例；访问成员用 . 或 -> 或引用。',
    ],
    objectives: [
      '了解传统的结构化程序设计的不足，初步理解面向对象程序设计的思想、概念和特点。',
      '熟悉类的定义和使用方式。',
      '通过示例程序剖析对象，理解类成员的可访问范围。',
    ],
    outline: [
      { code: '1.1', text: '了解传统结构化程序设计的基本方法及其局限性', level: '识记' },
      { code: '1.2', text: '掌握一般意义下面向过程程序设计的特点', level: '识记' },
      { code: '2.1', text: '初步理解面向对象程序设计思想，了解类及对象的核心概念，与结构化程序设计对比', level: '领会' },
      { code: '2.2', text: '理解抽象与封装的含义', level: '领会' },
      { code: '3.1', text: '理解类的概念', level: '领会' },
      { code: '3.2', text: '掌握成员变量、成员函数的概念', level: '领会' },
      { code: '4.1', text: '了解程序结构', level: '领会' },
      { code: '4.2', text: '掌握成员变量及成员函数的一般定义格式', level: '识记' },
      { code: '4.3', text: '熟练掌握定义类的基本方法', level: '简单应用' },
      { code: '5.1', text: '理解对象的概念，能够声明类的对象', level: '领会' },
      { code: '5.2', text: '掌握通过对象访问类成员，掌握使用指针、引用访问类成员', level: '简单应用' },
      { code: '6.1', text: '了解类定义中各个访问范围说明符的含义', level: '领会' },
      { code: '6.2', text: '理解类成员的可访问范围', level: '领会' },
      { code: '7.1', text: '理解标识符的作用域与可见性，理解隐藏的含义', level: '领会' },
      { code: '7.2', text: '理解命名空间的含义与定义形式', level: '领会' },
    ],
    keyPoints: [
      '面向对象中对象及类的基本概念',
      '类及对象的定义方式与使用方式',
      'public / private / protected 三种访问范围说明符',
    ],
    hardPoints: [
      '使用对象的基本方法（对象成员、对象指针、对象引用的访问形式与语法差异）',
      '类成员的可访问范围及访问方式',
      '同名标识符的隐藏规则与作用域嵌套',
    ],
    studyAdvice: [
      '本章是「名词关」，先能准确区分类、对象、成员变量、成员函数、封装、抽象，再动手写类。',
      '自己写 2–3 个类（如 Point、Student、Rectangle），分别用对象、指针、引用访问成员，观察编译报错。',
      '刷本章 26 道原题，重点看访问权限与作用域类填空、程序分析题。',
    ],
  },
  {
    chapterId: 'ch3',
    no: 3,
    title: '第三章 类和对象进阶',
    shortTitle: '第3章 类和对象进阶',
    textbookPages: '教材第 140–149 页',
    outlinePages: '考纲第 14–15 页',
    priority: '核心',
    frequency: '高频',
    suggestedHours: 8,
    previewPoints: [
      '对象的一生：构造函数 → 成员函数 → 析构函数；先理解「谁创建、谁销毁」。',
      '默认构造函数、带参构造函数、复制构造函数的调用时机各是什么？',
      'static 成员属于类不属于对象；const 成员必须通过初始化列表初始化。',
      '封闭类＝成员对象所在的类，构造顺序：先成员对象，后自身；析构顺序相反。',
      'this 指针指向调用成员函数的对象；友元可以突破 private 访问限制。',
    ],
    objectives: [
      '能够设计并实现类的构造函数、析构函数，能创建类的对象。',
      '能定义并使用类的静态成员及常量成员，能正确使用常量成员与引用成员。',
      '能定义封闭类并能够进行正确的初始化。',
      '能定义类的友元，能使用 this 指针正确指代对象。',
    ],
    outline: [
      { code: '1.1', text: '理解默认构造函数、带参数构造函数、复制构造函数的概念及其作用', level: '领会' },
      { code: '1.2', text: '掌握定义构造函数的方法，理解构造函数的默认参数', level: '简单应用' },
      { code: '1.3', text: '理解构造函数与创建对象、构造函数与赋值运算符的关系', level: '领会' },
      { code: '2.1', text: '理解析构函数的概念', level: '识记' },
      { code: '2.2', text: '理解析构函数和 delete 运算符之间的相互关系', level: '领会' },
      { code: '2.3', text: '能够自定义析构函数', level: '简单应用' },
      { code: '3.1', text: '理解静态成员的含义和作用', level: '领会' },
      { code: '3.2', text: '能够定义并使用类的静态成员', level: '简单应用' },
      { code: '4.1', text: '理解变量及类对象的生存期和作用域', level: '领会' },
      { code: '4.2', text: '掌握内层优先原则，能够正确区分程序中出现的同名变量及对象', level: '领会' },
      { code: '5.1', text: '理解 const 限定符的目的和方法，理解常量成员变量、常量函数及常引用的概念和作用', level: '领会' },
      { code: '5.2', text: '掌握常量成员和常引用成员初始化的方法', level: '简单应用' },
      { code: '6.1', text: '理解封闭类的概念', level: '识记' },
      { code: '6.2', text: '掌握使用类的对象作为类成员变量的方法，掌握创建封闭类对象的过程', level: '简单应用' },
      { code: '7.1', text: '理解友元的概念', level: '识记' },
      { code: '7.2', text: '能够定义友元函数和友元类', level: '简单应用' },
      { code: '8.1', text: '理解 this 指针的含义', level: '领会' },
      { code: '8.2', text: '能够正确使用 this 指针', level: '简单应用' },
    ],
    keyPoints: [
      '构造函数的定义及重载（含复制构造函数）',
      '静态成员（static 成员变量与成员函数）',
      'const 关键字的含义及作用（常量成员变量、常量函数、常引用）',
      '封闭类的概念与定义方式',
      '友元的概念及定义（友元函数、友元类）',
      'this 指针',
    ],
    hardPoints: [
      '类的常量成员、常引用成员的初始化（只能用初始化列表）',
      '封闭类的含义与基本使用方法（构造与析构次序）',
      'this 指针的含义与使用场合',
    ],
    studyAdvice: [
      '本章是全课程题量最大（41 题）且被列为「必须要掌握」的一章，建议投入最多时间。',
      '动手验证：写一个含复制构造函数的类，观察传值、返回对象、赋值三种情况下的调用差异并打印。',
      '静态成员、const 成员、友元、this 四类知识点务必能默写正确语法形式。',
      '刷本章 41 道原题，程序填空与程序设计题必须手写一遍再看答案。',
    ],
  },
  {
    chapterId: 'ch4',
    no: 4,
    title: '第四章 运算符重载',
    shortTitle: '第4章 运算符重载',
    textbookPages: '教材第 172–176 页',
    outlinePages: '考纲第 15–16 页',
    priority: '重点',
    frequency: '中频',
    suggestedHours: 5,
    previewPoints: [
      '重载的两种实现形式：成员函数形式 与 友元（非成员）函数形式，各自适合哪些运算符？',
      '不能被重载的运算符：. 、.* 、:: 、?: 、sizeof。',
      '赋值运算符与复制构造函数的分工；浅拷贝与深拷贝问题出在哪里。',
      '流插入 << 只能作为非成员函数重载；前置 ++ 与后置 ++ 的形参差异。',
    ],
    objectives: [
      '理解运算符重载的概念及原理。',
      '掌握几种常见运算符重载的实现方式。',
      '理解浅拷贝和深拷贝的概念并能够实现。',
    ],
    outline: [
      { code: '1.1', text: '理解运算符重载的概念', level: '识记' },
      { code: '1.2', text: '熟悉不同运算符的重载实现方式', level: '识记' },
      { code: '1.3', text: '掌握重载运算符的规则', level: '领会' },
      { code: '1.4', text: '掌握运算符重载的不同实现方式', level: '简单应用' },
      { code: '2.1', text: '掌握赋值运算符的重载方法', level: '简单应用' },
      { code: '2.2', text: '理解浅拷贝和深拷贝的概念', level: '领会' },
      { code: '2.3', text: '能够实现对象的浅拷贝和深拷贝', level: '简单应用' },
      { code: '3.1', text: '理解流插入运算符和流提取运算符的概念', level: '识记' },
      { code: '3.2', text: '能够重载流插入运算符和流提取运算符', level: '简单应用' },
      { code: '4.1', text: '理解自增、自减运算符的运算规则及重载规定', level: '领会' },
      { code: '4.2', text: '掌握重载前置及后置自增、自减运算符', level: '简单应用' },
    ],
    keyPoints: [
      '不同运算符的重载实现方式（成员函数形式 / 友元函数形式）',
      '几类运算符的重载方法：赋值运算符、流插入与流提取、自增自减',
      '浅拷贝和深拷贝的概念',
    ],
    hardPoints: [
      '浅拷贝和深拷贝的实现方式（含动态内存时为何必须深拷贝）',
      '后置 ++/-- 为何需要带一个 int 形参',
      '流运算符重载函数的返回类型与参数形式',
    ],
    studyAdvice: [
      '教材带星号的「强制类型转换运算符重载」（第四节）考纲未单独列条，先保证其余四节过关。',
      '重点练「赋值运算符重载 + 深拷贝」这一套完整写法，这是程序填空题的常客。',
      '刷本章 23 道原题，把 3 道程序设计题各写一遍，注意返回 *this 与自赋值判断。',
    ],
  },
  {
    chapterId: 'ch5',
    no: 5,
    title: '第五章 类的继承与派生',
    shortTitle: '第5章 继承与派生',
    textbookPages: '教材第 236–243 页',
    outlinePages: '考纲第 16–18 页',
    priority: '核心',
    frequency: '高频',
    suggestedHours: 8,
    previewPoints: [
      '继承语法：class 派生类 : 继承方式 基类 { ... };',
      '三种继承方式（public / protected / private）对基类成员访问权限的影响——务必自己画表推一遍。',
      '派生类构造与析构的调用次序：基类构造 → 成员对象构造 → 派生类构造；析构相反。',
      'is-a（继承）与 has-a（封闭类/包含）的区别与选择依据。',
      '公有派生的赋值兼容规则；基类指针与派生类指针的相互转换限制。',
    ],
    objectives: [
      '掌握基类、派生类的概念及两者之间的关系，能够声明具有继承关系的类。',
      '掌握派生和包含的设计方法，理解多重继承、多级派生等概念。',
      '了解派生机制下构造函数和析构函数的调用次序。',
      '掌握对象、对象指针的具体含义。',
    ],
    outline: [
      { code: '1.1', text: '掌握继承和派生的基本概念和机制，理解 public、private 和 protected 的访问权限', level: '领会' },
      { code: '1.2', text: '掌握定义基类和派生类结构的方法', level: '识记' },
      { code: '1.3', text: '理解单继承、多重继承的概念', level: '识记' },
      { code: '1.4', text: '掌握单继承、多重继承的一般形式，能够定义继承类', level: '简单应用' },
      {
        code: '1.5',
        text: '掌握访问基类和派生类中成员的方法，掌握继承关系中友元和静态成员变量的派生特点',
        level: '简单应用',
      },
      { code: '1.6', text: '了解访问范围说明符 protected 及其使用方法', level: '领会' },
      { code: '2.1', text: '深刻理解访问权限的概念', level: '识记' },
      { code: '2.2', text: '了解公有派生、私有派生和保护派生的概念', level: '领会' },
      { code: '2.3', text: '掌握不同继承方式下的访问权限', level: '简单应用' },
      { code: '3.1', text: '理解派生类构造函数和析构函数的概念，掌握基类与派生类构造、析构函数之间的关系', level: '领会' },
      { code: '3.2', text: '掌握基类和派生类构造函数、析构函数的调用次序', level: '简单应用' },
      { code: '4.1', text: '理解 has-a 和 is-a 关系，掌握封闭类的概念', level: '领会' },
      { code: '4.2', text: '能够根据具体问题选择定义封闭类或是继承类，掌握封闭类的派生机制', level: '简单应用' },
      { code: '4.3', text: '掌握创建封闭类的派生类的对象的过程', level: '简单应用' },
      { code: '5.1', text: '理解直接基类、间接基类的概念，理解继承层次的概念', level: '识记' },
      { code: '5.2', text: '能够定义多级派生类', level: '简单应用' },
      { code: '5.3', text: '理解派生类从直接基类和间接基类能够继承的所有成分', level: '领会' },
      { code: '6.1', text: '了解派生机制中的赋值问题，了解公有派生赋值兼容规则', level: '领会' },
      { code: '6.2', text: '掌握基类与派生类指针互相转换的方法', level: '简单应用' },
    ],
    keyPoints: [
      '类的继承关系与层次，基类与派生类的概念与定义方式',
      '派生类重写基类中的成员',
      '创建对象时构造函数与析构函数的调用次序',
    ],
    hardPoints: [
      '基于基类设计派生类（初始化列表向基类构造函数传参）',
      '访问基类和派生类中成员的方式（同名成员隐藏与作用域解析符）',
      '不同继承方式下的访问权限推导、基类与派生类指针的互相转换',
    ],
    studyAdvice: [
      '自己动手做一张 3（继承方式）× 3（基类成员访问级别）的对照表并默写，这是必考点。',
      '写一个三层继承示例，用打印语句验证构造/析构顺序，考试中的「输出结果」题就靠这个直觉。',
      '刷本章 31 道原题，注意多重继承的构造顺序与二义性问题。',
    ],
  },
  {
    chapterId: 'ch6',
    no: 6,
    title: '第六章 多态与虚函数',
    shortTitle: '第6章 多态与虚函数',
    textbookPages: '教材第 270–275 页',
    outlinePages: '考纲第 18–19 页',
    priority: '核心',
    frequency: '高频',
    suggestedHours: 7,
    previewPoints: [
      '多态的两种实现方式：通过基类指针/引用调用虚函数（动态联编）与函数重载（静态联编）。',
      '虚函数实现多态的三个条件：继承关系 + 基类中声明 virtual + 通过基类指针或引用调用。',
      '虚析构函数为何必要：基类指针 delete 派生类对象时的资源释放问题。',
      '纯虚函数 virtual void f() = 0; 与抽象类不能实例化。',
    ],
    objectives: [
      '在了解多态、虚函数概念的基础上，掌握虚函数的定义方法。',
      '掌握实现多态的两种方式，能够给出多态程序的运行结果。',
      '掌握纯虚函数和抽象类的概念及实现方法。',
    ],
    outline: [
      { code: '1.1', text: '掌握多态和虚函数的概念，进一步理解封装、继承和多态性的含义', level: '领会' },
      { code: '1.2', text: '理解静态联编的赋值兼容性，理解动态联编的多态性', level: '领会' },
      { code: '2.1', text: '掌握实现多态的两种方式', level: '简单应用' },
      { code: '2.2', text: '掌握通过虚函数实现多态性的条件', level: '简单应用' },
      { code: '2.3', text: '理解在构造函数和析构函数中调用虚函数的含义', level: '领会' },
      { code: '3.1', text: '理解虚析构函数的概念', level: '识记' },
      { code: '3.2', text: '能够定义虚析构函数，实现多态', level: '领会' },
      { code: '4.1', text: '理解纯虚函数和抽象类的概念', level: '识记' },
      { code: '4.2', text: '掌握声明、定义纯虚函数和抽象类的方法', level: '简单应用' },
    ],
    keyPoints: [
      '虚函数、纯虚函数、抽象类的概念及定义方法',
      '实现多态性的条件',
      '静态联编与动态联编的区别',
    ],
    hardPoints: [
      '实现多态性的条件及多态性程序的实现',
      '纯虚函数与抽象类的定义和使用',
      '构造函数/析构函数中调用虚函数的实际效果',
    ],
    studyAdvice: [
      '本章是全课程的「思想核心」，多态是结构化程序设计无法直接实现的机制，务必理解而非背诵。',
      '实操：用同一个基类指针遍历不同派生类对象，对比「加 virtual」与「不加 virtual」的输出差异。',
      '刷本章 27 道原题，程序分析「输出结果」类题目要逐行模拟联编过程。',
    ],
  },
  {
    chapterId: 'ch7',
    no: 7,
    title: '第七章 输入/输出流',
    shortTitle: '第7章 输入/输出流',
    textbookPages: '教材第 297–301 页',
    outlinePages: '考纲第 19–20 页',
    priority: '重点',
    frequency: '中频',
    suggestedHours: 5,
    previewPoints: [
      'iostream 类库的三层结构：streambuf → ios → istream/ostream → iostream。',
      '四个标准流对象 cin、cout、cerr、clog 的分工（是否带缓冲、是否重定向）。',
      'I/O 格式控制的三种手段：流操纵符（setw/setprecision/setfill）、标志字（setiosflags/ios::）、成员函数（width/precision/put/get）。',
      '默认输出格式：整数、浮点数（有效位数 6）、字符与字符串的默认行为。',
    ],
    objectives: [
      '理解并掌握输入/输出流类的基本概念。',
      '掌握标准流对象的基本概念和常见的标准流对象，掌握 cin 和 cout 重定向方法。',
      '掌握输入/输出流进行格式控制的常见方法，掌握常见的流操纵符和标志字。',
      '掌握 cin 和 cout 中常见成员函数的基本功能和使用方法。',
    ],
    outline: [
      { code: '1.1', text: '掌握 C++ 流的基本概念、iostream 流类库中基本的类关系及主要头文件的基本功能', level: '识记' },
      { code: '1.2', text: '掌握提取运算符 >> 和插入运算符 << 的使用', level: '简单应用' },
      { code: '2.1', text: '掌握标准流对象的基本概念，掌握 cin、cout、cerr、clog 及默认输入/输出格式控制', level: '识记' },
      { code: '2.2', text: '掌握对 cin 和 cout 进行重定向的方法，掌握 ios 类中常见的判断流状态的成员函数', level: '简单应用' },
      { code: '3.1', text: '掌握常见数据类型的默认输入/输出格式及常用的格式控制流操纵符', level: '简单应用' },
      { code: '3.2', text: '掌握 setiosflags 和常见标志字的使用方式', level: '简单应用' },
      { code: '4.1', text: '掌握 cout 用于输出的常见成员函数', level: '简单应用' },
      { code: '4.2', text: '掌握 cin 用于输入的常见成员函数', level: '简单应用' },
    ],
    keyPoints: [
      '使用流操纵符、设置标志字和调用成员函数三种不同方式进行 I/O 格式控制',
      '四个标准流对象与默认格式',
      'cin/cout 重定向与流状态判断函数',
    ],
    hardPoints: [
      '在 cout 中采用成员函数控制输出格式',
      '在 cin 中采用成员函数提取输入流中的数据（get/getline/read/peek/putback）',
      'setiosflags 与标志字的组合使用',
    ],
    studyAdvice: [
      '本章知识细碎、题量大（35 题，其中单选 17 题），适合用「对照表 + 反复刷题」的方式记忆。',
      '把 setw / setprecision / setfill / left / right / fixed / setiosflags 写在一个小程序里跑出结果并抄录。',
      '刷本章 35 道原题，注意 setw 只对紧接着的一次输出有效这类细节陷阱。',
    ],
  },
  {
    chapterId: 'ch8',
    no: 8,
    title: '第八章 文件操作',
    shortTitle: '第8章 文件操作',
    textbookPages: '教材第 324–328 页',
    outlinePages: '考纲第 20–21 页',
    priority: '重点',
    frequency: '中频',
    suggestedHours: 6,
    previewPoints: [
      '文件流三兄弟：ifstream（读）、ofstream（写）、fstream（读写）。',
      '使用文件的标准流程：定义流对象 → 打开（open 或构造函数）→ 检查是否成功 → 读写 → 关闭。',
      '文本文件用 << / >> 、get/put；二进制文件用 write/read。',
      '顺序访问 vs 随机访问：seekg/seekp/tellg/tellp 与 ios::beg/cur/end。',
    ],
    objectives: [
      '理解并掌握文件的基本概念，掌握 ifstream、ofstream 和 fstream 中常用的流函数。',
      '掌握对文本文件和二进制文件进行操作的基本方法。',
      '掌握文件读写指针的概念和移动文件指针的方法，能够使用文件完成综合应用。',
    ],
    outline: [
      { code: '1.1', text: '理解与文件相关的基本概念', level: '领会' },
      { code: '1.2', text: '从不同的角度理解 C++ 中文件的分类', level: '识记' },
      { code: '1.3', text: '理解流类库的基本概念', level: '领会' },
      { code: '2.1', text: '理解使用文件的一般过程', level: '识记' },
      { code: '2.2', text: '掌握 ifstream、ofstream 和 fstream 中常用的流函数', level: '领会' },
      { code: '2.3', text: '掌握常用的文件打开模式标记', level: '识记' },
      { code: '2.4', text: '掌握打开和关闭文件成员函数的使用方法', level: '简单应用' },
      { code: '3.1', text: '掌握文本文件的特点和操作方式及典型文件操作成员函数', level: '综合应用' },
      { code: '3.2', text: '掌握二进制文件的特点和操作方式及典型文件操作成员函数', level: '综合应用' },
      { code: '3.3', text: '能够正确使用文件流类的成员函数 get() 和 put() 读写文件', level: '简单应用' },
      { code: '3.4', text: '能够说明二进制文件与文本文件的异同', level: '领会' },
      { code: '4.1', text: '理解文件的顺序访问与随机访问的基本概念', level: '领会' },
      { code: '4.2', text: '掌握与文件指针相关的成员函数的使用方法', level: '综合应用' },
    ],
    keyPoints: [
      '使用流类库进行文件存取',
      'C++ 中文件及文件流的概念，文件打开及关闭方法',
      '文件的读写方法，文本文件及二进制文件的处理方法',
    ],
    hardPoints: [
      'C++ 中的文件操作（文本与二进制两种模式的完整编码流程）',
      '随机访问：seekg/seekp 与 tellg/tellp 的配合',
      '文件读写指针的定位与 ios::beg/cur/end 的组合使用',
    ],
    studyAdvice: [
      '本章考纲层次最高（3.1、3.2、4.2 均为「综合应用」），务必亲手写完整的文件读写程序。',
      '把「打开模式标记表」和「文件指针函数表」整理到一张纸上，考前速览。',
      '刷本章 31 道原题，5 道程序设计题至少完整手写 3 道（文本读写、二进制读写、随机定位）。',
    ],
  },
  {
    chapterId: 'ch9',
    no: 9,
    title: '第九章 函数模板与类模板',
    shortTitle: '第9章 函数模板与类模板',
    textbookPages: '教材第 348–352 页',
    outlinePages: '考纲第 21 页',
    priority: '常规',
    frequency: '中频',
    suggestedHours: 4,
    previewPoints: [
      '模板＝把类型参数化；template <class T> 或 template <typename T>。',
      '函数模板的实例化过程：调用时由实参类型推导模板参数。',
      '类模板必须显式指定类型参数：类模板名<具体类型> 对象名;',
      '类模板的派生：派生类自身也可以是模板，或派生成具体类。',
    ],
    objectives: [
      '能够定义函数模板和类模板。',
      '能够使用函数模板及类模板实现相关的程序。',
    ],
    outline: [
      { code: '1.1', text: '了解函数模板的概念', level: '识记' },
      { code: '1.2', text: '能够定义函数模板', level: '简单应用' },
      { code: '1.3', text: '了解函数模板重载的概念', level: '领会' },
      { code: '2.1', text: '了解类模板的概念', level: '识记' },
      { code: '2.2', text: '能够定义类模板', level: '简单应用' },
      { code: '2.3', text: '掌握类模板的派生', level: '领会' },
    ],
    keyPoints: ['函数模板及类模板的概念、定义及使用', '模板参数声明与实例化语法'],
    hardPoints: ['函数模板的重载（与普通函数重载的匹配优先级）', '类模板的继承（派生类模板的写法）'],
    studyAdvice: [
      '本章题量最少（15 题）但语法必须记牢：template 声明行、类模板成员函数在类外定义时的写法。',
      '动手写一个通用比较函数模板 + 一个类模板（如 Array<T>），再派生出派生类观察语法。',
      '刷本章 15 道原题，重点是程序填空与程序设计题的模板声明格式。',
    ],
  },
];

export function getCpp04737ChapterPlan(chapterId: string): Cpp04737ChapterPlan | undefined {
  return CPP04737_CHAPTER_PLANS.find((plan) => plan.chapterId === chapterId);
}

export const CPP04737_TOTAL_CHAPTERS = CPP04737_CHAPTER_PLANS.length;

export const CPP04737_TOTAL_HOURS = CPP04737_CHAPTER_PLANS.reduce(
  (sum, plan) => sum + plan.suggestedHours,
  0,
);
