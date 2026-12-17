import { useEffect, useState } from 'react';
import { auth } from './api';
import { cloudPullStrict, cloudPut } from './aiSync';

export type ExerciseGrade = 'correct' | 'wrong';

export interface ExerciseAttempt {
  /** 最近一次作答结果 */
  status?: ExerciseGrade;
  /** 最近一次填写的选项或作答文本 */
  userAnswer?: string;
  /** 累计错题次数 */
  wrongCount: number;
  /** 当前是否位于错题本（做错置 true，重做对了置 false） */
  inWrongBook: boolean;
  /** 一句话错因 / 章节笔记 */
  note?: string;
  /** 最近更新时间（ms） */
  updatedAt: number;
}

export interface ExerciseTrackerDoc {
  attempts: Record<string, ExerciseAttempt>;
  updatedAt?: number;
}

export type ExerciseSyncState = 'loading' | 'ready' | 'saving' | 'saved' | 'offline';

const CLOUD_KEY = 'study-exercises';

let doc: ExerciseTrackerDoc = { attempts: {} };
let syncState: ExerciseSyncState = 'loading';
let blocked = false;
let loadedUserId: string | null = null;
let booting: Promise<void> | null = null;
let flushTimer: number | null = null;
const listeners = new Set<() => void>();

function resetExerciseTracker() {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  doc = { attempts: {} };
  syncState = 'loading';
  blocked = false;
  loadedUserId = null;
  booting = null;
  emit();
}

auth.subscribe(() => {
  const nextUserId = auth.get()?.user.id ?? null;
  if (nextUserId !== loadedUserId) resetExerciseTracker();
});

function emit() {
  listeners.forEach((fn) => fn());
}

function normalizeAttempt(raw: unknown): ExerciseAttempt | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<ExerciseAttempt>;
  const status: ExerciseGrade | undefined =
    obj.status === 'correct' || obj.status === 'wrong' ? obj.status : undefined;
  const wrongCount = typeof obj.wrongCount === 'number' && obj.wrongCount >= 0 ? obj.wrongCount : 0;
  const inWrongBook =
    typeof obj.inWrongBook === 'boolean' ? obj.inWrongBook : status === 'wrong';
  return {
    status,
    userAnswer: typeof obj.userAnswer === 'string' ? obj.userAnswer : undefined,
    wrongCount,
    inWrongBook,
    note: typeof obj.note === 'string' ? obj.note : undefined,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
  };
}

function normalizeDoc(raw: unknown): ExerciseTrackerDoc {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<ExerciseTrackerDoc>;
  const attempts: Record<string, ExerciseAttempt> = {};
  if (obj.attempts && typeof obj.attempts === 'object') {
    for (const [qid, value] of Object.entries(obj.attempts)) {
      const clean = normalizeAttempt(value);
      if (clean) attempts[qid] = clean;
    }
  }
  return {
    attempts,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : undefined,
  };
}

/** 严格读先于写：未读到云端前绝不覆盖 MySQL。 */
function ensureLoaded() {
  const currentUserId = auth.get()?.user.id ?? null;
  if (currentUserId !== loadedUserId) {
    resetExerciseTracker();
    loadedUserId = currentUserId;
  }
  if (booting) return booting;
  booting = (async () => {
    try {
      const res = await cloudPullStrict<ExerciseTrackerDoc>(CLOUD_KEY);
      if (res?.data) doc = normalizeDoc(res.data);
      blocked = false;
      syncState = 'ready';
    } catch {
      blocked = true;
      syncState = 'offline';
    }
    emit();
  })();
  return booting;
}

export function retryExerciseSync() {
  if (!blocked && syncState !== 'offline') return;
  booting = null;
  syncState = 'loading';
  emit();
  void ensureLoaded();
}

async function flushNow() {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (blocked || syncState === 'loading') return;
  syncState = 'saving';
  emit();
  const ok = await cloudPut(CLOUD_KEY, {
    attempts: doc.attempts,
  });
  if (ok) {
    doc = { ...doc, updatedAt: Date.now() };
    syncState = 'saved';
  } else {
    blocked = true;
    syncState = 'offline';
  }
  emit();
}

function scheduleFlush(immediate = false) {
  if (blocked || syncState === 'loading') return;
  if (immediate) {
    void flushNow();
    return;
  }
  syncState = 'saving';
  emit();
  if (flushTimer !== null) window.clearTimeout(flushTimer);
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void flushNow();
  }, 500);
}

function mutateAttempt(
  qid: string,
  updater: (prev: ExerciseAttempt | undefined) => ExerciseAttempt | null,
  immediate = false,
) {
  if (blocked || syncState === 'loading') return;
  const next = updater(doc.attempts[qid]);
  const nextAttempts = { ...doc.attempts };
  if (next === null) {
    delete nextAttempts[qid];
  } else {
    nextAttempts[qid] = next;
  }
  doc = { ...doc, attempts: nextAttempts };
  emit();
  scheduleFlush(immediate);
}

/** 记录判题结果（选择题自动判，非选择题由用户自评）。 */
export function recordExerciseGrade(qid: string, grade: ExerciseGrade, userAnswer?: string) {
  mutateAttempt(
    qid,
    (prev) => ({
      status: grade,
      userAnswer: userAnswer !== undefined ? userAnswer : prev?.userAnswer,
      wrongCount: grade === 'wrong' ? (prev?.wrongCount ?? 0) + 1 : (prev?.wrongCount ?? 0),
      inWrongBook: grade === 'wrong',
      note: prev?.note,
      updatedAt: Date.now(),
    }),
    true,
  );
}

/** 清空本题当前作答状态以便重做（保留累计错题次数与笔记）。 */
export function resetExerciseAttempt(qid: string) {
  mutateAttempt(
    qid,
    (prev) => {
      if (!prev) return null;
      const hasNote = Boolean(prev.note?.trim());
      if (!hasNote && prev.wrongCount === 0 && !prev.inWrongBook) {
        return null;
      }
      return {
        ...prev,
        status: undefined,
        userAnswer: undefined,
        updatedAt: Date.now(),
      };
    },
    true,
  );
}

/** 保存用户的填写草稿（填空/程序题文本框）。 */
export function setExerciseDraft(qid: string, userAnswer: string) {
  mutateAttempt(
    qid,
    (prev) => ({
      status: prev?.status,
      userAnswer,
      wrongCount: prev?.wrongCount ?? 0,
      inWrongBook: prev?.inWrongBook ?? false,
      note: prev?.note,
      updatedAt: Date.now(),
    }),
    false,
  );
}

/** 保存一句错因 / 章节笔记。 */
export function setExerciseNote(qid: string, note: string) {
  mutateAttempt(
    qid,
    (prev) => {
      const clean = note;
      if (!clean.trim() && !prev?.status && !prev?.userAnswer && !prev?.wrongCount && !prev?.inWrongBook) {
        return null;
      }
      return {
        status: prev?.status,
        userAnswer: prev?.userAnswer,
        wrongCount: prev?.wrongCount ?? 0,
        inWrongBook: prev?.inWrongBook ?? false,
        note: clean,
        updatedAt: Date.now(),
      };
    },
    false,
  );
}

/** 手动移出或加入错题本（用于错题笔记汇总复盘）。 */
export function toggleExerciseWrongBook(qid: string, inWrongBook: boolean) {
  mutateAttempt(
    qid,
    (prev) => ({
      status: inWrongBook ? 'wrong' : prev?.status === 'wrong' ? 'correct' : prev?.status,
      userAnswer: prev?.userAnswer,
      wrongCount: prev?.wrongCount ?? (inWrongBook ? 1 : 0),
      inWrongBook,
      note: prev?.note,
      updatedAt: Date.now(),
    }),
    true,
  );
}

export function useExerciseTracker() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const onChange = () => setTick((n) => n + 1);
    listeners.add(onChange);
    void ensureLoaded();
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return {
    doc,
    syncState,
    blocked,
    recordGrade: recordExerciseGrade,
    resetAttempt: resetExerciseAttempt,
    setDraft: setExerciseDraft,
    setNote: setExerciseNote,
    toggleWrongBook: toggleExerciseWrongBook,
    retrySync: retryExerciseSync,
  };
}
