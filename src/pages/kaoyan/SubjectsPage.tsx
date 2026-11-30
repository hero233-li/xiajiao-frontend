/**
 * 复旦大学 305 计算与智能创新学院 · 085400 电子信息（专业学位）初试科目与 12 个月总路线。
 * 科目依据 2027 官方专业目录实查；备考路线 1:1 沿用「virtual小满」420 分四科流程图（数二删概率）。
 */

interface Subject {
  name: string;
  belong: string;
  score: string;
  target: string;
}

const subjects: Subject[] = [
  { name: '思想政治理论', belong: '101 思想政治理论', score: '100', target: '目标 60–65（性价比路线，7 月起）' },
  { name: '英语（二）', belong: '204 英语（二）', score: '100', target: '目标 82+（拿研究生英语免修）' },
  { name: '高等数学', belong: '302 数学（二）· 约 80%', score: '约 120', target: '与线代合冲 100–110+（不考概率）' },
  { name: '线性代数', belong: '302 数学（二）· 约 20%', score: '约 30', target: '可配 3Blue1Brown 建立直觉' },
  { name: '数据结构', belong: '408 计算机学科专业基础', score: '45', target: '与自考 13003 无缝复用，408 合冲 85–95+' },
  { name: '计算机组成原理', belong: '408 计算机学科专业基础', score: '45', target: '二轮补齐数据通路等主干细节' },
  { name: '操作系统', belong: '408 计算机学科专业基础', score: '35', target: '自考 13180 已 86 分通过，基础扎实' },
  { name: '计算机网络', belong: '408 计算机学科专业基础', score: '25', target: '网课强推湖科大，只看不会的节' },
];

interface RoadmapRow {
  subject: string;
  ratio: string;
  steps: { when: string; tier: 'core' | 'mid'; text: string }[];
}

const roadmap: RoadmapRow[] = [
  {
    subject: '302 数学（二）',
    ratio: '权重 4',
    steps: [
      { when: '26.12 ~ 27.02', tier: 'mid', text: '汤家凤高数 / 李王武全书 + 杨超线代 → 张宇基础 30 讲 + 1000 题（避坑：旧版张宇强化 36 讲不看）' },
      { when: '27.03 ~ 27.05', tier: 'core', text: '880 题 + 李王武单本 → 李正元复习全书（二刷，核心必做）' },
      { when: '27.06 ~ 27.08', tier: 'core', text: '《考研数学你真的掌握了吗》+ 李艳芳 990 + 李王武 17 堂课专题' },
      { when: '27.03 ~ 27.12', tier: 'core', text: '真题 + 套卷贯穿始终（解析无脑买李艳芳），10–12 月重点复盘错题与真题二刷' },
    ],
  },
  {
    subject: '408 专业基础',
    ratio: '权重 3',
    steps: [
      { when: '27.01 ~ 27.06', tier: 'mid', text: '王道一轮（一轮课后题只刷选择题，先建全书骨架）' },
      { when: '27.07 ~ 27.09', tier: 'mid', text: '竟成二轮（全面度 > 王道，二轮选择 + 大题全做）' },
      { when: '27.10 ~ 27.11', tier: 'mid', text: '10 月整理跨科融合笔记（计组+OS 内存等）→ 11 月竟成二刷；10 月顺手重考 10 月自考' },
      { when: '27.09 ~ 27.12', tier: 'core', text: '真题最核心（解析直接用竟成）；网课只看不会的节（计网强推湖科大）' },
    ],
  },
  {
    subject: '204 英语（二）',
    ratio: '权重 1.8',
    steps: [
      { when: '26.12 ~ 27.12', tier: 'core', text: '「不背单词」每天 30–40min 全勤：红宝书非超纲词 → 配套词组（2 周）→ 滚动复盘非标熟词' },
      { when: '26.12 ~ 27.03', tier: 'mid', text: '每周吃透 1 套 PETS-3 真题 + 新东方红皮《基础 100 篇》（别买绿皮报刊）' },
      { when: '27.04 ~ 27.08', tier: 'mid', text: '华研单本选刷 → 8 月黄皮书小三门（完型 / Part B / 翻译）' },
      { when: '27.09 ~ 27.12', tier: 'core', text: '黄皮书真题（每周 2 套，英二为主穿插英一）+ 12 月二刷；用 AI 精翻长难句并打磨个人原创作文模板' },
    ],
  },
  {
    subject: '101 政治',
    ratio: '权重 1.2',
    steps: [
      { when: '27.07 ~ 27.12', tier: 'core', text: '小程序刷 1000 题选择贯穿始终（每天碎片刷几十道）' },
      { when: '27.07 ~ 27.09', tier: 'mid', text: '肖秀荣精讲精练过基础（徐涛网课只挑不会的马原倍速看）' },
      { when: '27.10', tier: 'core', text: '肖秀荣讲真题（重点学解析思路与出题风格）' },
      { when: '27.11 ~ 27.12', tier: 'core', text: '肖八（选择 + 看大题）→ 肖四（选择 + 背核心大题 + 大牙抄材料法）' },
    ],
  },
];

export function PostgradSubjectsPage() {
  return (
    <div className="flex flex-col gap-4">
      <section className="glass px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-muted text-[13px]">复旦大学 · 计算与智能创新学院（305）</span>
          <h1 className="text-ink text-[18px] font-semibold">085400 电子信息</h1>
          <span className="bg-brand-soft text-brand-ink rounded-full px-2 py-0.5 text-[12px]">专业学位</span>
          <span className="bg-surface-2 text-secondary rounded-full px-2 py-0.5 text-[12px]">22408 · 目标 335+</span>
        </div>
        <p className="text-secondary mt-2 text-[13px]">
          初试 4 门统考总分 500（不考概率论、考英语二）。非全每周六早 8:45 线下上课；对标 26 级上岸 312 分，目标稳冲 335+（英二 82+ 冲免修）。
        </p>
      </section>

      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="glass px-4 py-3.5">
          <p className="text-muted text-[12px]">2027 目录拟招规模</p>
          <p className="text-ink mt-1 text-[15px] font-medium tabular-nums">522 人</p>
          <p className="text-secondary mt-0.5 text-[12px]">全日制 432（统考约 265）· 非全 90（无推免）</p>
        </div>
        <div className="glass px-4 py-3.5">
          <p className="text-muted text-[12px]">同等学力 8 门核验</p>
          <p className="text-brand-ink mt-1 text-[15px] font-medium">复试阶段（2028-03）</p>
          <p className="text-secondary mt-0.5 text-[12px]">2027-04 与 2027-10 两次自考均赶得上复试审查</p>
        </div>
        <div className="glass px-4 py-3.5">
          <p className="text-muted text-[12px]">⚠️ 3102 报考点社保红线</p>
          <p className="text-warn mt-1 text-[15px] font-medium">当年连续 6 个月上海社保</p>
          <p className="text-secondary mt-0.5 text-[12px]">明年 3–4 月换工作务必不断缴，确保 10 月底确认通过</p>
        </div>
      </div>

      <section className="glass overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left">
            <thead>
              <tr className="text-muted text-[12px]">
                <th className="py-3 pl-4 font-normal">知识块</th>
                <th className="font-normal">所属考试科目</th>
                <th className="w-20 text-right font-normal">分值</th>
                <th className="py-3 pr-4 pl-4 font-normal">目标与复用</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((subject) => (
                <tr key={subject.name} className="border-line/70 border-t text-[13px]">
                  <td className="text-ink py-2.5 pl-4 font-medium">{subject.name}</td>
                  <td className="text-secondary tabular-nums">{subject.belong}</td>
                  <td className="text-secondary text-right tabular-nums">{subject.score}</td>
                  <td className="text-muted py-2.5 pr-4 pl-4 text-[12px]">{subject.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-ink text-[15px] font-semibold">12 个月四科总路线（2026-12 ~ 2027-12）</h2>
          <span className="text-muted text-[12px]">沿用 virtual小满 原版流程 · 主力配比 4 : 3 : 1.8 : 1.2</span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {roadmap.map((row) => (
            <div key={row.subject} className="glass p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-ink text-[15px] font-semibold">{row.subject}</h3>
                <span className="bg-brand-soft text-brand-ink rounded-full px-2 py-0.5 text-[11px] font-medium">
                  {row.ratio}
                </span>
              </div>
              <ol className="mt-3 flex flex-col gap-2">
                {row.steps.map((s) => (
                  <li key={s.when + s.text} className="glass-tile px-3 py-2.5 text-[12px] leading-relaxed">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-ink font-medium tabular-nums">{s.when}</span>
                      <span
                        className={[
                          'rounded-full px-1.5 py-0.2 text-[10px] font-medium',
                          s.tier === 'core'
                            ? 'bg-danger-soft text-danger-ink'
                            : 'bg-warn-soft text-warn',
                        ].join(' ')}
                      >
                        {s.tier === 'core' ? '核心必做' : '重要推荐'}
                      </span>
                    </div>
                    <p className="text-secondary mt-1">{s.text}</p>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </section>

      <p className="text-muted text-[12px] leading-relaxed">
        依据复旦 2027 官方招生章程与专业目录整理；2028 级正式目录 2027 年 9 月公布。研招办咨询电话：021-65642673 / 65643991。
      </p>
    </div>
  );
}
