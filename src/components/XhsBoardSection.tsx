import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Heart, Loader2, RefreshCw } from 'lucide-react';
import {
  xhsRecipesApi,
  type XhsBoardCard,
  type XhsBoardPage,
  type XhsQueueStats,
} from '../lib/xhsRecipesApi';
import { recipesApi } from '../lib/recipesApi';
import { useSession } from '../lib/useSession';

export const XHS_BOARD_CATEGORIES = [
  { key: 'hot', label: '最热' },
  { key: 'latest', label: '最新' },
] as const;

const ADMIN_OTHER_CATEGORY = { key: 'other', label: '其他' } as const;

type BoardCategory = 'hot' | 'latest' | 'other';
const PAGE_SIZE = 20;

type BoardState = {
  items: XhsBoardCard[];
  total: number;
  hasMore: boolean;
  offset: number;
  refreshedAt: string | null;
  stale: boolean;
  label: string;
  rankingNote: string;
  periodKey: string;
  message: string | null;
  queueStats: XhsQueueStats | null;
  loading: boolean;
  loadingMore: boolean;
  rotating: boolean;
  error: string | null;
};

const EMPTY_STATE: BoardState = {
  items: [],
  total: 0,
  hasMore: false,
  offset: 0,
  refreshedAt: null,
  stale: false,
  label: '',
  rankingNote: '',
  periodKey: '',
  message: null,
  queueStats: null,
  loading: false,
  loadingMore: false,
  rotating: false,
  error: null,
};

/** 同一会话内缓存已加载的榜单，切 tab 回来不重复请求。 */
const boardCache = new Map<BoardCategory, BoardState>();
let lastCategory: BoardCategory = 'hot';

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function mergeState(base: BoardState, page: XhsBoardPage, append: boolean): BoardState {
  const incoming = page.items;
  let items = incoming;
  if (append) {
    const seen = new Set(base.items.map((item) => item.noteId));
    items = [...base.items, ...incoming.filter((item) => !seen.has(item.noteId))];
  }
  return {
    ...base,
    items,
    total: page.total,
    hasMore: page.hasMore,
    offset: append ? base.offset : page.offset,
    refreshedAt: page.refreshedAt,
    stale: page.stale,
    label: page.label,
    rankingNote: page.rankingNote,
    periodKey: page.periodKey,
    message: page.message,
    queueStats: page.queueStats ?? base.queueStats,
    loading: false,
    loadingMore: false,
    rotating: false,
    error: null,
  };
}

interface Props {
  onOpenNote: (card: XhsBoardCard) => void;
  onFavoriteChanged?: () => void;
}

export function XhsBoardSection({ onOpenNote, onFavoriteChanged }: Props) {
  const session = useSession();
  const isAdmin = session?.user?.role === 'ADMIN';
  const categories = useMemo(
    () => (isAdmin ? [...XHS_BOARD_CATEGORIES, ADMIN_OTHER_CATEGORY] : [...XHS_BOARD_CATEGORIES]),
    [isAdmin],
  );
  const [active, setActive] = useState<BoardCategory>(lastCategory === 'other' && !isAdmin ? 'hot' : lastCategory);
  const [states, setStates] = useState<Record<string, BoardState>>(() => {
    const initial: Record<string, BoardState> = {};
    boardCache.forEach((state, key) => {
      initial[key] = state;
    });
    return initial;
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [favBusyId, setFavBusyId] = useState<string | null>(null);
  const [favoriteOverrides, setFavoriteOverrides] = useState<Record<string, boolean>>({});
  const [typeFilter, setTypeFilter] = useState<'all' | 'normal' | 'video'>('all');

  const aliveRef = useRef(true);
  const seqRef = useRef<Record<string, number>>({});
  const requestedRef = useRef<Set<string>>(new Set());
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadMoreRef = useRef<() => void>(() => {});

  const state = states[active] ?? EMPTY_STATE;
  const statesRef = useRef(states);
  statesRef.current = states;

  const patch = useCallback((cat: BoardCategory, partial: Partial<BoardState>) => {
    setStates((prev) => {
      const next: BoardState = { ...(prev[cat] ?? EMPTY_STATE), ...partial };
      boardCache.set(cat, next);
      return { ...prev, [cat]: next };
    });
  }, []);

  const loadFirst = useCallback(
    async (cat: BoardCategory) => {
      const seq = (seqRef.current[cat] ?? 0) + 1;
      seqRef.current[cat] = seq;
      patch(cat, { loading: true, error: null, message: '正在整理小红书榜单' });
      for (let attempt = 0; attempt < 24; attempt += 1) {
        try {
          const data = await xhsRecipesApi.getPool(cat, 0, PAGE_SIZE);
          if (!aliveRef.current || seqRef.current[cat] !== seq) return;
          if (data.items.length > 0) {
            patch(cat, mergeState(statesRef.current[cat] ?? EMPTY_STATE, data, false));
            return;
          }
          const message = data.message || '正在整理小红书榜单，请稍候';
          patch(cat, {
            loading: Boolean(data.refreshing),
            error: data.refreshing ? null : message,
            message,
            refreshedAt: data.refreshedAt,
            stale: data.stale,
            label: data.label,
            rankingNote: data.rankingNote,
            periodKey: data.periodKey,
            queueStats: data.queueStats ?? null,
            total: 0,
            hasMore: false,
          });
          if (!data.refreshing) return;
        } catch (err) {
          if (!aliveRef.current || seqRef.current[cat] !== seq) return;
          if (attempt < 2) {
            await sleep(1200);
            continue;
          }
          patch(cat, { loading: false, error: err instanceof Error ? err.message : '榜单加载失败' });
          return;
        }
        await sleep(1600 + Math.min(attempt, 6) * 250);
        if (!aliveRef.current || seqRef.current[cat] !== seq) return;
      }
      patch(cat, { loading: false, error: '榜单整理时间较长，请稍后重试' });
    },
    [patch],
  );

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!requestedRef.current.has(active)) {
      requestedRef.current.add(active);
      if ((statesRef.current[active]?.items.length ?? 0) === 0) void loadFirst(active);
    }
  }, [active, loadFirst]);

  const switchCategory = (key: BoardCategory) => {
    if (key === active) return;
    lastCategory = key;
    setActive(key);
    setTypeFilter('all');
    setNotice(null);
  };

  const loadMore = useCallback(async () => {
    const cat = active;
    const current = statesRef.current[cat] ?? EMPTY_STATE;
    if (current.loading || current.loadingMore || current.rotating || !current.hasMore) return;
    if (current.items.length === 0) return;
    const seq = (seqRef.current[cat] ?? 0) + 1;
    seqRef.current[cat] = seq;
    const offset = current.offset + current.items.length;
    patch(cat, { loadingMore: true, error: null });
    try {
      const page = await xhsRecipesApi.getPool(cat, offset, PAGE_SIZE);
      if (!aliveRef.current || seqRef.current[cat] !== seq) return;
      patch(cat, mergeState(statesRef.current[cat] ?? EMPTY_STATE, page, true));
    } catch (err) {
      if (!aliveRef.current || seqRef.current[cat] !== seq) return;
      patch(cat, { loadingMore: false, error: err instanceof Error ? err.message : '加载更多失败' });
    }
  }, [active, patch]);

  loadMoreRef.current = () => {
    void loadMore();
  };

  useEffect(() => {
    if (!state.hasMore || state.loading || state.loadingMore) return undefined;
    const target = sentinelRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current();
      },
      { rootMargin: '160px 0px' },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [state.hasMore, state.loading, state.loadingMore, state.items.length, active]);

  const rotate = async () => {
    const cat = active;
    const current = statesRef.current[cat] ?? EMPTY_STATE;
    if (current.loading || current.loadingMore || current.rotating) return;
    if (current.total <= PAGE_SIZE || current.items.length === 0) {
      setNotice('当前榜单只有这一组候选，稍后再来换一批');
      return;
    }
    let nextOffset = (current.offset + current.items.length) % current.total;
    if (nextOffset === current.offset) nextOffset = (nextOffset + PAGE_SIZE) % current.total;
    const seq = (seqRef.current[cat] ?? 0) + 1;
    seqRef.current[cat] = seq;
    setNotice(null);
    patch(cat, { rotating: true, error: null });
    try {
      const page = await xhsRecipesApi.getPool(cat, nextOffset, PAGE_SIZE);
      if (!aliveRef.current || seqRef.current[cat] !== seq) return;
      if (page.items.length === 0) {
        patch(cat, { rotating: false });
        setNotice('这一组暂时没有更多候选，可以稍后再试');
        return;
      }
      patch(cat, mergeState(statesRef.current[cat] ?? EMPTY_STATE, page, false));
    } catch (err) {
      if (!aliveRef.current || seqRef.current[cat] !== seq) return;
      patch(cat, { rotating: false, error: err instanceof Error ? err.message : '换一批失败' });
    }
  };

  const favoriteCard = async (card: XhsBoardCard) => {
    if (favBusyId) return;
    const favorited = favoriteOverrides[card.noteId] ?? Boolean(card.favorite);
    const next = !favorited;
    setFavBusyId(card.noteId);
    setNotice(null);
    try {
      const updated = await recipesApi.setCatalogFavoriteByName(card.title, next);
      setFavoriteOverrides((prev) => ({ ...prev, [card.noteId]: updated.favorite }));
      setNotice(updated.favorite ? `已收藏：${updated.name}` : `已取消收藏：${updated.name}`);
      onFavoriteChanged?.();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '收藏失败，请稍后重试');
    } finally {
      setFavBusyId(null);
    }
  };

  const retry = () => {
    requestedRef.current.add(active);
    void loadFirst(active);
  };

  const visibleItems =
    typeFilter === 'all'
      ? state.items
      : state.items.filter((card) =>
          typeFilter === 'video' ? card.noteType === 'video' : card.noteType !== 'video',
        );

  return (
    <section
      className="glass glass--sheen overflow-hidden p-4 sm:p-5"
      data-testid="xhs-board-section"
      aria-label="小红书榜单"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink">热度排行</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            {active === 'other'
              ? '管理员可见 · 非菜谱内容（穿搭、旅游、日常等）'
              : '已抓取的全部作品详情，按热度从高到低排序'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {state.total > 0 ? (
            <span className="text-[12px] text-muted" data-testid="xhs-board-refreshed">
              共 {state.total} 条
            </span>
          ) : null}
          <button
            type="button"
            data-testid="xhs-board-rotate"
            onClick={() => void rotate()}
            disabled={state.loading || state.rotating || state.loadingMore}
            className="pill inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] disabled:opacity-50"
          >
            {state.rotating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            换一批
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="热度排行维度">
        {categories.map((cat) => {
          const selected = cat.key === active;
          return (
            <button
              key={cat.key}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid={`xhs-board-tab-${cat.key}`}
              onClick={() => switchCategory(cat.key)}
              className={`pill px-3 py-1.5 text-[12px] ${
                selected ? 'pill--solid' : 'text-secondary'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2" role="group" aria-label="笔记类型筛选">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'all', label: '全部' },
              { key: 'normal', label: '图文' },
              { key: 'video', label: '视频' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              data-testid={`xhs-board-type-${item.key}`}
              aria-pressed={typeFilter === item.key}
              onClick={() => setTypeFilter(item.key)}
              className={`rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors ${
                typeFilter === item.key
                  ? 'bg-brand-soft text-brand-ink'
                  : 'bg-surface-2/70 text-secondary hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {typeFilter !== 'all' && state.items.length > 0 ? (
          <span className="text-[12px] text-muted" data-testid="xhs-board-type-count">
            已加载 {visibleItems.length} / {state.items.length} 条
          </span>
        ) : null}
      </div>

      {active === 'other' && state.queueStats ? (
        <p
          className="mt-3 rounded-[12px] bg-surface/80 px-3 py-2 text-[12px] leading-relaxed text-secondary"
          data-testid="xhs-board-queue-stats"
        >
          当前队列：已加载 {state.queueStats.loadedTotal} 条，未加载 {state.queueStats.pendingTotal} 条；已加载菜谱 {state.queueStats.loadedRecipe} 条，非菜谱 {state.queueStats.loadedNonRecipe} 条
          {state.queueStats.totalAuthors > 0
            ? `（作者队列 ${state.queueStats.totalAuthors} 人，待同步 ${state.queueStats.dueAuthors} 人）`
            : ''}
        </p>
      ) : null}

      {notice ? (
        <p
          className="mt-3 rounded-[12px] bg-surface/80 px-3 py-2 text-[12px] text-secondary"
          role="status"
          data-testid="xhs-board-notice"
        >
          {notice}
        </p>
      ) : null}

      {state.error && state.items.length === 0 ? (
        <div className="mt-4 flex flex-col items-start gap-2 rounded-[14px] bg-surface/80 p-4" data-testid="xhs-board-error">
          <p className="text-[13px] text-secondary">{state.error}</p>
          <button type="button" className="pill px-3 py-1.5 text-[12px]" onClick={retry}>
            重试
          </button>
        </div>
      ) : null}

      {state.loading && state.items.length === 0 ? (
        <div className="mt-4" data-testid="xhs-board-loading">
          <p className="text-[12px] text-muted">{state.message || '正在整理榜单'}</p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="overflow-hidden rounded-[18px] border border-line/60 bg-surface/70"
                aria-hidden="true"
              >
                <div className="aspect-[4/3] animate-pulse bg-black/5" />
                <div className="space-y-2 p-2.5">
                  <div className="h-3 w-4/5 animate-pulse rounded bg-black/5" />
                  <div className="h-3 w-3/5 animate-pulse rounded bg-black/5" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {state.items.length > 0 ? (
        <>
          {state.rankingNote || state.label ? (
            <p className="mt-3 text-[12px] leading-relaxed text-muted" data-testid="xhs-board-note">
              {state.label ? `${state.label}榜：` : ''}
              {state.rankingNote || '按发布时间与互动量估算，非官方榜单'}
              {state.periodKey ? `（${state.periodKey}）` : ''}
            </p>
          ) : null}
          {visibleItems.length > 0 ? (
            <div className="mt-3 grid grid-cols-2 gap-2.5" data-testid="xhs-board-grid">
              {visibleItems.map((card) => {
              const favorited = favoriteOverrides[card.noteId] ?? Boolean(card.favorite);
              const isVideo = card.noteType === 'video';
              return (
                <article
                  key={card.noteId}
                  className="glass overflow-hidden rounded-[18px]"
                  data-testid="xhs-board-card"
                  data-note-id={card.noteId}
                  data-note-type={card.noteType}
                >
                  <button
                    type="button"
                    onClick={() => onOpenNote(card)}
                    className="block w-full text-left"
                    data-testid={`xhs-board-open-${card.noteId}`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/5">
                      {card.coverUrl ? (
                        <img
                          src={card.coverUrl}
                          alt={card.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[12px] text-muted">
                          暂无封面
                        </div>
                      )}
                      <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white">
                        {isVideo ? '视频' : '图文'}
                      </span>
                    </div>
                    <div className="p-2.5">
                      <h3 className="line-clamp-2 text-[13px] font-medium leading-snug text-ink">
                        {card.title}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted">
                        <span className="truncate">{card.authorName || '小红书作者'}</span>
                        <span>{card.likesCount > 0 ? `${card.likesCount} 赞` : '暂无点赞'}</span>
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
                    <span className="text-[12px] text-muted">
                      {card.publishedAt > 0
                        ? new Date(card.publishedAt).toLocaleDateString('zh-CN', {
                            month: 'numeric',
                            day: 'numeric',
                          })
                        : ''}
                    </span>
                    <button
                      type="button"
                      data-testid={`xhs-board-favorite-${card.noteId}`}
                      onClick={() => void favoriteCard(card)}
                      disabled={favBusyId === card.noteId}
                      className={`pill inline-flex items-center gap-1 px-2.5 py-1 text-[12px] disabled:opacity-50 ${
                        favorited ? 'pill--solid' : ''
                      }`}
                    >
                      {favBusyId === card.noteId ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : favorited ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Heart className="h-3 w-3" />
                      )}
                      {favorited ? '已收藏' : '收藏'}
                    </button>
                  </div>
                </article>
              );
              })}
            </div>
          ) : (
            <div
              className="mt-3 rounded-[14px] bg-surface/80 p-4 text-center text-[12px] text-muted"
              data-testid="xhs-board-type-empty"
            >
              当前筛选暂无{typeFilter === 'video' ? '视频' : '图文'}笔记，可以加载更多或切回「全部」。
            </div>
          )}

          {state.error ? <p className="mt-3 text-[12px] text-danger">{state.error}</p> : null}

          <div ref={sentinelRef} className="mt-4 flex justify-center" data-testid="xhs-board-sentinel">
            {state.loadingMore ? (
              <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                正在加载更多
              </span>
            ) : state.hasMore ? (
              <button
                type="button"
                className="pill px-3 py-1.5 text-[12px]"
                data-testid="xhs-board-more"
                onClick={() => void loadMore()}
              >
                加载更多
              </button>
            ) : (
              <span className="text-[12px] text-muted">本维度已展示全部 {state.total} 条</span>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
