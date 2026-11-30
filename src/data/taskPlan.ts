import type { WeeklyCategory } from '../lib/studyTracker';

export interface MonthlyGoal {
  id: string;
  monthId: string;
  category: WeeklyCategory;
  title: string;
  target: string;
  /** 关联的周任务 ID：有值时由这些周任务的完成情况自动汇总进度 */
  linkedWeeklyIds: string[];
}

export interface MonthPlan {
  id: string;
  label: string;
  range: string;
  stage: string;
  goals: MonthlyGoal[];
}

export interface WeeklyTask {
  id: string;
  monthGoalId: string;
  category: WeeklyCategory;
  title: string;
  acceptance: string;
  /** 本周建议推进天数（用于日→周联动展示） */
  targetDays: number;
  route?: string;
}

export interface WeekPlan {
  id: string;
  monthId: string;
  code: string;
  stage: string;
  title: string;
  start: string;
  end: string;
  budget: string;
  tasks: WeeklyTask[];
}

export interface DailySlot {
  slotId: string;
  time: string;
  category: WeeklyCategory;
  title: string;
  hint: string;
  /** 联动的周任务 ID（实时推动周任务打卡天数） */
  weeklyTaskId?: string;
  /** 联动的月目标 ID */
  monthGoalId?: string;
}

export const CATEGORY_META: Record<WeeklyCategory, { label: string; badge: string }> = {
  zikao: { label: '自考', badge: 'bg-brand-soft text-brand-ink' },
  english: { label: '英语', badge: 'bg-success-soft text-success-ink' },
  tech: { label: 'Agent', badge: 'bg-warn-soft text-warn' },
  admin: { label: '考研', badge: 'bg-surface-2 text-secondary' },
};

/**
 * 2026-11-30 定稿「主题日大整块轮转 + 四线单一整目标」周计划：
 * - 四线各约 10h/周（总计 ~40h/周），工作日白天正常上班，早 2h + 晚 3h = 单科 5h 深潜，零 1h 碎片
 * - 自考：看教材（敲例题）→ 课后习题 → 错题笔记 → 全书 9 章完刷整套真题 → 再补笔记（不提前拆真题）
 * - 考研：按 virtual小满 原版流程（302 数二起步，408 1 月王道一轮，政治 7 月启）
 * - 英语：每天「不背单词」红宝书全勤滚动 + 每周吃透 1 套真题（配 AI 精翻/改作文）；取消 6 月硬考雅思
 * - Agent：从零基础 Python（黑马核心）起步，第 3–14 周迭代 v0.1 → v1.0，对接上海 BOSS 真实 JD
 */
export const WEEKLY_PLANS: WeekPlan[] = [
  {
    id: 'w1',
    monthId: '2026-12',
    code: 'W1',
    stage: 'S0 过渡周',
    title: '三级考后切轨与基线准备',
    start: '2026-11-23',
    end: '2026-11-29',
    budget: '已完成过渡',
    tasks: [
      {
        id: 'w1-cpp-ch12',
        monthGoalId: 'm-202612-cpp',
        category: 'zikao',
        title: '配通本机 C++ 编译器 + 过完第 1–2 章（p29–90）',
        acceptance: '教材 + 例题跑通 + 课后题 + 笔记；下好腾讯 IMA 04737 真题库',
        targetDays: 3,
        route: '/zikao/plan',
      },
      {
        id: 'w1-en-start',
        monthGoalId: 'm-202612-en',
        category: 'english',
        title: '装好「不背单词」开启红宝书非超纲词每日滚动',
        acceptance: '建立全勤打卡习惯',
        targetDays: 6,
        route: '/english/schedule',
      },
      {
        id: 'w1-fudan-call',
        monthGoalId: 'm-202612-math',
        category: 'admin',
        title: '确认复旦 305 学院 085400 同等学力 8 门成绩单口径',
        acceptance: '致电研招办 021-65642673 问清结论',
        targetDays: 1,
        route: '/kaoyan/subjects',
      },
    ],
  },
  {
    id: 'w2',
    monthId: '2026-12',
    code: 'W2',
    stage: '12 月第 1 周',
    title: '四线整目标正式起跑（12.1 – 12.6）',
    start: '2026-11-30',
    end: '2026-12-06',
    budget: '~40h（各 10h）',
    tasks: [
      {
        id: 'w2-cpp',
        monthGoalId: 'm-202612-cpp',
        category: 'zikao',
        title: '吃透 C++ 第 3 章（p91–149 类和对象进阶）',
        acceptance: '教材敲通全部例题 + 课后题全做 + 按错题整理 1 页笔记（暂不拆真题）',
        targetDays: 3,
        route: '/zikao/plan',
      },
      {
        id: 'w2-math',
        monthGoalId: 'm-202612-math',
        category: 'admin',
        title: '吃透高数第 1 章：函数、极限与连续',
        acceptance: '汤家凤高数/李王武全书第 1 章 + 讲义例题 + 基础题全清（隔两天回忆）',
        targetDays: 3,
        route: '/kaoyan/subjects',
      },
      {
        id: 'w2-en',
        monthGoalId: 'm-202612-en',
        category: 'english',
        title: '「不背单词」全勤滚动 + 吃透 PETS-3 真题第 1 套',
        acceptance: '限时考完打分录英语页 + 逐篇精析长难句 + 听力听写至盲听懂 + 作文 AI 精改',
        targetDays: 6,
        route: '/english/schedule',
      },
      {
        id: 'w2-agent',
        monthGoalId: 'm-202612-agent',
        category: 'tech',
        title: '过完黑马 Python 核心语法 + 50 行调通大模型 API 脚本',
        acceptance: '2 倍速跳过小游戏，搭好 uv+pytest+httpx，脚本跑通并解析结构化 JSON',
        targetDays: 2,
        route: '/code/ai',
      },
    ],
  },
  {
    id: 'w3',
    monthId: '2026-12',
    code: 'W3',
    stage: '12 月第 2 周',
    title: 'C++ ch4 · 高数导数 · 真题第 2 套 · Python 进阶',
    start: '2026-12-07',
    end: '2026-12-13',
    budget: '~40h（各 10h）',
    tasks: [
      {
        id: 'w3-cpp',
        monthGoalId: 'm-202612-cpp',
        category: 'zikao',
        title: '吃透 C++ 第 4 章（p150–176 运算符重载）',
        acceptance: '教材 + 例题跑通 + 课后题 + 错题笔记（闭卷能写 + 与 << 重载）',
        targetDays: 3,
        route: '/zikao/plan',
      },
      {
        id: 'w3-math',
        monthGoalId: 'm-202612-math',
        category: 'admin',
        title: '吃透高数第 2 章：一元函数微分学（导数与微分）',
        acceptance: '全书讲解 + 例题 + 基础习题全清，周五隔日回忆复盘',
        targetDays: 3,
        route: '/kaoyan/subjects',
      },
      {
        id: 'w3-en',
        monthGoalId: 'm-202612-en',
        category: 'english',
        title: '「不背单词」全勤 + 吃透 PETS-3 真题第 2 套',
        acceptance: '整卷听力听写 + 阅读精析 + 作文改写；学有余力配新东方红皮《基础 100 篇》',
        targetDays: 6,
        route: '/english/schedule',
      },
      {
        id: 'w3-agent',
        monthGoalId: 'm-202612-agent',
        category: 'tech',
        title: '完成 Python 进阶（面向对象 / pydantic / pytest / asyncio）',
        acceptance: '写出带严格类型校验与 pytest 自动化用例的 API 客户端模块',
        targetDays: 2,
        route: '/code/ai',
      },
    ],
  },
  {
    id: 'w4',
    monthId: '2026-12',
    code: 'W4',
    stage: '12 月第 3 周',
    title: '抢报 PETS-3 · C++ ch5 · 高数中值定理 · 启 v0.1',
    start: '2026-12-14',
    end: '2026-12-20',
    budget: '~40h（各 10h）',
    tasks: [
      {
        id: 'w4-cpp',
        monthGoalId: 'm-202612-cpp',
        category: 'zikao',
        title: '吃透 C++ 第 5 章（p177–243 类的继承与派生）',
        acceptance: '教材 + 例题跑通 + 课后题 + 错题笔记（吃透派生类构造/析构顺序）',
        targetDays: 3,
        route: '/zikao/plan',
      },
      {
        id: 'w4-math',
        monthGoalId: 'm-202612-math',
        category: 'admin',
        title: '吃透高数第 3 章：中值定理与导数应用',
        acceptance: '基础讲义 + 经典例题 + 基础题全清，错题标出考点',
        targetDays: 3,
        route: '/kaoyan/subjects',
      },
      {
        id: 'w4-en',
        monthGoalId: 'm-202612-en',
        category: 'english',
        title: '盯紧抢报上海 PETS-3 笔试 + 吃透真题第 3 套',
        acceptance: 'pets.neea.edu.cn 缴费存档；第 3 套摸考验收向 60+ 迈进',
        targetDays: 6,
        route: '/english/schedule',
      },
      {
        id: 'w4-agent',
        monthGoalId: 'm-202612-agent',
        category: 'tech',
        title: '启动 v0.1 后端底座：FastAPI 异步 + SSE 流式对话',
        acceptance: '跑通流式问答接口，具备超时、重试与结构化错误处理',
        targetDays: 2,
        route: '/code/ai',
      },
    ],
  },
  {
    id: 'w5',
    monthId: '2026-12',
    code: 'W5',
    stage: '12 月第 4 周',
    title: 'C++ ch6 多态 · 高数积分 · 交付 v0.1 · 查三级分',
    start: '2026-12-21',
    end: '2026-12-27',
    budget: '~40h（各 10h）',
    tasks: [
      {
        id: 'w5-cpp',
        monthGoalId: 'm-202612-cpp',
        category: 'zikao',
        title: '吃透 C++ 第 6 章（p244–275 多态与虚函数）',
        acceptance: '教材 + 例题跑通 + 课后题 + 错题笔记（闭卷写出虚函数多态与三条件）',
        targetDays: 3,
        route: '/zikao/plan',
      },
      {
        id: 'w5-math',
        monthGoalId: 'm-202612-math',
        category: 'admin',
        title: '吃透高数第 4 章：不定积分与定积分',
        acceptance: '全书例题 + 基础题全清，不抠附录偏难怪积分',
        targetDays: 3,
        route: '/kaoyan/subjects',
      },
      {
        id: 'w5-en',
        monthGoalId: 'm-202612-en',
        category: 'english',
        title: '「不背单词」全勤 + 吃透 PETS-3 真题第 4 套（+ 查三级分）',
        acceptance: '完成整套听力/阅读/作文精析；12 月下旬查人工智能训练师三级成绩并记账',
        targetDays: 6,
        route: '/english/schedule',
      },
      {
        id: 'w5-agent',
        monthGoalId: 'm-202612-agent',
        category: 'tech',
        title: '交付 v0.1 完整后端：接入 MySQL + Redis + Docker 封版',
        acceptance: '历史对话落 MySQL、缓存限流走 Redis、Docker 一键跑通并打 tag v0.1',
        targetDays: 2,
        route: '/code/ai',
      },
    ],
  },
  {
    id: 'w6',
    monthId: '2026-12',
    code: 'W6',
    stage: '12 月收口周',
    title: 'C++ ch7–8 · 高数多元微分 · 月度模考 · 启 v0.2',
    start: '2026-12-28',
    end: '2027-01-03',
    budget: '~36h',
    tasks: [
      {
        id: 'w6-cpp',
        monthGoalId: 'm-202612-cpp',
        category: 'zikao',
        title: '吃透 C++ 第 7–8 章（IO 流与文件操作，p276–328）',
        acceptance: '教材 + 例题 + 课后题 + 错题笔记全清，下周 ch9 收官即转 13 套整卷狂刷',
        targetDays: 3,
        route: '/zikao/plan',
      },
      {
        id: 'w6-math',
        monthGoalId: 'm-202612-math',
        category: 'admin',
        title: '吃透高数第 5 章：多元函数微分学',
        acceptance: '讲义例题 + 基础习题全清，整理 12 月高数错题复盘',
        targetDays: 3,
        route: '/kaoyan/subjects',
      },
      {
        id: 'w6-en',
        monthGoalId: 'm-202612-en',
        category: 'english',
        title: '12 月英语验收：吃透第 5 套真题 + 月度模考达 60+',
        acceptance: '确认 PETS-3 笔试已报上名；红宝书稳步推进 + 第 1 个月提分验收达标',
        targetDays: 6,
        route: '/english/schedule',
      },
      {
        id: 'w6-agent',
        monthGoalId: 'm-202612-agent',
        category: 'tech',
        title: '启动 v0.2：不套框架手写 100 行原生 Agent Loop',
        acceptance: '实现 Function Calling + Pydantic 参数校验重试 + 防死循环闭环',
        targetDays: 2,
        route: '/code/ai',
      },
    ],
  },
];

export const MONTHLY_PLANS: MonthPlan[] = [
  {
    id: '2026-12',
    label: '2026 年 12 月',
    range: '12-01 ~ 01-03（W2–W6）',
    stage: '四线等权起跑',
    goals: [
      {
        id: 'm-202612-cpp',
        monthId: '2026-12',
        category: 'zikao',
        title: '自考 C++（04737）啃完第 1–8 章',
        target: '严格走「教材+例题→课后习题→错题笔记」，1 月初收 ch9 即开 13 套整卷',
        linkedWeeklyIds: ['w1-cpp-ch12', 'w2-cpp', 'w3-cpp', 'w4-cpp', 'w5-cpp', 'w6-cpp'],
      },
      {
        id: 'm-202612-math',
        monthId: '2026-12',
        category: 'admin',
        title: '考研 302 数学二：高数基础推进 5 大章',
        target: '按 virtual小满 路线（汤家凤/李王武入门 + 讲义习题），隔 2 天主动回忆',
        linkedWeeklyIds: ['w1-fudan-call', 'w2-math', 'w3-math', 'w4-math', 'w5-math', 'w6-math'],
      },
      {
        id: 'm-202612-en',
        monthId: '2026-12',
        category: 'english',
        title: '英语全勤背词 + 吃透 5 套真题 + 抢报 PETS-3 笔试',
        target: '「不背单词」红宝书全勤，12 月底模考验收拉上 60+，成功报上 3 月笔试',
        linkedWeeklyIds: ['w1-en-start', 'w2-en', 'w3-en', 'w4-en', 'w5-en', 'w6-en'],
      },
      {
        id: 'm-202612-agent',
        monthId: '2026-12',
        category: 'tech',
        title: 'Python 零基础起步 → 交付后端底座 v0.1 → 启手写 Agent',
        target: '黑马核心语法 → FastAPI + MySQL + Redis + Docker 封版 v0.1 → 手写 Agent Loop',
        linkedWeeklyIds: ['w2-agent', 'w3-agent', 'w4-agent', 'w5-agent', 'w6-agent'],
      },
    ],
  },
  {
    id: '2027-01-02',
    label: '2027 年 1–2 月',
    range: '01-04 ~ 02-28（含春节缓冲）',
    stage: '深度攻坚与版本迭代',
    goals: [
      {
        id: 'm-202701-zikao',
        monthId: '2027-01-02',
        category: 'zikao',
        title: 'C++ 收尾 ch9 + 刷透 13 套整卷 → 串行吃透数据结构',
        target: 'C++ 整卷稳 ≥70；1–2 月串行过完数据结构 13003（同步衔接 408 王道一轮）；2 月底网报 4 月自考',
        linkedWeeklyIds: [],
      },
      {
        id: 'm-202701-kaoyan',
        monthId: '2027-01-02',
        category: 'admin',
        title: '数二基础收尾（二重积分/微分方程 + 线代）+ 408 王道一轮起步',
        target: '按 virtual小满 流程图完成张宇 30 讲+1000 题 / 杨超线代；408 王道一轮只刷选择题',
        linkedWeeklyIds: [],
      },
      {
        id: 'm-202701-en',
        monthId: '2027-01-02',
        category: 'english',
        title: 'PETS-3 冲 75+ + 红宝书非超纲词与词组清完',
        target: '继续每周吃透 1 套真题 + 新东方红皮基础 100 篇，AI 精改沉淀个人作文模板',
        linkedWeeklyIds: [],
      },
      {
        id: 'm-202701-agent',
        monthId: '2027-01-02',
        category: 'tech',
        title: '迭代 v0.2（LangGraph）→ v0.3（RAG+MCP）→ v1.0 评测上线',
        target: '完成混合 RAG + 标准 MCP + pytest/LLM-as-a-Judge 自动化评测并部署公开 Demo',
        linkedWeeklyIds: [],
      },
    ],
  },
  {
    id: '2027-03-04',
    label: '2027 年 3–4 月',
    range: '03-01 ~ 04-17',
    stage: '双考与换工作兑现',
    goals: [
      {
        id: 'm-202703-pets',
        monthId: '2027-03-04',
        category: 'english',
        title: '3/20 拿下 PETS-3 笔试高分（80–85+）',
        target: '免考自考 13000，4 月后无缝切考研英语二真题冲 82+ 免修',
        linkedWeeklyIds: [],
      },
      {
        id: 'm-202703-offer',
        monthId: '2027-03-04',
        category: 'tech',
        title: '金三银四换工作（AI 测试评测 / 中小公司 Agent 开发双投）',
        target: '凭 v1.0 线上 Demo + 2 年测试经验拿 Offer 离坑；⚠️ 确保上海社保不断缴',
        linkedWeeklyIds: [],
      },
      {
        id: 'm-202704-zikao',
        monthId: '2027-03-04',
        category: 'zikao',
        title: '3 月串行软工（测试主场）→ 4/10 自考所报科目全过',
        target: '每科狂刷 6–13 套整卷稳 ≥70，考完把自考 10h/周全部移交给考研',
        linkedWeeklyIds: [],
      },
      {
        id: 'm-202703-math',
        monthId: '2027-03-04',
        category: 'admin',
        title: '数二切强化（880 / 李正元全书）+ 开真题套卷',
        target: '按 virtual小满 流程图：真题解析无脑买李艳芳，408 继续推王道一轮',
        linkedWeeklyIds: [],
      },
    ],
  },
  {
    id: '2027-05-12',
    label: '2027 年 5–12 月',
    range: '04-18 ~ 12-18',
    stage: '考研主力冲刺（4:3:1.8:1.2）',
    goals: [
      {
        id: 'm-202705-math',
        monthId: '2027-05-12',
        category: 'admin',
        title: '数二：李正元二刷 → 概念书/990 → 10–12 月真题复盘二刷',
        target: '目标 100–110+，读题标考点，真题与好卷彻底二刷',
        linkedWeeklyIds: [],
      },
      {
        id: 'm-202705-408',
        monthId: '2027-05-12',
        category: 'admin',
        title: '408：6 月完王道一轮 → 7–9 月竟成二轮 → 9–12 月竟成真题',
        target: '目标 85–95+；计网看湖科大；10 月顺手重考 10 月自考凑齐 8 门',
        linkedWeeklyIds: [],
      },
      {
        id: 'm-202705-en',
        monthId: '2027-05-12',
        category: 'english',
        title: '英语二：8 月黄皮书小三门 → 9–12 月黄皮书真题二刷 + AI 模板',
        target: '目标 82+（拿研究生英语免修）；后续模考真稳 7.5+ 再报雅思',
        linkedWeeklyIds: [],
      },
      {
        id: 'm-202707-pol',
        monthId: '2027-05-12',
        category: 'admin',
        title: '政治：7 月小程序刷 1000 题 → 10 月讲真题 → 11–12 月肖八肖四',
        target: '目标 60–65+ 稳过线不内耗；10 月底完成 3102 网上确认（连续 6 月社保）',
        linkedWeeklyIds: [],
      },
    ],
  },
];

const WEEKLY_TASK_MAP = new Map<string, WeeklyTask>();
for (const w of WEEKLY_PLANS) {
  for (const t of w.tasks) WEEKLY_TASK_MAP.set(t.id, t);
}

export function getWeeklyTaskById(id: string): WeeklyTask | undefined {
  return WEEKLY_TASK_MAP.get(id);
}

export function findCurrentWeekIndex(todayIso: string): number {
  for (let i = 0; i < WEEKLY_PLANS.length; i++) {
    const w = WEEKLY_PLANS[i];
    if (todayIso >= w.start && todayIso <= w.end) return i;
  }
  if (todayIso < WEEKLY_PLANS[0].start) return 0;
  return WEEKLY_PLANS.length - 1;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysIso(iso: string, delta: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + delta);
  return formatIsoDate(d);
}

export function weekDateList(week: WeekPlan): string[] {
  const days: string[] = [];
  for (let i = 0; i < 7; i++) days.push(addDaysIso(week.start, i));
  return days;
}

/**
 * 主题日大整块轮转（完全贴合 9:00–18:00 上班 + 早 06:00–08:00 + 晚 19:00–22:00）：
 * - 周一 / 周四：自考 C++ 日（5h 深潜）
 * - 周二 / 周五：考研数二 日（5h 深潜）
 * - 周三：英语真题精析 日（5h 深潜）
 * - 周六：上午英语听写作文（3.5h）+ 下午 Agent 整块（4h）+ 晚 C++ 收尾（1.5h）
 * - 周日：早 C++ 习题笔记（2h）+ 数二错题收口（1h）+ 午 Agent 封版（4h），20:30 停机
 * - 每天另留固定「不背单词」红宝书滚动复习
 */
export function buildDailySlots(dateIso: string): {
  week: WeekPlan;
  weekday: number;
  dayTheme: string;
  slots: DailySlot[];
} {
  const weekIdx = findCurrentWeekIndex(dateIso);
  const week = WEEKLY_PLANS[weekIdx];
  const weekday = parseIsoDate(dateIso).getDay(); // 0=周日, 1..6=周一..周六

  const cppTask = week.tasks.find((t) => t.category === 'zikao');
  const mathTask = week.tasks.find((t) => t.category === 'admin');
  const enTask = week.tasks.find((t) => t.category === 'english');
  const agentTask = week.tasks.find((t) => t.category === 'tech');

  const dailyVocab: DailySlot = {
    slotId: 'en-vocab',
    time: '每日固定',
    category: 'english',
    title: '「不背单词」红宝书基础词录入 + 午/睡前滚动复习',
    hint: '30–40min 全勤打卡，绝不断档，午休与睡前各翻 5min 抗遗忘',
    weeklyTaskId: enTask?.id,
    monthGoalId: enTask?.monthGoalId,
  };

  if (weekday === 1) {
    return {
      week,
      weekday,
      dayTheme: '自考 C++ 主题日（5h 深潜）',
      slots: [
        dailyVocab,
        {
          slotId: 'am-cpp',
          time: '06:00–08:00',
          category: 'zikao',
          title: `早 2h 复盘：回忆上章 C++ 笔记 + 清遗留课后题`,
          hint: '不看书先默写关键概念，卡壳再回查教材',
          weeklyTaskId: cppTask?.id,
          monthGoalId: cppTask?.monthGoalId,
        },
        {
          slotId: 'pm-cpp',
          time: '19:00–22:00',
          category: 'zikao',
          title: `晚 3h 新章：${cppTask?.title ?? 'C++ 本周章节前半'}`,
          hint: '读教材 + 亲手敲通全部例题，22:30 准时睡觉',
          weeklyTaskId: cppTask?.id,
          monthGoalId: cppTask?.monthGoalId,
        },
      ],
    };
  }

  if (weekday === 2) {
    return {
      week,
      weekday,
      dayTheme: '考研数二 主题日（5h 深潜）',
      slots: [
        dailyVocab,
        {
          slotId: 'am-math',
          time: '06:00–08:00',
          category: 'admin',
          title: `早 2h 概念：${mathTask?.title ?? '高数本章概念课与笔记'}`,
          hint: '按 virtual小满 书单推进（汤家凤/李王武入门），只看不会的节',
          weeklyTaskId: mathTask?.id,
          monthGoalId: mathTask?.monthGoalId,
        },
        {
          slotId: 'pm-math',
          time: '19:00–22:00',
          category: 'admin',
          title: `晚 3h 例题与基础题：${mathTask?.title ?? '高数本章例题与基础题'}`,
          hint: '手算讲义例题 + 对应基础题，错题标出考点，22:30 准时睡',
          weeklyTaskId: mathTask?.id,
          monthGoalId: mathTask?.monthGoalId,
        },
      ],
    };
  }

  if (weekday === 3) {
    return {
      week,
      weekday,
      dayTheme: '英语真题 主题日（5h 深潜）',
      slots: [
        dailyVocab,
        {
          slotId: 'am-en',
          time: '06:00–08:00',
          category: 'english',
          title: `早 2h 限时做卷：${enTask?.title ?? '限时做本周 PETS-3 真题（听力+阅读）'}`,
          hint: '严格卡时间做完并算分，真实分数录入「英语」页',
          weeklyTaskId: enTask?.id,
          monthGoalId: enTask?.monthGoalId,
        },
        {
          slotId: 'pm-en',
          time: '19:00–22:00',
          category: 'english',
          title: '晚 3h 逐篇精析：错题归因 + 全卷生词与长难句',
          hint: '看不懂的段落直接用 AI 精翻 Prompt 拆语法和同义替换',
          weeklyTaskId: enTask?.id,
          monthGoalId: enTask?.monthGoalId,
        },
      ],
    };
  }

  if (weekday === 4) {
    return {
      week,
      weekday,
      dayTheme: '自考 C++ 主题日（5h 深潜）',
      slots: [
        dailyVocab,
        {
          slotId: 'am-cpp',
          time: '06:00–08:00',
          category: 'zikao',
          title: '早 2h 隔两天回忆：默写周一知识点 + 做对应课后题',
          hint: '隔两天主动回忆虽然痛苦但记得最牢，错点直接补进笔记',
          weeklyTaskId: cppTask?.id,
          monthGoalId: cppTask?.monthGoalId,
        },
        {
          slotId: 'pm-cpp',
          time: '19:00–22:00',
          category: 'zikao',
          title: `晚 3h 推进：${cppTask?.title ?? 'C++ 本周章节后半'}`,
          hint: '敲通全部例题并理顺难点，暂不拆真题，22:30 准时睡',
          weeklyTaskId: cppTask?.id,
          monthGoalId: cppTask?.monthGoalId,
        },
      ],
    };
  }

  if (weekday === 5) {
    return {
      week,
      weekday,
      dayTheme: '考研数二 主题日（5h 深潜）',
      slots: [
        dailyVocab,
        {
          slotId: 'am-math',
          time: '06:00–08:00',
          category: 'admin',
          title: '早 2h 隔两天回忆：重做周二高数例题与错题',
          hint: '合书回忆公式与解题思路，堵住计算与概念漏洞',
          weeklyTaskId: mathTask?.id,
          monthGoalId: mathTask?.monthGoalId,
        },
        {
          slotId: 'pm-math',
          time: '19:00–22:00',
          category: 'admin',
          title: `晚 3h 清章：${mathTask?.title ?? '完成本周高数剩余内容与基础题'}`,
          hint: '把本章基础题全清，留错题给周日 1h 复盘',
          weeklyTaskId: mathTask?.id,
          monthGoalId: mathTask?.monthGoalId,
        },
      ],
    };
  }

  if (weekday === 6) {
    return {
      week,
      weekday,
      dayTheme: '周六：英语精听作文 + Agent 整块（9h）',
      slots: [
        dailyVocab,
        {
          slotId: 'sat-en',
          time: '08:00–11:30',
          category: 'english',
          title: '早 3.5h 英语：本周真题听力听写至盲听懂 + 写完作文并 AI 精改',
          hint: '按评分细则让 AI 逐句批改，持续迭代自己的个人万能模板',
          weeklyTaskId: enTask?.id,
          monthGoalId: enTask?.monthGoalId,
        },
        {
          slotId: 'sat-agent',
          time: '13:30–17:30',
          category: 'tech',
          title: `午 4h Agent 实战：${agentTask?.title ?? '按 14 周路线推进本周版本'}`,
          hint: '整块 4 小时连续写代码，绝不碎片化',
          weeklyTaskId: agentTask?.id,
          monthGoalId: agentTask?.monthGoalId,
        },
        {
          slotId: 'sat-cpp',
          time: '19:00–20:30',
          category: 'zikao',
          title: `晚 1.5h C++ 补齐：${cppTask?.title ?? '补完本周章节剩余内容与例题'}`,
          hint: '20:30 强制停机放松',
          weeklyTaskId: cppTask?.id,
          monthGoalId: cppTask?.monthGoalId,
        },
      ],
    };
  }

  // 周日
  return {
    week,
    weekday,
    dayTheme: '周日：C++ / 数二收口 + Agent 封版（7h）',
    slots: [
      dailyVocab,
      {
        slotId: 'sun-cpp',
        time: '08:00–10:00',
        category: 'zikao',
        title: `早 2h C++ 验收：做完本周全部课后习题 + 整理 1 页错题笔记`,
        hint: '合书自测通过即去「周任务」把本周 C++ 整目标打勾',
        weeklyTaskId: cppTask?.id,
        monthGoalId: cppTask?.monthGoalId,
      },
      {
        slotId: 'sun-math',
        time: '10:15–11:15',
        category: 'admin',
        title: `早 1h 数二收口：复盘本周高数错题并归档`,
        hint: '标出薄弱考点，通过即勾选本周数二整目标',
        weeklyTaskId: mathTask?.id,
        monthGoalId: mathTask?.monthGoalId,
      },
      {
        slotId: 'sun-agent',
        time: '13:30–17:30',
        category: 'tech',
        title: `午 4h Agent 封版：${agentTask?.title ?? '联调测试并打版本 tag'}`,
        hint: '跑通测试 + 提交 Git；20:30 前彻底放松保周一状态',
        weeklyTaskId: agentTask?.id,
        monthGoalId: agentTask?.monthGoalId,
      },
    ],
  };
}

/** 计算某条周任务在本周 7 天内已通过「每日任务」推进了几天 */
export function countDailyDaysForWeeklyTask(
  week: WeekPlan,
  weeklyTaskId: string,
  checked: Record<string, boolean>,
): number {
  let daysHit = 0;
  for (const iso of weekDateList(week)) {
    const { slots } = buildDailySlots(iso);
    const matched = slots.some(
      (s) => s.weeklyTaskId === weeklyTaskId && Boolean(checked[`day:${iso}:${s.slotId}`]),
    );
    if (matched) daysHit++;
  }
  return daysHit;
}
