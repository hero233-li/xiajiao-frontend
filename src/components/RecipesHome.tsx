import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  Flame,
  Heart,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { recipesApi, type CatalogItem } from '../lib/recipesApi';

export type RecipesHomeTab = 'today' | 'mine' | 'catalog' | 'board';

interface Props {
  onOpenTab: (tab: RecipesHomeTab) => void;
  onOpenItem: (item: CatalogItem) => void | Promise<void>;
  onCheckin: (item: CatalogItem) => void;
  onFavoriteChanged?: () => void;
}

const CLOUD_SIZE = 48;
const RESULT_PAGE_SIZE = 40;

let namesCache: string[] | null = null;
let namesInflight: Promise<string[]> | null = null;

function loadAllNames(): Promise<string[]> {
  if (namesCache) return Promise.resolve(namesCache);
  if (!namesInflight) {
    namesInflight = recipesApi
      .listCatalogNames()
      .then((list) => {
        const unique = Array.from(
          new Set((list ?? []).map((name) => String(name ?? '').trim()).filter(Boolean)),
        );
        namesCache = unique;
        return unique;
      })
      .finally(() => {
        namesInflight = null;
      });
  }
  return namesInflight;
}

function pickRandom(list: string[], count: number): string[] {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

const WORD_COLORS = [
  'text-ink',
  'text-brand-ink',
  'text-accent-orange',
  'text-accent-green',
  'text-accent-blue',
  'text-danger-ink',
  'text-warn',
];
const WORD_SIZES = [12, 13, 15, 17, 19, 21, 23];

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
 * 食谱首页：今天想吃什么。
 * 词条云一次读取全目录菜名（模块内缓存），每次进入随机抽取 56 个；不请求小红书抓取桥。
 */
export function RecipesHome({ onOpenTab, onOpenItem, onCheckin, onFavoriteChanged }: Props) {
  const [names, setNames] = useState<string[] | null>(namesCache);
  const [namesError, setNamesError] = useState<string | null>(null);
  const [namesReloadKey, setNamesReloadKey] = useState(0);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  const [results, setResults] = useState<CatalogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [favBusyId, setFavBusyId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    if (namesCache) return;
    let cancelled = false;
    setNamesError(null);
    loadAllNames()
      .then((list) => {
        if (!cancelled) setNames(list);
      })
      .catch((err) => {
        if (!cancelled) setNamesError(messageOf(err, '菜名加载失败，请重试'));
      });
    return () => {
      cancelled = true;
    };
  }, [namesReloadKey]);

  const words = useMemo(() => {
    if (!names || names.length === 0) return [];
    return pickRandom(names, CLOUD_SIZE);
  }, [names]);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 240);
    return () => window.clearTimeout(timer);
  }, [query]);

  const runSearch = useCallback(async (term: string, offset: number, append: boolean) => {
    const seq = ++requestSeq.current;
    setSearching(true);
    setSearchError(null);
    try {
      const page = await recipesApi.listCatalog({ q: term, offset, limit: RESULT_PAGE_SIZE });
      if (seq !== requestSeq.current) return;
      setResults((prev) => {
        if (!append) return page.items;
        const known = new Set(prev.map((item) => item.id));
        return [...prev, ...page.items.filter((item) => !known.has(item.id))];
      });
      setTotal(page.total);
      setHasMore(page.hasMore);
    } catch (err) {
      if (seq === requestSeq.current) {
        setSearchError(messageOf(err, '搜索失败，请稍后重试'));
      }
    } finally {
      if (seq === requestSeq.current) setSearching(false);
    }
  }, []);

  useEffect(() => {
    requestSeq.current += 1;
    if (!debounced) {
      setResults([]);
      setTotal(0);
      setHasMore(false);
      setSearchError(null);
      setSearching(false);
      return;
    }
    void runSearch(debounced, 0, false);
  }, [debounced, runSearch]);

  const clearSearch = () => {
    setQuery('');
    setDebounced('');
    setSearchOpen(false);
    setSearchError(null);
  };

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setDebounced(query.trim());
    inputRef.current?.blur();
  };

  const handleWord = (word: string) => {
    setSearchOpen(true);
    setQuery(word);
    setDebounced(word);
  };

  const loadMore = () => {
    if (searching || !hasMore || !debounced) return;
    void runSearch(debounced, results.length, true);
  };

  const handleFavorite = async (item: CatalogItem) => {
    if (favBusyId) return;
    setFavBusyId(item.id);
    try {
      const updated = await recipesApi.setCatalogFavorite(item.id, !item.favorite);
      setResults((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      onFavoriteChanged?.();
    } catch (err) {
      setSearchError(messageOf(err, '更新收藏失败，请稍后重试'));
    } finally {
      setFavBusyId(null);
    }
  };

  const handleOpen = async (item: CatalogItem) => {
    if (openingId) return;
    setOpeningId(item.id);
    try {
      await onOpenItem(item);
    } finally {
      setOpeningId(null);
    }
  };

  const searchActive = debounced.length > 0;

  return (
    <div className="flex flex-col gap-4" data-testid="recipes-home">
      <h1
        className="text-ink px-1 text-[22px] font-semibold tracking-tight"
        data-testid="recipes-home-title"
      >
        今天想吃什么
      </h1>

      {!searchOpen ? (
        <button
          type="button"
          data-testid="home-search-toggle"
          onClick={() => setSearchOpen(true)}
          className="glass flex w-full items-center gap-2 rounded-full px-4 py-3 text-left transition-colors"
        >
          <Search size={17} className="text-brand-ink shrink-0" />
          <span className="text-secondary text-[15px]">搜索菜名或食材</span>
        </button>
      ) : (
        <form onSubmit={submitSearch} className="glass flex items-center gap-2 rounded-full px-4 py-2">
          <Search size={17} className="text-brand-ink shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索菜名或食材"
            aria-label="搜索菜名或食材"
            data-testid="home-search-input"
            className="min-w-0 flex-1 bg-transparent py-1.5 text-[15px] outline-none"
          />
          {query ? (
            <button
              type="button"
              data-testid="home-search-clear"
              aria-label="清空搜索"
              onClick={clearSearch}
              className="text-secondary hover:text-ink grid size-7 shrink-0 place-items-center rounded-full"
            >
              <X size={16} />
            </button>
          ) : (
            <button
              type="button"
              data-testid="home-search-cancel"
              onClick={() => setSearchOpen(false)}
              className="text-secondary hover:text-ink shrink-0 px-1 text-[13px]"
            >
              取消
            </button>
          )}
        </form>
      )}

      {searchActive ? (
        <section className="flex flex-col gap-2.5" data-testid="home-search-results">
          <div className="flex items-center justify-between px-1 text-[13px]">
            <span className="text-secondary" data-testid="home-search-total">
              {searching && results.length === 0 ? '正在搜索…' : `找到 ${total} 道菜`}
            </span>
            <button
              type="button"
              onClick={clearSearch}
              className="text-brand-ink text-[13px] font-medium"
            >
              返回词条云
            </button>
          </div>

          {searchError ? (
            <div className="bg-danger-soft text-danger-ink flex items-center justify-between gap-2 rounded-[16px] px-4 py-2.5 text-[13px]">
              <span>{searchError}</span>
              <button
                type="button"
                onClick={() => void runSearch(debounced, 0, false)}
                className="pill h-8 shrink-0 gap-1 px-2.5 text-[12px]"
              >
                <RefreshCw size={12} />
                重试
              </button>
            </div>
          ) : null}

          {searching && results.length === 0 ? (
            <div className="glass flex items-center justify-center gap-2 py-10 text-[13px] text-secondary">
              <Loader2 size={16} className="animate-spin" />
              正在搜索…
            </div>
          ) : null}

          {!searching && !searchError && results.length === 0 ? (
            <div className="glass text-secondary py-10 text-center text-[13px]">
              没有找到「{debounced}」相关菜谱，换个关键词试试
            </div>
          ) : null}

          {results.length > 0 ? (
            <div className="glass divide-line/70 divide-y">
              {results.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 px-3.5 py-2.5"
                  data-testid={`home-result-${item.id}`}
                >
                  <button
                    type="button"
                    onClick={() => void handleOpen(item)}
                    disabled={openingId === item.id}
                    data-testid={`home-result-open-${item.id}`}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="text-ink truncate text-[15px] font-medium">{item.name}</div>
                    <div className="text-muted mt-0.5 flex items-center gap-1.5 text-[12px]">
                      <span>{item.category}</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame size={11} className="text-amber-500" />
                        {formatHeat(item.heat)}
                      </span>
                      {item.source === 'xhs' ? (
                        <span className="text-brand-ink">热门</span>
                      ) : null}
                      {item.viewed ? <span>看过</span> : null}
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid={`home-result-favorite-${item.id}`}
                    disabled={favBusyId === item.id}
                    onClick={() => void handleFavorite(item)}
                    className={`pill h-8 shrink-0 gap-1 px-2.5 text-[12px] ${
                      item.favorite ? 'pill--solid' : ''
                    }`}
                  >
                    <Heart size={12} />
                    {item.favorite ? '已收藏' : '收藏'}
                  </button>
                  <button
                    type="button"
                    data-testid={`home-result-checkin-${item.id}`}
                    onClick={() => onCheckin(item)}
                    className="pill h-8 shrink-0 gap-1 px-2.5 text-[12px]"
                  >
                    <Check size={12} />
                    打卡
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {hasMore ? (
            <button
              type="button"
              data-testid="home-search-more"
              disabled={searching}
              onClick={loadMore}
              className="pill min-h-10 w-full justify-center text-[13px]"
            >
              {searching ? '正在加载…' : '加载更多'}
            </button>
          ) : null}
        </section>
      ) : (
        <section
          className="glass relative overflow-hidden px-4 py-4 sm:px-6"
          data-testid="recipes-home-cloud"
        >
          {namesError ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <p className="text-danger-ink text-[13px]" data-testid="home-names-error">
                {namesError}
              </p>
              <button
                type="button"
                onClick={() => {
                  namesCache = null;
                  setNamesReloadKey((value) => value + 1);
                }}
                className="pill h-9 gap-1.5 px-3.5 text-[13px]"
              >
                <RefreshCw size={13} />
                重试
              </button>
            </div>
          ) : !names ? (
            <div className="grid min-h-[220px] place-items-center" data-testid="home-names-loading">
              <span className="text-secondary inline-flex items-center gap-2 text-[13px]">
                <Loader2 size={15} className="animate-spin" />
                菜名加载中…
              </span>
            </div>
          ) : words.length === 0 ? (
            <div className="text-secondary py-10 text-center text-[13px]">暂无菜名</div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5">
              {words.map((word, index) => {
                const color = WORD_COLORS[(index * 5 + word.length) % WORD_COLORS.length];
                const size = WORD_SIZES[(index * 3 + word.length) % WORD_SIZES.length];
                return (
                  <button
                    key={word}
                    type="button"
                    data-testid="home-word"
                    data-word={word}
                    onClick={() => handleWord(word)}
                    className={`rounded-full px-1.5 py-0.5 font-medium leading-none tracking-tight transition-opacity active:opacity-60 ${color}`}
                    style={{ fontSize: `${size}px` }}
                  >
                    {word}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-4 gap-2" data-testid="home-entries">
        {(
          [
            { id: 'today', label: '今日打卡', Icon: Check },
            { id: 'mine', label: '我的收藏', Icon: Heart },
            { id: 'catalog', label: '菜谱大全', Icon: BookOpen },
            { id: 'board', label: '热度排行', Icon: Flame },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`home-entry-${id}`}
            onClick={() => onOpenTab(id)}
            className="glass flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-[18px] px-1 py-2.5 text-[13px] font-medium text-ink transition-transform active:scale-95"
          >
            <Icon size={18} strokeWidth={2} className="text-brand-ink" />
            <span className="whitespace-nowrap">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
