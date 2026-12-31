import { useSyncExternalStore } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  Code2,
  GraduationCap,
  Languages,
  Library,
  ListChecks,
  MessageSquare,
  UserRound,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';

export const IS_APK_BUILD = import.meta.env.MODE === 'apk';
export const MAX_VISIBLE_TABS = 5;

export type MobileTabId =
  | 'today'
  | 'tasks'
  | 'books'
  | 'zikao'
  | 'zikao-zone'
  | 'pets3'
  | 'kaoyan'
  | 'recipes'
  | 'english'
  | 'code'
  | 'ai-trainer'
  | 'ai'
  | 'me';

export interface MobileTabDef {
  id: MobileTabId;
  to: string;
  label: string;
  title: string;
  description: string;
  permission: string | null;
  locked?: boolean;
  icon: LucideIcon;
  active: (pathname: string) => boolean;
}

export const MOBILE_TABS: readonly MobileTabDef[] = [
  {
    id: 'today',
    to: '/today',
    label: '备考',
    title: '备考计划',
    description: '今日备考计划与学习进度',
    permission: 'today',
    icon: CalendarCheck,
    active: (p: string) => p === '/today',
  },
  {
    id: 'tasks',
    to: '/tasks/daily',
    label: '任务',
    title: '每日任务',
    description: '每日、每周与月度学习任务',
    permission: 'tasks',
    icon: ListChecks,
    active: (p: string) => p.startsWith('/tasks'),
  },
  {
    id: 'ai',
    to: '/ai',
    label: 'AI对话',
    title: 'AI对话',
    description: 'AI 助手对话与学习答疑',
    permission: 'ai',
    icon: MessageSquare,
    active: (p: string) => p.startsWith('/ai'),
  },
  // 食谱底部入口：Web 与 APK 均恒显（与 upstream a443b49 一致）
  {
    id: 'recipes',
    to: '/recipes',
    label: '食谱',
    title: '今日食谱',
    description: '今日食谱、全菜谱与做法',
    permission: 'recipes',
    icon: UtensilsCrossed,
    active: (p: string) => p.startsWith('/recipes'),
  },
  // 英语底部入口：仅 Web 显示，APK 构建不提供
  ...(IS_APK_BUILD
    ? []
    : [
        {
          id: 'english' as const,
          to: '/english/schedule',
          label: '英语',
          title: '英语',
          description: '英语备考与模考记录',
          permission: 'english',
          icon: Languages,
          active: (p: string) => p.startsWith('/english'),
        },
      ]),
  {
    id: 'books',
    to: '/books',
    label: '书单',
    title: '书单与资料',
    description: '教材书单与学习资料',
    permission: 'books',
    icon: Library,
    active: (p: string) => p.startsWith('/books'),
  },
  {
    id: 'zikao',
    to: '/zikao/courses',
    label: '自考',
    title: '自考',
    description: '自考科目、教材习题、考试日程与本期计划',
    permission: 'zikao',
    icon: BookOpen,
    active: (p: string) =>
      p === '/zikao' || p.startsWith('/zikao/') || p.startsWith('/courses') || p.startsWith('/exams'),
  },
  {
    id: 'zikao-zone',
    to: '/zikao-zone',
    label: '自考专区',
    title: '自考学习专区',
    description: '自考学习专区专属入口',
    permission: 'zikao',
    icon: BookOpen,
    active: (p: string) => p.startsWith('/zikao-zone'),
  },
  {
    id: 'pets3',
    to: '/pets3/overview',
    label: 'PETS-3',
    title: 'PETS-3 专区',
    description: 'PETS-3 备考概览与专项练习',
    permission: 'english',
    icon: Languages,
    active: (p: string) => p.startsWith('/pets3'),
  },
  {
    id: 'kaoyan',
    to: '/kaoyan/subjects',
    label: '考研',
    title: '考研',
    description: '考研科目与习题练习',
    permission: 'kaoyan',
    icon: GraduationCap,
    active: (p: string) => p.startsWith('/kaoyan'),
  },
  {
    id: 'code',
    to: '/code/roadmap',
    label: '编程',
    title: '编程提升',
    description: '学习路线、前端、后端与 AI 专题',
    permission: 'code',
    icon: Code2,
    active: (p: string) => p.startsWith('/code') || p.startsWith('/backend'),
  },
  {
    id: 'ai-trainer',
    to: '/other/ai-trainer',
    label: 'AI三级',
    title: '人工智能三级考试',
    description: '人工智能训练师三级专项练习',
    permission: 'other:ai-trainer',
    icon: Award,
    active: (p: string) => p.startsWith('/other/ai-trainer'),
  },
  {
    id: 'me',
    to: '/me',
    label: '我的',
    title: '我的',
    description: '账号信息、设置与底部导航管理',
    permission: null,
    locked: true,
    icon: UserRound,
    active: (p: string) => p === '/me' || p.startsWith('/me/'),
  },
];

const STORAGE_KEY = 'xiajiao.mobile-tabs.v1';
const VALID_IDS = new Set<string>(MOBILE_TABS.map((t) => t.id));
// 默认底栏：Web 与 APK 均为「备考 / 任务 / AI对话 / 食谱 / 我的」。
// 食谱两端默认可用；英语仅 Web 提供（见 MOBILE_TABS），不占默认 5 格。
const CLASSIC_DEFAULT_IDS: readonly MobileTabId[] = ['today', 'tasks', 'ai', 'recipes', 'me'];

let cachedRaw: string | null | undefined;
let cachedParsed: readonly MobileTabId[] | null = null;
const listeners = new Set<() => void>();

function readSnapshot(): readonly MobileTabId[] | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw === cachedRaw) return cachedParsed;
  cachedRaw = raw;
  if (!raw) {
    cachedParsed = null;
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { visible?: unknown }).visible)
        ? (parsed as { visible: unknown[] }).visible
        : null;
    if (!list) {
      cachedParsed = null;
      return null;
    }
    const clean: MobileTabId[] = [];
    for (const item of list) {
      if (typeof item === 'string' && VALID_IDS.has(item) && !clean.includes(item as MobileTabId)) {
        clean.push(item as MobileTabId);
      }
    }
    if (!clean.includes('me')) clean.push('me');
    cachedParsed = clean;
    return cachedParsed;
  } catch {
    cachedParsed = null;
    return null;
  }
}

function notify() {
  cachedRaw = undefined;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) notify();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useCustomVisibleTabIds(): readonly MobileTabId[] | null {
  return useSyncExternalStore(subscribe, readSnapshot, () => null);
}

/** 保持传入的精确顺序（最多 MAX_VISIBLE_TABS 项，且始终包含 me）。 */
export function setCustomVisibleTabIds(ids: readonly MobileTabId[]): void {
  const unique: MobileTabId[] = [];
  for (const id of ids) {
    if (VALID_IDS.has(id) && !unique.includes(id)) {
      unique.push(id);
    }
  }
  if (!unique.includes('me')) {
    unique.push('me');
  }
  let capped = unique;
  if (capped.length > MAX_VISIBLE_TABS) {
    const meIdx = capped.indexOf('me');
    const others: MobileTabId[] = capped.filter((id) => id !== 'me').slice(0, MAX_VISIBLE_TABS - 1);
    const insertAt = Math.min(meIdx, others.length);
    others.splice(insertAt, 0, 'me');
    capped = others;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ visible: capped }));
  } catch {
    /* ignore quota errors */
  }
  notify();
}

export function resetCustomVisibleTabIds(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  notify();
}

export function getEligibleMobileTabs(permissions: ReadonlySet<string>): MobileTabDef[] {
  return MOBILE_TABS.filter((tab) => tab.permission === null || permissions.has(tab.permission));
}

export function getDefaultVisibleTabIds(permissions: ReadonlySet<string>): MobileTabId[] {
  const hasFullClassicTabs =
    permissions.has('today') &&
    permissions.has('tasks') &&
    permissions.has('ai') &&
    permissions.has('recipes');

  if (hasFullClassicTabs) {
    return [...CLASSIC_DEFAULT_IDS];
  }

  const eligible = getEligibleMobileTabs(permissions);
  const picked: MobileTabId[] = [];
  for (const id of CLASSIC_DEFAULT_IDS) {
    if (id === 'me') continue;
    if (eligible.some((t) => t.id === id)) picked.push(id);
  }
  if (eligible.some((t) => t.id === 'ai-trainer') && picked.length < MAX_VISIBLE_TABS - 1) {
    picked.push('ai-trainer');
  }
  for (const tab of eligible) {
    if (tab.id === 'me' || picked.includes(tab.id)) continue;
    if (picked.length >= MAX_VISIBLE_TABS - 1) break;
    picked.push(tab.id);
  }
  picked.push('me');
  return picked;
}

/** 按 customIds（或默认顺序）返回当前底栏标签，严格保留用户调整的 1~5 排列顺序。 */
export function getVisibleMobileTabs(
  permissions: ReadonlySet<string>,
  customIds: readonly MobileTabId[] | null,
): MobileTabDef[] {
  const eligible = getEligibleMobileTabs(permissions);
  const byId = new Map<MobileTabId, MobileTabDef>(eligible.map((t) => [t.id, t]));
  const orderedIds = customIds ?? getDefaultVisibleTabIds(permissions);
  const result: MobileTabDef[] = [];
  for (const id of orderedIds) {
    const def = byId.get(id);
    if (def && !result.some((r) => r.id === id)) {
      result.push(def);
    }
  }
  if (!result.some((r) => r.id === 'me')) {
    const meDef = byId.get('me');
    if (meDef) result.push(meDef);
  }
  return result;
}
