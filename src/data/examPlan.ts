/**
 * 考试计划（即将到来的刚性考试按时间先后排列，弹性/已考场次置后）。
 * confirmed=true 表示官方已发布；false 表示按往年规律预估，官方公布后改这里即可。
 */
/** 已出成绩场次的结果，用于在计划卡片上渲染绿色「通过」徽标。 */
export type PlanResult = {
  status: 'passed';
  /** 徽标文案，如「已通过 · 合格」 */
  label: string;
  /** 成绩明细，如「理论 75.5 · 实操 62」 */
  score: string;
};

export type PlanItem = {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** 日期旁的补充说明（场次/报名窗口/预估依据） */
  note?: string;
  confirmed: boolean;
  /** 出成绩后填写；有值时计划卡片渲染绿色通过徽标 */
  result?: PlanResult;
};

export const EXAM_PLAN: PlanItem[] = [
  {
    id: 'pets-3',
    title: '公共英语三级（PETS-3 笔试）',
    date: '2027-03-20',
    note: '3 月 20–21 日开考（地方教育考试院公告已确认）；上海报名公告待出：预计 12 月底信息采集、1 月上旬报名，盯 pets.neea.edu.cn。只报笔试不报口语；目标冲 80–85+，免考自考 13000',
    confirmed: true,
  },
  {
    id: 'zikao-2027-04',
    title: '2027 年 4 月自考',
    date: '2027-04-10',
    note: '单科串行：C++ → 数据结构 → 软件工程，全书学完刷整套真题，预计 2 月底至 3 月初网报',
    confirmed: false,
  },
  {
    id: 'zikao-2027-10',
    title: '2027 年 10 月自考',
    date: '2027-10-16',
    note: '借考研数二 / 408 同步重考高数、线代、系统原理等；11 月底出分赶得上复旦复试 8 门审查',
    confirmed: false,
  },
  {
    id: 'kaoyan-2027-12',
    title: '2027 年 12 月考研（复旦 085400）',
    date: '2027-12-18',
    note: '305 学院 085400 电子信息（22408：数二+英二+408+政治）；8 门复试查；换工作注意不断上海社保',
    confirmed: false,
  },
  {
    id: 'ielts',
    title: '雅思（模考稳 7.5+ 再报）',
    date: '2028-03-18',
    note: '已取消 2027-06 硬考；不花 2000 元买 6.5，等平时精听跟读与模考稳定 7.5+ 再正式报名',
    confirmed: false,
  },
  {
    id: 'ai-l3',
    title: '人工智能训练师（三级）',
    date: '2026-11-22',
    note: '已通过（合格）｜理论 75.5 · 实操 62；待办理自考 13011 转换',
    confirmed: true,
    result: { status: 'passed', label: '已通过 · 合格', score: '理论 75.5 · 实操 62' },
  },
];
