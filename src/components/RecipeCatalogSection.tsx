import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Eye, Flame, Heart, Loader2, Plus, RefreshCw, Search, X } from 'lucide-react';
import {
  recipesApi,
  type CatalogItem,
  type CatalogPage,
  type CatalogCategory,
} from '../lib/recipesApi';

type CatalogFilter = 'all' | 'viewed' | 'favorite';

interface Props {
  variant?: 'catalog' | 'favorites';
  onOpenItem: (item: CatalogItem) => void | Promise<void>;
  onCheckin: (item: CatalogItem) => void;
  onFavoriteChanged?: () => void;
  onGoCatalog?: () => void;
  refreshToken?: number;
}

interface CatalogState {
  items: CatalogItem[];
  total: number;
  totalAll: number;
  viewedTotal: number;
  favoriteTotal: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
}

const EMPTY: CatalogState = {
  items: [],
  total: 0,
  totalAll: 0,
  viewedTotal: 0,
  favoriteTotal: 0,
  hasMore: false,
  loading: true,
  loadingMore: false,
  error: null,
};

const PAGE_SIZE = 24;
let catalogCategoriesCache: CatalogCategory[] | null = null;

function formatHeat(value: number): string {
  if (value >= 10000) {
    const w = value / 10000;
    return `${w >= 10 ? Math.round(w) : w.toFixed(1).replace(/\.0$/, '')}万`;
  }
  return String(value);
}

function messageOf(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** 全菜谱与我的收藏共用列表：首屏只取分页，滚动到底自动续页。 */
export function RecipeCatalogSection({
  variant = 'catalog',
  onOpenItem,
  onCheckin,
  onFavoriteChanged,
  onGoCatalog,
  refreshToken = 0,
}: Props) {
  const isFavorites = variant === 'favorites';
  const [state, setState] = useState<CatalogState>(EMPTY);
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [category, setCategory] = useState('');
  const [busyFavoriteId, setBusyFavoriteId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const stateRef = useRef(state);
  const requestSeq = useRef(0);
  const busyRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(queryInput.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => {
    if (isFavorites) return;
    if (catalogCategoriesCache) {
      setCategories(catalogCategoriesCache);
      return;
    }
    let alive = true;
    recipesApi
      .listCatalogCategories()
      .then((list) => {
        catalogCategoriesCache = list;
        if (alive) setCategories(list);
      })
      .catch(() => {
        if (alive) setCategories([]);
      });
    return () => {
      alive = false;
    };
  }, [isFavorites]);

  const loadPage = useCallback(
    async (reset: boolean) => {
      if (!reset && (busyRef.current || !stateRef.current.hasMore)) return;
      if (reset) requestSeq.current += 1;
      const seq = requestSeq.current;
      busyRef.current = true;
      if (reset) {
        setState((prev) => ({ ...prev, loading: true, loadingMore: false, error: null }));
      } else {
        setState((prev) => ({ ...prev, loadingMore: true, error: null }));
      }
      try {
        const offset = reset ? 0 : stateRef.current.items.length;
        const page: CatalogPage = isFavorites
          ? await recipesApi.listCatalogFavorites(offset, PAGE_SIZE)
          : await recipesApi.listCatalog({
              q: query || undefined,
              sort: filter === 'viewed' ? 'recent' : undefined,
              category: category || undefined,
              onlyViewed: filter === 'viewed' || undefined,
              onlyFavorite: filter === 'favorite' || undefined,
              offset,
              limit: PAGE_SIZE,
            });
        if (seq !== requestSeq.current) return;
        const next: CatalogState = {
          items: reset ? page.items : appendUnique(stateRef.current.items, page.items),
          total: page.total,
          totalAll: page.totalAll,
          viewedTotal: page.viewedTotal,
          favoriteTotal: page.favoriteTotal,
          hasMore: page.hasMore,
          loading: false,
          loadingMore: false,
          error: null,
        };
        stateRef.current = next;
        setState(next);
      } catch (err) {
        if (seq !== requestSeq.current) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          loadingMore: false,
          error: messageOf(err, '加载菜谱失败，请稍后重试'),
        }));
      } finally {
        if (seq === requestSeq.current) busyRef.current = false;
      }
    },
    [category, filter, isFavorites, query, refreshToken],
  );

  useEffect(() => {
    if (isFavorites && refreshToken < 0) return;
    stateRef.current = { ...EMPTY, items: [] };
    busyRef.current = false;
    void loadPage(true);
  }, [isFavorites, loadPage, refreshToken]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && stateRef.current.hasMore) {
          void loadPage(false);
        }
      },
      { rootMargin: '240px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadPage]);

  const retry = () => void loadPage(true);

  const handleToggleFavorite = async (item: CatalogItem) => {
    if (busyFavoriteId) return;
    setBusyFavoriteId(item.id);
    const wasFavorite = item.favorite;
    try {
      const updated = await recipesApi.setCatalogFavorite(item.id, !wasFavorite);
      const delta = updated.favorite ? 1 : -1;
      setState((prev) => {
        const shouldRemove = isFavorites && !updated.favorite;
        const items = shouldRemove
          ? prev.items.filter((x) => x.id !== item.id)
          : prev.items.map((x) => (x.id === item.id ? updated : x));
        return {
          ...prev,
          items,
          total: isFavorites ? Math.max(0, prev.total + delta) : prev.total,
          favoriteTotal: Math.max(0, prev.favoriteTotal + delta),
        };
      });
      onFavoriteChanged?.();
    } catch (err) {
      setState((prev) => ({ ...prev, error: messageOf(err, '更新收藏失败，请稍后重试') }));
    } finally {
      setBusyFavoriteId(null);
    }
  };

  const handleOpen = async (item: CatalogItem) => {
    if (openingId) return;
    setOpeningId(item.id);
    try {
      await onOpenItem(item);
      if (!item.viewed) {
        setState((prev) => ({
          ...prev,
          viewedTotal: prev.viewedTotal + 1,
          items: prev.items.map((x) => (x.id === item.id ? { ...x, viewed: true } : x)),
        }));
      }
    } finally {
      setOpeningId(null);
    }
  };

  const title = isFavorites ? '我的收藏' : '全菜谱';
  const countText = isFavorites
    ? `已收藏 ${state.favoriteTotal} 道`
    : `共 ${state.total} 道，已浏览 ${state.viewedTotal}，已收藏 ${state.favoriteTotal}`;

  return (
    <section className="flex flex-col gap-3" data-testid={isFavorites ? 'recipe-favorites' : 'recipe-catalog'}>
      <div className="glass flex flex-col gap-2.5 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-ink text-[15px] font-semibold">{title}</h2>
          <span className="text-muted text-[12px]" data-testid={isFavorites ? 'recipe-favorites-count' : 'recipe-catalog-count'}>
            {countText}
          </span>
        </div>
        {!isFavorites ? (
          <p className="text-muted text-[12px]" data-testid="recipe-catalog-legend">
            眼睛=看过，L=已缓存
          </p>
        ) : null}

        {!isFavorites ? (
          <>
            <label
              className="flex h-12 items-center gap-2 rounded-full px-3"
              style={{
                backgroundColor: 'var(--slate-1)',
                border: '2px solid var(--iris-8)',
                outline: 'none',
              }}
            >
              <Search size={18} strokeWidth={2.4} className="text-brand shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="搜菜名，比如番茄炒蛋"
                aria-label="搜索全菜谱"
                data-testid="recipe-catalog-search"
                className="text-ink placeholder:text-muted min-w-0 flex-1 bg-transparent py-1 text-[15px] outline-none"
                style={{ outline: 'none' }}
              />
              {queryInput ? (
                <button
                  type="button"
                  data-testid="recipe-catalog-search-clear"
                  aria-label="清空搜索"
                  onClick={() => {
                    setQueryInput('');
                    searchInputRef.current?.focus();
                  }}
                  className="text-secondary hover:text-ink grid size-7 shrink-0 place-items-center rounded-full"
                >
                  <X size={16} />
                </button>
              ) : null}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all', label: '全部' },
                  { key: 'viewed', label: '最近浏览' },
                  { key: 'favorite', label: '已收藏' },
                ] as const
              ).map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  data-testid={`recipe-catalog-filter-${entry.key}`}
                  onClick={() => setFilter(entry.key)}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                    filter === entry.key
                      ? 'bg-brand-soft text-brand-ink'
                      : 'bg-surface-2/70 text-secondary hover:text-ink'
                  }`}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            {categories.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5" data-testid="recipe-catalog-categories">
                <span className="text-muted shrink-0 text-[12px]">分类</span>
                <button
                  type="button"
                  data-testid="recipe-catalog-category-all"
                  onClick={() => setCategory('')}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                    category === ''
                      ? 'bg-brand-soft text-brand-ink'
                      : 'bg-surface-2/70 text-secondary hover:text-ink'
                  }`}
                >
                  全部
                </button>
                {categories.map((entry) => (
                  <button
                    key={entry.category}
                    type="button"
                    data-testid={`recipe-catalog-category-${entry.category}`}
                    onClick={() => setCategory(entry.category)}
                    className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                      category === entry.category
                        ? 'bg-brand-soft text-brand-ink'
                        : 'bg-surface-2/70 text-secondary hover:text-ink'
                    }`}
                  >
                    {entry.category}
                    <span className="ml-1 opacity-60">{entry.count}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      {state.error ? (
        <div className="bg-danger-soft text-danger-ink flex items-center justify-between gap-2 rounded-[16px] px-4 py-2.5 text-[13px]">
          <span>{state.error}</span>
          <button type="button" onClick={retry} className="pill h-8 shrink-0 gap-1 px-2.5 text-[12px]">
            <RefreshCw size={12} />
            重试
          </button>
        </div>
      ) : null}

      {state.loading && state.items.length === 0 ? (
        <div className="glass divide-line/70 divide-y" aria-label="正在加载菜谱">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex-1 space-y-2">
                <div className="bg-surface-2 h-4 w-1/2 animate-pulse rounded-full" />
                <div className="bg-surface-2 h-3 w-1/3 animate-pulse rounded-full" />
              </div>
              <div className="bg-surface-2 size-9 animate-pulse rounded-full" />
            </div>
          ))}
        </div>
      ) : state.items.length === 0 ? (
        <div className="glass flex flex-col items-center gap-2 px-6 py-8 text-center">
          <p className="text-secondary text-[13px]">
            {isFavorites
              ? '还没有收藏的菜，去全菜谱挑几道吧'
              : query || filter !== 'all'
                ? '没有找到匹配的菜，换个关键词试试'
                : '全菜谱暂时为空'}
          </p>
          {isFavorites && onGoCatalog ? (
            <button
              type="button"
              data-testid="recipe-favorites-go-catalog"
              onClick={onGoCatalog}
              className="pill pill--solid h-9 px-4 text-[12px]"
            >
              去全菜谱看看
            </button>
          ) : null}
        </div>
      ) : (
        <div className="glass divide-line/70 divide-y" data-testid={isFavorites ? 'recipe-favorites-list' : 'recipe-catalog-list'}>
          {state.items.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" data-testid={`${isFavorites ? 'recipe-favorite-item' : 'recipe-catalog-item'}-${item.id}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleOpen(item)}
                    disabled={openingId === item.id}
                    data-testid={`${isFavorites ? 'recipe-favorite-open' : 'recipe-catalog-open'}-${item.id}`}
                    className="text-ink max-w-full truncate text-left text-[14px] font-medium underline decoration-dotted underline-offset-4"
                  >
                    {item.name}
                  </button>
                  {item.viewed ? (
                    <span
                      className="text-brand inline-flex items-center"
                      title="看过"
                      aria-label="看过"
                      data-testid={`recipe-catalog-viewed-${item.id}`}
                    >
                      <Eye size={13} strokeWidth={2} />
                    </span>
                  ) : null}
                  {item.cached ? (
                    <span
                      className="bg-surface-2/80 text-muted inline-flex size-4 items-center justify-center rounded-full text-[10px] font-semibold leading-none"
                      title="已缓存"
                      aria-label="已缓存"
                      data-testid={`recipe-catalog-cached-${item.id}`}
                    >
                      L
                    </span>
                  ) : null}
                </div>
                <p className="text-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                  <span>{item.category}</span>
                  {item.source === 'xhs' ? (
                    <span className="text-accent-orange inline-flex items-center gap-0.5">
                      <Flame size={12} />
                      热度 {formatHeat(item.heat)}
                    </span>
                  ) : (
                    <span>{item.source === 'viewed' ? '浏览加入' : '经典菜'}</span>
                  )}
                  {item.tags.slice(0, 2).map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleOpen(item)}
                  aria-label={`查看 ${item.name} 的小红书做法`}
                  title="小红书做法"
                  className="pill text-secondary hover:text-ink size-9 justify-center p-0"
                >
                  <BookOpen size={15} strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleFavorite(item)}
                  disabled={busyFavoriteId === item.id}
                  aria-label={item.favorite ? `取消收藏 ${item.name}` : `收藏 ${item.name}`}
                  data-testid={`${isFavorites ? 'recipe-favorite-btn' : 'recipe-catalog-favorite'}-${item.id}`}
                  className={`pill size-9 justify-center p-0 ${item.favorite ? 'text-rose-500' : 'text-secondary'}`}
                >
                  <Heart size={15} fill={item.favorite ? 'currentColor' : 'none'} strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  onClick={() => onCheckin(item)}
                  aria-label={`把 ${item.name} 加入今日打卡`}
                  data-testid={`${isFavorites ? 'recipe-favorite-checkin' : 'recipe-catalog-checkin'}-${item.id}`}
                  className="pill pill--solid h-9 gap-1 px-2.5 text-[12px]"
                >
                  {item.viewed ? <Check size={13} /> : <Plus size={13} />}
                  今日打卡
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div ref={sentinelRef} data-testid={isFavorites ? 'recipe-favorites-sentinel' : 'recipe-catalog-sentinel'} className="h-1" />
      {state.items.length > 0 && state.hasMore ? (
        <button
          type="button"
          data-testid={isFavorites ? 'recipe-favorites-more' : 'recipe-catalog-more'}
          onClick={() => void loadPage(false)}
          disabled={state.loadingMore}
          className="pill min-h-11 w-full justify-center gap-1.5 text-[13px]"
        >
          {state.loadingMore ? <Loader2 size={14} className="animate-spin" /> : null}
          加载更多（还有 {Math.max(0, state.total - state.items.length)} 道）
        </button>
      ) : null}
      {state.items.length > 0 && !state.hasMore ? (
        <p className="text-muted text-center text-[12px]">已经到底了</p>
      ) : null}
    </section>
  );
}

function appendUnique(base: CatalogItem[], incoming: CatalogItem[]): CatalogItem[] {
  const seen = new Set(base.map((x) => x.id));
  return [...base, ...incoming.filter((x) => !seen.has(x.id))];
}
