import { auth, request } from './api';

/**
 * 站内进度云同步：
 * - 管理员账号（ADMIN）沿用 /lab-grade/store/<key>（附带 Bearer 鉴权），与既有 APK / 历史记录保持一致。
 * - 普通用户（USER）走 Spring Boot 后端 /api/v1/user-store/<key>，按 user_id 落库隔离并做服务端权限校验。
 */
const LEGACY_BASE = '/lab-grade/store';

export interface CloudDoc<T> {
  data: T;
  updatedAt: number;
}

interface UserStoreDoc<T> {
  data: T | null;
  updatedAt: number | null;
}

function useLegacyAdminStore(): boolean {
  return auth.get()?.user.role === 'ADMIN';
}

function authHeaders(): Record<string, string> {
  const token = auth.get()?.accessToken;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function cloudPull<T>(key: string): Promise<CloudDoc<T> | null> {
  try {
    return await cloudPullStrict<T>(key);
  } catch {
    return null;
  }
}

/** 与 cloudPull 相同，但网络/HTTP 失败会抛错——用来区分「云端还没有」和「读不到云端」。 */
export async function cloudPullStrict<T>(key: string): Promise<CloudDoc<T> | null> {
  if (!auth.get()) throw new Error('尚未登录');
  if (useLegacyAdminStore()) {
    const res = await fetch(`${LEGACY_BASE}/${key}`, {
      method: 'GET',
      cache: 'no-store',
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error('读取失败：HTTP ' + res.status);
    const body = (await res.json()) as { ok?: boolean; data?: { updatedAt?: number } };
    const data = body?.data;
    if (!data || typeof data.updatedAt !== 'number') return null;
    return { data: data as unknown as T, updatedAt: data.updatedAt };
  }
  const doc = await request.get<UserStoreDoc<T>>(`/user-store/${encodeURIComponent(key)}`);
  if (!doc || !doc.data || typeof doc.updatedAt !== 'number') return null;
  return { data: doc.data, updatedAt: doc.updatedAt };
}

export async function cloudPut(key: string, payload: Record<string, unknown>): Promise<boolean> {
  if (!auth.get()) return false;
  try {
    if (useLegacyAdminStore()) {
      const res = await fetch(`${LEGACY_BASE}/${key}`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({ ...payload, updatedAt: Date.now() }),
      });
      return res.ok;
    }
    await request.put<UserStoreDoc<unknown>>(`/user-store/${encodeURIComponent(key)}`, {
      ...payload,
      updatedAt: Date.now(),
    });
    return true;
  } catch {
    return false;
  }
}
