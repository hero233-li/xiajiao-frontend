import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Eye,
  EyeOff,
  NotebookPen,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  QUESTION_TYPE_LABELS,
  type ExerciseChapter,
  type ExerciseCourseBank,
  type ExerciseCourseMeta,
  type ExerciseQuestion,
  type QuestionType,
} from '../data/exercises/types';
import {
  useExerciseTracker,
  type ExerciseAttempt,
  type ExerciseSyncState,
} from '../lib/exerciseTracker';
import { CodeBlock, ExerciseRichText, renderInlineCode } from './ExerciseRichText';

type FilterMode = 'all' | 'todo' | 'wrong' | 'notes';

interface ExerciseWorkspaceProps {
  title: string;
  subtitle: string;
  courses: ExerciseCourseMeta[];
}

function SyncBadge({
  state,
  onRetry,
}: {
  state: ExerciseSyncState;
  onRetry: () => void;
}) {
  if (state === 'offline') {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="bg-danger-soft text-danger-ink inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium transition-opacity hover:opacity-90"
        title="云端连接失败，已锁定只读防止覆盖数据；点击重试"
      >
        <CloudOff size={13} strokeWidth={2} />
        离线只读 · 重试
      </button>
    );
  }
  const label =
    state === 'loading' ? '读取云端…' : state === 'saving' ? '同步中…' : '云端已同步';
  return (
    <span className="text-muted inline-flex items-center gap-1.5 text-[12px]">
      <Cloud size={13} strokeWidth={1.8} />
      {label}
    </span>
  );
}

function QuestionCard({
  question,
  attempt,
  disabled,
  highlighted,
  paperMode = false,
  onGrade,
  onReset,
  onDraft,
  onNote,
}: {
  question: ExerciseQuestion;
  attempt: ExerciseAttempt | undefined;
  disabled: boolean;
  highlighted: boolean;
  paperMode?: boolean;
  onGrade: (qid: string, grade: 'correct' | 'wrong', userAnswer?: string) => void;
  onReset: (qid: string) => void;
  onDraft: (qid: string, val: string) => void;
  onNote: (qid: string, note: string) => void;
}) {
  const [showAnswer, setShowAnswer] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);

  const isMathQuestion =
    question.type === 'calc' || question.type === 'proof' || question.type === 'solve';
  const isPaperOnly = paperMode || isMathQuestion;
  const isChoice = question.type === 'choice' && Boolean(question.options?.length);
  const status = attempt?.status;
  const hasNote = Boolean(attempt?.note && attempt.note.length > 0);
  const noteVisible = noteOpen || status === 'wrong' || attempt?.inWrongBook || hasNote;

  const pickOption = (key: string) => {
    if (disabled) return;
    const correct = key.trim().toUpperCase() === question.answer.trim().toUpperCase();
    onGrade(question.id, correct ? 'correct' : 'wrong', key);
  };

  const answerSourceLabel =
    question.answerSource === 'appendix' ? '教材原答案' : '参考解答（教材未附）';

  const statusTag =
    status === 'correct' ? (
      <span className="bg-success-soft text-success-ink inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium">
        <Check size={11} strokeWidth={2.4} />
        已掌握
      </span>
    ) : status === 'wrong' || attempt?.inWrongBook ? (
      <span className="bg-danger-soft text-danger-ink inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium">
        <X size={11} strokeWidth={2.4} />
        错题本{attempt && attempt.wrongCount > 1 ? ` ×${attempt.wrongCount}` : ''}
      </span>
    ) : null;

  return (
    <article
      id={`q-${question.id}`}
      className={[
        'glass px-4 py-4 transition-colors sm:px-5',
        highlighted ? 'ring-2 ring-[var(--iris-8)]' : '',
      ].join(' ')}
    >
      {/* 顶栏：题型 + 题号 + 状态 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="bg-surface-2 text-secondary rounded-full px-2.5 py-0.5 text-[11px] font-medium">
            {question.sectionTitle}
          </span>
          <span className="text-muted text-[12px] font-medium tabular-nums">第 {question.no} 题</span>
          {statusTag}
        </div>

        <div className="flex items-center gap-2">
          {!noteVisible && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setNoteOpen(true)}
              className="text-muted hover:text-ink inline-flex items-center gap-1 text-[12px] transition-colors disabled:opacity-40"
            >
              <NotebookPen size={12} strokeWidth={1.8} />
              记笔记
            </button>
          )}
          {status && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onReset(question.id);
                setShowAnswer(false);
              }}
              className="text-muted hover:text-ink inline-flex items-center gap-1 text-[12px] transition-colors disabled:opacity-40"
              title="清除本次作答，重新练习（保留错题次数与笔记）"
            >
              <RotateCcw size={12} strokeWidth={1.8} />
              重做
            </button>
          )}
        </div>
      </div>

      {/* 题干 */}
      <div className="mt-3 flex flex-col gap-2.5">
        <ExerciseRichText text={question.stem} />
        {question.code && <CodeBlock code={question.code} />}
      </div>

      {/* 交互作答区 */}
      {isChoice ? (
        <div className="mt-3.5 flex flex-col gap-2">
          <div className="grid gap-2">
            {question.options!.map((opt) => {
              const picked = attempt?.userAnswer === opt.key && status !== undefined;
              const isAnswer = opt.key === question.answer.trim().toUpperCase();
              const revealed = status !== undefined;

              let tileTone = 'glass-tile text-ink';
              let badgeTone = 'bg-surface-2 text-secondary';

              if (revealed && isAnswer) {
                tileTone =
                  'rounded-[14px] border border-[var(--green-7)] bg-success-soft text-success-ink';
                badgeTone = 'bg-[var(--green-9)] text-white';
              } else if (revealed && picked && !isAnswer) {
                tileTone =
                  'rounded-[14px] border border-[var(--red-7)] bg-danger-soft text-danger-ink';
                badgeTone = 'bg-[var(--red-9)] text-white';
              }

              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => pickOption(opt.key)}
                  className={`${tileTone} flex w-full items-start gap-3 px-3.5 py-2.5 text-left text-[13.5px] leading-relaxed transition-colors disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <span
                    className={`${badgeTone} mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold`}
                  >
                    {opt.key}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                    {opt.text.includes('```') ? (
                      <ExerciseRichText text={opt.text} className="text-current text-[13.5px] leading-relaxed" />
                    ) : (
                      renderInlineCode(opt.text)
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {status !== undefined && (
            <div className="glass-tile mt-1 px-3.5 py-2.5 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={
                    status === 'correct' ? 'text-success-ink font-medium' : 'text-danger-ink font-medium'
                  }
                >
                  {status === 'correct'
                    ? `答对了 · 参考答案 ${question.answer}`
                    : `答错了 · 你选 ${attempt?.userAnswer ?? '-'}，参考答案 ${question.answer}`}
                </span>
                <span className="text-muted text-[11px]">{answerSourceLabel}</span>
              </div>
              {question.explanation && (
                <div className="mt-1.5">
                  <ExerciseRichText
                    text={question.explanation}
                    className="text-secondary text-[12.5px] leading-relaxed"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3.5 flex flex-col gap-3">
          {isPaperOnly ? (
            <p className="text-muted text-[12px]">
              草稿纸手算完成后核对参考答案；算错点「做错 · 入错题本」只记一句错因即可。
            </p>
          ) : question.type === 'fill' ? (
            <input
              type="text"
              disabled={disabled}
              value={attempt?.userAnswer ?? ''}
              onChange={(e) => onDraft(question.id, e.target.value)}
              placeholder="输入你的填空答案（可先作答再对照参考答案）"
              className="field !py-2.5 !text-[13.5px]"
            />
          ) : (
            <textarea
              rows={question.type === 'coding' ? 6 : 3}
              disabled={disabled}
              value={attempt?.userAnswer ?? ''}
              onChange={(e) => onDraft(question.id, e.target.value)}
              placeholder={
                question.type === 'code-fill'
                  ? '写下各空要填写的语句（自动云端保存草稿）'
                  : question.type === 'analysis'
                    ? '写下你推导的程序输出结果…'
                    : '写下核心类定义、函数思路或完整 C++ 代码…'
              }
              className="field resize-y font-mono !text-[13px] leading-relaxed"
            />
          )}

          {/* 操作按钮栏：查看答案 + 自评 */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAnswer((prev) => !prev)}
              className="pill !px-3.5 !py-1.5 text-[12.5px] font-medium"
            >
              {showAnswer ? <EyeOff size={13} strokeWidth={1.9} /> : <Eye size={13} strokeWidth={1.9} />}
              {showAnswer ? '收起参考答案' : '查看参考答案'}
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={() => onGrade(question.id, 'correct')}
              className={[
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors disabled:opacity-50',
                status === 'correct'
                  ? 'border-[var(--green-8)] bg-success-soft text-success-ink'
                  : 'border-[var(--glass-hairline-strong)] bg-[var(--glass-fill-quiet)] text-secondary hover:text-ink',
              ].join(' ')}
            >
              <Check size={13} strokeWidth={2.2} />
              做对了
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onGrade(question.id, 'wrong');
                setShowAnswer(true);
              }}
              className={[
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors disabled:opacity-50',
                status === 'wrong'
                  ? 'border-[var(--red-8)] bg-danger-soft text-danger-ink'
                  : 'border-[var(--glass-hairline-strong)] bg-[var(--glass-fill-quiet)] text-secondary hover:text-ink',
              ].join(' ')}
            >
              <X size={13} strokeWidth={2.2} />
              做错 · 入错题本
            </button>
          </div>

          {/* 参考答案展开区 */}
          {showAnswer && (
            <div className="glass-tile flex flex-col gap-2 px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-ink text-[12.5px] font-semibold">参考答案</span>
                <span className="text-muted text-[11px]">{answerSourceLabel}</span>
              </div>
              {question.answer && (
                <ExerciseRichText
                  text={question.answer}
                  className="text-ink text-[13.5px] leading-[1.65]"
                />
              )}
              {question.answerCode && <CodeBlock code={question.answerCode} compact />}
              {question.explanation && (
                <div className="hairline-t pt-2">
                  <ExerciseRichText
                    text={question.explanation}
                    className="text-secondary text-[12.5px] leading-relaxed"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 一句话错因 / 笔记（做错、已有笔记、或点击「记笔记」后出现） */}
      {noteVisible && (
        <div className="hairline-t mt-3.5 pt-3">
          <label className="flex items-center gap-2">
            <NotebookPen size={13} strokeWidth={1.8} className="text-muted shrink-0" />
            <input
              type="text"
              disabled={disabled}
              value={attempt?.note ?? ''}
              onChange={(e) => onNote(question.id, e.target.value)}
              placeholder="一句错因 / 考点笔记（自动同步云端，汇总到「错题笔记汇总」）"
              className="field !py-1.5 !text-[12.5px]"
            />
          </label>
        </div>
      )}
    </article>
  );
}

function NotesSummaryView({
  bank,
  activeChapterId,
  attempts,
  disabled,
  onNote,
  onToggleWrong,
  onJumpToQuestion,
}: {
  bank: ExerciseCourseBank;
  activeChapterId: string;
  attempts: Record<string, ExerciseAttempt>;
  disabled: boolean;
  onNote: (qid: string, note: string) => void;
  onToggleWrong: (qid: string, inWrongBook: boolean) => void;
  onJumpToQuestion: (chapterId: string, qid: string) => void;
}) {
  const [scope, setScope] = useState<'book' | 'chapter'>('book');
  const [copied, setCopied] = useState(false);

  const grouped = useMemo(() => {
    const chapters =
      scope === 'chapter'
        ? bank.chapters.filter((ch) => ch.id === activeChapterId)
        : bank.chapters;

    return chapters
      .map((chapter) => {
        const items = chapter.questions
          .map((q) => ({ q, attempt: attempts[q.id] }))
          .filter(
            ({ attempt }) =>
              Boolean(
                attempt &&
                  (attempt.inWrongBook ||
                    attempt.status === 'wrong' ||
                    attempt.wrongCount > 0 ||
                    attempt.note?.trim()),
              ),
          );
        return { chapter, items };
      })
      .filter((g) => g.items.length > 0);
  }, [bank, activeChapterId, attempts, scope]);

  const totalItems = grouped.reduce((sum, g) => sum + g.items.length, 0);

  const copyMarkdown = async () => {
    const lines: string[] = [`# ${bank.code} ${bank.name} · 错题与章节笔记`, ''];
    for (const { chapter, items } of grouped) {
      lines.push(`## ${chapter.title}`);
      lines.push('');
      for (const { q, attempt } of items) {
        const stateText = attempt?.inWrongBook ? '待重做' : '已订正';
        const missText = attempt && attempt.wrongCount > 0 ? ` · 错 ${attempt.wrongCount} 次` : '';
        const stemOneLine = q.stem.replace(/\s+/g, ' ').trim();
        lines.push(`- **${q.sectionTitle} 第 ${q.no} 题**（${stateText}${missText}）：${stemOneLine}`);
        lines.push(`  - 参考答案：${q.answer.replace(/\n/g, ' / ')}`);
        if (attempt?.note?.trim()) {
          lines.push(`  - 错因/笔记：${attempt.note.trim()}`);
        }
      }
      lines.push('');
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // 忽略剪贴板权限受限
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="glass flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented">
            <button
              type="button"
              data-active={scope === 'book'}
              onClick={() => setScope('book')}
              className="segmented-item !px-3 !py-1 text-[12px]"
            >
              全书汇总
            </button>
            <button
              type="button"
              data-active={scope === 'chapter'}
              onClick={() => setScope('chapter')}
              className="segmented-item !px-3 !py-1 text-[12px]"
            >
              仅当前章
            </button>
          </div>
          <span className="text-secondary text-[12.5px] tabular-nums">共 {totalItems} 条错题 / 笔记</span>
        </div>

        {totalItems > 0 && (
          <button
            type="button"
            onClick={() => void copyMarkdown()}
            className="pill !px-3 !py-1 text-[12px] font-medium"
          >
            {copied ? <Check size={13} strokeWidth={2} /> : <Copy size={13} strokeWidth={1.8} />}
            {copied ? '已复制 Markdown' : '复制 Markdown 笔记'}
          </button>
        )}
      </div>

      {grouped.length === 0 ? (
        <div className="glass px-5 py-10 text-center">
          <p className="text-ink text-[14px] font-medium">还没有错题或笔记</p>
          <p className="text-secondary mt-1 text-[13px]">
            做题时标记「做错 · 入错题本」或写下一句错因笔记，这里会自动按章节聚合成复盘清单。
          </p>
        </div>
      ) : (
        grouped.map(({ chapter, items }) => (
          <div key={chapter.id} className="glass px-4 py-4 sm:px-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-ink text-[15px] font-semibold">{chapter.title}</h2>
              <span className="text-muted text-[12px] tabular-nums">{items.length} 条</span>
            </div>

            <div className="mt-3 flex flex-col gap-2.5">
              {items.map(({ q, attempt }) => (
                <div key={q.id} className="glass-tile flex flex-col gap-2 px-3.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-ink text-[12.5px] font-medium">
                        {q.sectionTitle} · 第 {q.no} 题
                      </span>
                      {attempt?.inWrongBook ? (
                        <span className="bg-danger-soft text-danger-ink rounded-full px-2 py-0.5 text-[11px] font-medium">
                          待重做{attempt.wrongCount > 1 ? ` ×${attempt.wrongCount}` : ''}
                        </span>
                      ) : (
                        <span className="bg-success-soft text-success-ink rounded-full px-2 py-0.5 text-[11px] font-medium">
                          已订正
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 text-[12px]">
                      {attempt?.inWrongBook && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => onToggleWrong(q.id, false)}
                          className="text-success-ink hover:underline disabled:opacity-40"
                        >
                          移出错题本
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onJumpToQuestion(chapter.id, q.id)}
                        className="text-brand-ink hover:underline"
                      >
                        去原题
                      </button>
                    </div>
                  </div>

                  <p className="text-secondary line-clamp-2 text-[13px] leading-relaxed">
                    {q.stem.replace(/```[\s\S]*?```/g, '[代码片段]')}
                  </p>

                  <div className="text-muted text-[12px]">
                    <span>参考答案：</span>
                    <span className="text-ink whitespace-pre-wrap font-mono">{q.answer}</span>
                  </div>

                  <input
                    type="text"
                    disabled={disabled}
                    value={attempt?.note ?? ''}
                    onChange={(e) => onNote(q.id, e.target.value)}
                    placeholder="补充一句错因 / 章节笔记…"
                    className="field !py-1.5 !text-[12.5px]"
                  />
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
}

export function ExerciseWorkspace({ title, subtitle, courses }: ExerciseWorkspaceProps) {
  /** 支持 /zikao/exercises?course=cpp04737&chapter=ch3 这类直达链接 */
  const [searchParams] = useSearchParams();
  const [selectedCourseId, setSelectedCourseId] = useState(() => {
    const wantCourse = searchParams.get('course');
    return wantCourse && courses.some((course) => course.courseId === wantCourse)
      ? wantCourse
      : (courses[0]?.courseId ?? '');
  });
  /** 同一个 chapter 参数只应用一次，避免覆盖用户手动点击的章节 */
  const appliedChapterParam = useRef<string | null>(null);
  const [bankCache, setBankCache] = useState<Record<string, ExerciseCourseBank>>({});
  const [loadingBank, setLoadingBank] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [typeFilter, setTypeFilter] = useState<QuestionType | 'all'>('all');
  const [highlightedQid, setHighlightedQid] = useState<string | null>(null);

  const { doc, syncState, blocked, recordGrade, resetAttempt, setDraft, setNote, toggleWrongBook, retrySync } =
    useExerciseTracker();

  const currentCourse = courses.find((c) => c.courseId === selectedCourseId) ?? courses[0];
  const currentBank = currentCourse ? bankCache[currentCourse.courseId] : undefined;

  // URL ?chapter=chN 直达章节（题库加载完成后再定位）
  useEffect(() => {
    const wantChapter = searchParams.get('chapter');
    if (!wantChapter || !currentBank) return;
    if (appliedChapterParam.current === wantChapter) return;
    appliedChapterParam.current = wantChapter;
    if (!currentBank.chapters.some((chapter) => chapter.id === wantChapter)) return;
    setActiveChapterId(wantChapter);
    setFilterMode('all');
    setTypeFilter('all');
  }, [currentBank, searchParams]);

  useEffect(() => {
    if (!currentCourse?.loader) {
      setLoadError(null);
      setLoadingBank(false);
      return;
    }
    if (bankCache[currentCourse.courseId]) {
      const bank = bankCache[currentCourse.courseId];
      if (!bank.chapters.some((ch) => ch.id === activeChapterId)) {
        setActiveChapterId(bank.chapters[0]?.id ?? '');
      }
      return;
    }

    let cancelled = false;
    setLoadingBank(true);
    setLoadError(null);
    currentCourse
      .loader()
      .then((bank) => {
        if (cancelled) return;
        setBankCache((prev) => ({ ...prev, [currentCourse.courseId]: bank }));
        setActiveChapterId(bank.chapters[0]?.id ?? '');
        setFilterMode('all');
        setTypeFilter('all');
      })
      .catch(() => {
        if (!cancelled) setLoadError('题库加载失败，请刷新重试。');
      })
      .finally(() => {
        if (!cancelled) setLoadingBank(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentCourse, bankCache, activeChapterId]);

  const attempts = doc.attempts;

  const bookStats = useMemo(() => {
    if (!currentBank) {
      return { total: 0, done: 0, wrong: 0, notes: 0, perChapter: new Map<string, { total: number; done: number; wrong: number }>() };
    }
    let total = 0;
    let done = 0;
    let wrong = 0;
    let notes = 0;
    const perChapter = new Map<string, { total: number; done: number; wrong: number }>();

    for (const ch of currentBank.chapters) {
      let chDone = 0;
      let chWrong = 0;
      for (const q of ch.questions) {
        total += 1;
        const att = attempts[q.id];
        if (att?.status) {
          done += 1;
          chDone += 1;
        }
        if (att?.inWrongBook || att?.status === 'wrong') {
          wrong += 1;
          chWrong += 1;
        }
        if (att && (att.inWrongBook || att.status === 'wrong' || att.wrongCount > 0 || att.note?.trim())) {
          notes += 1;
        }
      }
      perChapter.set(ch.id, { total: ch.questions.length, done: chDone, wrong: chWrong });
    }

    return { total, done, wrong, notes, perChapter };
  }, [currentBank, attempts]);

  const activeChapter: ExerciseChapter | undefined = currentBank?.chapters.find(
    (ch) => ch.id === activeChapterId,
  ) ?? currentBank?.chapters[0];

  const availableTypes = useMemo(() => {
    if (!activeChapter) return [] as QuestionType[];
    const seen = new Set<QuestionType>();
    const order: QuestionType[] = [];
    for (const q of activeChapter.questions) {
      if (!seen.has(q.type)) {
        seen.add(q.type);
        order.push(q.type);
      }
    }
    return order;
  }, [activeChapter]);

  const chapterCounts = useMemo(() => {
    if (!activeChapter) return { all: 0, todo: 0, wrong: 0 };
    let todo = 0;
    let wrong = 0;
    for (const q of activeChapter.questions) {
      const att = attempts[q.id];
      if (!att?.status) todo += 1;
      if (att?.inWrongBook || att?.status === 'wrong') wrong += 1;
    }
    return { all: activeChapter.questions.length, todo, wrong };
  }, [activeChapter, attempts]);

  const visibleQuestions = useMemo(() => {
    if (!activeChapter) return [];
    return activeChapter.questions.filter((q) => {
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      const att = attempts[q.id];
      if (filterMode === 'todo') return !att?.status;
      if (filterMode === 'wrong') return Boolean(att?.inWrongBook || att?.status === 'wrong');
      return true;
    });
  }, [activeChapter, attempts, filterMode, typeFilter]);

  const jumpToQuestion = (chapterId: string, qid: string) => {
    setActiveChapterId(chapterId);
    setFilterMode('all');
    setTypeFilter('all');
    setHighlightedQid(qid);
    window.setTimeout(() => {
      document.getElementById(`q-${qid}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    window.setTimeout(() => setHighlightedQid(null), 2000);
  };

  const progressPct = bookStats.total > 0 ? Math.round((bookStats.done / bookStats.total) * 100) : 0;
  const writeDisabled = blocked || syncState === 'loading';

  return (
    <div className="flex flex-col gap-4">
      {/* 顶部概览 + 课程切换 */}
      <section className="glass px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="page-title">{title}</h1>
            <p className="page-note">{subtitle}</p>
          </div>
          <SyncBadge state={syncState} onRetry={retrySync} />
        </div>

        {/* 课程 / 科目选择 */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {courses.map((course) => {
            const active = course.courseId === currentCourse?.courseId;
            return (
              <button
                key={course.courseId}
                type="button"
                onClick={() => {
                  setSelectedCourseId(course.courseId);
                  setFilterMode('all');
                  setTypeFilter('all');
                }}
                className={[
                  'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors',
                  active
                    ? 'border-[var(--iris-9)] bg-brand text-white shadow-[0_4px_12px_color-mix(in_srgb,var(--iris-9)_24%,transparent)]'
                    : 'border-[var(--glass-hairline-strong)] bg-[var(--glass-fill-quiet)] text-secondary hover:text-ink',
                ].join(' ')}
              >
                <span className="tabular-nums opacity-85">{course.code}</span>
                <span>{course.name}</span>
              </button>
            );
          })}
        </div>

        {currentCourse && (
          <p className="text-muted mt-2.5 text-[12px]">
            {currentCourse.subtitle}
            {currentBank ? ` · ${currentCourse.sourceNote}` : ''}
          </p>
        )}

        {/* 总进度条（仅已导入题库时显示） */}
        {currentBank && (
          <div className="mt-3.5 flex flex-wrap items-center gap-3">
            <div className="bg-line h-1.5 min-w-[140px] flex-1 overflow-hidden rounded-full">
              <span
                className="bg-brand block h-full rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="text-secondary flex shrink-0 items-center gap-3 text-[12.5px] tabular-nums">
              <span>
                已做 <strong className="text-ink font-semibold">{bookStats.done}</strong>/{bookStats.total}
              </span>
              <span className={bookStats.wrong > 0 ? 'text-danger-ink font-medium' : 'text-muted'}>
                错题 {bookStats.wrong}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* 未导入课程的清爽就绪态 */}
      {currentCourse && !currentCourse.loader && (
        <section className="glass px-5 py-10 text-center sm:px-8">
          <div className="bg-brand-soft text-brand-ink mx-auto grid size-11 place-items-center rounded-full">
            <BookOpen size={20} strokeWidth={1.8} />
          </div>
          <h2 className="text-ink mt-3 text-[16px] font-semibold">
            {currentCourse.code} {currentCourse.name}
          </h2>
          <p className="text-secondary mx-auto mt-1.5 max-w-md text-[13.5px] leading-relaxed">
            暂未导入教材习题，{currentCourse.importHint ?? '放入对应教材资料后即可按同样结构导入'}。
          </p>
          <p className="text-muted mt-3 text-[12px]">
            已接入同一套章节刷题、错题本、一句话笔记与云端同步架构，后续导入即开即用。
          </p>
        </section>
      )}

      {/* 加载中 / 异常 */}
      {loadingBank && (
        <div className="glass flex items-center justify-center gap-2 px-5 py-10 text-[13px] text-secondary">
          <RefreshCw size={14} className="animate-spin" />
          正在加载题库…
        </div>
      )}

      {loadError && (
        <div className="glass px-5 py-8 text-center text-[13px] text-danger-ink">{loadError}</div>
      )}

      {/* 已导入题库：章节切换 + 筛选 + 题目区 */}
      {currentBank && activeChapter && !loadingBank && (
        <>
          {/* 章节切换 */}
          <section className="glass px-3.5 py-3.5 sm:px-4">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
              {currentBank.chapters.map((ch) => {
                const stat = bookStats.perChapter.get(ch.id) ?? {
                  total: ch.questions.length,
                  done: 0,
                  wrong: 0,
                };
                const selected = ch.id === activeChapter.id && filterMode !== 'notes';
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setActiveChapterId(ch.id);
                      setTypeFilter('all');
                      if (filterMode === 'notes') setFilterMode('all');
                    }}
                    className={[
                      'flex flex-col gap-1 rounded-[14px] border px-3 py-2 text-left transition-colors',
                      selected
                        ? 'border-[var(--iris-8)] bg-brand-soft/85 text-brand-ink'
                        : 'border-[var(--glass-hairline)] bg-[var(--glass-fill-quiet)] text-secondary hover:bg-[var(--glass-fill-strong)] hover:text-ink',
                    ].join(' ')}
                  >
                    <span className="truncate text-[12.5px] font-medium">{ch.shortTitle}</span>
                    <div className="flex items-center justify-between gap-1 text-[11px] tabular-nums">
                      <span className={selected ? 'text-brand-ink/80' : 'text-muted'}>
                        {stat.done}/{stat.total}
                      </span>
                      {stat.wrong > 0 && (
                        <span className="bg-danger-soft text-danger-ink rounded-full px-1.5 py-0.2 font-medium">
                          错 {stat.wrong}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 筛选工具栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="segmented max-w-full overflow-x-auto">
              <button
                type="button"
                data-active={filterMode === 'all'}
                onClick={() => setFilterMode('all')}
                className="segmented-item"
              >
                全部 <span className="text-[11px] tabular-nums opacity-75">{chapterCounts.all}</span>
              </button>
              <button
                type="button"
                data-active={filterMode === 'todo'}
                onClick={() => setFilterMode('todo')}
                className="segmented-item"
              >
                未做 <span className="text-[11px] tabular-nums opacity-75">{chapterCounts.todo}</span>
              </button>
              <button
                type="button"
                data-active={filterMode === 'wrong'}
                onClick={() => setFilterMode('wrong')}
                className="segmented-item"
              >
                错题本{' '}
                <span className="text-[11px] tabular-nums opacity-75">{chapterCounts.wrong}</span>
              </button>
              <button
                type="button"
                data-active={filterMode === 'notes'}
                onClick={() => setFilterMode('notes')}
                className="segmented-item"
              >
                错题笔记汇总{' '}
                <span className="text-[11px] tabular-nums opacity-75">{bookStats.notes}</span>
              </button>
            </div>

            {filterMode !== 'notes' && availableTypes.length > 1 && (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTypeFilter('all')}
                  className={[
                    'rounded-full px-2.5 py-1 text-[12px] transition-colors',
                    typeFilter === 'all'
                      ? 'bg-surface-2 text-ink font-medium'
                      : 'text-muted hover:text-ink',
                  ].join(' ')}
                >
                  全部题型
                </button>
                {availableTypes.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={[
                      'rounded-full px-2.5 py-1 text-[12px] transition-colors',
                      typeFilter === t
                        ? 'bg-surface-2 text-ink font-medium'
                        : 'text-muted hover:text-ink',
                    ].join(' ')}
                  >
                    {QUESTION_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 主内容：错题笔记汇总 OR 本章题目列表 */}
          {filterMode === 'notes' ? (
            <NotesSummaryView
              bank={currentBank}
              activeChapterId={activeChapter.id}
              attempts={attempts}
              disabled={writeDisabled}
              onNote={setNote}
              onToggleWrong={toggleWrongBook}
              onJumpToQuestion={jumpToQuestion}
            />
          ) : (
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                <h2 className="text-ink text-[15px] font-semibold">{activeChapter.title}</h2>
                <span className="text-muted text-[12px]">
                  {activeChapter.pdfPages} · 当前显示 {visibleQuestions.length} 题
                </span>
              </div>

              {visibleQuestions.length === 0 ? (
                <div className="glass px-5 py-10 text-center">
                  <p className="text-ink text-[14px] font-medium">
                    {filterMode === 'wrong'
                      ? '本章暂无错题'
                      : filterMode === 'todo'
                        ? '本章题目已全部完成'
                        : '当前筛选下没有题目'}
                  </p>
                  <p className="text-secondary mt-1 text-[12.5px]">
                    可切换其他筛选或进入下一章继续练习。
                  </p>
                </div>
              ) : (
                visibleQuestions.map((q) => (
                  <QuestionCard
                    key={q.id}
                    question={q}
                    attempt={attempts[q.id]}
                    disabled={writeDisabled}
                    highlighted={highlightedQid === q.id}
                    paperMode={currentBank.courseId.startsWith('ky-math')}
                    onGrade={recordGrade}
                    onReset={resetAttempt}
                    onDraft={setDraft}
                    onNote={setNote}
                  />
                ))
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
