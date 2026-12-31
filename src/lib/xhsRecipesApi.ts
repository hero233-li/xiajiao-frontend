import { request } from './api';

/** 搜索/详情核心通常 3~5 秒（首次抓取或平台变慢时会久一些）；保持 60 秒超时，绝不在 4~5 秒主动取消。 */
const XHS_TIMEOUT_MS = 60_000;

export interface XhsRecipeCard {
  noteId: string;
  title: string;
  authorName: string;
  likesCount: number;
  noteType: string;
  coverUrl: string | null;
  sourceUrl: string | null;
  detailCached: boolean;
  /** 当前用户打开过这条笔记（旧版后端与榜单卡不提供）。 */
  viewed?: boolean;
}

export interface XhsSearchResult {
  queryKey: string;
  dishName: string;
  keyword: string;
  fromCache: boolean;
  stale: boolean;
  fetchedAt: string | null;
  fallbackSearchUrl: string;
  cards: XhsRecipeCard[];
  offset: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface XhsRecipeImage {
  url: string;
  sourceUrl: string | null;
  mediaKey: string;
}

export interface XhsNoteVideo {
  url: string;
  durationSeconds: number;
  width: number;
  height: number;
}

export interface XhsNoteCommentReply {
  id: string;
  authorName: string;
  authorAvatar: string | null;
  content: string;
  likesCount: number;
  createTime: number;
  ipLocation: string;
  isAuthor: boolean;
}

export interface XhsNoteComment {
  id: string;
  authorName: string;
  authorAvatar: string | null;
  content: string;
  likesCount: number;
  createTime: number;
  ipLocation: string;
  replyCount: number;
  replies: XhsNoteCommentReply[];
}

export interface XhsNoteDetail {
  noteId: string;
  title: string;
  authorName: string;
  likesCount: number;
  noteType: string;
  content: string;
  tags: string[];
  images: XhsRecipeImage[];
  sourceUrl: string | null;
  fromCache: boolean;
  stale: boolean;
  detailFetchedAt: string | null;
  fallbackSearchUrl: string | null;
  video: XhsNoteVideo | null;
  comments: XhsNoteComment[];
  /** 后端已确认评论加载过（含已确认 0 条评论），无需再单独请求 /comments。 */
  commentsLoaded?: boolean;
}

export interface XhsCommentsResult {
  items: XhsNoteComment[];
  total: number;
  hasMore: boolean;
  fromCache: boolean;
}

export interface XhsBoardCard {
  noteId: string;
  title: string;
  authorName: string;
  noteType: string;
  coverUrl: string | null;
  sourceUrl: string | null;
  detailCached: boolean;
  likesCount: number;
  collectedCount: number;
  commentCount: number;
  shareCount: number;
  heatScore: number;
  publishedAt: number;
  catalogId?: string | null;
  favorite?: boolean;
}

export interface XhsQueueStats {
  loadedTotal: number;
  pendingTotal: number;
  loadedRecipe: number;
  loadedNonRecipe: number;
  totalAuthors: number;
  dueAuthors: number;
}

export interface XhsBoardPage {
  category: string;
  label: string;
  periodKey: string;
  rankingNote: string;
  estimated: boolean;
  refreshedAt: string | null;
  stale: boolean;
  refreshing: boolean;
  message: string | null;
  items: XhsBoardCard[];
  offset: number;
  limit: number;
  total: number;
  hasMore: boolean;
  queueStats?: XhsQueueStats | null;
}

export interface XhsBoardImportResult {
  item: {
    id: string;
    name: string;
    mealType: string;
    tags: string[];
    calories: number;
    prepMinutes: number;
    ingredients: string;
    steps: string;
    favorite: boolean;
  };
  duplicate: boolean;
  missingFields: string[];
  notice: string;
}

/* -------------------------------------------------------------------------- */
/* 前端轻量缓存层：内存 Map + localStorage，读写全部 try/catch 静默降级         */
/* -------------------------------------------------------------------------- */

/** 搜索结果（仅 offset=0）缓存 15 分钟，最多 40 条；详情缓存 60 分钟，最多 60 条。 */
const SEARCH_CACHE_TTL_MS = 15 * 60_000;
const DETAIL_CACHE_TTL_MS = 60 * 60_000;
const SEARCH_CACHE_MAX = 40;
const DETAIL_CACHE_MAX = 60;
/** 单条记录超过该长度就不落 localStorage（只留内存），避免撑爆配额。 */
const MAX_PERSIST_CHARS = 256 * 1024;
const SEARCH_STORAGE_PREFIX = 'xj.xhs.search.';
const DETAIL_STORAGE_PREFIX = 'xj.xhs.note.';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  savedAt: number;
}

const searchMemory = new Map<string, CacheEntry<XhsSearchResult>>();
const detailMemory = new Map<string, CacheEntry<XhsNoteDetail>>();
/** 同一菜名 / noteId 的并发请求只发一次：预取还没返回时用户已点击卡片，直接复用同一个 Promise。 */
const searchInflight = new Map<string, Promise<XhsSearchResult>>();
const detailInflight = new Map<string, Promise<XhsNoteDetail>>();

/** 菜名归一化：去首尾空格、压缩空白、忽略大小写，保证「同名不同写法」命中同一份缓存。 */
function normalizeDishKey(dishName: string): string {
  return (dishName || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function searchCacheKey(dishName: string): string {
  return `${SEARCH_STORAGE_PREFIX}${normalizeDishKey(dishName)}`;
}

function noteCacheKey(noteId: string): string {
  return `${DETAIL_STORAGE_PREFIX}${(noteId || '').trim()}`;
}

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function removeRaw(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* 隐私模式下忽略 */
  }
}

function writeRaw(key: string, value: string): void {
  if (value.length > MAX_PERSIST_CHARS) {
    removeRaw(key);
    return;
  }
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 隐私模式 / 超配额：只留内存缓存，不影响功能 */
  }
}

/** 清理同前缀的过期记录与超量记录（内存里仍热的记录不动），把 localStorage 控制在 max 条内。 */
function pruneStorage<T>(memory: Map<string, CacheEntry<T>>, prefix: string, max: number): void {
  try {
    const now = Date.now();
    const stale: string[] = [];
    const alive: { key: string; savedAt: number }[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(prefix) || memory.has(key)) continue;
      const raw = localStorage.getItem(key);
      let savedAt = 0;
      let expiresAt = 0;
      try {
        const parsed = raw ? (JSON.parse(raw) as Partial<CacheEntry<unknown>>) : null;
        savedAt = typeof parsed?.savedAt === 'number' ? parsed.savedAt : 0;
        expiresAt = typeof parsed?.expiresAt === 'number' ? parsed.expiresAt : 0;
      } catch {
        expiresAt = 0;
      }
      if (expiresAt <= now) stale.push(key);
      else alive.push({ key, savedAt });
    }
    for (const key of stale) localStorage.removeItem(key);
    const budget = Math.max(max - memory.size, 0);
    if (alive.length > budget) {
      alive.sort((a, b) => a.savedAt - b.savedAt);
      for (const item of alive.slice(0, alive.length - budget)) localStorage.removeItem(item.key);
    }
  } catch {
    /* 忽略 */
  }
}

/** 读缓存：过期自动删除；命中内存时按 LRU 移到队尾。 */
function readEntry<T>(memory: Map<string, CacheEntry<T>>, key: string): T | null {
  const now = Date.now();
  const hit = memory.get(key);
  if (hit) {
    if (hit.expiresAt > now) {
      memory.delete(key);
      memory.set(key, hit);
      return hit.value;
    }
    memory.delete(key);
    removeRaw(key);
    return null;
  }
  const raw = readRaw(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CacheEntry<T>> | null;
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= now) {
      removeRaw(key);
      return null;
    }
    const entry: CacheEntry<T> = {
      value: parsed.value as T,
      expiresAt: parsed.expiresAt,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    };
    memory.set(key, entry);
    return entry.value;
  } catch {
    removeRaw(key);
    return null;
  }
}

/** 写缓存：内存 LRU 淘汰（超出 max 逐出最旧）+ localStorage 持久化（跨刷新 / 重进页面 0ms 秒读）。 */
function writeEntry<T>(
  memory: Map<string, CacheEntry<T>>,
  prefix: string,
  max: number,
  key: string,
  value: T,
  ttlMs: number,
): void {
  const now = Date.now();
  const entry: CacheEntry<T> = { value, expiresAt: now + ttlMs, savedAt: now };
  memory.delete(key);
  memory.set(key, entry);
  while (memory.size > max) {
    const oldest = memory.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    memory.delete(oldest);
    removeRaw(oldest);
  }
  let serialized = '';
  try {
    serialized = JSON.stringify(entry);
  } catch {
    serialized = '';
  }
  if (serialized) writeRaw(key, serialized);
  pruneStorage(memory, prefix, max);
}

function writeSearchCache(dishName: string, data: XhsSearchResult | null | undefined): void {
  // 空结果不缓存：避免后端上游抓取失败时把「没有结果」钉死 15 分钟。
  if (!data || !Array.isArray(data.cards) || data.cards.length === 0) return;
  if (!normalizeDishKey(dishName)) return;
  writeEntry(searchMemory, SEARCH_STORAGE_PREFIX, SEARCH_CACHE_MAX, searchCacheKey(dishName), data, SEARCH_CACHE_TTL_MS);
}

function isCacheableDetail(data: XhsNoteDetail | null | undefined): data is XhsNoteDetail {
  if (!data || typeof data.noteId !== 'string' || !data.noteId) return false;
  /** 必须真有内容（图片 / 视频 / 正文）才缓存，避免把半成品空壳缓存 60 分钟。 */
  return (
    (Array.isArray(data.images) && data.images.length > 0) ||
    Boolean(data.video && data.video.url) ||
    Boolean((data.content || '').trim())
  );
}

function writeDetailCache(noteId: string, data: XhsNoteDetail): void {
  const id = (noteId || data.noteId || '').trim();
  if (!id || !isCacheableDetail(data)) return;
  writeEntry(detailMemory, DETAIL_STORAGE_PREFIX, DETAIL_CACHE_MAX, noteCacheKey(id), data, DETAIL_CACHE_TTL_MS);
}

/** 同步读取搜索缓存（0ms 命中渲染）；过期 / 不存在返回 null。 */
export function peekSearchCache(dishName: string): XhsSearchResult | null {
  if (!normalizeDishKey(dishName)) return null;
  const hit = readEntry(searchMemory, searchCacheKey(dishName));
  return hit && Array.isArray(hit.cards) ? hit : null;
}

/** 同步读取笔记详情缓存（0ms 秒开）；过期 / 不存在返回 null。 */
export function peekNoteDetailCache(noteId: string): XhsNoteDetail | null {
  const id = (noteId || '').trim();
  if (!id) return null;
  const hit = readEntry(detailMemory, noteCacheKey(id));
  /** 与写入判定（isCacheableDetail）保持一致：视频笔记 images_json 常为 NULL，不能因缺图判废。 */
  return isCacheableDetail(hit) ? hit : null;
}

/** 已预热的图片 URL，避免同一张首图被反复预热；最多保留 120 条，超出后清空重新计数。 */
const warmedImageUrls = new Set<string>();
const WARMED_IMAGE_URLS_MAX = 120;

/** 预热图片进浏览器缓存：提前发一次 Image 请求，命中 nginx 下发的 max-age=86400。 */
export function warmImageUrl(url?: string | null): void {
  if (!url || typeof Image === 'undefined' || warmedImageUrls.has(url)) return;
  if (warmedImageUrls.size >= WARMED_IMAGE_URLS_MAX) warmedImageUrls.clear();
  warmedImageUrls.add(url);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  } catch {
    /* 预热失败无所谓，真正展示时浏览器会再请求一次 */
  }
}

/** 后台静默预取详情：已缓存或正在请求时直接跳过；失败静默吞掉，绝不影响主流程。 */
export function prefetchNoteDetail(noteId: string, dishName?: string): void {
  const id = (noteId || '').trim();
  if (!id) return;
  const cached = peekNoteDetailCache(id);
  if (cached) {
    // 详情已在缓存里：直接把首图预热进浏览器缓存，打开弹层时秒出图。
    warmImageUrl(cached.images?.[0]?.url);
    return;
  }
  if (detailInflight.has(id)) return;
  void getNoteDetail(id, dishName)
    .then((data) => {
      warmImageUrl(data.images?.[0]?.url);
    })
    .catch(() => {
      /* 预取失败无所谓，用户点击时再取一次 */
    });
}

/** 搜索：offset=0 且非强制刷新时优先命中缓存 / in-flight；新结果（含 force 刷新）写回缓存。 */
async function searchByDish(
  dishName: string,
  forceRefresh = false,
  offset = 0,
  limit = 20,
): Promise<XhsSearchResult> {
  const key = normalizeDishKey(dishName);
  const cacheable = offset === 0 && Boolean(key);
  if (cacheable && !forceRefresh) {
    const cached = peekSearchCache(dishName);
    if (cached) return cached;
    const pending = searchInflight.get(key);
    if (pending) return pending;
  }
  const promise = request.get<XhsSearchResult>(
    '/recipes/xhs/search',
    { dishName, forceRefresh: forceRefresh || undefined, offset: offset || undefined, limit },
    { timeout: XHS_TIMEOUT_MS },
  );
  // 分页 / 换一批（offset>0）不写缓存也不参与去重，避免污染首页结果。
  if (!cacheable) return promise;
  searchInflight.set(key, promise);
  try {
    const data = await promise;
    // force=true 也想覆盖缓存：刷新后立刻同步最新结果。
    writeSearchCache(dishName, data);
    return data;
  } finally {
    if (searchInflight.get(key) === promise) searchInflight.delete(key);
  }
}

/** 详情：优先命中缓存 / in-flight（预取未返回时复用同一个 Promise）；有效结果写回缓存。 */
async function getNoteDetail(
  noteId: string,
  dishName?: string,
  forceRefresh = false,
): Promise<XhsNoteDetail> {
  const id = (noteId || '').trim();
  if (id && !forceRefresh) {
    const cached = peekNoteDetailCache(id);
    if (cached) return cached;
    const pending = detailInflight.get(id);
    if (pending) return pending;
  }
  const promise = request.get<XhsNoteDetail>(
    `/recipes/xhs/notes/${encodeURIComponent(noteId)}`,
    { dishName: dishName || undefined, forceRefresh: forceRefresh || undefined },
    { timeout: XHS_TIMEOUT_MS },
  );
  if (!id) return promise;
  detailInflight.set(id, promise);
  try {
    const data = await promise;
    writeDetailCache(id, data);
    return data;
  } finally {
    if (detailInflight.get(id) === promise) detailInflight.delete(id);
  }
}

export const xhsRecipesApi = {
  searchByDish,

  getNoteDetail,

  /** 同步读搜索缓存 / 详情缓存（0ms 命中渲染）。 */
  peekSearchCache,

  peekNoteDetailCache,

  /** 静默预取详情（仅对后端已确认缓存的卡片调用）。 */
  prefetchNoteDetail,

  /** 评论独立加载：more=false 读首批（有缓存直接返回）；more=true 才向抓取桥要后续评论。 */
  getNoteComments: (noteId: string, dishName?: string, more = false) =>
    request.get<XhsCommentsResult>(
      `/recipes/xhs/notes/${encodeURIComponent(noteId)}/comments`,
      { dishName: dishName || undefined, more: more || undefined },
      { timeout: XHS_TIMEOUT_MS },
    ),

  /** 小红书公共榜单（后端全局缓存；首次可能需要异步整理，返回 refreshing=true）。 */
  getPool: (category: string, offset = 0, limit = 10) =>
    request.get<XhsBoardPage>(
      '/recipes/xhs/pool',
      { category, offset: offset || undefined, limit },
      { timeout: 60_000 },
    ),

  /** 把榜单里的笔记转换为当前用户自己的菜谱条目。 */
  importBoardNote: (noteId: string) =>
    request.post<XhsBoardImportResult>(
      '/recipes/xhs/pool/import',
      { noteId },
      { timeout: XHS_TIMEOUT_MS },
    ),
};
