import { useEffect, useSyncExternalStore } from 'react';
import { request } from './api';
import type { NavGroup, NavItem, NavLeaf } from '../app/nav';

/**
 * 账号级侧边栏菜单偏好：显隐 + 排序。
 * 存在后端 `user_nav_preference` 表（GET/PUT/DELETE /api/v1/personal/nav），
 * 每个账号互相隔离；后端未上线或网络异常时静默回退「默认顺序 + 全展示」。
 */
export interface NavPreferenceItem {
  key: string;
  hidden: boolean;
  position: number;
}

interface NavPreferencePayload {
  items?: unknown;
}

/* ------------------------------------------------------------------ */
/* key 约定：与后端存储的 item_key 一一对应，顶层用路由，子项用路由     */
/* ------------------------------------------------------------------ */

/** 一级菜单 key：直接用落地路由（如 /today、/tasks/daily）。 */
export function navItemKey(item: Pick<NavItem, 'to'>): string {
  return item.to;
}

/** 二级菜单 key：与父级同路由时加后缀区分，避免和父级抢同一个 key。 */
export function navChildKey(parent: Pick<NavItem, 'to'>, child: Pick<NavLeaf, 'to'>): string {
  return child.to === parent.to ? `${child.to}#child` : child.to;
}

/**
 * 可独立操作的子菜单：多子项时，与父级同路由的那个子项在侧边栏里本就被过滤掉（不展示），
 * 因此不提供开关；仅剩一个子项时它会以「单子项」形式渲染，需要保留可控性。
 */
export function controllableChildren(item: NavItem): NavLeaf[] {
  const declared = item.children ?? [];
  if (declared.length <= 1) return [...declared];
  return declared.filter((child) => child.to !== item.to);
}

/* ------------------------------------------------------------------ */
/* 纯函数：把账号级偏好套用到「已按权限过滤」的菜单树上                 */
/* ------------------------------------------------------------------ */

/**
 * 应用账号级显隐与排序：
 * - 权限过滤结果严格保留（这里的入参已是 filterNavGroups 的输出，无权限菜单不会出现）；
 * - 按 position 排序顶层菜单及其子菜单，未记录的新菜单保持默认顺序并排在末尾；
 * - hidden=true 的菜单不展示；某父级的所有子项都被隐藏时，父级一并隐藏；
 * - 保底：若全部菜单都被隐藏，至少保留第一项可见，避免侧边栏空白。
 */
export function applyNavPreferences(
  groups: readonly NavGroup[],
  items: readonly NavPreferenceItem[],
): NavGroup[] {
  const base: NavGroup[] = groups.map((group) => ({ ...group, items: [...group.items] }));
  if (!items || items.length === 0) return base;

  const prefMap = new Map<string, NavPreferenceItem>();
  for (const item of items) {
    if (item && typeof item.key === 'string' && item.key) prefMap.set(item.key, item);
  }

  const positionOf = (key: string): number => {
    const position = prefMap.get(key)?.position;
    return typeof position === 'number' && Number.isFinite(position)
      ? position
      : Number.MAX_SAFE_INTEGER;
  };
  const isHidden = (key: string): boolean => prefMap.get(key)?.hidden === true;

  const result: NavGroup[] = [];
  for (const group of base) {
    const nextItems: NavItem[] = [];
    for (const item of group.items) {
      if (isHidden(navItemKey(item))) continue;

      const declared = item.children ?? [];
      if (declared.length === 0) {
        nextItems.push(item);
        continue;
      }

      const movable = controllableChildren(item);
      // 可操作子项全被隐藏 → 父级整体不展示
      if (movable.length > 0 && movable.every((child) => isHidden(navChildKey(item, child)))) continue;

      const pinned = declared.filter((child) => !movable.includes(child));
      const visible = declared
        .filter((child) => movable.includes(child) && !isHidden(navChildKey(item, child)))
        .sort((a, b) => positionOf(navChildKey(item, a)) - positionOf(navChildKey(item, b)));

      nextItems.push({ ...item, children: [...pinned, ...visible] });
    }
    // Array.prototype.sort 稳定：未记录 position 的新菜单保持默认相对顺序并排在末尾
    nextItems.sort((a, b) => positionOf(navItemKey(a)) - positionOf(navItemKey(b)));
    if (nextItems.length > 0) result.push({ ...group, items: nextItems });
  }

  if (result.length > 0) return result;

  // 保底：全部菜单都被隐藏时至少保留第一项，防止侧边栏空白
  const firstGroup = base[0];
  const firstItem = firstGroup?.items[0];
  if (!firstGroup || !firstItem) return [];
  return [{ ...firstGroup, items: [firstItem] }];
}

/* ------------------------------------------------------------------ */
/* 后端接口                                                            */
/* ------------------------------------------------------------------ */

function normalizeItems(payload: unknown): NavPreferenceItem[] {
  // 兼容两种返回形态：`{ items: [...] }` 或直接返回数组。
  const raw = Array.isArray(payload)
    ? payload
    : (payload as NavPreferencePayload | null | undefined)?.items;
  const list = Array.isArray(raw) ? raw : [];
  const items: NavPreferenceItem[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as { key?: unknown; itemKey?: unknown; item_key?: unknown; hidden?: unknown; position?: unknown };
    const rawKey = record.key ?? record.itemKey ?? record.item_key;
    if (typeof rawKey !== 'string') continue;
    const key = rawKey.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    items.push({
      key,
      hidden: record.hidden === true,
      position:
        typeof record.position === 'number' && Number.isFinite(record.position)
          ? record.position
          : items.length,
    });
  }
  return items;
}

/**
 * 把后端 / 网络异常翻译成用户可读的中文提示。
 * 关键场景：线上后端还没部署 `PUT/DELETE /api/v1/personal/nav`（404），
 * 必须明确告诉用户「后端接口尚未更新」，绝不静默无反应。
 */
export function describeNavError(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  const message = error instanceof Error && error.message ? error.message : '';
  const looksLike404 = status === 404 || status === 405 || /(（404）|HTTP 404|\b404\b)/.test(message);
  if (looksLike404) {
    return '后端服务尚未更新 /api/v1/personal/nav 接口（404），菜单配置无法保存/读取，请先部署最新后端。';
  }
  if (status === 401 || status === 403) {
    return '登录状态已失效或无权访问该账号的菜单配置，请重新登录后再试。';
  }
  if (message && /网络连接失败|请求超时|服务暂时不可用|请求过于频繁/.test(message)) {
    return `${message}（/api/v1/personal/nav）`;
  }
  return message || '菜单配置保存失败，请稍后重试';
}

/** 读取当前账号的菜单偏好（失败时抛出，由调用方决定是否降级）。 */
export async function fetchNavPreferences(): Promise<NavPreferenceItem[]> {
  const data = await request.get<NavPreferencePayload>('/personal/nav');
  return normalizeItems(data);
}

/** 覆盖保存当前账号的菜单偏好；重复 key 先去重，避免后端拒绝。 */
export async function saveNavPreferences(
  items: readonly NavPreferenceItem[],
  userId?: string | null,
): Promise<NavPreferenceItem[]> {
  const seen = new Set<string>();
  const payload: NavPreferenceItem[] = [];
  items.forEach((item, index) => {
    if (!item || typeof item.key !== 'string') return;
    const key = item.key.trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    payload.push({
      key,
      hidden: item.hidden === true,
      position: typeof item.position === 'number' && Number.isFinite(item.position) ? item.position : index,
    });
  });

  let data: NavPreferencePayload;
  try {
    data = await request.put<NavPreferencePayload>('/personal/nav', { items: payload });
  } catch (error) {
    throw new Error(describeNavError(error));
  }

  // 后端回显为空（老版本只返回 code=0 / 空 data）时，以「本次提交的内容」为准，
  // 保证侧边栏一定能按新配置立即重排与隐藏，而不是被空的回显冲掉。
  const echoed = normalizeItems(data);
  const saved = echoed.length > 0 ? echoed : payload;
  const target = userId ?? snapshot.userId;
  if (target) {
    requestTicket += 1;
    setSnapshot({ userId: target, status: 'ready', items: saved, error: null });
  }
  return saved;
}

/** 恢复默认：清空当前账号的服务端配置（默认顺序 + 全展示）。 */
export async function resetNavPreferences(userId?: string | null): Promise<void> {
  try {
    await request.delete<NavPreferencePayload>('/personal/nav');
  } catch (error) {
    throw new Error(describeNavError(error));
  }
  const target = userId ?? snapshot.userId;
  if (target) {
    requestTicket += 1;
    setSnapshot({ userId: target, status: 'ready', items: EMPTY_ITEMS, error: null });
  }
}

/* ------------------------------------------------------------------ */
/* 跨组件共享的账号级偏好状态                                          */
/* ------------------------------------------------------------------ */

export type NavPreferenceStatus = 'idle' | 'loading' | 'ready' | 'degraded';

interface NavPreferenceSnapshot {
  userId: string | null;
  status: NavPreferenceStatus;
  items: readonly NavPreferenceItem[];
  error: string | null;
}

const EMPTY_ITEMS: readonly NavPreferenceItem[] = [];

const IDLE_SNAPSHOT: NavPreferenceSnapshot = {
  userId: null,
  status: 'idle',
  items: EMPTY_ITEMS,
  error: null,
};

let snapshot: NavPreferenceSnapshot = IDLE_SNAPSHOT;
let requestTicket = 0;
const listeners = new Set<() => void>();

function setSnapshot(next: NavPreferenceSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): NavPreferenceSnapshot {
  return snapshot;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return '菜单配置读取失败';
}

/** 拉取指定账号的偏好；已持有该账号快照时直接复用（降级快照也不重复打请求）。 */
async function loadNavPreferences(userId: string, force = false): Promise<void> {
  if (!force && snapshot.userId === userId) return;
  const ticket = ++requestTicket;
  setSnapshot({
    userId,
    status: 'loading',
    items: snapshot.userId === userId ? snapshot.items : EMPTY_ITEMS,
    error: null,
  });
  try {
    const items = await fetchNavPreferences();
    if (ticket !== requestTicket) return;
    setSnapshot({ userId, status: 'ready', items, error: null });
  } catch (error) {
    if (ticket !== requestTicket) return;
    // 后端未上线（404）/ 网络异常：静默降级为默认菜单顺序 + 全展示，不影响页面使用
    setSnapshot({ userId, status: 'degraded', items: EMPTY_ITEMS, error: errorMessage(error) });
  }
}

export interface UseNavPreferencesResult {
  /** 当前账号保存的偏好项（未加载 / 降级时为空数组 = 默认顺序 + 全展示）。 */
  items: readonly NavPreferenceItem[];
  status: NavPreferenceStatus;
  error: string | null;
  /** 重新从服务端拉取（弹窗打开时可强制刷新）。 */
  reload: () => Promise<void>;
  /** 保存并同步到所有订阅组件。 */
  save: (items: readonly NavPreferenceItem[]) => Promise<NavPreferenceItem[]>;
  /** 恢复默认并同步到所有订阅组件。 */
  reset: () => Promise<void>;
}

/**
 * 账号级菜单偏好 hook：跨组件同步（侧边栏 / 抽屉 / 弹窗），
 * 并按 userId 隔离 —— 切换账号时自动重新拉取，绝不残留上一账号的配置。
 */
export function useNavPreferences(userId: string | null | undefined): UseNavPreferencesResult {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const uid = userId ?? null;

  useEffect(() => {
    if (!uid) {
      // 登出：丢弃快照，避免下一个账号误用
      if (snapshot.userId !== null) {
        requestTicket += 1;
        setSnapshot(IDLE_SNAPSHOT);
      }
      return;
    }
    void loadNavPreferences(uid);
  }, [uid]);

  const owned = uid !== null && snap.userId === uid;
  const items = owned ? snap.items : EMPTY_ITEMS;

  return {
    items,
    status: owned ? snap.status : 'idle',
    error: owned ? snap.error : null,
    reload: () => (uid ? loadNavPreferences(uid, true) : Promise.resolve()),
    save: (next) => saveNavPreferences(next, uid),
    reset: () => resetNavPreferences(uid),
  };
}
