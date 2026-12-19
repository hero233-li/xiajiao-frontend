import { request } from './api';

/** 单次搜索/详情可能触发服务端抓取，首次约 3~5 秒，前端超时放宽到 60 秒。 */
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
};
