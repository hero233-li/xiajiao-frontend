import { useSyncExternalStore } from 'react';
import type { Pets3SignupStepId } from '../data/pets3Signup';

/** 报考进度勾选：只存本机 localStorage，不进云端学习档案（换设备 / 清缓存会丢）。 */
const STORAGE_KEY = 'xiajiao.pets3.signup.v1';

const ALL_STEP_IDS: readonly Pets3SignupStepId[] = [
  'passport',
  'notice',
  'info',
  'register',
  'ticket',
  'score',
];
const EMPTY: readonly Pets3SignupStepId[] = [];

let cachedRaw: string | null | undefined;
let cachedDone: readonly Pets3SignupStepId[] = EMPTY;
const listeners = new Set<() => void>();

function parse(raw: string | null): readonly Pets3SignupStepId[] {
  if (!raw) return EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw);
    const done = (parsed as { done?: unknown } | null)?.done;
    if (!Array.isArray(done)) return EMPTY;
    const filtered = ALL_STEP_IDS.filter((id) => done.includes(id));
    return filtered.length === 0 ? EMPTY : filtered;
  } catch {
    return EMPTY;
  }
}

function readDone(): readonly Pets3SignupStepId[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedDone = parse(raw);
  }
  return cachedDone;
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) emit();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** 已勾选的报考进度节点。 */
export function usePets3SignupDone(): readonly Pets3SignupStepId[] {
  return useSyncExternalStore(subscribe, readDone, () => EMPTY);
}

export function togglePets3SignupStep(id: Pets3SignupStepId): void {
  const current = readDone();
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  const nextDone = ALL_STEP_IDS.filter((item) => next.includes(item));
  try {
    if (nextDone.length === 0) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ done: nextDone }));
  } catch {
    // 存不了（隐私模式 / 配额）就不翻状态，避免界面和本机记录对不上
    return;
  }
  emit();
}
