import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Lightbulb,
  ListTree,
  Target,
  Terminal,
  TriangleAlert,
} from 'lucide-react';
import {
  PYTHON_TUTORIAL_CHAPTERS,
  type TutorialChapter,
  type TutorialExercise,
  type TutorialStage,
} from '../../data/pythonTutorial';

/** 本地记录已练完章节，仅存浏览器，不落云端。 */
const DONE_STORAGE_KEY = 'xiajiao:py-tutorial-done';

const STAGE_ORDER: TutorialStage[] = ['零基础入门', '工程化底座', '后端与并发', 'AI 与 Agent 实战'];

const CHAPTER_GROUPS = STAGE_ORDER.map((stage) => ({
  stage,
  chapters: PYTHON_TUTORIAL_CHAPTERS.filter((chapter) => chapter.stage === stage),
})).filter((group) => group.chapters.length > 0);

/** 把文本里的 `行内代码` 片段渲染成 <code>，其余原样输出。 */
function renderInlineCode(text: string) {
  return text.split(/(`[^`]+`)/g).map((part, index) => {
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={index}
          className="bg-surface-2/90 text-ink rounded-[6px] px-1.5 py-0.5 font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function readDoneIds(): string[] {
  try {
    const raw = window.localStorage.getItem(DONE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

function writeDoneIds(ids: string[]) {
  try {
    window.localStorage.setItem(DONE_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // 隐私模式或存储被禁用时忽略
  }
}

/** 一键复制按钮：复制成功后 1.5s 内显示「已复制」。 */
function CopyButton({ text, label = '复制代码' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // 剪贴板权限受限时静默失败
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={label}
      className="pill text-secondary hover:text-ink h-8 shrink-0 gap-1.5 px-3 text-[12px] font-medium"
    >
      {copied ? (
        <>
          <Check size={13} strokeWidth={2.4} className="text-success" />
          已复制
        </>
      ) : (
        <>
          <Copy size={13} strokeWidth={1.8} />
          {label}
        </>
      )}
    </button>
  );
}

/** 深色等宽代码块。 */
function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="overflow-x-auto rounded-[14px] bg-[#0b1120] px-3.5 py-3 font-mono text-[12.5px] leading-relaxed text-[#e2e8f0] sm:px-4 sm:py-3.5">
      <code>{code.replace(/\s+$/, '')}</code>
    </pre>
  );
}

function ExerciseCard({ exercise, index }: { exercise: TutorialExercise; index: number }) {
  const [hintOpen, setHintOpen] = useState(false);
  const [solutionOpen, setSolutionOpen] = useState(false);

  return (
    <div className="glass-tile flex flex-col gap-2.5 px-3.5 py-3">
      <div className="flex items-start gap-2.5">
        <span className="bg-brand-soft text-brand-ink mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums">
          {index}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-ink text-[14px] font-semibold">{exercise.title}</p>
          <p className="text-secondary mt-1 text-[13px] leading-relaxed">{renderInlineCode(exercise.prompt)}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setHintOpen((open) => !open)}
          aria-expanded={hintOpen}
          className="pill text-secondary hover:text-ink h-9 gap-1.5 px-3 text-[12px] font-medium"
        >
          <Lightbulb size={13} strokeWidth={1.8} />
          {hintOpen ? '收起提示' : '查看提示'}
        </button>
        <button
          type="button"
          onClick={() => setSolutionOpen((open) => !open)}
          aria-expanded={solutionOpen}
          className="pill text-secondary hover:text-ink h-9 gap-1.5 px-3 text-[12px] font-medium"
        >
          <BookOpen size={13} strokeWidth={1.8} />
          {solutionOpen ? '收起参考答案' : '查看参考答案与解析'}
        </button>
      </div>

      {hintOpen ? (
        <p className="bg-brand-soft/60 hairline text-ink flex items-start gap-2 rounded-[12px] px-3 py-2 text-[12.5px] leading-relaxed">
          <Lightbulb size={13} strokeWidth={1.9} className="text-brand-ink mt-0.5 shrink-0" />
          <span className="min-w-0">{renderInlineCode(exercise.hint)}</span>
        </p>
      ) : null}

      {solutionOpen ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-muted text-[12px] font-semibold">参考答案</p>
            <CopyButton text={exercise.solution} />
          </div>
          <CodeBlock code={exercise.solution} />
          <p className="text-secondary flex items-start gap-2 text-[12.5px] leading-relaxed">
            <span className="bg-brand mt-[0.45rem] size-1.5 shrink-0 rounded-full" />
            <span className="min-w-0">{renderInlineCode(exercise.explanation)}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}

function ChapterBody({ chapter, isDone }: { chapter: TutorialChapter; isDone: boolean }) {
  return (
    <>
      <header className="glass flex flex-col gap-3 px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span className="bg-brand-soft text-brand-ink rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
            {chapter.stage}
          </span>
          <span className="text-secondary text-[12px] font-semibold">第 {chapter.number} 章</span>
          <span className="text-muted inline-flex items-center gap-1 text-[12px]">
            <Clock size={12} strokeWidth={1.8} />
            预计 {chapter.estimatedMinutes} 分钟
          </span>
          {isDone ? (
            <span className="bg-success-soft text-success-ink inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold">
              <Check size={11} strokeWidth={2.6} />
              已练完
            </span>
          ) : null}
        </div>

        <div>
          <h2 className="text-ink text-[20px] leading-snug font-semibold sm:text-[22px]">{chapter.title}</h2>
          <p className="text-secondary mt-1.5 text-[13px] leading-relaxed">{chapter.subtitle}</p>
        </div>

        <div className="glass-tile flex items-start gap-2.5 px-3.5 py-3">
          <Target size={15} strokeWidth={1.9} className="text-brand-ink mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-brand-ink text-[12px] font-semibold">本章学完能干嘛</p>
            <p className="text-ink mt-1 text-[13px] leading-relaxed">{renderInlineCode(chapter.goal)}</p>
          </div>
        </div>
      </header>

      <section className="glass flex flex-col gap-4 px-4 py-4 sm:px-5 sm:py-5">
        <h3 className="text-ink flex items-center gap-1.5 text-[15px] font-semibold">
          <BookOpen size={15} strokeWidth={1.8} className="text-brand-ink" />
          核心概念
        </h3>
        {chapter.sections.map((section) => (
          <div key={section.heading} className="flex flex-col gap-2">
            <p className="text-ink text-[14px] font-semibold">{section.heading}</p>
            <ul className="flex flex-col gap-1.5">
              {section.bullets.map((bullet, index) => (
                <li
                  key={index}
                  className="text-secondary flex items-start gap-2 text-[13px] leading-relaxed"
                >
                  <span className="bg-brand mt-[0.45rem] size-1.5 shrink-0 rounded-full" />
                  <span className="min-w-0">{renderInlineCode(bullet)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-ink flex items-center gap-1.5 px-1 text-[15px] font-semibold">
          <Terminal size={15} strokeWidth={1.8} className="text-brand-ink" />
          可运行示例
        </h3>
        {chapter.examples.map((example, index) => (
          <div key={index} className="glass flex flex-col gap-3 px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-ink text-[14px] font-semibold">
                  示例 {index + 1} · {example.title}
                </p>
                {example.description ? (
                  <p className="text-muted mt-1 text-[12px] leading-relaxed">
                    {renderInlineCode(example.description)}
                  </p>
                ) : null}
              </div>
              <CopyButton text={example.code} />
            </div>

            {example.runCmd ? (
              <p className="bg-surface-2/70 hairline text-secondary inline-flex w-fit max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[12px]">
                <Terminal size={12} strokeWidth={1.9} className="text-brand-ink shrink-0" />
                <span className="truncate">{example.runCmd}</span>
              </p>
            ) : null}

            <CodeBlock code={example.code} />

            <div className="glass-tile px-3.5 py-3">
              <p className="text-muted text-[12px] font-semibold">预期运行输出</p>
              <pre className="text-ink mt-1.5 overflow-x-auto font-mono text-[12.5px] leading-relaxed">
                {example.expectedOutput.replace(/\s+$/, '')}
              </pre>
            </div>
          </div>
        ))}
      </section>

      <section className="glass px-4 py-4 sm:px-5">
        <div className="bg-warn-soft/70 hairline flex flex-col gap-2 rounded-[14px] px-3.5 py-3">
          <p className="text-warn flex items-center gap-1.5 text-[13px] font-semibold">
            <TriangleAlert size={14} strokeWidth={2} />
            常见踩坑
          </p>
          <ul className="flex flex-col gap-1.5">
            {chapter.pitfalls.map((pitfall, index) => (
              <li key={index} className="text-ink/85 flex items-start gap-2 text-[13px] leading-relaxed">
                <span className="bg-warn mt-[0.45rem] size-1.5 shrink-0 rounded-full" />
                <span className="min-w-0">{renderInlineCode(pitfall)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-ink flex items-center gap-1.5 px-1 text-[15px] font-semibold">
          <Lightbulb size={15} strokeWidth={1.8} className="text-brand-ink" />
          随堂 2 道小练习
        </h3>
        {chapter.exercises.map((exercise, index) => (
          <ExerciseCard key={exercise.id} exercise={exercise} index={index + 1} />
        ))}
      </section>
    </>
  );
}

export function PythonTutorialPage() {
  const chapters = PYTHON_TUTORIAL_CHAPTERS;
  const [searchParams, setSearchParams] = useSearchParams();
  const chapterParam = searchParams.get('ch');

  const activeIndex = Math.max(
    0,
    chapters.findIndex((chapter) => chapter.id === chapterParam),
  );
  const active = chapters[activeIndex] ?? chapters[0];
  const prevChapter = activeIndex > 0 ? chapters[activeIndex - 1] : null;
  const nextChapter = activeIndex < chapters.length - 1 ? chapters[activeIndex + 1] : null;

  const [doneIds, setDoneIds] = useState<string[]>(() => readDoneIds());
  const doneSet = useMemo(() => new Set(doneIds), [doneIds]);
  const activeDone = doneSet.has(active.id);

  const goToChapter = useCallback(
    (id: string) => {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('ch', id);
      setSearchParams(nextParams, { replace: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [searchParams, setSearchParams],
  );

  const toggleDone = (id: string) => {
    setDoneIds((list) => {
      const nextList = list.includes(id) ? list.filter((value) => value !== id) : [...list, id];
      writeDoneIds(nextList);
      return nextList;
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-ink text-[22px] font-semibold">Python 零基础到 Agent 工程实战教程</h1>
          <p className="text-secondary mt-1 text-[13px]">
            共 {chapters.length} 章：零基础入门 → 工程化底座 → 后端与并发 → AI 与 Agent 实战，每章都配可运行代码与 2 道随堂练习。
          </p>
        </div>
        <span className="text-muted inline-flex items-center gap-1.5 text-[12px]">
          <Check size={12} strokeWidth={2.4} className="text-success" />
          已练完 {doneIds.length}/{chapters.length} 章
        </span>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
        {/* 桌面端章节目录 */}
        <aside className="hidden lg:sticky lg:top-5 lg:block lg:max-h-[calc(100dvh-3rem)] lg:w-[252px] lg:shrink-0 lg:overflow-y-auto">
          <nav className="glass flex flex-col gap-3 p-3" aria-label="教程章节目录">
            <p className="text-ink flex items-center gap-1.5 px-1.5 text-[13px] font-semibold">
              <ListTree size={14} strokeWidth={1.8} className="text-brand-ink" />
              章节目录
            </p>
            {CHAPTER_GROUPS.map((group) => (
              <div key={group.stage} className="flex flex-col gap-1">
                <p className="text-muted px-1.5 text-[11px] font-semibold tracking-wide">{group.stage}</p>
                {group.chapters.map((chapter) => {
                  const isActive = chapter.id === active.id;
                  const isDone = doneSet.has(chapter.id);
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => goToChapter(chapter.id)}
                      aria-current={isActive ? 'true' : undefined}
                      className={[
                        'flex w-full items-start gap-2 rounded-[14px] px-2 py-2 text-left text-[13px] leading-snug transition-colors',
                        isActive
                          ? 'bg-brand-soft text-brand-ink font-semibold'
                          : 'text-secondary hover:bg-surface-2/60 hover:text-ink',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums',
                          isActive
                            ? 'bg-brand text-white'
                            : isDone
                              ? 'bg-success-soft text-success-ink'
                              : 'bg-surface-2 text-muted',
                        ].join(' ')}
                      >
                        {chapter.number}
                      </span>
                      <span className="min-w-0 flex-1 line-clamp-2">{chapter.title}</span>
                      {isDone ? (
                        <Check size={13} strokeWidth={2.4} className="text-success mt-0.5 shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {/* 移动端紧凑章节选择 */}
          <div className="glass flex flex-col gap-2 px-4 py-3 lg:hidden">
            <label
              htmlFor="py-tutorial-chapter-select"
              className="text-muted text-[12px] font-semibold"
            >
              章节目录
            </label>
            <div className="relative">
              <select
                id="py-tutorial-chapter-select"
                value={active.id}
                onChange={(event) => goToChapter(event.target.value)}
                className="field appearance-none pr-10 text-[14px] font-medium"
              >
                {CHAPTER_GROUPS.map((group) => (
                  <optgroup key={group.stage} label={group.stage}>
                    {group.chapters.map((chapter) => (
                      <option key={chapter.id} value={chapter.id}>
                        第 {chapter.number} 章 · {chapter.title}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <ChevronDown
                size={15}
                strokeWidth={1.9}
                className="text-muted pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="bg-brand-soft text-brand-ink shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold">
                {active.stage}
              </span>
              {chapters.map((chapter) => {
                const isActive = chapter.id === active.id;
                const isDone = doneSet.has(chapter.id);
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    onClick={() => goToChapter(chapter.id)}
                    aria-label={`第 ${chapter.number} 章 ${chapter.title}`}
                    className={[
                      'grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold tabular-nums transition-colors',
                      isActive
                        ? 'bg-brand text-white'
                        : isDone
                          ? 'bg-success-soft text-success-ink'
                          : 'bg-surface-2 text-muted',
                    ].join(' ')}
                  >
                    {chapter.number}
                  </button>
                );
              })}
            </div>
          </div>

          <article className="flex flex-col gap-4" key={active.id}>
            <ChapterBody chapter={active} isDone={activeDone} />
          </article>

          {/* 底部操作栏 */}
          <footer className="glass flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <button
              type="button"
              onClick={() => toggleDone(active.id)}
              className={[
                'pill h-10 gap-1.5 px-4 text-[13px] font-medium',
                activeDone ? 'pill--solid' : '',
              ].join(' ')}
            >
              <Check size={14} strokeWidth={2.2} />
              {activeDone ? '已练完本章（点击取消）' : '标记本章已练完'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!prevChapter}
                onClick={() => prevChapter && goToChapter(prevChapter.id)}
                className="pill text-secondary hover:text-ink h-10 gap-1 px-3.5 text-[13px] font-medium disabled:opacity-40"
              >
                <ChevronLeft size={14} strokeWidth={1.9} />
                上一章
              </button>
              <button
                type="button"
                disabled={!nextChapter}
                onClick={() => nextChapter && goToChapter(nextChapter.id)}
                className="pill text-secondary hover:text-ink h-10 gap-1 px-3.5 text-[13px] font-medium disabled:opacity-40"
              >
                下一章
                <ChevronRight size={14} strokeWidth={1.9} />
              </button>
            </div>
          </footer>

          <p className="text-muted px-1 text-[12px]">
            完成状态只保存在本机浏览器（localStorage），换设备不会同步。
          </p>
        </div>
      </div>
    </div>
  );
}
