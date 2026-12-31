import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SyntheticEvent,
  type TouchEvent as ReactTouchEvent,
  type UIEvent,
  type WheelEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  Plus,
  Play,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  xhsRecipesApi,
  type XhsNoteComment,
  type XhsNoteDetail,
  type XhsRecipeCard,
  type XhsSearchResult,
} from '../lib/xhsRecipesApi';
import { ApiError } from '../lib/api';
import { useHistoryOverlay } from '../lib/historyOverlay';

type XhsRecipeSheetProps = {
  open: boolean;
  dishName: string;
  fallbackIngredients?: string;
  fallbackSteps?: string;
  /** 从榜单卡片进入时直接打开该笔记详情，不触发关键词搜索。 */
  initialNote?: XhsRecipeCard | null;
  /** 笔记详情真正加载成功后再记一次浏览，保证「看过」对应已有缓存的内容。 */
  onNoteViewed?: (title: string) => void;
  onImported?: (noteId: string, duplicate: boolean, dishName?: string) => void;
  onClose: () => void;
};

type SheetView = 'list' | 'detail';
type TypeFilter = 'all' | 'normal' | 'video';

const PAGE_SIZE = 20;
/** 详情预取：列表返回后立刻并发 3 张、每 3 张错开 80ms，快速关闭抽屉时会被取消。 */
const PREFETCH_DELAY_MS = 0;
const PREFETCH_CONCURRENCY = 3;
const PREFETCH_STAGGER_MS = 80;
const FILTERS: { key: TypeFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'normal', label: '图文' },
  { key: 'video', label: '视频' },
];

function formatLikes(count: number): string {
  if (count >= 10000) {
    const value = count / 10000;
    return `${value >= 10 ? Math.round(value) : value.toFixed(1).replace(/\.0$/, '')}万`;
  }
  return String(count);
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatCommentTime(ms: number): string {
  if (!ms || ms <= 0) return '';
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - ms;
  if (diff >= 0 && diff < 60_000) return '刚刚';
  if (diff >= 0 && diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff >= 0 && diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff >= 0 && diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`;
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return date.getFullYear() === new Date().getFullYear()
    ? `${month}-${day}`
    : `${date.getFullYear()}-${month}-${day}`;
}

function messageOf(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    // 后端业务错误已给出明确中文文案（安全验证、低频休息等），优先展示，避免把“抓取桥休息”误报成验证码。
    if (error.code !== -1 && error.message) return error.message;
    if (error.status === 429 || error.status === 502) return '小红书安全验证中，请稍后重试';
    if (error.status === 504 && error.code === -1) return '小红书做法查询超时，请稍后重试';
    if (error.status === 503 && error.code === -1) return '小红书安全验证中，请稍后重试';
    if (error.code === -1 && /network error/i.test(error.message)) return '网络连接失败，请检查网络后重试';
    if (error.code === -1 && /timeout/i.test(error.message)) return '请求超时，请稍后重试';
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    if (/network error/i.test(error.message)) return '网络连接失败，请检查网络后重试';
    if (/timeout/i.test(error.message)) return '请求超时，请稍后重试';
    return error.message;
  }
  return fallback;
}

/** 慢请求提示：超过阈值切到「首次抓取中，请继续等待」，但绝不主动取消请求。 */
function useSlowHint(active: boolean, delayMs = 3500): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!active) return;
    const timer = window.setTimeout(() => setSlow(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);
  return slow;
}

/** APK WebView 外跳（新窗口由容器打开系统浏览器）。 */
function openExternal(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

const XHS_REFERRER_META = 'xj-xhs-referrer';
/**
 * 小红书视频 CDN 会拒绝带本站 Referer 的请求（403），播放视频期间临时把文档级 referrer 策略切成 no-referrer。
 * 浏览器只认文档里第一个 <meta name="referrer">，所以：页面已有该 meta 且策略不同时必须就地覆盖（并记住原值，
 * 卸载时还原）；没有才插入自己的那份，保证 <video> 渲染前 no-referrer 100% 生效。
 */
let xhsReferrerBackup: { meta: HTMLMetaElement; content: string | null } | null = null;
function enableXhsNoReferrer() {
  const own = document.head.querySelector<HTMLMetaElement>(`meta[data-xj-referrer="${XHS_REFERRER_META}"]`);
  if (own) {
    own.content = 'no-referrer';
    return;
  }
  const existing = document.head.querySelector<HTMLMetaElement>('meta[name="referrer"]');
  if (existing) {
    // 已经是 no-referrer 就无需改动；否则记录原值后覆盖，避免被先出现的同名 meta 抢先生效。
    if (existing.content === 'no-referrer' || xhsReferrerBackup) return;
    xhsReferrerBackup = { meta: existing, content: existing.getAttribute('content') };
    existing.content = 'no-referrer';
    return;
  }
  const meta = document.createElement('meta');
  meta.dataset.xjReferrer = XHS_REFERRER_META;
  meta.name = 'referrer';
  meta.content = 'no-referrer';
  document.head.appendChild(meta);
}
function disableXhsNoReferrer() {
  document.head.querySelector(`meta[data-xj-referrer="${XHS_REFERRER_META}"]`)?.remove();
  const backup = xhsReferrerBackup;
  xhsReferrerBackup = null;
  if (!backup) return;
  if (backup.content === null) backup.meta.removeAttribute('content');
  else backup.meta.content = backup.content;
}

/** https 页面下把后端返回的 http 视频流升级为 https，避免混合内容被浏览器直接拦截。 */
function normalizeVideoUrl(url: string | null | undefined): string {
  const raw = (url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('http://') && typeof window !== 'undefined' && window.location.protocol === 'https:') {
    return `https://${raw.slice('http://'.length)}`;
  }
  return raw;
}

function xhsSearchUrl(dishName: string): string {
  return `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(`${dishName} 做法`)}`;
}

function poolCursor(result: XhsSearchResult): number {
  return (result.offset ?? 0) + result.cards.length;
}

function poolTotal(result: XhsSearchResult): number {
  return result.total ?? result.cards.length;
}

function CardSkeleton() {
  return (
    <div className="bg-surface-2 flex animate-pulse items-stretch gap-3 rounded-[18px] p-2.5">
      <div className="bg-surface h-[132px] w-[99px] shrink-0 rounded-[14px]" />
      <div className="flex flex-1 flex-col gap-2 py-1">
        <div className="bg-surface h-4 w-11/12 rounded-full" />
        <div className="bg-surface h-4 w-3/5 rounded-full" />
        <div className="bg-surface mt-auto h-3 w-1/2 rounded-full" />
      </div>
    </div>
  );
}

function CommentAvatar({ url, name, size = 32 }: { url: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <span
        style={{ width: size, height: size }}
        className="bg-brand-soft text-brand-ink grid shrink-0 place-items-center rounded-full text-[12px] font-medium"
        aria-hidden="true"
      >
        {(name || '小').trim().slice(0, 1)}
      </span>
    );
  }
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      width={size}
      height={size}
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className="bg-surface shrink-0 rounded-full object-cover"
    />
  );
}

function CommentItem({ comment }: { comment: XhsNoteComment }) {
  const replies = comment.replies ?? [];
  return (
    <div data-testid="xhs-comment" className="flex items-start gap-2.5">
      <CommentAvatar url={comment.authorAvatar} name={comment.authorName} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1.5 text-[12px]">
          <span className="text-secondary truncate font-medium">{comment.authorName || '小红书用户'}</span>
          {comment.ipLocation ? <span className="text-muted shrink-0">{comment.ipLocation}</span> : null}
        </div>
        <p className="text-ink mt-1 text-[13px] leading-relaxed break-words whitespace-pre-line">
          {comment.content}
        </p>
        {replies.length > 0 ? (
          <div className="bg-surface-2 mt-2 flex flex-col gap-2.5 rounded-[14px] p-2.5">
            {replies.map((reply, index) => (
              <div key={reply.id || `${comment.id}-r${index}`} className="flex items-start gap-2">
                <CommentAvatar url={reply.authorAvatar} name={reply.authorName} size={22} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 text-[12px]">
                    <span className="text-secondary truncate font-medium">
                      {reply.authorName || '小红书用户'}
                    </span>
                    {reply.isAuthor ? (
                      <span className="bg-brand-soft text-brand-ink rounded-full px-1.5 py-0.5 text-[11px]">
                        作者
                      </span>
                    ) : null}
                    {reply.ipLocation ? <span className="text-muted shrink-0">{reply.ipLocation}</span> : null}
                  </div>
                  <p className="text-ink mt-0.5 text-[13px] leading-relaxed break-words whitespace-pre-line">
                    {reply.content}
                  </p>
                  <div className="text-muted mt-1 flex items-center justify-between gap-2 text-[12px]">
                    <span>{formatCommentTime(reply.createTime)}</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Heart size={11} />
                      {formatLikes(reply.likesCount)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
            {comment.replyCount > replies.length ? (
              <p className="text-muted text-[12px]">
                共 {comment.replyCount} 条回复，这里显示了 {replies.length} 条
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="text-muted mt-1.5 flex items-center justify-between gap-2 text-[12px]">
          <span>{formatCommentTime(comment.createTime)}</span>
          <span className="inline-flex shrink-0 items-center gap-0.5">
            <Heart size={12} />
            {formatLikes(comment.likesCount)}
          </span>
        </div>
      </div>
    </div>
  );
}

/** 仅 APK 可用的「小红书做法」底部抽屉：20 个备选（滚动加载同一批最多 60 个）-> 换一批 / 图文视频筛选 -> 笔记详情（多图或视频 + 评论）。 */
export function XhsRecipeSheet({
  open,
  dishName,
  fallbackIngredients,
  fallbackSteps,
  initialNote = null,
  onNoteViewed,
  onImported,
  onClose,
}: XhsRecipeSheetProps) {
  const [view, setView] = useState<SheetView>('list');
  const [result, setResult] = useState<XhsSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreBlocked, setLoadMoreBlocked] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [detail, setDetail] = useState<XhsNoteDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [activeCard, setActiveCard] = useState<XhsRecipeCard | null>(null);
  const [slide, setSlide] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const [viewerZoom, setViewerZoom] = useState(1);
  const [viewerSwipeX, setViewerSwipeX] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [tallImageNote, setTallImageNote] = useState(false);
  const [comments, setComments] = useState<XhsNoteComment[]>([]);
  const [commentsTotal, setCommentsTotal] = useState(0);
  const [commentsHasMore, setCommentsHasMore] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsMoreLoading, setCommentsMoreLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const galleryRef = useRef<HTMLDivElement | null>(null);
  const viewerScrollRef = useRef<HTMLDivElement | null>(null);
  const viewerTouchRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    locked: 'h' | 'v' | null;
    dx: number;
  } | null>(null);
  const searchRunRef = useRef(0);
  const detailRunRef = useRef(0);
  /** 记录已经从后端刷新过一次视频流的 noteId，避免 onError 无限重试。 */
  const videoRetriedRef = useRef<string | null>(null);
  const commentsRunRef = useRef(0);
  const commentsBusyRef = useRef(false);
  const resultRef = useRef<XhsSearchResult | null>(null);
  const listBusyRef = useRef(false);
  const loadMoreBlockedRef = useRef(false);
  const listTouchStartY = useRef<number | null>(null);

  const applyResult = useCallback((next: XhsSearchResult | null) => {
    resultRef.current = next;
    setResult(next);
  }, []);

  const markCardViewed = useCallback(
    (noteId: string) => {
      const cur = resultRef.current;
      if (!cur) return;
      let changed = false;
      const cards = cur.cards.map((item) => {
        if (item.noteId !== noteId || (item.viewed && item.detailCached)) return item;
        changed = true;
        return { ...item, viewed: true, detailCached: true };
      });
      if (changed) applyResult({ ...cur, cards });
    },
    [applyResult],
  );

  const runSearch = useCallback(
    async (force: boolean) => {
      const dish = dishName.trim();
      if (!dish) return;
      const run = ++searchRunRef.current;
      listBusyRef.current = true;
      setLoadingMore(false);
      loadMoreBlockedRef.current = false;
      setLoadMoreBlocked(false);
      setRotating(false);
      setError(null);
      setNotice(null);
      // 0ms 命中：本地已有这道菜的搜索结果就同步渲染，不发请求、不白屏。
      const cached = force ? null : xhsRecipesApi.peekSearchCache(dish);
      if (cached) {
        applyResult(cached);
        setLoading(false);
        listBusyRef.current = false;
        scrollRef.current?.scrollTo({ top: 0 });
        return;
      }
      setLoading(true);
      try {
        const data = await xhsRecipesApi.searchByDish(dish, force, 0, PAGE_SIZE);
        if (run !== searchRunRef.current) return;
        applyResult(data);
        scrollRef.current?.scrollTo({ top: 0 });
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
        if (run === searchRunRef.current) {
          setLoading(false);
          listBusyRef.current = false;
        }
      }
    },
    [applyResult, dishName],
  );

  const loadMore = useCallback(async (manual = false) => {
    const cur = resultRef.current;
    const dish = dishName.trim();
    if (!cur || !dish || listBusyRef.current) return;
    const cursor = poolCursor(cur);
    const total = poolTotal(cur);
    if (cursor >= total || cur.hasMore === false) return;
    if (!manual && loadMoreBlockedRef.current) return;
    const run = ++searchRunRef.current;
    listBusyRef.current = true;
    loadMoreBlockedRef.current = false;
    setLoadMoreBlocked(false);
    setNotice(null);
    setLoadingMore(true);
    try {
      const data = await xhsRecipesApi.searchByDish(dish, false, cursor, PAGE_SIZE);
      if (run !== searchRunRef.current) return;
      const latest = resultRef.current ?? cur;
      applyResult({
        ...latest,
        ...data,
        offset: latest.offset ?? 0,
        limit: latest.limit ?? PAGE_SIZE,
        cards: [...latest.cards, ...data.cards],
        hasMore: data.hasMore ?? false,
      });
    } catch (err) {
      if (run !== searchRunRef.current) return;
      loadMoreBlockedRef.current = true;
      setLoadMoreBlocked(true);
      setNotice(messageOf(err, '加载更多失败，请点击底部按钮重试'));
    } finally {
      if (run === searchRunRef.current) {
        setLoadingMore(false);
        listBusyRef.current = false;
      }
    }
  }, [applyResult, dishName]);

  const rotateBatch = useCallback(async () => {
    const cur = resultRef.current;
    const dish = dishName.trim();
    if (!cur || !dish || listBusyRef.current) return;
    const run = ++searchRunRef.current;
    listBusyRef.current = true;
    loadMoreBlockedRef.current = false;
    setLoadMoreBlocked(false);
    setRotating(true);
    setNotice(null);
    try {
      // 只在已经取回的候选池里轮换，不因「换一批」重新消耗搜索额度；翻到底后从头轮换。
      const cursor = poolCursor(cur);
      const offset = cursor >= poolTotal(cur) ? 0 : cursor;
      const data = await xhsRecipesApi.searchByDish(dish, false, offset, PAGE_SIZE);
      if (run !== searchRunRef.current) return;
      applyResult(data);
      scrollRef.current?.scrollTo({ top: 0 });
    } catch (err) {
      if (run !== searchRunRef.current) return;
      setNotice(messageOf(err, '换一批失败，请稍后再试'));
    } finally {
      if (run === searchRunRef.current) {
        setRotating(false);
        listBusyRef.current = false;
      }
    }
  }, [applyResult, dishName]);

  /** 评论独立加载：不阻塞详情正文/图片/视频渲染，成功或失败只影响评论区。 */
  const fetchComments = useCallback(
    async (noteId: string, more: boolean) => {
      const run = ++commentsRunRef.current;
      commentsBusyRef.current = true;
      setCommentsError(null);
      if (more) setCommentsMoreLoading(true);
      else setCommentsLoading(true);
      try {
        const data = await xhsRecipesApi.getNoteComments(noteId, dishName, more);
        if (run !== commentsRunRef.current) return;
        const items = data.items ?? [];
        setComments(items);
        setCommentsTotal(Math.max(data.total ?? 0, items.length));
        setCommentsHasMore(Boolean(data.hasMore));
      } catch (err) {
        if (run !== commentsRunRef.current) return;
        setCommentsError(
          messageOf(err, more ? '更多评论暂时没加载出来，请稍后再试' : '评论暂时没加载出来，请稍后再试'),
        );
      } finally {
        if (run === commentsRunRef.current) {
          commentsBusyRef.current = false;
          if (more) setCommentsMoreLoading(false);
          else setCommentsLoading(false);
        }
      }
    },
    [dishName],
  );

  const loadMoreComments = useCallback(() => {
    const noteId = activeCard?.noteId;
    if (!noteId || commentsBusyRef.current || !commentsHasMore) return;
    void fetchComments(noteId, true);
  }, [activeCard?.noteId, commentsHasMore, fetchComments]);

  /** 详情数据落地：缓存命中和网络返回走同一条路径，保证两种入口表现完全一致。 */
  const applyDetailData = useCallback(
    (data: XhsNoteDetail, card: XhsRecipeCard) => {
      if (data.noteType === 'video' && data.video?.url) enableXhsNoReferrer();
      setDetail(data);
      onNoteViewed?.(data.title || card.title);
      markCardViewed(card.noteId);
      // 旧缓存（拆分前）可能自带评论，先用上；新抓的核心详情不带评论，异步单独拉取
      const preloaded = data.comments ?? [];
      if (preloaded.length > 0) {
        setComments(preloaded);
        setCommentsTotal(preloaded.length);
        setCommentsHasMore(preloaded.length < 60);
      } else if (data.commentsLoaded) {
        // 后端已有评论加载记录（包括确认 0 条），不再重复请求评论接口。
        setCommentsHasMore(false);
      } else {
        void fetchComments(card.noteId, false);
      }
    },
    [fetchComments, markCardViewed, onNoteViewed],
  );

  const openCard = useCallback(
    async (card: XhsRecipeCard) => {
      const run = ++detailRunRef.current;
      commentsRunRef.current += 1;
      commentsBusyRef.current = false;
      setActiveCard(card);
      setView('detail');
      setDetailError(null);
      setViewer(null);
      setSlide(0);
      setVideoFailed(false);
      videoRetriedRef.current = null;
      setTallImageNote(false);
      setComments([]);
      setCommentsTotal(0);
      setCommentsHasMore(false);
      setCommentsLoading(false);
      setCommentsMoreLoading(false);
      setCommentsError(null);
      scrollRef.current?.scrollTo({ top: 0 });

      // 0ms 秒开：详情已在本地（含后台预取结果）时同步渲染，没有任何 loading 闪烁。
      const cachedDetail = xhsRecipesApi.peekNoteDetailCache(card.noteId);
      if (cachedDetail) {
        setDetailLoading(false);
        applyDetailData(cachedDetail, card);
        return;
      }

      setDetail(null);
      setDetailLoading(true);
      try {
        // 若后台预取还在进行中，这里会复用同一个 in-flight Promise，等待时间大幅缩短。
        const data = await xhsRecipesApi.getNoteDetail(card.noteId, dishName);
        if (run !== detailRunRef.current) return;
        applyDetailData(data, card);
      } catch (err) {
        if (run !== detailRunRef.current) return;
        setDetailError(messageOf(err, '加载小红书做法失败，请稍后再试'));
      } finally {
        if (run === detailRunRef.current) setDetailLoading(false);
      }
    },
    [applyDetailData, dishName],
  );

  const backToList = useCallback(() => {
    detailRunRef.current += 1;
    commentsRunRef.current += 1;
    commentsBusyRef.current = false;
    setCommentsLoading(false);
    setCommentsMoreLoading(false);
    setView('list');
    setViewer(null);
    scrollRef.current?.scrollTo({ top: 0 });
  }, []);

  const importCurrentNote = useCallback(async () => {
    if (!detail || importing) return;
    setImporting(true);
    setImportNotice(null);
    try {
      const res = await xhsRecipesApi.importBoardNote(detail.noteId);
      setImportNotice(res.notice || (res.duplicate ? '已在你的菜谱池中' : '已加入你的菜谱池'));
      onImported?.(detail.noteId, res.duplicate, res.item?.name);
    } catch (err) {
      setImportNotice(messageOf(err, '加入菜谱池失败，请稍后再试'));
    } finally {
      setImporting(false);
    }
  }, [detail, importing, onImported]);

  // 打开 / 换菜：重置并自动搜索
  useEffect(() => {
    if (!open) return;
    searchRunRef.current += 1;
    detailRunRef.current += 1;
    commentsRunRef.current += 1;
    commentsBusyRef.current = false;
    listBusyRef.current = false;
    applyResult(null);
    setView('list');
    setError(null);
    setNotice(null);
    setLoadingMore(false);
    loadMoreBlockedRef.current = false;
    setLoadMoreBlocked(false);
    setRotating(false);
    setTypeFilter('all');
    setDetail(null);
    setDetailError(null);
    setDetailLoading(false);
    setActiveCard(null);
    setLoading(false);
    setViewer(null);
    setSlide(0);
    setVideoFailed(false);
    videoRetriedRef.current = null;
    setTallImageNote(false);
    setComments([]);
    setCommentsTotal(0);
    setCommentsHasMore(false);
    setCommentsLoading(false);
    setCommentsMoreLoading(false);
    setCommentsError(null);
    setImporting(false);
    setImportNotice(null);
    scrollRef.current?.scrollTo({ top: 0 });
    if (initialNote) {
      void openCard(initialNote);
    } else {
      void runSearch(false);
    }
  }, [open, dishName, initialNote, runSearch, applyResult, openCard]);

  /**
   * 列表返回后静默预取「后端已确认缓存」的详情（card.detailCached === true）。
   * 只碰后端已有缓存，绝不触发上游抓小红书；列表返回即刻并发 3 张、按 80ms 错峰推进前 6 张。
   */
  useEffect(() => {
    if (!open || !result) return;
    const dish = dishName.trim();
    const targets = result.cards
      .filter((card) => card.detailCached && !xhsRecipesApi.peekNoteDetailCache(card.noteId))
      .slice(0, 6)
      .map((card) => card.noteId);
    if (targets.length === 0) return;
    let cancelled = false;
    const timers: number[] = [];
    targets.forEach((noteId, index) => {
      const timer = window.setTimeout(
        () => {
          if (cancelled) return;
          xhsRecipesApi.prefetchNoteDetail(noteId, dish || undefined);
        },
        PREFETCH_DELAY_MS + Math.floor(index / PREFETCH_CONCURRENCY) * PREFETCH_STAGGER_MS,
      );
      timers.push(timer);
    });
    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [open, result, dishName]);

  // 视频详情展示期间临时去掉文档 Referer，CDN 才放行视频流
  useEffect(() => {
    if (!open || view !== 'detail' || detail?.noteType !== 'video' || !detail.video?.url) return;
    enableXhsNoReferrer();
    return () => {
      disableXhsNoReferrer();
    };
  }, [open, view, detail?.noteId, detail?.noteType, detail?.video?.url]);

  // 关闭时让进行中的请求结果失效
  useEffect(() => {
    if (open) return;
    searchRunRef.current += 1;
    detailRunRef.current += 1;
    commentsRunRef.current += 1;
    commentsBusyRef.current = false;
    listBusyRef.current = false;
  }, [open]);

  // 超长截图若有完整正文，正文优先展示，避免裁切长图挡住做法。
  useEffect(() => {
    const firstImage = detail?.noteType !== 'video' ? detail?.images?.[0]?.url : null;
    if (!firstImage) {
      setTallImageNote(false);
      return;
    }
    let cancelled = false;
    const probe = new Image();
    probe.onload = () => {
      if (cancelled) return;
      setTallImageNote(probe.naturalWidth > 0 && probe.naturalHeight / probe.naturalWidth >= 8);
    };
    probe.onerror = () => {
      if (!cancelled) setTallImageNote(false);
    };
    probe.src = firstImage;
    return () => {
      cancelled = true;
    };
  }, [detail?.noteType, detail?.images]);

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

  // 打开大图或切图时回到 100%、重置滑动偏移并同步详情页轮播位置
  useEffect(() => {
    if (viewer === null) {
      setViewerSwipeX(0);
      viewerTouchRef.current = null;
      return;
    }
    setViewerZoom(1);
    setViewerSwipeX(0);
    setSlide(viewer);
    const frame = window.requestAnimationFrame(() => {
      viewerScrollRef.current?.scrollTo({ top: 0, left: 0 });
      const gallery = galleryRef.current;
      if (gallery && gallery.clientWidth > 0) {
        gallery.scrollTo({ left: viewer * gallery.clientWidth });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [viewer]);

  // Esc：大图 -> 详情 -> 关闭抽屉；大图打开时支持键盘左右切图
  useEffect(() => {
    if (!open) return;
    const imageCount = detail?.noteType !== 'video' ? (detail?.images?.length ?? 0) : 0;
    const onKeyDown = (event: KeyboardEvent) => {
      if (viewer !== null && imageCount > 1) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          setViewer((viewer + imageCount - 1) % imageCount);
          return;
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          setViewer((viewer + 1) % imageCount);
          return;
        }
      }
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (viewer !== null) {
        setViewer(null);
        return;
      }
      if (view === 'detail') {
        if (initialNote) onClose();
        else backToList();
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, view, viewer, detail?.noteType, detail?.images?.length, onClose, backToList, initialNote]);

  // 当前弹层层级：列表 1 -> 做法详情 2 -> 大图预览 3；榜单直达无列表层，详情 1 -> 大图 2。
  const overlayDepth = !open
    ? 0
    : initialNote
      ? viewer !== null
        ? 2
        : 1
      : viewer !== null
        ? 3
        : view === 'detail'
          ? 2
          : 1;

  // APK 系统返回 / 左滑返回：按 history 栈逐级退回（大图 -> 详情 -> 备选列表 -> 关闭抽屉），不把底层网页翻走。
  useHistoryOverlay(overlayDepth, 'xhs-sheet', (targetDepth) => {
    if (initialNote) {
      if (targetDepth >= 1) {
        setViewer(null);
        return;
      }
      onClose();
      return;
    }
    if (targetDepth >= 2) {
      setViewer(null);
      return;
    }
    if (targetDepth === 1) {
      backToList();
      return;
    }
    onClose();
  });

  const searchSlow = useSlowHint(loading && !result, 3500);
  const detailSlow = useSlowHint(detailLoading && !detail, 3500);

  if (!open) return null;

  const dish = dishName.trim();
  const boardEntry = Boolean(initialNote);
  const heading = dish || initialNote?.title || '小红书笔记';
  const detailImages = detail?.images ?? [];
  const fallbackUrl = result?.fallbackSearchUrl || xhsSearchUrl(dish);
  const hasFallback = Boolean(fallbackIngredients?.trim() || fallbackSteps?.trim());
  const originalUrl = detail?.sourceUrl || activeCard?.sourceUrl || null;

  const rawCards = result?.cards ?? [];
  const visibleCards =
    typeFilter === 'all'
      ? rawCards
      : rawCards.filter((card) => (typeFilter === 'video' ? card.noteType === 'video' : card.noteType !== 'video'));
  const cursor = result ? poolCursor(result) : 0;
  const total = result ? poolTotal(result) : 0;
  const canLoadMore =
    result !== null && rawCards.length > 0 && cursor < total && result.hasMore !== false;
  const listBusy = loading || loadingMore || rotating;

  const video = detail?.video ?? null;
  const poster = detailImages[0]?.url ?? null;
  const videoSrc = normalizeVideoUrl(video?.url);
  const videoPlayable = detail?.noteType === 'video' && Boolean(videoSrc) && !videoFailed;
  const tallTextFirst = Boolean(
    detail && detail.noteType !== 'video' && tallImageNote && detail.content.trim(),
  );

  /**
   * 视频播放失败（CDN 拒绝 Referer 403 / 签名链接超过 t= 过期 403）：
   * 静默向后端强制刷新一次详情拿最新签名链接，成功后用新链接重载 <video>；仍失败则降级为「打开原笔记观看视频」。
   */
  const handleVideoError = async () => {
    const noteId = detail?.noteId || activeCard?.noteId || '';
    if (!noteId || videoRetriedRef.current === noteId) {
      setVideoFailed(true);
      return;
    }
    videoRetriedRef.current = noteId;
    const run = detailRunRef.current;
    const prevUrl = normalizeVideoUrl(detail?.video?.url);
    try {
      const data = await xhsRecipesApi.getNoteDetail(noteId, dishName, true);
      if (run !== detailRunRef.current) return;
      const nextUrl = normalizeVideoUrl(data.video?.url);
      if (!nextUrl || nextUrl === prevUrl) {
        setVideoFailed(true);
        return;
      }
      enableXhsNoReferrer();
      setDetail(data);
      setVideoFailed(false);
    } catch {
      if (run !== detailRunRef.current) return;
      setVideoFailed(true);
    }
  };

  const handleGalleryScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    if (el.clientWidth <= 0) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    setSlide(Math.min(Math.max(next, 0), Math.max(detailImages.length - 1, 0)));
  };

  const handleListScroll = (event: UIEvent<HTMLDivElement>) => {
    if (view !== 'list' || !canLoadMore || loadMoreBlockedRef.current) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 200) void loadMore(false);
  };

  // 候选不足一屏时容器没有可滚动距离，scroll 事件不会触发；用滚轮/上滑手势兜底。
  const handleListWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (view !== 'list' || !canLoadMore || loadMoreBlockedRef.current || event.deltaY <= 0) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 200) void loadMore(false);
  };

  const handleListTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    listTouchStartY.current = event.touches[0]?.clientY ?? null;
  };

  const handleListTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const startY = listTouchStartY.current;
    listTouchStartY.current = null;
    if (view !== 'list' || !canLoadMore || loadMoreBlockedRef.current || startY == null) return;
    const endY = event.changedTouches[0]?.clientY;
    if (endY == null || startY - endY < 48) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 200) void loadMore(false);
  };

  const handleCommentsScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    if (commentsHasMore && !commentsBusyRef.current && el.scrollHeight - el.scrollTop - el.clientHeight <= 80) {
      loadMoreComments();
    }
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
        aria-label={`${heading}的小红书做法`}
        className="media-sheet-panel bg-canvas text-ink relative flex max-h-[92dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[28px] shadow-[0_-18px_50px_rgba(15,23,42,0.18)]"
      >
        <div className="bg-line mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full" />

        <div className="flex items-start justify-between gap-2 px-4 pt-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-ink truncate text-[15px] font-semibold">{heading}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
              <span className="bg-brand-soft text-brand-ink inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium" data-testid="xhs-sheet-entry">
                <BookOpen size={12} />
                {boardEntry ? '小红书榜单' : '小红书做法'}
              </span>
              {view === 'list' && result?.stale ? (
                <span className="bg-warn-soft text-warn rounded-full px-2 py-0.5">结果稍旧</span>
              ) : null}
              {view === 'detail' && detail?.stale ? (
                <span className="bg-warn-soft text-warn rounded-full px-2 py-0.5">内容稍旧</span>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {view === 'list' ? (
              <button
                type="button"
                aria-label="刷新小红书做法"
                title="刷新（24 小时内限一次）"
                disabled={listBusy}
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

        <div
          ref={scrollRef}
          data-testid="xhs-sheet-scroll"
          onScroll={handleListScroll}
          onWheel={handleListWheel}
          onTouchStart={handleListTouchStart}
          onTouchEnd={handleListTouchEnd}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]"
        >
          {view === 'list' ? (
            <>
              {loading && !result ? (
                <div className="flex flex-col gap-2.5">
                  <p
                    data-testid="xhs-search-loading"
                    className="text-secondary flex items-center gap-1.5 text-[13px]"
                  >
                    <Loader2 size={14} className="animate-spin" />
                    {searchSlow
                      ? '首次抓取中，小红书响应稍慢，请继续等待（最多 60 秒，不会中断）'
                      : '正在搜索小红书做法（首次抓取中，约需 3～5 秒，之后再次查看即可秒开）'}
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
                  <button
                    type="button"
                    data-testid="xhs-search-retry"
                    onClick={() => void runSearch(false)}
                    className="pill min-h-11 w-full justify-center text-[13px] font-medium"
                  >
                    <RefreshCw size={14} />
                    刷新重试
                  </button>
                  {fallbackBlock}
                  {externalButton(fallbackUrl)}
                </div>
              ) : null}

              {result ? (
                <>
                  {notice ? (
                    <p
                      role="status"
                      data-testid="xhs-notice"
                      className="bg-warn-soft text-warn mb-2.5 rounded-[14px] px-3 py-2 text-[13px]"
                    >
                      {notice}
                    </p>
                  ) : null}

                  {rawCards.length === 0 ? (
                    <div className="flex flex-col gap-3">
                      <p className="text-secondary py-2 text-center text-[13px]">
                        没有找到这道菜的小红书做法
                      </p>
                      {fallbackBlock}
                      {externalButton(fallbackUrl)}
                    </div>
                  ) : (
                    <>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-muted text-[12px]" data-testid="xhs-list-count">
                          已显示 {rawCards.length} 条
                        </span>
                        <button
                          type="button"
                          data-testid="xhs-rotate"
                          disabled={listBusy}
                          onClick={() => void rotateBatch()}
                          className="pill h-8 gap-1 px-3 text-[12px]"
                        >
                          <RefreshCw size={13} className={rotating ? 'animate-spin' : ''} />
                          {rotating ? '换一批中' : '换一批'}
                        </button>
                      </div>

                      <div
                        className="mb-2.5 flex items-center gap-1.5"
                        role="group"
                        aria-label="按笔记类型筛选"
                      >
                        {FILTERS.map((item) => {
                          const active = typeFilter === item.key;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              data-testid={`xhs-filter-${item.key}`}
                              aria-pressed={active}
                              onClick={() => setTypeFilter(item.key)}
                              className={
                                active
                                  ? 'pill pill--solid h-8 px-3 text-[12px]'
                                  : 'pill h-8 px-3 text-[12px]'
                              }
                            >
                              {item.label}
                            </button>
                          );
                        })}
                        {typeFilter !== 'all' ? (
                          <span className="text-muted ml-auto text-[12px]" data-testid="xhs-filter-count">
                            {visibleCards.length} 条
                          </span>
                        ) : null}
                      </div>

                      {visibleCards.length === 0 ? (
                        <p className="text-secondary bg-surface-2 rounded-[14px] px-3 py-4 text-center text-[13px]">
                          {typeFilter === 'video' ? '这一批里没有视频笔记' : '这一批里没有图文笔记'}
                          {canLoadMore ? '，继续上滑或点击加载下一批' : '，可以点「换一批」看看'}
                        </p>
                      ) : (
                        <div className="flex flex-col gap-2.5" data-testid="xhs-card-list">
                          {visibleCards.map((card) => {
                            const isVideo = card.noteType === 'video';
                            return (
                              <button
                                key={card.noteId}
                                type="button"
                                data-testid="xhs-card"
                                data-note-id={card.noteId}
                                data-note-type={isVideo ? 'video' : 'normal'}
                                onClick={() => void openCard(card)}
                                className="bg-surface-2 flex w-full items-stretch gap-3 rounded-[18px] p-2.5 text-left transition-transform duration-150 active:scale-[0.99]"
                              >
                                <span className="relative block h-[132px] w-[99px] shrink-0">
                                  {card.coverUrl ? (
                                    <img
                                      src={card.coverUrl}
                                      alt=""
                                      loading="lazy"
                                      onError={handleImgError}
                                      className="bg-surface h-full w-full rounded-[14px] object-cover"
                                    />
                                  ) : (
                                    <span className="bg-surface text-muted grid h-full w-full place-items-center rounded-[14px]">
                                      <BookOpen size={22} strokeWidth={1.7} />
                                    </span>
                                  )}
                                  <span
                                    className={
                                      isVideo
                                        ? 'absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-full bg-black/65 px-1.5 py-0.5 text-[11px] font-medium text-white'
                                        : 'text-ink absolute bottom-1.5 left-1.5 inline-flex items-center rounded-full bg-white/85 px-1.5 py-0.5 text-[11px] font-medium'
                                    }
                                  >
                                    {isVideo ? <Play size={10} fill="currentColor" /> : null}
                                    {isVideo ? '视频' : '图文'}
                                  </span>
                                </span>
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
                                    <span className="ml-auto inline-flex shrink-0 items-center gap-1">
                                      {card.viewed ? (
                                        <span
                                          className="text-brand inline-flex items-center"
                                          title="看过"
                                          aria-label="看过"
                                          data-testid={`xhs-card-viewed-${card.noteId}`}
                                        >
                                          <Eye size={13} strokeWidth={2} />
                                        </span>
                                      ) : null}
                                      {card.detailCached ? (
                                        <span
                                          className="bg-surface-2/80 text-muted inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] leading-none font-semibold"
                                          title="已缓存"
                                          aria-label="已缓存"
                                          data-testid={`xhs-card-cached-${card.noteId}`}
                                        >
                                          L
                                        </span>
                                      ) : null}
                                    </span>
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {loadingMore ? (
                        <div
                          data-testid="xhs-loading-more"
                          className="text-secondary flex items-center justify-center gap-1.5 py-3 text-[12px]"
                        >
                          <Loader2 size={13} className="animate-spin" />
                          正在加载更多结果
                        </div>
                      ) : null}
                      {!loadingMore && canLoadMore ? (
                        <button
                          type="button"
                          data-testid="xhs-load-more"
                          onClick={() => void loadMore(true)}
                          className="text-muted flex min-h-11 w-full items-center justify-center py-2 text-center text-[12px] active:opacity-60"
                        >
                          {loadMoreBlocked ? '加载失败，点击重试' : '继续上滑或点击加载更多'}
                        </button>
                      ) : null}
                    </>
                  )}
                </>
              ) : null}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                {boardEntry ? (
                  <button
                    type="button"
                    onClick={onClose}
                    className="pill h-9 gap-1 px-3 text-[12px]"
                    data-testid="xhs-detail-close"
                  >
                    <X size={14} />
                    关闭
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={backToList}
                    className="pill h-9 gap-1 px-3 text-[12px]"
                  >
                    <ChevronLeft size={14} />
                    返回备选
                  </button>
                )}
                {originalUrl ? (
                  <button
                    type="button"
                    onClick={() => openExternal(originalUrl)}
                    className="pill h-9 gap-1 px-3 text-[12px]"
                  >
                    <ExternalLink size={13} />
                    打开原笔记
                  </button>
                ) : null}
              </div>

              {detailLoading && !detail ? (
                <div className="mt-3 flex flex-col gap-3">
                  {/* 先用卡片自带的标题/封面/作者撑起首屏，彻底消灭纯白屏感。 */}
                  {activeCard ? (
                    <div
                      data-testid="xhs-detail-skeleton"
                      className="bg-surface-2 flex items-stretch gap-3 rounded-[18px] p-2.5"
                    >
                      {activeCard.coverUrl ? (
                        <img
                          src={activeCard.coverUrl}
                          alt=""
                          onError={handleImgError}
                          className="bg-surface h-[132px] w-[99px] shrink-0 rounded-[14px] object-cover"
                        />
                      ) : (
                        <span className="bg-surface text-muted grid h-[132px] w-[99px] shrink-0 place-items-center rounded-[14px]">
                          <BookOpen size={22} strokeWidth={1.7} />
                        </span>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col py-0.5">
                        <p className="text-ink line-clamp-2 text-[15px] leading-snug font-medium">
                          {activeCard.title}
                        </p>
                        <p className="text-muted mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-1.5 text-[12px]">
                          <span className="truncate">{activeCard.authorName || '小红书用户'}</span>
                          <span className="inline-flex shrink-0 items-center gap-0.5">
                            <Heart size={12} />
                            {formatLikes(activeCard.likesCount)}
                          </span>
                        </p>
                      </div>
                    </div>
                  ) : null}
                  <div className="flex flex-col items-center gap-2 py-6 text-center">
                    <Loader2 size={18} className="animate-spin text-secondary" />
                    <p data-testid="xhs-detail-loading" className="text-secondary text-[13px]">
                      {detailSlow
                        ? '首次抓取中，正在等待小红书返回正文与媒体，请继续等待（最多 60 秒，不会中断）'
                        : '正在加载笔记图片/视频与正文（首次抓取中，评论稍后单独加载）'}
                    </p>
                  </div>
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
                  {detail.noteType === 'video' ? (
                    videoPlayable ? (
                      <div className="relative overflow-hidden rounded-[18px]">
                        <video
                          key={videoSrc}
                          data-testid="xhs-video"
                          src={videoSrc}
                          poster={poster ?? undefined}
                          controls
                          playsInline
                          preload="metadata"
                          onError={() => void handleVideoError()}
                          className="h-[min(52dvh,400px)] w-full bg-black object-contain"
                        />
                        {video && video.durationSeconds > 0 ? (
                          <span className="absolute top-2.5 right-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[12px] text-white">
                            {formatDuration(video.durationSeconds)}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {poster ? (
                          <button
                            type="button"
                            aria-label="打开原笔记观看视频"
                            onClick={() => originalUrl && openExternal(originalUrl)}
                            className="relative block overflow-hidden rounded-[18px]"
                          >
                            <img
                              src={poster}
                              alt={`${detail.title} 视频封面`}
                              loading="eager"
                              onError={handleImgError}
                              className="bg-surface-2 h-[min(52dvh,400px)] w-full object-contain"
                            />
                            <span className="absolute inset-0 grid place-items-center">
                              <span className="grid size-12 place-items-center rounded-full bg-black/55 text-white">
                                <Play size={22} fill="currentColor" />
                              </span>
                            </span>
                          </button>
                        ) : (
                          <div className="bg-surface-2 text-muted flex h-40 flex-col items-center justify-center gap-1 rounded-[18px] text-[13px]">
                            <Play size={24} strokeWidth={1.7} />
                            暂无视频封面
                          </div>
                        )}
                        <p className="text-secondary bg-surface-2 rounded-[14px] px-3 py-2 text-[13px]">
                          视频暂时无法在站内播放，可查看封面或点右上角打开原笔记。
                        </p>
                      </div>
                    )
                  ) : detailImages.length > 0 ? (
                    <div className={`flex flex-col gap-1.5${tallTextFirst ? ' order-5' : ''}`}>
                      <div className="relative overflow-hidden rounded-[18px]">
                        <div
                          ref={galleryRef}
                          data-testid="xhs-gallery"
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
                              className="bg-surface-2 block w-full shrink-0 snap-center overflow-y-auto overscroll-contain"
                              style={{
                                maxHeight: 'min(62dvh, 560px)',
                                scrollbarWidth: 'thin',
                                overscrollBehaviorX: 'auto',
                              }}
                            >
                              <img
                                src={image.url}
                                alt={`${detail.title} 图片 ${index + 1}`}
                                loading={index < 3 ? 'eager' : 'lazy'}
                                decoding="async"
                                onError={handleImgError}
                                className="block h-auto w-full"
                              />
                            </button>
                          ))}
                        </div>
                        <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[12px] text-white">
                          {slide + 1}/{detailImages.length}
                        </span>
                      </div>
                      <p className="text-muted text-center text-[12px]">长图可上下滑动，点击放大查看</p>
                      {tallTextFirst ? (
                        <p
                          data-testid="xhs-detail-long-image-note"
                          className="text-muted text-center text-[12px]"
                        >
                          原帖长图边缘可能被裁切，完整做法见上方正文
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="bg-surface-2 text-muted flex h-28 flex-col items-center justify-center gap-1 rounded-[18px] text-[13px]">
                      <BookOpen size={22} strokeWidth={1.7} />
                      这篇笔记没有图片
                    </div>
                  )}

                  <div className={tallTextFirst ? 'order-1' : undefined}>
                    <h3 className="text-ink text-[15px] leading-snug font-semibold">{detail.title}</h3>
                    <p className="text-muted mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                      <span>{detail.authorName || '小红书用户'}</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Heart size={12} />
                        {formatLikes(detail.likesCount)}
                      </span>
                      <span className="bg-brand-soft text-brand-ink rounded-full px-1.5 py-0.5">
                        {detail.noteType === 'video' ? '视频' : '图文'}
                      </span>
                    </p>
                  </div>

                  {detail.tags.length > 0 ? (
                    <div className={`flex flex-wrap gap-1.5${tallTextFirst ? ' order-2' : ''}`}>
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

                  <div className={`flex flex-col gap-1.5${tallTextFirst ? ' order-3' : ''}`}>
                    <button
                      type="button"
                      data-testid="xhs-detail-import"
                      onClick={() => void importCurrentNote()}
                      disabled={importing}
                      className="pill pill--solid min-h-11 w-full justify-center gap-1.5 text-[13px] font-medium disabled:opacity-50"
                    >
                      {importing ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : importNotice?.includes('已') ? (
                        <Check size={14} />
                      ) : (
                        <Plus size={14} />
                      )}
                      {importing ? '正在加入' : '加入我的菜谱池'}
                    </button>
                    {importNotice ? (
                      <p
                        role="status"
                        data-testid="xhs-detail-import-notice"
                        className="text-secondary text-center text-[12px]"
                      >
                        {importNotice}
                      </p>
                    ) : null}
                  </div>

                  {detail.content.trim() ? (
                    <div
                      data-testid="xhs-detail-content"
                      className={tallTextFirst ? 'bg-surface order-4 rounded-[16px] p-3' : undefined}
                    >
                      <p className="text-ink text-[15px] leading-relaxed break-words whitespace-pre-line">
                        {detail.content}
                      </p>
                    </div>
                  ) : (
                    <p className="text-secondary text-[13px]">
                      原作者没有写正文，可以查看图片或打开原笔记。
                    </p>
                  )}

                  <section
                    data-testid="xhs-comments-section"
                    className={`mt-1 flex flex-col gap-3 border-t border-[color:var(--glass-hairline)] pt-3${tallTextFirst ? ' order-6' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-ink flex items-center gap-1.5 text-[15px] font-semibold">
                        <MessageCircle size={15} />
                        评论
                      </h4>
                      {commentsTotal > 0 ? (
                        <span className="text-muted text-[12px]" data-testid="xhs-comments-count">
                          {commentsTotal > comments.length
                            ? `已显示 ${comments.length} / 共 ${commentsTotal} 条`
                            : `共 ${commentsTotal} 条`}
                        </span>
                      ) : null}
                    </div>
                    {commentsLoading ? (
                      <p
                        data-testid="xhs-comments-loading"
                        className="text-secondary flex items-center gap-1.5 text-[13px]"
                      >
                        <Loader2 size={13} className="animate-spin" />
                        正在单独加载评论，不影响上方正文查看…
                      </p>
                    ) : null}
                    {!commentsLoading && comments.length === 0 && !commentsError ? (
                      <p className="text-secondary text-[13px]">这篇笔记没有可显示的评论</p>
                    ) : null}
                    {!commentsLoading && comments.length === 0 && commentsError ? (
                      <div className="flex flex-col items-start gap-2">
                        <p className="text-secondary text-[13px]">{commentsError}</p>
                        <button
                          type="button"
                          data-testid="xhs-comments-retry"
                          onClick={() => activeCard && void fetchComments(activeCard.noteId, false)}
                          className="pill h-9 gap-1 px-3 text-[12px]"
                        >
                          <RefreshCw size={13} />
                          重新加载评论
                        </button>
                      </div>
                    ) : null}
                    {comments.length > 0 ? (
                      <div
                        data-testid="xhs-comments"
                        onScroll={handleCommentsScroll}
                        className="flex max-h-[46dvh] flex-col gap-4 overflow-y-auto overscroll-contain pr-1"
                        style={{ scrollbarWidth: 'thin' }}
                      >
                        {comments.map((comment) => (
                          <CommentItem key={comment.id} comment={comment} />
                        ))}
                        {commentsError ? (
                          <p className="text-secondary text-[12px]" role="status">
                            {commentsError}
                          </p>
                        ) : null}
                        {commentsHasMore ? (
                          <button
                            type="button"
                            data-testid="xhs-comments-more"
                            disabled={commentsMoreLoading}
                            onClick={loadMoreComments}
                            className="pill mx-auto h-9 shrink-0 gap-1 px-4 text-[12px]"
                          >
                            {commentsMoreLoading ? <Loader2 size={13} className="animate-spin" /> : null}
                            {commentsMoreLoading ? '正在加载更多评论' : '查看更多评论'}
                          </button>
                        ) : comments.length >= 5 ? (
                          <p className="text-muted text-center text-[12px]">已显示全部评论</p>
                        ) : null}
                      </div>
                    ) : null}
                  </section>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {viewer !== null && detail?.noteType !== 'video' && detailImages[viewer] ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="查看大图"
          onClick={() => setViewer(null)}
          className="fixed inset-0 z-[95] flex flex-col bg-black/95 text-white select-none"
        >
          <div
            className="relative z-10 flex shrink-0 items-center justify-between px-4 py-3 text-white"
            style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
            onClick={(event) => event.stopPropagation()}
          >
            <span className="text-[13px] tabular-nums">
              {viewer + 1} / {detailImages.length}
            </span>
            <button
              type="button"
              aria-label="关闭大图"
              onClick={() => setViewer(null)}
              className="grid size-9 place-items-center rounded-full bg-white/15 hover:bg-white/25"
            >
              <X size={17} />
            </button>
          </div>
          <div className="relative min-h-0 flex-1">
            {detailImages.length > 1 ? (
              <>
                <button
                  type="button"
                  aria-label="上一张"
                  onClick={(event) => {
                    event.stopPropagation();
                    setViewer((viewer + detailImages.length - 1) % detailImages.length);
                  }}
                  className="hidden sm:grid absolute top-1/2 left-4 z-10 size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25"
                >
                  <ChevronLeft size={22} />
                </button>
                <button
                  type="button"
                  aria-label="下一张"
                  onClick={(event) => {
                    event.stopPropagation();
                    setViewer((viewer + 1) % detailImages.length);
                  }}
                  className="hidden sm:grid absolute top-1/2 right-4 z-10 size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25"
                >
                  <ChevronRight size={22} />
                </button>
              </>
            ) : null}
            <div
              ref={viewerScrollRef}
              data-testid="xhs-viewer-scroll"
              className={`h-full w-full overscroll-contain ${viewerZoom > 1 ? 'overflow-auto' : 'overflow-hidden'}`}
              style={{ touchAction: viewerZoom > 1 ? 'pan-x pan-y pinch-zoom' : 'pan-y' }}
              onTouchStart={(event) => {
                if (detailImages.length <= 1 || viewerZoom > 1.01 || event.touches.length !== 1) {
                  viewerTouchRef.current = null;
                  return;
                }
                const t = event.touches[0];
                viewerTouchRef.current = {
                  startX: t.clientX,
                  startY: t.clientY,
                  startTime: Date.now(),
                  locked: null,
                  dx: 0,
                };
              }}
              onTouchMove={(event) => {
                const st = viewerTouchRef.current;
                if (!st || event.touches.length !== 1) return;
                const t = event.touches[0];
                const dx = t.clientX - st.startX;
                const dy = t.clientY - st.startY;
                if (st.locked === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
                  st.locked = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'h' : 'v';
                }
                if (st.locked === 'h') {
                  st.dx = dx;
                  setViewerSwipeX(dx);
                }
              }}
              onTouchEnd={() => {
                const st = viewerTouchRef.current;
                viewerTouchRef.current = null;
                if (!st || st.locked !== 'h') {
                  setViewerSwipeX(0);
                  return;
                }
                const elapsed = Date.now() - st.startTime;
                const triggered = Math.abs(st.dx) >= 50 || (Math.abs(st.dx) >= 24 && elapsed < 260);
                setViewerSwipeX(0);
                if (triggered && detailImages.length > 1) {
                  if (st.dx < 0) setViewer((viewer + 1) % detailImages.length);
                  else setViewer((viewer + detailImages.length - 1) % detailImages.length);
                }
              }}
              onTouchCancel={() => {
                viewerTouchRef.current = null;
                setViewerSwipeX(0);
              }}
            >
              <div
                className="flex min-h-full min-w-full items-center justify-center p-2"
                style={
                  viewerSwipeX !== 0
                    ? { transform: `translate3d(${viewerSwipeX}px, 0, 0)` }
                    : { transform: 'translate3d(0, 0, 0)', transition: 'transform 180ms ease-out' }
                }
              >
                <img
                  src={detailImages[viewer].url}
                  alt={`${detail?.title ?? ''} 图片 ${viewer + 1}`}
                  data-testid="xhs-viewer-image"
                  draggable={false}
                  onClick={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    setViewerZoom((z) => (z > 1 ? 1 : 2));
                  }}
                  className={
                    viewerZoom > 1
                      ? 'block h-auto max-w-none shrink-0'
                      : 'block max-h-[calc(100dvh-136px)] max-w-full h-auto w-auto object-contain'
                  }
                  style={
                    viewerZoom > 1
                      ? { width: `min(${viewerZoom * 100}%, ${viewerZoom * 900}px)` }
                      : undefined
                  }
                />
              </div>
            </div>
          </div>
          <div
            className="relative z-10 flex shrink-0 items-center justify-center gap-3 px-4 py-3"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
            onClick={(event) => event.stopPropagation()}
          >
            {detailImages.length > 1 ? (
              <button
                type="button"
                aria-label="上一张"
                onClick={() => setViewer((viewer + detailImages.length - 1) % detailImages.length)}
                className="grid size-10 place-items-center rounded-full bg-white/15 hover:bg-white/25"
              >
                <ChevronLeft size={20} />
              </button>
            ) : null}
            <button
              type="button"
              aria-label="缩小图片"
              disabled={viewerZoom <= 1}
              onClick={() => setViewerZoom((value) => Math.max(1, Math.round((value - 0.5) * 10) / 10))}
              className="grid size-10 place-items-center rounded-full bg-white/15 text-[20px] hover:bg-white/25 disabled:opacity-35"
            >
              −
            </button>
            <span data-testid="xhs-viewer-zoom" className="w-14 text-center text-[13px] tabular-nums">
              {Math.round(viewerZoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="放大图片"
              disabled={viewerZoom >= 4}
              onClick={() => setViewerZoom((value) => Math.min(4, Math.round((value + 0.5) * 10) / 10))}
              className="grid size-10 place-items-center rounded-full bg-white/15 text-[20px] hover:bg-white/25 disabled:opacity-35"
            >
              +
            </button>
            {detailImages.length > 1 ? (
              <button
                type="button"
                aria-label="下一张"
                onClick={() => setViewer((viewer + 1) % detailImages.length)}
                className="grid size-10 place-items-center rounded-full bg-white/15 hover:bg-white/25"
              >
                <ChevronRight size={20} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
