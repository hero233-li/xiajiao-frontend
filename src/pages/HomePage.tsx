import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Flag,
  ListChecks,
  Target,
} from 'lucide-react';
import { EXAM_PLAN, type PlanItem } from '../data/examPlan';
import { buildDailySlots, formatIsoDate } from '../data/taskPlan';
import { getCustomTasks, useStudyTracker } from '../lib/studyTracker';

/** 把 YYYY-MM-DD 解析成当地日期（避免 new Date('YYYY-MM-DD') 的 UTC 偏移）。 */
function parseDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** 避免考试名中的连字符被断行拆开（如 PETS-3）。 */
function noBreakTitle(title: string) {
  return title.replace(/-/g, '\u2011');
}

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];

/** 各场考试对应的站内备考入口 */
const PLAN_ROUTES: Record<string, string> = {
  'ai-l3': '/other/ai-trainer',
  'zikao-2027-04': '/zikao/plan',
  'pets-3': '/pets3/overview',
  ielts: '/english/schedule',
  'zikao-2027-10': '/zikao/schedule',
  'kaoyan-2027-12': '/kaoyan/subjects',
};

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function daysBetween(from: Date, to: Date) {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000);
}

/** 某月的网格：周一起始，固定 6 行 42 格，前后补足相邻月。 */
function buildMonthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // 0 = 周一
  const cells: { date: Date; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(year, month, 1 - offset + i);
    cells.push({ date, inMonth: date.getMonth() === month });
  }
  return cells;
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pickMainExam(today: Date): PlanItem {
  return EXAM_PLAN.find((item) => daysBetween(today, parseDate(item.date)) >= 0) ?? EXAM_PLAN[0];
}

function useTodayProgress(todayIso: string) {
  const { doc, syncState } = useStudyTracker();

  return useMemo(() => {
    const slots = buildDailySlots(todayIso).slots;
    const custom = getCustomTasks(doc.customTasks, 'daily', todayIso);
    const items = [
      ...slots.map((slot) => ({ key: `day:${todayIso}:${slot.slotId}`, title: slot.title })),
      ...custom.map((item) => ({ key: item.id, title: item.title })),
    ];
    const done = items.filter((item) => Boolean(doc.checked[item.key])).length;
    return {
      done,
      total: items.length,
      pct: items.length ? Math.round((done / items.length) * 100) : 0,
      next: items.find((item) => !doc.checked[item.key]) ?? null,
      loading: syncState === 'loading',
    };
  }, [doc.checked, doc.customTasks, syncState, todayIso]);
}

function CountdownHero({ today, todayIso, main }: { today: Date; todayIso: string; main: PlanItem }) {
  const remaining = daysBetween(today, parseDate(main.date));
  const route = PLAN_ROUTES[main.id];
  const progress = useTodayProgress(todayIso);
  const countdownLabel = remaining > 0 ? '距离开考' : remaining === 0 ? '今天开考' : '考试已结束';

  return (
    <section className="glass glass--sheen p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="page-title text-balance">{noBreakTitle(main.title)}</h1>
            <span className="bg-brand-soft text-brand-ink rounded-full px-2.5 py-0.5 text-[12px] font-medium tabular-nums">
              {main.date}
            </span>
          </div>
          {main.note ? <p className="text-secondary mt-1.5 text-[13px] leading-relaxed">{main.note}</p> : null}
        </div>

        <div className="flex shrink-0 flex-col items-end">
          <div className="flex items-baseline gap-1">
            <span className="text-brand-ink text-[44px] leading-none font-semibold tracking-[-0.04em] tabular-nums sm:text-[56px]">
              {remaining > 0 ? remaining : 0}
            </span>
            <span className="text-secondary text-[13px] font-medium">天</span>
          </div>
          <span className="text-muted mt-1 text-[12px]">{countdownLabel}</span>
        </div>
      </div>

      <div className="bg-glass-fill-quiet mt-4 rounded-[14px] p-3">
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <span className="text-secondary inline-flex items-center gap-1.5 font-medium">
            <ListChecks size={15} strokeWidth={1.8} className="text-brand-ink" />
            今日任务
          </span>
          <span className="text-brand-ink font-medium tabular-nums">
            {progress.loading ? '同步中' : `${progress.done}/${progress.total}`}
          </span>
        </div>
        <div
          className="bg-surface-2 mt-2 h-1.5 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="今日任务完成进度"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
          aria-valuetext={`${progress.done}/${progress.total}`}
        >
          <div
            className="bg-brand h-full rounded-full transition-[width] duration-[var(--duration)] ease-[var(--ease-out)]"
            style={{ width: `${progress.loading ? 0 : progress.pct}%` }}
          />
        </div>
        <p className="text-muted mt-2 line-clamp-2 text-[12px] leading-relaxed">
          {progress.loading
            ? '正在同步今日进度'
            : progress.next
              ? `下一件：${progress.next.title}`
              : '今日任务已全部完成'}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link to="/tasks/daily" className="pill pill--solid min-h-11 px-4 py-2 text-[13px] font-medium">
          进入每日任务
          <ArrowRight size={14} strokeWidth={2} />
        </Link>
        {route ? (
          <Link to={route} className="pill min-h-11 px-4 py-2 text-[13px] font-medium">
            查看本场备考
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function CalendarCard({
  today,
  cursor,
  onCursorChange,
  selectedId,
  onSelectExam,
}: {
  today: Date;
  cursor: Date;
  onCursorChange: (next: Date) => void;
  selectedId: string;
  onSelectExam: (item: PlanItem) => void;
}) {
  const cells = useMemo(() => buildMonthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor]);

  const examByDay = useMemo(() => {
    const map = new Map<string, PlanItem>();
    for (const item of EXAM_PLAN) map.set(item.date, item);
    return map;
  }, []);

  const monthExams = useMemo(
    () =>
      EXAM_PLAN.filter((item) => {
        const d = parseDate(item.date);
        return d.getFullYear() === cursor.getFullYear() && d.getMonth() === cursor.getMonth();
      }),
    [cursor],
  );

  const isCurrentMonth =
    cursor.getFullYear() === today.getFullYear() && cursor.getMonth() === today.getMonth();

  function shift(step: number) {
    onCursorChange(new Date(cursor.getFullYear(), cursor.getMonth() + step, 1));
  }

  return (
    <section className="glass p-5 sm:p-6 lg:col-start-1 lg:row-start-2">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-ink flex items-center gap-2 text-[15px] font-semibold whitespace-nowrap tabular-nums">
          <CalendarDays size={16} strokeWidth={1.8} className="text-brand-ink" />
          {cursor.getFullYear()} 年 {cursor.getMonth() + 1} 月
        </h2>
        <div className="flex shrink-0 items-center gap-1">
          {!isCurrentMonth ? (
            <button
              type="button"
              onClick={() => onCursorChange(new Date(today.getFullYear(), today.getMonth(), 1))}
              className="pill h-11 px-3 py-0 text-[12px] font-medium lg:h-9"
            >
              今天
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label="上个月"
            className="pill size-11 justify-center p-0 lg:size-9"
          >
            <ChevronLeft size={16} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => shift(1)}
            aria-label="下个月"
            className="pill size-11 justify-center p-0 lg:size-9"
          >
            <ChevronRight size={16} strokeWidth={1.8} />
          </button>
        </div>
      </header>

      <div className="text-muted mt-4 grid grid-cols-7 gap-1 text-center text-[12px] font-medium">
        {WEEK_LABELS.map((label) => (
          <span key={label} className="py-1">
            {label}
          </span>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map(({ date, inMonth }) => {
          const key = dateKey(date);
          const isToday = sameDay(date, today);
          const exam = examByDay.get(key);
          const isSelectedExam = Boolean(exam && exam.id === selectedId);

          const baseClass =
            'relative flex h-11 flex-col items-center justify-center rounded-[12px] text-[13px] tabular-nums transition-colors duration-[var(--duration)] ease-[var(--ease-out)] lg:h-10';

          if (exam) {
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectExam(exam)}
                aria-pressed={isSelectedExam}
                aria-current={isToday ? 'date' : undefined}
                title={`${exam.date} ${exam.title}`}
                className={[
                  baseClass,
                  'cursor-pointer font-semibold',
                  isSelectedExam
                    ? 'bg-brand text-white shadow-[0_4px_12px_color-mix(in_srgb,var(--iris-9)_28%,transparent)]'
                    : 'bg-brand-soft text-brand-ink hover:bg-brand hover:text-white',
                  isToday ? 'ring-brand/40 ring-2 ring-offset-1' : '',
                ].join(' ')}
              >
                <span>{date.getDate()}</span>
                <span
                  className={`mt-0.5 size-1 rounded-full ${isSelectedExam ? 'bg-white/90' : 'bg-brand'}`}
                  aria-hidden
                />
              </button>
            );
          }

          return (
            <div
              key={key}
              aria-current={isToday ? 'date' : undefined}
              className={[
                baseClass,
                isToday
                  ? 'bg-surface-2 text-ink ring-ink/20 font-semibold ring-1'
                  : inMonth
                    ? 'text-ink'
                    : 'text-muted/45',
              ].join(' ')}
            >
              <span>{date.getDate()}</span>
              {isToday ? (
                <span className="bg-ink mt-0.5 size-1 rounded-full opacity-60" aria-hidden />
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="hairline-t mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 text-[12px]">
        <div className="text-muted flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="bg-surface-2 ring-ink/25 inline-block size-2.5 rounded-full ring-1" />
            今天
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="bg-brand inline-block size-2.5 rounded-full" />
            考试日
          </span>
        </div>

        {monthExams.length ? (
          <div className="flex flex-wrap items-center gap-2">
            {monthExams.map((item) => {
              const d = parseDate(item.date);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectExam(item)}
                  aria-pressed={item.id === selectedId}
                  className="bg-brand-soft/80 text-brand-ink hover:bg-brand-soft inline-flex min-h-11 items-center rounded-full px-3 py-1 text-[12px] font-medium transition-colors lg:min-h-8"
                >
                  {d.getMonth() + 1} 月 {d.getDate()} 日 {item.title}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-muted">本月无考试安排</span>
        )}
      </div>
    </section>
  );
}

function ExamPlanCard({
  today,
  mainId,
  selectedId,
  onSelectExam,
}: {
  today: Date;
  mainId: string;
  selectedId: string;
  onSelectExam: (item: PlanItem) => void;
}) {
  return (
    <section className="glass flex min-w-0 flex-col p-4 sm:p-5 lg:sticky lg:top-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start lg:p-6">
      <header className="flex items-center justify-between gap-2 px-1 lg:px-0">
        <h2 className="text-ink flex items-center gap-2 text-[15px] font-semibold">
          <Target size={16} strokeWidth={1.8} className="text-brand-ink" />
          考试计划
        </h2>
        <span className="text-muted text-[12px] tabular-nums">共 {EXAM_PLAN.length} 场</span>
      </header>

      <ol
        aria-label="考试计划"
        className="hide-scrollbar mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:px-0 lg:pb-0"
      >
        {EXAM_PLAN.map((item, index) => {
          const date = parseDate(item.date);
          const days = daysBetween(today, date);
          const isMain = item.id === mainId;
          const isSelected = item.id === selectedId;
          const passed = days < 0;
          /** 已出成绩的场次用绿色通过徽标强调，不再整体置灰 */
          const dimmed = passed && !item.result;
          const route = PLAN_ROUTES[item.id];

          return (
            <li
              key={item.id}
              className={[
                'hairline shrink-0 basis-[82%] snap-start rounded-[16px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)] sm:basis-[62%] lg:basis-auto',
                isSelected ? 'bg-brand-soft/70' : 'bg-glass-fill-quiet hover:bg-surface-2/70',
                dimmed ? 'opacity-55' : '',
              ].join(' ')}
            >
              <div className="flex items-start gap-2 p-2">
                <button
                  type="button"
                  onClick={() => onSelectExam(item)}
                  aria-pressed={isSelected}
                  className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                >
                  <span
                    className={[
                      'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold tabular-nums',
                      isMain || isSelected ? 'bg-brand text-white' : 'bg-brand-soft text-brand-ink',
                    ].join(' ')}
                  >
                    {index + 1}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-ink text-[15px] leading-snug font-medium">
                        {noBreakTitle(item.title)}
                      </span>
                      {!item.confirmed ? (
                        <span className="bg-surface-2 text-muted rounded-full px-2 py-0.5 text-[12px]">
                          待公布
                        </span>
                      ) : null}
                      {item.result ? (
                        <span className="bg-success-soft text-success-ink rounded-full px-2 py-0.5 text-[12px] font-medium">
                          {item.result.label}
                        </span>
                      ) : null}
                    </span>

                    <span className="text-muted mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] tabular-nums">
                      <span>{item.date}</span>
                      <span className={isMain ? 'text-brand-ink font-medium' : ''}>
                        {item.result
                          ? item.result.score
                          : passed
                            ? '已考'
                            : days === 0
                              ? '今天'
                              : `${days} 天后`}
                      </span>
                    </span>

                    {isSelected && item.note ? (
                      <span className="text-secondary mt-1.5 block text-[12px] leading-relaxed">{item.note}</span>
                    ) : null}
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-1 self-start">
                  {isMain ? <Flag size={14} strokeWidth={1.8} className="text-brand-ink" /> : null}
                  {route ? (
                    <Link
                      to={route}
                      aria-label={`进入${item.title}`}
                      title={`前往${item.title}`}
                      className="text-muted hover:bg-glass-fill-strong hover:text-brand-ink grid size-11 place-items-center rounded-full transition-colors lg:size-8"
                    >
                      <ArrowUpRight size={15} strokeWidth={1.8} />
                    </Link>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function HomePage() {
  const today = useMemo(() => startOfDay(new Date()), []);
  const todayIso = useMemo(() => formatIsoDate(today), [today]);
  const main = useMemo(() => pickMainExam(today), [today]);
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedId, setSelectedId] = useState<string>(main.id);

  function selectExam(item: PlanItem) {
    setSelectedId(item.id);
    const d = parseDate(item.date);
    setCursor(new Date(d.getFullYear(), d.getMonth(), 1));
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:gap-x-5 lg:gap-y-5">
      <CountdownHero today={today} todayIso={todayIso} main={main} />
      <ExamPlanCard today={today} mainId={main.id} selectedId={selectedId} onSelectExam={selectExam} />
      <CalendarCard
        today={today}
        cursor={cursor}
        onCursorChange={setCursor}
        selectedId={selectedId}
        onSelectExam={selectExam}
      />
    </div>
  );
}
