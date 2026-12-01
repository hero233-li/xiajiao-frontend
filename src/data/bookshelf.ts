export type BookCategory =
  | 'kaoyan-math'
  | 'kaoyan-408'
  | 'kaoyan-eng'
  | 'kaoyan-pol'
  | 'zikao'
  | 'english'
  | 'agent';

export type BookStatus = 'planned' | 'reading' | 'done' | 'reference' | 'skip';

export interface BookItem {
  id: string;
  category: BookCategory;
  title: string;
  author?: string;
  stage: string;
  note?: string;
  ownedPaper: boolean;
  ownedPdf: boolean;
  status: BookStatus;
  /** 放在服务器 /opt/projects/xiajao/library-pdfs/ 下的文件名 */
  serverPdf?: string;
  /** 可选：本机路径或网盘/资料库备忘 */
  localHint?: string;
  custom?: boolean;
}

export const BOOK_CATEGORY_META: Record<BookCategory, { label: string; short: string }> = {
  'kaoyan-math': { label: '考研 · 302 数学二', short: '302 数二' },
  'kaoyan-408': { label: '考研 · 408 专业基础', short: '408' },
  'kaoyan-eng': { label: '考研 · 204 英语二', short: '204 英二' },
  'kaoyan-pol': { label: '考研 · 101 政治', short: '101 政治' },
  zikao: { label: '自考 · 交大 080901', short: '自考' },
  english: { label: '英语 · PETS-3 / 词汇', short: '英语' },
  agent: { label: 'Agent / 编程实战', short: 'Agent' },
};

export const BOOK_STATUS_META: Record<
  BookStatus,
  { label: string; tone: 'slate' | 'iris' | 'green' | 'amber' }
> = {
  planned: { label: '待买 / 待开', tone: 'slate' },
  reading: { label: '在读 / 在刷', tone: 'iris' },
  done: { label: '已刷完', tone: 'green' },
  reference: { label: '工具书备查', tone: 'amber' },
  skip: { label: '避坑跳过', tone: 'slate' },
};

/**
 * 默认书单：基于已确认的 2026-12 ~ 2027-12 备考路线与已有书籍/PDF 预置，
 * 所有状态变更、绑定服务器 PDF、自定义增删都会云端同步到 MySQL。
 */
export const DEFAULT_BOOKS: BookItem[] = [
  // ── 考研 · 302 数学二 ──
  {
    id: 'ky-m-zy30-calc',
    category: 'kaoyan-math',
    title: '27 张宇数学基础 30 讲（高等数学）',
    author: '张宇',
    stage: '基础 · 2026-12 ~ 2027-02',
    note: '当前主线；数二跳过第 16 讲无穷级数、第 17–18 讲（仅数一）',
    ownedPaper: false,
    ownedPdf: true,
    status: 'reading',
    localHint: '/Users/huagu/IDEA/复旦大学考研/数学材料/27张宇基础30讲（高数）.pdf',
  },
  {
    id: 'ky-m-zy-zero',
    category: 'kaoyan-math',
    title: '27 张宇零基础通关讲义',
    author: '张宇',
    stage: '基础备查',
    note: '不从头刷，高数第 1 讲卡壳时按需翻查三角/函数/坐标系',
    ownedPaper: false,
    ownedPdf: true,
    status: 'reference',
    localHint: '/Users/huagu/IDEA/复旦大学考研/数学材料/27张宇零基础通关讲义.pdf',
  },
  {
    id: 'ky-m-zy-la',
    category: 'kaoyan-math',
    title: '2026 张宇线性代数 9 讲（OCR）',
    author: '张宇',
    stage: '基础 · 2026-12 ~ 2027-02',
    note: '配套线代视频与 6 讲课后题视频，高数过完接上',
    ownedPaper: false,
    ownedPdf: true,
    status: 'planned',
    localHint: '/Users/huagu/IDEA/复旦大学考研/数学材料/2026 张宇线性 9讲(OCR).pdf',
  },
  {
    id: 'ky-m-tongji-text',
    category: 'kaoyan-math',
    title: '高等数学（第七版）上册 · 下册',
    author: '同济大学数学系',
    stage: '工具书',
    note: '仅查概念与定理证明；下册数二只看第 9 章多元微分 + 第 10 章二重积分',
    ownedPaper: true,
    ownedPdf: false,
    status: 'reference',
  },
  {
    id: 'ky-m-tongji-sol',
    category: 'kaoyan-math',
    title: '高等数学（第七版）习题全解指南 上册 · 下册',
    author: '同济大学数学系',
    stage: '工具书',
    note: '不刷教材课后题，刷题时间留给 1000 / 880 / 真题',
    ownedPaper: true,
    ownedPdf: false,
    status: 'reference',
  },
  {
    id: 'ky-m-zy1000',
    category: 'kaoyan-math',
    title: '张宇 1000 题（数学二）',
    author: '张宇',
    stage: '基础 · 2026-12 ~ 2027-02',
    note: '配合基础 30 讲刷题与二刷错题',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },
  {
    id: 'ky-m-ll880',
    category: 'kaoyan-math',
    title: '李林 880 题 + 李王武高数辅导讲义',
    author: '李林 / 武忠祥',
    stage: '强化 · 2027-03 ~ 2027-05',
    note: 'virtual小满评价最高；做了 880 不用再做 108',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },
  {
    id: 'ky-m-lzy',
    category: 'kaoyan-math',
    title: '李正元复习全书（数学二）',
    author: '李正元 / 范培华',
    stage: '强化 · 2027-03 ~ 2027-05',
    note: '强化阶段二刷提计算与题型深度',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },
  {
    id: 'ky-m-master',
    category: 'kaoyan-math',
    title: '《考研数学你真的掌握了吗》+ 李艳芳 990',
    author: '李艳芳 等',
    stage: '专题 · 2027-06 ~ 2027-08',
    note: '专治概念选填坑，可配李王武 17 堂课专题',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },
  {
    id: 'ky-m-papers',
    category: 'kaoyan-math',
    title: '李艳芳考研数学二历年真题解析 + 冲刺套卷',
    author: '李艳芳',
    stage: '冲刺 · 2027-09 ~ 2027-12',
    note: '真题解析首选李艳芳；10–12 月限时整套模拟 + 错题二刷',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },

  // ── 考研 · 408 ──
  {
    id: 'ky-408-wd',
    category: 'kaoyan-408',
    title: '王道 408 四本单科复习指导（DS / 计组 / OS / 计网）',
    author: '王道论坛',
    stage: '一轮 · 2027-01 ~ 2027-06',
    note: '一轮只刷选择题，先推完四科再攻大题',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },
  {
    id: 'ky-408-jc',
    category: 'kaoyan-408',
    title: '竟成 408 强化大题 + 09–26 历年真题套卷',
    author: '竟成考研',
    stage: '二轮/冲刺 · 2027-07 ~ 2027-12',
    note: '二轮大题串联 + 整套限时模拟',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },

  // ── 考研 · 204 英语二 ──
  {
    id: 'ky-eng-hps',
    category: 'kaoyan-eng',
    title: '张剑黄皮书 · 考研英语（二）历年真题',
    author: '张剑',
    stage: '真题精读 · 2027 全年',
    note: '不买模拟题；阅读逐句抠长难句与错因，后期整理专属作文模板',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },

  // ── 考研 · 101 政治 ──
  {
    id: 'ky-pol-all',
    category: 'kaoyan-pol',
    title: '徐涛《核心考案》+ 肖秀荣 1000 题 + 肖四肖八',
    author: '徐涛 / 肖秀荣',
    stage: '2027-07 启动',
    note: '明年 7 月前完全不管；1000 题二刷错题 + 11 月背肖四肖八',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },

  // ── 自考 · 交大 080901 ──
  {
    id: 'zk-cpp-04737',
    category: 'zikao',
    title: '04737 C++程序设计（2019年版）',
    author: '辛运帏 / 陈朔鹰',
    stage: '当前串行主攻 · 2027-04 考期',
    note: '全 9 章 262 道课后习题已誊录至网站 /zikao/exercises',
    ownedPaper: false,
    ownedPdf: true,
    status: 'reading',
    localHint: '/Users/huagu/IDEA/上海交通大学自学考试/教材/04737 C++程序设计(2019年版)-辛运帏-陈朔鹰.pdf',
  },
  {
    id: 'zk-java-04747',
    category: 'zikao',
    title: '04747 Java语言程序设计（13215）课件与历年真题',
    author: '自考办',
    stage: '第二门串行',
    note: '本地已有课件、教辅与 2008–2026 真题，C++ 过完再开',
    ownedPaper: false,
    ownedPdf: true,
    status: 'planned',
    localHint: '/Users/huagu/IDEA/上海交通大学自学考试/资料/04747-Java(13215)/',
  },
  {
    id: 'zk-ds-se',
    category: 'zikao',
    title: '02331 数据结构 / 02333 软件工程 教材与真题',
    author: '自考指定教材',
    stage: '后续串行',
    note: '搭配腾讯 IMA「自考计算机（080901）资料库」刷整套真题',
    ownedPaper: false,
    ownedPdf: false,
    status: 'planned',
  },

  // ── 英语 · PETS-3 / 词汇 ──
  {
    id: 'eng-bbdc',
    category: 'english',
    title: '不背单词 App · 红宝书非超纲词 + 词组',
    author: '不背单词',
    stage: '每日不断线',
    note: '每天早晚碎片时间新词 + 滚动复习',
    ownedPaper: false,
    ownedPdf: false,
    status: 'reading',
  },
  {
    id: 'eng-pets3',
    category: 'english',
    title: 'PETS-3 全国英语等级考试三级历年真题（笔试）',
    author: '真题集',
    stage: '免考 13000 英语（专升本）',
    note: '上海自考仅需 PETS-3 笔试合格（免口试），每周 1 套整卷',
    ownedPaper: false,
    ownedPdf: false,
    status: 'reading',
  },

  // ── Agent / 编程 ──
  {
    id: 'agent-roadmap',
    category: 'agent',
    title: 'Python 异步后端 + LangGraph / MCP / 自动化评测文档集',
    author: 'FastAPI / LangGraph / Anthropic MCP',
    stage: '14 周 v0.1 ~ v1.0',
    note: '对照上海 BOSS 直聘 AI 测开与 Agent 应用开发 JD 边做边学',
    ownedPaper: false,
    ownedPdf: false,
    status: 'reading',
  },
];
