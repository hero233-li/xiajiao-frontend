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

export const xhsRecipesApi = {
  searchByDish: (dishName: string, forceRefresh = false, offset = 0, limit = 10) =>
    request.get<XhsSearchResult>(
      '/recipes/xhs/search',
      { dishName, forceRefresh: forceRefresh || undefined, offset: offset || undefined, limit },
      { timeout: XHS_TIMEOUT_MS },
    ),

  getNoteDetail: (noteId: string, dishName?: string, forceRefresh = false) =>
    request.get<XhsNoteDetail>(
      `/recipes/xhs/notes/${encodeURIComponent(noteId)}`,
      { dishName: dishName || undefined, forceRefresh: forceRefresh || undefined },
      { timeout: XHS_TIMEOUT_MS },
    ),

  /** 评论独立加载：more=false 读首批（有缓存直接返回）；more=true 才向抓取桥要后续评论。 */
  getNoteComments: (noteId: string, dishName?: string, more = false) =>
    request.get<XhsCommentsResult>(
      `/recipes/xhs/notes/${encodeURIComponent(noteId)}/comments`,
      { dishName: dishName || undefined, more: more || undefined },
      { timeout: XHS_TIMEOUT_MS },
    ),

  /** 轻量预热抓取桥的 Chrome（不占抓取额度，失败静默）。 */
  warm: () => request.post<{ warmed: boolean }>('/recipes/xhs/warm', {}, { timeout: 25_000 }),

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
