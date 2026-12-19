import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, Flame, Heart, Loader2, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import { recipesApi, type CatalogItem } from '../lib/recipesApi';

interface Props {
  initialQuery: string;
  onBack: () => void;
  onOpenItem: (item: CatalogItem) => void | Promise<void>;
  onSearchXhs?: (dishName: string) => void;
  onCheckin: (item: CatalogItem) => void;
  onFavoriteChanged?: () => void;
}

const PAGE_SIZE = 30;

function formatHeat(value: number): string {
  if (value >= 10000) {
    const w = value / 10000;
    return `${w >= 10 ? Math.round(w) : w.toFixed(1).replace(/\.0$/, '')}万`;
  }
  return String(value ?? 0);
}

function messageOf(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * 独立搜索页：数据全部来自菜谱大全（GET /recipes/catalog?q=…），
 * 首页只提供入口，不再在词云里内联搜索。分页加载、收藏与打卡都走目录接口。
 */
export function RecipesSearchPage({
  initialQuery,
  onBack,
  onOpenItem,
  onSearchXhs,
  onCheckin,
  onFavoriteChanged,
}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery.trim());
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [favBusyId, setFavBusyId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef(0);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, []);

  const fetchPage = useCallback(async (term: string, offset: number, append: boolean) => {
    const seq = ++seqRef.current;
    if (append) {
      if (loadingMoreRef.current) return;
      loadingMoreRef.current = true;
      setLoadingMore(true);
    } else {
      setLoading(true);
      setError(null);
    }
    try {
      const page = await recipesApi.listCatalog({
        q: term || undefined,
        offset,
        limit: PAGE_SIZE,
        sort: 'hot',
      });
      if (seq !== seqRef.current) return;
      setItems((prev) => {
        if (!append) return page.items;
        const known = new Set(prev.map((item) => item.id));
        return [...prev, ...page.items.filter((item) => !known.has(item.id))];
      });
      setTotal(page.total);
      setHasMore(page.hasMore);
    } catch (err) {
      if (seq === seqRef.current) {
        setError(messageOf(err, '搜索失败，请稍后重试'));
      }
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
        setLoadingMore(false);
        loadingMoreRef.current = false;
      }
    }
  }, []);

  useEffect(() => {
    void fetchPage(debounced, 0, false);
  }, [debounced, fetchPage]);

  const loadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore || error) return;
    void fetchPage(debounced, items.length, true);
  }, [debounced, error, fetchPage, hasMore, items.length, loading, loadingMore]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading || loadingMore || error) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: '200px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [error, hasMore, loadMore, loading, loadingMore]);

  const handleOpen = async (item: CatalogItem) => {
    if (openingId) return;
    setOpeningId(item.id);
    try {
      await onOpenItem(item);
    } finally {
      setOpeningId(null);
    }
  };

  const handleFavorite = async (item: CatalogItem) => {
    if (favBusyId) return;
    setFavBusyId(item.id);
    try {
      const updated = await recipesApi.setCatalogFavorite(item.id, !item.favorite);
      setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      onFavoriteChanged?.();
    } catch (err) {
      setError(messageOf(err, '更新收藏失败，请稍后重试'));
    } finally {
      setFavBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="recipes-search-page">
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="recipes-search-back"
          onClick={onBack}
          className="pill h-10 gap-1 px-3 text-[13px] font-medium"
        >
          <ChevronLeft size={16} />
          返回
        </button>
        <div className="min-w-0 flex-1">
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
              ref={inputRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && query.trim() && onSearchXhs) {
                  event.preventDefault();
                  onSearchXhs(query.trim());
                }
              }}
              placeholder="搜菜名，回车可直搜小红书做法"
              aria-label="搜索菜谱大全"
              data-testid="recipes-search-input"
              className="text-ink placeholder:text-muted min-w-0 flex-1 bg-transparent py-1 text-[15px] outline-none"
              style={{ outline: 'none' }}
            />
            {query ? (
              <button
                type="button"
                data-testid="recipes-search-clear"
                aria-label="清空搜索"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="text-secondary hover:text-ink grid size-7 shrink-0 place-items-center rounded-full"
              >
                <X size={16} />
              </button>
            ) : null}
          </label>
        </div>
      </div>

      <div className="flex items-center justify-between px-1 text-[13px]">
        <span className="text-secondary" data-testid="recipes-search-total">
          {loading && items.length === 0
            ? '正在搜索…'
            : debounced
              ? `找到 ${total} 道菜`
              : `菜谱大全 ${total} 道`}
        </span>
        <span className="text-muted">每日自动补充</span>
      </div>

      {onSearchXhs && query.trim() ? (
        <button
          type="button"
          data-testid="recipes-search-direct-xhs"
          onClick={() => onSearchXhs(query.trim())}
          className="glass flex min-h-12 items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors active:opacity-80"
        >
          <span className="text-ink flex min-w-0 items-center gap-2 text-[14px] font-medium">
            <Sparkles size={16} className="text-brand-ink shrink-0" />
            <span className="truncate">去小红书直接搜「{query.trim()}」做法</span>
          </span>
          <span className="bg-brand-soft text-brand-ink shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-medium">
            立即搜
          </span>
        </button>
      ) : null}

      {error ? (
        <div
          className="bg-danger-soft text-danger-ink flex items-center justify-between gap-2 rounded-[16px] px-4 py-2.5 text-[13px]"
          data-testid="recipes-search-error"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchPage(debounced, 0, false)}
            className="pill h-8 shrink-0 gap-1 px-2.5 text-[12px]"
          >
            <RefreshCw size={12} />
            重试
          </button>
        </div>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="glass flex flex-col gap-2 p-3" data-testid="recipes-search-loading">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-[14px] bg-black/5" />
          ))}
        </div>
      ) : null}

      {!loading && !error && items.length === 0 ? (
        <div className="glass text-secondary px-4 py-10 text-center text-[13px]" data-testid="recipes-search-empty">
          {debounced ? `没有找到「${debounced}」相关菜谱` : '菜谱大全暂时为空'}
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="glass flex flex-col divide-y divide-line/70 px-2" data-testid="recipes-search-results">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2 px-1 py-2.5"
              data-testid={`recipes-search-item-${item.id}`}
            >
              <button
                type="button"
                onClick={() => void handleOpen(item)}
                disabled={openingId === item.id}
                data-testid={`recipes-search-open-${item.id}`}
                className="min-w-0 flex-1 text-left"
              >
                <div className="text-ink truncate text-[15px] font-medium">{item.name}</div>
                <div className="text-muted mt-0.5 flex items-center gap-1.5 text-[12px]">
                  <span>{item.category}</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Flame size={11} className="text-amber-500" />
                    {formatHeat(item.heat)}
                  </span>
                  {item.source === 'xhs' ? <span className="text-brand-ink">热门</span> : null}
                  {item.viewed ? <span>看过</span> : null}
                </div>
              </button>
              <button
                type="button"
                data-testid={`recipes-search-favorite-${item.id}`}
                disabled={favBusyId === item.id}
                onClick={() => void handleFavorite(item)}
                className={`pill h-8 shrink-0 gap-1 px-2.5 text-[12px] ${item.favorite ? 'pill--solid' : ''}`}
              >
                <Heart size={12} />
                {item.favorite ? '已收藏' : '收藏'}
              </button>
              <button
                type="button"
                data-testid={`recipes-search-checkin-${item.id}`}
                onClick={() => onCheckin(item)}
                className="pill h-8 shrink-0 px-2.5 text-[12px]"
              >
                打卡
              </button>
            </div>
          ))}
          <div ref={sentinelRef} className="flex justify-center py-3" data-testid="recipes-search-sentinel">
            {loadingMore ? (
              <span className="text-muted inline-flex items-center gap-1.5 text-[12px]">
                <Loader2 size={13} className="animate-spin" />
                加载中
              </span>
            ) : hasMore ? (
              <button
                type="button"
                data-testid="recipes-search-more"
                onClick={loadMore}
                className="pill h-9 px-4 text-[12px]"
              >
                加载更多
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
