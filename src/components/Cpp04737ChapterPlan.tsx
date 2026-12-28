import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock3,
  Lightbulb,
  PenLine,
  Target,
  TriangleAlert,
} from 'lucide-react';
import {
  CPP04737_CHAPTER_PLANS,
  CPP04737_OUTLINE_LEVELS,
  CPP04737_TOTAL_HOURS,
  type Cpp04737ChapterPlan as ChapterPlanData,
  type OutlineLevel,
} from '../data/cpp04737StudyPlan';
import {
  QUESTION_TYPE_LABELS,
  type ExerciseCourseBank,
  type QuestionType,
} from '../data/exercises/types';
import { getCpp04737KnowledgePoints } from '../data/cpp04737KnowledgePoints';

interface ChapterStat {
  total: number;
  items: { type: QuestionType; count: number }[];
}

const BADGE = 'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium';

const LEVEL_CLASS: Record<OutlineLevel, string> = {
  识记: 'bg-[var(--glass-fill-quiet)] text-secondary',
  领会: 'bg-brand-soft text-brand-ink',
  简单应用: 'bg-success-soft text-success-ink',
  综合应用: 'bg-danger-soft text-danger-ink',
};

const PRIORITY_CLASS: Record<ChapterPlanData['priority'], string> = {
  核心: 'bg-danger-soft text-danger-ink',
  重点: 'bg-brand-soft text-brand-ink',
  常规: 'bg-[var(--glass-fill-quiet)] text-secondary',
};

const FREQUENCY_CLASS: Record<ChapterPlanData['frequency'], string> = {
  高频: 'bg-danger-soft text-danger-ink',
  中频: 'bg-brand-soft text-brand-ink',
  低频: 'bg-[var(--glass-fill-quiet)] text-secondary',
};

function Block({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="text-ink flex items-center gap-1.5 text-[13px] font-semibold">
        {icon}
        {title}
      </p>
      <div className="text-secondary mt-1.5 text-[13px] leading-relaxed">{children}</div>
    </div>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => (
        <li key={item} className="flex gap-1.5">
          <span className="text-muted mt-[7px] h-1 w-1 shrink-0 rounded-full bg-current" />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function Cpp04737ChapterPlan() {
  const [bank, setBank] = useState<ExerciseCourseBank | null>(null);
  const [bankError, setBankError] = useState(false);
  const [openIds, setOpenIds] = useState<string[]>(() => [
    CPP04737_CHAPTER_PLANS[0]?.chapterId ?? 'ch1',
  ]);

  useEffect(() => {
    let cancelled = false;
    import('../data/exercises/cpp04737.json')
      .then((mod) => {
        if (!cancelled) setBank(mod.default as ExerciseCourseBank);
      })
      .catch(() => {
        if (!cancelled) setBankError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    const map = new Map<string, ChapterStat>();
    if (!bank) return map;
    for (const chapter of bank.chapters) {
      const counter = new Map<QuestionType, number>();
      for (const question of chapter.questions) {
        counter.set(question.type, (counter.get(question.type) ?? 0) + 1);
      }
      map.set(chapter.id, {
        total: chapter.questions.length,
        items: [...counter.entries()].map(([type, count]) => ({ type, count })),
      });
    }
    return map;
  }, [bank]);

  const totalQuestions = useMemo(
    () => (bank ? bank.chapters.reduce((sum, chapter) => sum + chapter.questions.length, 0) : 0),
    [bank],
  );

  const toggle = (chapterId: string) =>
    setOpenIds((prev) =>
      prev.includes(chapterId) ? prev.filter((id) => id !== chapterId) : [...prev, chapterId],
    );

  return (
    <div className="flex flex-col gap-3">
      <section className="glass px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <BookOpen size={16} strokeWidth={1.9} className="text-brand-ink" />
          <h2 className="text-ink text-[16px] font-semibold">
            04737 C++程序设计 · 考纲逐章学习方案（第 1–9 章）
          </h2>
        </div>
        <p className="text-secondary mt-2 text-[13px] leading-relaxed">
          依据《C++程序设计自学考试大纲》整理：每章给出预习要点、学习目的与要求、考纲四层次（识记 / 领会 /
          简单应用 / 综合应用）、本章重点与难点、备考建议；原题数量与题型分布直接读取教材题库
          cpp04737.json，点击「一键刷本章原题」可直接跳到该章开始刷题。
        </p>
        <div className="text-muted mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px]">
          <span className="inline-flex items-center gap-1.5">
            <Clock3 size={13} strokeWidth={1.8} />共 {CPP04737_CHAPTER_PLANS.length} 章 · 建议{' '}
            {CPP04737_TOTAL_HOURS} 小时
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Target size={13} strokeWidth={1.8} />
            {bank
              ? `教材原题 ${totalQuestions} 题`
              : bankError
                ? '题库读取失败'
                : '原题统计读取中…'}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {CPP04737_OUTLINE_LEVELS.map((level) => (
            <span key={level} className={[BADGE, LEVEL_CLASS[level]].join(' ')}>
              {level}
            </span>
          ))}
          <Link
            to="/zikao/exercises?course=cpp04737"
            className="bg-brand ml-auto inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
          >
            <PenLine size={14} strokeWidth={2} />
            进入 04737 全部原题
          </Link>
        </div>
      </section>

      {CPP04737_CHAPTER_PLANS.map((plan) => {
        const stat = stats.get(plan.chapterId);
        const open = openIds.includes(plan.chapterId);
        const knowledge = getCpp04737KnowledgePoints(plan.chapterId);
        return (
          <section key={plan.chapterId} id={plan.chapterId} className="glass overflow-hidden">
            <button
              type="button"
              onClick={() => toggle(plan.chapterId)}
              aria-expanded={open}
              className="flex w-full items-start gap-2.5 px-4 py-3.5 text-left sm:px-5"
            >
              <span className="text-muted mt-0.5 shrink-0">
                {open ? (
                  <ChevronDown size={16} strokeWidth={2} />
                ) : (
                  <ChevronRight size={16} strokeWidth={2} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-muted text-[12px] tabular-nums">第 {plan.no} 章</span>
                  <span className="text-ink text-[15px] font-semibold">{plan.shortTitle}</span>
                  <span className={[BADGE, PRIORITY_CLASS[plan.priority]].join(' ')}>
                    {plan.priority}
                  </span>
                  <span className={[BADGE, FREQUENCY_CLASS[plan.frequency]].join(' ')}>
                    {plan.frequency}
                  </span>
                </span>
                <span className="text-muted mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                  <span>{plan.title}</span>
                  <span>{plan.textbookPages}</span>
                  <span>{plan.outlinePages}</span>
                  <span>建议 {plan.suggestedHours} 小时</span>
                  <span className="text-secondary font-medium">
                    本章原题 {stat ? `${stat.total} 题` : bankError ? '读取失败' : '…'}
                  </span>
                </span>
                {stat && (
                  <span className="text-muted mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {stat.items.map((item) => (
                      <span
                        key={item.type}
                        className="bg-[var(--glass-fill-quiet)] inline-flex items-center gap-1 rounded-full px-2 py-0.5"
                      >
                        {QUESTION_TYPE_LABELS[item.type]}
                        <span className="tabular-nums">{item.count}</span>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </button>

            {open && (
              <div className="border-line/70 flex flex-col gap-4 border-t px-4 py-4 sm:px-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Block
                    icon={<Lightbulb size={14} strokeWidth={1.9} className="text-brand-ink" />}
                    title="预习要点"
                  >
                    <Bullets items={plan.previewPoints} />
                  </Block>
                  <Block
                    icon={<Target size={14} strokeWidth={1.9} className="text-brand-ink" />}
                    title="学习目的与要求"
                  >
                    <Bullets items={plan.objectives} />
                  </Block>
                </div>

                <Block
                  icon={<BookOpen size={14} strokeWidth={1.9} className="text-brand-ink" />}
                  title="考纲考核要求（四层次）"
                >
                  <ul className="flex flex-col gap-1.5">
                    {plan.outline.map((item) => (
                      <li key={item.code} className="flex items-start gap-2">
                        <span className="text-muted w-7 shrink-0 text-[12px] tabular-nums">
                          {item.code}
                        </span>
                        <span className="min-w-0 flex-1">{item.text}</span>
                        <span
                          className={[BADGE, LEVEL_CLASS[item.level], 'shrink-0'].join(' ')}
                        >
                          {item.level}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Block>

                {knowledge.length > 0 && (
                  <Block
                    icon={<Lightbulb size={14} strokeWidth={1.9} className="text-brand-ink" />}
                    title={`核心知识点总结（${knowledge.length} 个考点）`}
                  >
                    <div className="flex flex-col gap-2.5">
                      {knowledge.map((kp) => (
                        <div
                          key={kp.topic}
                          className="border-line/60 bg-[var(--glass-fill-quiet)] space-y-2 rounded-xl border p-3"
                        >
                          <p className="text-ink text-[13px] font-semibold">{kp.topic}</p>
                          <p className="text-secondary text-[12.5px] leading-relaxed">
                            {kp.summary}
                          </p>
                          {kp.codeOrFormula && (
                            <pre className="bg-[var(--glass-fill-strong)] text-ink overflow-x-auto rounded-lg p-2.5 font-mono text-[12px] leading-relaxed">
                              <code>{kp.codeOrFormula}</code>
                            </pre>
                          )}
                          {kp.examTrap && (
                            <div className="bg-warn-soft text-warn rounded-lg px-2.5 py-1.5 text-[12px] leading-relaxed">
                              <span className="font-semibold">易错点：</span>
                              {kp.examTrap}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </Block>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <Block
                    icon={<Target size={14} strokeWidth={1.9} className="text-[var(--green-11)]" />}
                    title="本章重点"
                  >
                    <Bullets items={plan.keyPoints} />
                  </Block>
                  <Block
                    icon={<TriangleAlert size={14} strokeWidth={1.9} className="text-danger-ink" />}
                    title="本章难点"
                  >
                    <Bullets items={plan.hardPoints} />
                  </Block>
                </div>

                <Block
                  icon={<PenLine size={14} strokeWidth={1.9} className="text-brand-ink" />}
                  title="备考建议"
                >
                  <Bullets items={plan.studyAdvice} />
                </Block>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/zikao/exercises?course=cpp04737&chapter=${plan.chapterId}`}
                    className="bg-brand inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
                  >
                    <PenLine size={14} strokeWidth={2} />
                    一键刷本章原题{stat ? `（${stat.total} 题）` : ''}
                  </Link>
                  <span className="text-muted text-[12px]">
                    {plan.chapterId} · {plan.textbookPages}
                  </span>
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
