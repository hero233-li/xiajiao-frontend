import { useCallback, useEffect, useRef, useState, type SyntheticEvent, type UIEvent } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronLeft, ExternalLink, Heart, Loader2, RefreshCw, X } from 'lucide-react';
import {
  xhsRecipesApi,
  type XhsNoteDetail,
  type XhsRecipeCard,
  type XhsSearchResult,
} from '../lib/xhsRecipesApi';

type XhsRecipeSheetProps = {
  open: boolean;
  dishName: string;
  fallbackIngredients?: string;
  fallbackSteps?: string;
  onClose: () => void;
};

type SheetView = 'list' | 'detail';

function formatLikes(count: number): string {
  if (count >= 10000) {
    const value = count / 10000;
    return `${value >= 10 ? Math.round(value) : value.toFixed(1).replace(/\.0$/, '')}万`;
  }
  return String(count);
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** APK WebView 外跳（新窗口由容器打开系统浏览器）。 */
function openExternal(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function xhsSearchUrl(dishName: string): string {
  return `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(`${dishName} 做法`)}`;
}

function CardSkeleton() {
  return (
    <div className="bg-surface-2 flex animate-pulse items-stretch gap-3 rounded-[18px] p-2.5">
      <div className="bg-surface h-[92px] w-[92px] shrink-0 rounded-[14px]" />
      <div className="flex flex-1 flex-col gap-2 py-1">
        <div className="bg-surface h-4 w-11/12 rounded-full" />
        <div className="bg-surface h-4 w-3/5 rounded-full" />
        <div className="bg-surface mt-auto h-3 w-1/2 rounded-full" />
      </div>
    </div>
  );
}

/** 仅 APK 可用的「小红书做法」底部抽屉：3 张备选卡片 -> 笔记详情（转存图片 + 正文）。 */
export function XhsRecipeSheet({
  open,
  dishName,
  fallbackIngredients,
  fallbackSteps,
  onClose,
}: XhsRecipeSheetProps) {
  const [view, setView] = useState<SheetView>('list');
  const [result, setResult] = useState<XhsSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [detail, setDetail] = useState<XhsNoteDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [activeCard, setActiveCard] = useState<XhsRecipeCard | null>(null);
  const [slide, setSlide] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const searchRunRef = useRef(0);
  const detailRunRef = useRef(0);
  const resultRef = useRef<XhsSearchResult | null>(null);

  const applyResult = useCallback((next: XhsSearchResult | null) => {
    resultRef.current = next;
    setResult(next);
  }, []);

  const runSearch = useCallback(
    async (force: boolean) => {
      const dish = dishName.trim();
      if (!dish) return;
      const run = ++searchRunRef.current;
      setLoading(true);
      setError(null);
      setNotice(null);
      try {
        const data = await xhsRecipesApi.searchByDish(dish, force);
        if (run !== searchRunRef.current) return;
        applyResult(data);
      } catch (err) {
        if (run !== searchRunRef.current) return;
        const message = messageOf(err, '搜索失败，请稍后再试');
        if (force && resultRef.current) {
          setNotice(message);
        } else {
          applyResult(null);
          setError(message);
        }
      } finally {
        if (run === searchRunRef.current) setLoading(false);
      }
    },
    [applyResult, dishName],
  );

  const openCard = useCallback(
    async (card: XhsRecipeCard) => {
      const run = ++detailRunRef.current;
      setActiveCard(card);
      setView('detail');
      setDetail(null);
      setDetailError(null);
      setDetailLoading(true);
      setViewer(null);
      setSlide(0);
      try {
        const data = await xhsRecipesApi.getNoteDetail(card.noteId, dishName);
        if (run !== detailRunRef.current) return;
        setDetail(data);
      } catch (err) {
        if (run !== detailRunRef.current) return;
        setDetailError(messageOf(err, '加载小红书做法失败，请稍后再试'));
      } finally {
        if (run === detailRunRef.current) setDetailLoading(false);
      }
    },
    [dishName],
  );

  const backToList = useCallback(() => {
    detailRunRef.current += 1;
    setView('list');
    setViewer(null);
  }, []);

  // 打开 / 换菜：重置并自动搜索
  useEffect(() => {
    if (!open) return;
    searchRunRef.current += 1;
    detailRunRef.current += 1;
    applyResult(null);
    setView('list');
    setError(null);
    setNotice(null);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(false);
    setActiveCard(null);
    setLoading(false);
    setViewer(null);
    setSlide(0);
    void runSearch(false);
  }, [open, dishName, runSearch, applyResult]);

  // 关闭时让进行中的请求结果失效
  useEffect(() => {
    if (open) return;
    searchRunRef.current += 1;
    detailRunRef.current += 1;
  }, [open]);

  // 打开期间锁定页面滚动，关闭后恢复
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // 打开时把焦点移到关闭按钮
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  // Esc：大图 -> 详情 -> 关闭抽屉
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (viewer !== null) {
        setViewer(null);
        return;
      }
      if (view === 'detail') {
        backToList();
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, view, viewer, onClose, backToList]);

  if (!open) return null;

  const dish = dishName.trim();
  const detailImages = detail?.images ?? [];
  const fallbackUrl = result?.fallbackSearchUrl || xhsSearchUrl(dish);
  const hasFallback = Boolean(fallbackIngredients?.trim() || fallbackSteps?.trim());
  const cardCount = result?.cards.length ?? 0;

  const handleGalleryScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    if (el.clientWidth <= 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    setSlide(Math.min(Math.max(next, 0), Math.max(detailImages.length - 1, 0)));
  };

  const handleImgError = (event: SyntheticEvent<HTMLImageElement>) => {
    event.currentTarget.style.visibility = 'hidden';
  };

  const fallbackBlock = hasFallback ? (
    <div className="bg-surface-2 rounded-[18px] p-4">
      <p className="text-ink text-[13px] font-medium">本站做法</p>
      {fallbackIngredients?.trim() ? (
        <p className="text-secondary mt-2 text-[13px] leading-relaxed whitespace-pre-line">
          <span className="text-ink font-medium">食材 </span>
          {fallbackIngredients}
        </p>
      ) : null}
      {fallbackSteps?.trim() ? (
        <p className="text-secondary mt-1.5 text-[13px] leading-relaxed whitespace-pre-line">
          <span className="text-ink font-medium">做法 </span>
          {fallbackSteps}
        </p>
      ) : null}
    </div>
  ) : null;

  const externalButton = (url: string) => (
    <button
      type="button"
      onClick={() => openExternal(url)}
      className="pill pill--solid min-h-11 w-full justify-center gap-1.5 text-[13px] font-medium"
    >
      <ExternalLink size={14} />
      去小红书 App 搜索
    </button>
  );

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center" role="presentation">
      <button
        type="button"
        aria-label="关闭小红书做法"
        onClick={onClose}
        className="media-sheet-backdrop absolute inset-0 cursor-default bg-black/45"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${dish || '菜谱'}的小红书做法`}
        className="media-sheet-panel bg-canvas text-ink relative flex max-h-[92dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[28px] shadow-[0_-18px_50px_rgba(15,23,42,0.18)]"
      >
        <div className="bg-line mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full" />

        <div className="flex items-start justify-between gap-2 px-4 pt-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-ink truncate text-[15px] font-semibold">{dish}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
              <span className="bg-brand-soft text-brand-ink inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium">
                <BookOpen size={12} />
                小红书做法
              </span>
              {view === 'list' && result ? (
                <span className="bg-surface-2 text-secondary rounded-full px-2 py-0.5">
                  {result.fromCache ? '已缓存' : '刚刚搜索'}
                </span>
              ) : null}
              {view === 'list' && result?.stale ? (
                <span className="bg-warn-soft text-warn rounded-full px-2 py-0.5">缓存稍旧</span>
              ) : null}
              {view === 'detail' && detail ? (
                <span className="bg-surface-2 text-secondary rounded-full px-2 py-0.5">
                  {detail.fromCache ? '已缓存' : '刚刚获取'}
                </span>
              ) : null}
              {view === 'detail' && detail?.stale ? (
                <span className="bg-warn-soft text-warn rounded-full px-2 py-0.5">缓存稍旧</span>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {view === 'list' ? (
              <button
                type="button"
                aria-label="刷新小红书做法"
                title="刷新"
                disabled={loading}
                onClick={() => void runSearch(true)}
                className="pill size-9 justify-center p-0"
              >
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              </button>
            ) : null}
            <button
              ref={closeButtonRef}
              type="button"
              aria-label="关闭"
              onClick={onClose}
              className="pill size-9 justify-center p-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]">
          {view === 'list' ? (
            <>
              {loading && !result ? (
                <div className="flex flex-col gap-2.5">
                  <p className="text-secondary flex items-center gap-1.5 text-[13px]">
                    <Loader2 size={14} className="animate-spin" />
                    正在搜索小红书做法，首次约需 3～5 秒，之后自动缓存秒开
                  </p>
                  <CardSkeleton />
                  <CardSkeleton />
                  <CardSkeleton />
                </div>
              ) : null}

              {!loading && !result && error ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col items-center gap-2 py-4 text-center">
                    <span className="bg-warn-soft text-warn grid size-12 place-items-center rounded-full">
                      <BookOpen size={22} strokeWidth={1.8} />
                    </span>
                    <p className="text-ink text-[15px] font-medium">暂时没拿到小红书做法</p>
                    <p className="text-secondary text-[13px]">{error}</p>
                  </div>
                  {fallbackBlock}
                  {externalButton(fallbackUrl)}
                </div>
              ) : null}

              {result ? (
                <>
                  {notice ? (
                    <p className="bg-warn-soft text-warn mb-2.5 rounded-[14px] px-3 py-2 text-[13px]">
                      {notice}
                    </p>
                  ) : null}

                  {cardCount === 0 ? (
                    <div className="flex flex-col gap-3">
                      <p className="text-secondary py-2 text-center text-[13px]">
                        没有找到这道菜的小红书做法
                      </p>
                      {fallbackBlock}
                      {externalButton(fallbackUrl)}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {result.cards.map((card) => (
                        <button
                          key={card.noteId}
                          type="button"
                          onClick={() => void openCard(card)}
                          className="bg-surface-2 flex w-full items-stretch gap-3 rounded-[18px] p-2.5 text-left transition-transform duration-150 active:scale-[0.99]"
                        >
                          {card.coverUrl ? (
                            <img
                              src={card.coverUrl}
                              alt=""
                              loading="lazy"
                              onError={handleImgError}
                              className="bg-surface h-[92px] w-[92px] shrink-0 rounded-[14px] object-cover"
                            />
                          ) : (
                            <span className="bg-surface text-muted grid h-[92px] w-[92px] shrink-0 place-items-center rounded-[14px]">
                              <BookOpen size={22} strokeWidth={1.7} />
                            </span>
                          )}
                          <span className="flex min-w-0 flex-1 flex-col py-0.5">
                            <span className="text-ink line-clamp-2 text-[15px] leading-snug font-medium">
                              {card.title}
                            </span>
                            <span className="text-muted mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-1.5 text-[12px]">
                              <span className="truncate">{card.authorName || '小红书用户'}</span>
                              <span className="inline-flex shrink-0 items-center gap-0.5">
                                <Heart size={12} />
                                {formatLikes(card.likesCount)}
                              </span>
                              {card.detailCached ? (
                                <span className="bg-success-soft text-success-ink rounded-full px-1.5 py-0.5">
                                  详情已缓存
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={backToList}
                  className="pill h-9 gap-1 px-3 text-[12px]"
                >
                  <ChevronLeft size={14} />
                  返回 {cardCount} 个备选
                </button>
                {detail?.sourceUrl ? (
                  <button
                    type="button"
                    onClick={() => openExternal(detail.sourceUrl as string)}
                    className="pill h-9 gap-1 px-3 text-[12px]"
                  >
                    <ExternalLink size={13} />
                    打开原笔记
                  </button>
                ) : activeCard?.sourceUrl ? (
                  <button
                    type="button"
                    onClick={() => openExternal(activeCard.sourceUrl as string)}
                    className="pill h-9 gap-1 px-3 text-[12px]"
                  >
                    <ExternalLink size={13} />
                    打开原笔记
                  </button>
                ) : null}
              </div>

              {detailLoading && !detail ? (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                  <Loader2 size={18} className="animate-spin text-secondary" />
                  <p className="text-secondary text-[13px]">正在加载笔记详情…</p>
                </div>
              ) : null}

              {!detailLoading && detailError && !detail ? (
                <div className="mt-3 flex flex-col gap-3">
                  <div className="flex flex-col items-center gap-2 py-4 text-center">
                    <span className="bg-warn-soft text-warn grid size-12 place-items-center rounded-full">
                      <BookOpen size={22} strokeWidth={1.8} />
                    </span>
                    <p className="text-ink text-[15px] font-medium">这篇做法暂时打不开</p>
                    <p className="text-secondary text-[13px]">{detailError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => activeCard && void openCard(activeCard)}
                    className="pill min-h-11 w-full justify-center text-[13px] font-medium"
                  >
                    <RefreshCw size={14} />
                    重试
                  </button>
                  {fallbackBlock}
                  {externalButton(fallbackUrl)}
                </div>
              ) : null}

              {detail ? (
                <div className="mt-3 flex flex-col gap-3 pb-2">
                  {detailImages.length > 0 ? (
                    <div className="relative overflow-hidden rounded-[18px]">
                      <div
                        className="flex snap-x snap-mandatory overflow-x-auto"
                        style={{ scrollbarWidth: 'none' }}
                        onScroll={handleGalleryScroll}
                      >
                        {detailImages.map((image, index) => (
                          <button
                            key={image.mediaKey || index}
                            type="button"
                            aria-label={`查看第 ${index + 1} 张大图`}
                            onClick={() => setViewer(index)}
                            className="bg-surface-2 flex h-[min(52dvh,400px)] w-full shrink-0 snap-center items-center justify-center"
                          >
                            <img
                              src={image.url}
                              alt={`${detail.title} 图片 ${index + 1}`}
                              loading={index === 0 ? 'eager' : 'lazy'}
                              onError={handleImgError}
                              className="h-full w-full object-contain"
                            />
                          </button>
                        ))}
                      </div>
                      <span className="absolute right-2.5 bottom-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[12px] text-white">
                        {slide + 1}/{detailImages.length}
                      </span>
                    </div>
                  ) : (
                    <div className="bg-surface-2 text-muted flex h-28 flex-col items-center justify-center gap-1 rounded-[18px] text-[13px]">
                      <BookOpen size={22} strokeWidth={1.7} />
                      这篇笔记没有图片
                    </div>
                  )}

                  <div>
                    <h3 className="text-ink text-[15px] leading-snug font-semibold">
                      {detail.title}
                    </h3>
                    <p className="text-muted mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                      <span>{detail.authorName || '小红书用户'}</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Heart size={12} />
                        {formatLikes(detail.likesCount)}
                      </span>
                      {detail.noteType === 'video' ? (
                        <span className="bg-brand-soft text-brand-ink rounded-full px-1.5 py-0.5">
                          视频笔记
                        </span>
                      ) : null}
                    </p>
                  </div>

                  {detail.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {detail.tags.map((tag) => (
                        <span
                          key={tag}
                          className="bg-brand-soft text-brand-ink rounded-full px-2 py-0.5 text-[12px]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {detail.content.trim() ? (
                    <p className="text-ink text-[15px] leading-relaxed break-words whitespace-pre-line">
                      {detail.content}
                    </p>
                  ) : (
                    <p className="text-secondary text-[13px]">
                      原作者没有写正文，可以查看图片或打开原笔记。
                    </p>
                  )}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {viewer !== null && detailImages[viewer] ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="查看大图"
          onClick={() => setViewer(null)}
          className="fixed inset-0 z-[95] flex flex-col bg-black/95"
        >
          <div
            className="flex items-center justify-between px-4 py-3 text-white"
            style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
            onClick={(event) => event.stopPropagation()}
          >
            <span className="text-[13px]">
              {viewer + 1} / {detailImages.length}
            </span>
            <button
              type="button"
              aria-label="关闭大图"
              onClick={() => setViewer(null)}
              className="grid size-9 place-items-center rounded-full bg-white/15"
            >
              <X size={17} />
            </button>
          </div>
          <div
            className="flex min-h-0 flex-1 items-center justify-center overflow-auto overscroll-contain px-2 pb-6"
            onClick={(event) => event.stopPropagation()}
          >
            <img
              src={detailImages[viewer].url}
              alt={`${detail?.title ?? ''} 图片 ${viewer + 1}`}
              className="max-h-full max-w-full object-contain"
            />
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
