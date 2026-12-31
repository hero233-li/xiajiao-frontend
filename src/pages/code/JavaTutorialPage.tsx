import { useCallback, useMemo, useState, type MouseEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ListTree } from 'lucide-react';
import { MarkdownDoc } from '../../components/MarkdownDoc';
import { JAVA_TUTORIAL_CHAPTERS, type JavaTutorialChapter } from '../../data/javaTutorial';

/** 本地记录已学完章节，仅存浏览器，不落云端。 */
const DONE_STORAGE_KEY = 'xiajiao:java-tutorial-done';

const CHAPTERS = JAVA_TUTORIAL_CHAPTERS;

/** 章节正文里的相对链接形如 `01-阶段一-xxx.md`，按文件序号映射回站内章节。 */
const CHAPTER_ID_BY_NUMBER = new Map<number, string>(
  CHAPTERS.map((chapter): [number, string] => [chapter.number, chapter.id]),
);

/** 正文内章节链接统一改写成的站内地址前缀。 */
const CHAPTER_LINK_PREFIX = '/backend/java?ch=';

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

/**
 * 把正文里的相对 Markdown 链接（`](01-阶段一-xxx.md)`）改写成站内章节路由，
 * 避免静态站点上点到 404 的相对文件地址。
 */
function rewriteChapterLinks(source: string): string {
  return source.replace(/\]\(([^()\s]*?)\.md(?:#[^)]*)?\)/g, (match, rawPath: string) => {
    const fileName = rawPath.split('/').pop() ?? rawPath;
    const digits = /(\d{1,3})/.exec(fileName);
    if (!digits) return match;
    const id = CHAPTER_ID_BY_NUMBER.get(Number(digits[1]));
    return id ? `](${CHAPTER_LINK_PREFIX}${id})` : match;
  });
}

function ChapterBody({ chapter, isDone }: { chapter: JavaTutorialChapter; isDone: boolean }) {
  const source = useMemo(() => rewriteChapterLinks(chapter.source), [chapter]);

  return (
    <>
      <header className="glass flex flex-col gap-3 px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span className="bg-brand-soft text-brand-ink rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
            {chapter.label}
          </span>
          <span className="text-secondary text-[12px] font-semibold">
            {chapter.number === 0 ? '总览' : `第 ${chapter.number} 阶段 · 共 ${CHAPTERS.length - 1} 阶段`}
          </span>
          {isDone ? (
            <span className="bg-success-soft text-success-ink inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold">
              <Check size={11} strokeWidth={2.6} />
              已学完
            </span>
          ) : null}
        </div>

        <div>
          <h2 className="text-ink text-[20px] leading-snug font-semibold sm:text-[22px]">{chapter.title}</h2>
          <p className="text-secondary mt-1.5 text-[13px] leading-relaxed">{chapter.subtitle}</p>
        </div>
      </header>

      <section className="glass px-4 py-4 sm:px-5 sm:py-5">
        <MarkdownDoc source={source} />
      </section>
    </>
  );
}

export function JavaTutorialPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const chapterParam = searchParams.get('ch');

  const activeIndex = Math.max(
    0,
    CHAPTERS.findIndex((chapter) => chapter.id === chapterParam),
  );
  const active = CHAPTERS[activeIndex] ?? CHAPTERS[0];
  const prevChapter = activeIndex > 0 ? CHAPTERS[activeIndex - 1] : null;
  const nextChapter = activeIndex < CHAPTERS.length - 1 ? CHAPTERS[activeIndex + 1] : null;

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

  /** 正文里的「下一站 / 返回总览」链接改成站内切换，不再新开标签页。 */
  const handleContentClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest('a');
    if (!anchor) return;
    const href = anchor.getAttribute('href') ?? '';
    if (!href.startsWith(CHAPTER_LINK_PREFIX)) return;
    event.preventDefault();
    const id = href.slice(CHAPTER_LINK_PREFIX.length);
    if (CHAPTERS.some((chapter) => chapter.id === id)) goToChapter(id);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-ink text-[22px] font-semibold">Java 17 服务端编程实战教程</h1>
          <p className="text-secondary mt-1 text-[13px]">
            共 {CHAPTERS.length} 篇：总览与学习路线图 + 6 个阶段，从 JDK 单文件调接口一路做到 Spring Boot 3、
            RabbitMQ、Redis 幂等与 Docker 上线。
          </p>
        </div>
        <span className="text-muted inline-flex items-center gap-1.5 text-[12px]">
          <Check size={12} strokeWidth={2.4} className="text-success" />
          已学完 {doneIds.length}/{CHAPTERS.length} 篇
        </span>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
        {/* 桌面端章节目录 */}
        <aside className="hidden lg:sticky lg:top-5 lg:block lg:max-h-[calc(100dvh-3rem)] lg:w-[252px] lg:shrink-0 lg:overflow-y-auto">
          <nav className="glass flex flex-col gap-2 p-3" aria-label="教程章节目录">
            <p className="text-ink flex items-center gap-1.5 px-1.5 text-[13px] font-semibold">
              <ListTree size={14} strokeWidth={1.8} className="text-brand-ink" />
              章节目录
            </p>
            {CHAPTERS.map((chapter) => {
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
                      'mt-0.5 shrink-0 rounded-[8px] px-1.5 py-0.5 text-[10.5px] font-semibold',
                      isActive
                        ? 'bg-brand text-white'
                        : isDone
                          ? 'bg-success-soft text-success-ink'
                          : 'bg-surface-2 text-muted',
                    ].join(' ')}
                  >
                    {chapter.label}
                  </span>
                  <span className="min-w-0 flex-1 line-clamp-2">{chapter.title}</span>
                  {isDone ? (
                    <Check size={13} strokeWidth={2.4} className="text-success mt-0.5 shrink-0" />
                  ) : null}
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {/* 移动端紧凑章节选择 */}
          <div className="glass flex flex-col gap-2 px-4 py-3 lg:hidden">
            <label htmlFor="java-tutorial-chapter-select" className="text-muted text-[12px] font-semibold">
              章节目录
            </label>
            <div className="relative">
              <select
                id="java-tutorial-chapter-select"
                value={active.id}
                onChange={(event) => goToChapter(event.target.value)}
                className="field appearance-none pr-10 text-[14px] font-medium"
              >
                {CHAPTERS.map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>
                    {chapter.label} · {chapter.title}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={15}
                strokeWidth={1.9}
                className="text-muted pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {CHAPTERS.map((chapter) => {
                const isActive = chapter.id === active.id;
                const isDone = doneSet.has(chapter.id);
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    onClick={() => goToChapter(chapter.id)}
                    aria-label={`${chapter.label} ${chapter.title}`}
                    className={[
                      'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                      isActive
                        ? 'bg-brand text-white'
                        : isDone
                          ? 'bg-success-soft text-success-ink'
                          : 'bg-surface-2 text-muted',
                    ].join(' ')}
                  >
                    {chapter.label}
                  </button>
                );
              })}
            </div>
          </div>

          <article className="flex flex-col gap-4" key={active.id} onClick={handleContentClick}>
            <ChapterBody chapter={active} isDone={activeDone} />
          </article>

          {/* 底部操作栏 */}
          <footer className="glass flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <button
              type="button"
              onClick={() => toggleDone(active.id)}
              className={['pill h-10 gap-1.5 px-4 text-[13px] font-medium', activeDone ? 'pill--solid' : ''].join(
                ' ',
              )}
            >
              <Check size={14} strokeWidth={2.2} />
              {activeDone ? '已学完本章（点击取消）' : '标记本章已学完'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!prevChapter}
                onClick={() => prevChapter && goToChapter(prevChapter.id)}
                className="pill text-secondary hover:text-ink h-10 gap-1 px-3.5 text-[13px] font-medium disabled:opacity-40"
              >
                <ChevronLeft size={14} strokeWidth={1.9} />
                上一篇
              </button>
              <button
                type="button"
                disabled={!nextChapter}
                onClick={() => nextChapter && goToChapter(nextChapter.id)}
                className="pill text-secondary hover:text-ink h-10 gap-1 px-3.5 text-[13px] font-medium disabled:opacity-40"
              >
                下一篇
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
