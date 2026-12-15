import { request } from './api';
import { DSH_IS_SAME_ORIGIN, DSH_LOGIN_PATH, DSH_WEB_URL } from './dsh';

const STORAGE_KEY = 'xj.dsh.launch-url';

let memoryUrl: string | null = null;
let pending: Promise<string> | null = null;

function readStoredUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeUrl(url: string) {
  memoryUrl = url;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, url);
  } catch {
    /* 隐私模式下退化为内存态。 */
  }
}

export function getCachedDshLaunchUrl(): string | null {
  if (!DSH_IS_SAME_ORIGIN) return null;
  return memoryUrl ?? readStoredUrl();
}

function buildLaunchUrl(token: string) {
  const target = new URL(DSH_WEB_URL, window.location.origin);
  target.searchParams.set('token', token);
  return target.toString();
}

/** 取服务器上 DSH 当前进程的启动令牌；优先复用并发中的请求。 */
export function fetchDshLaunchUrl(): Promise<string> {
  if (!DSH_IS_SAME_ORIGIN) return Promise.resolve(DSH_WEB_URL);
  if (!pending) {
    pending = request
      .get<{ token: string }>(DSH_LOGIN_PATH)
      .then(({ token }) => {
        const url = buildLaunchUrl(token);
        storeUrl(url);
        return url;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

/** 主站登录后提前换取令牌，避免第一次打开 AI 对话时再等待。 */
export function prefetchDshLaunchUrl() {
  void fetchDshLaunchUrl().catch(() => undefined);
}
