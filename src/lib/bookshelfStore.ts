import { useEffect, useState } from 'react';
import { auth } from './api';
import { cloudPullStrict, cloudPut } from './aiSync';
import {
  DEFAULT_BOOKS,
  type BookCategory,
  type BookItem,
  type BookStatus,
} from '../data/bookshelf';

export type BooksSyncState = 'loading' | 'ready' | 'saving' | 'saved' | 'offline';

export interface BookPatch {
  ownedPaper?: boolean;
  ownedPdf?: boolean;
  status?: BookStatus;
  note?: string;
  serverPdf?: string;
  localHint?: string;
  stage?: string;
  title?: string;
  author?: string;
}

export interface ServerPdfFile {
  name: string;
  size: number;
  mtime: string;
}

interface BookshelfDoc {
  overrides: Record<string, BookPatch>;
  customBooks: BookItem[];
  hiddenIds: string[];
  updatedAt?: number;
}

const CLOUD_KEY = 'study-bookshelf';

let doc: BookshelfDoc = { overrides: {}, customBooks: [], hiddenIds: [] };
let syncState: BooksSyncState = 'loading';
let blocked = false;
let loadedUserId: string | null = null;
let booting: Promise<void> | null = null;
let flushTimer: number | null = null;
const listeners = new Set<() => void>();

function resetBookshelfStore() {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  doc = { overrides: {}, customBooks: [], hiddenIds: [] };
  syncState = 'loading';
  blocked = false;
  loadedUserId = null;
  booting = null;
  emit();
}

auth.subscribe(() => {
  const nextUserId = auth.get()?.user.id ?? null;
  if (nextUserId !== loadedUserId) resetBookshelfStore();
});

function emit() {
  listeners.forEach((fn) => fn());
}

function normalize(raw: unknown): BookshelfDoc {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<BookshelfDoc>;
  return {
    overrides: obj.overrides && typeof obj.overrides === 'object' ? { ...obj.overrides } : {},
    customBooks: Array.isArray(obj.customBooks) ? obj.customBooks : [],
    hiddenIds: Array.isArray(obj.hiddenIds) ? obj.hiddenIds : [],
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : undefined,
  };
}

function ensureLoaded() {
  const currentUserId = auth.get()?.user.id ?? null;
  if (currentUserId !== loadedUserId) {
    resetBookshelfStore();
    loadedUserId = currentUserId;
  }
  if (booting) return booting;
  booting = (async () => {
    try {
      const res = await cloudPullStrict<BookshelfDoc>(CLOUD_KEY);
      if (res?.data) doc = normalize(res.data);
      syncState = 'ready';
    } catch {
      blocked = true;
      syncState = 'offline';
    }
    emit();
  })();
  return booting;
}

async function flushNow() {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (blocked) return;
  syncState = 'saving';
  emit();
  const ok = await cloudPut(CLOUD_KEY, {
    overrides: doc.overrides,
    customBooks: doc.customBooks,
    hiddenIds: doc.hiddenIds,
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
  }, 450);
}

export function patchBook(id: string, patch: BookPatch) {
  if (blocked || syncState === 'loading') return;
  const customIdx = doc.customBooks.findIndex((b) => b.id === id);
  if (customIdx >= 0) {
    const nextCustom = [...doc.customBooks];
    nextCustom[customIdx] = { ...nextCustom[customIdx], ...patch };
    doc = { ...doc, customBooks: nextCustom };
  } else {
    doc = {
      ...doc,
      overrides: {
        ...doc.overrides,
        [id]: { ...(doc.overrides[id] ?? {}), ...patch },
      },
    };
  }
  emit();
  scheduleFlush(false);
}

export function addCustomBook(input: {
  category: BookCategory;
  title: string;
  author?: string;
  stage: string;
  note?: string;
  ownedPaper: boolean;
  ownedPdf: boolean;
  status: BookStatus;
  serverPdf?: string;
}) {
  if (blocked || syncState === 'loading') return;
  const cleanTitle = input.title.trim();
  if (!cleanTitle) return;
  const item: BookItem = {
    id: `book-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category: input.category,
    title: cleanTitle,
    author: input.author?.trim() || undefined,
    stage: input.stage.trim() || '自定义',
    note: input.note?.trim() || undefined,
    ownedPaper: input.ownedPaper,
    ownedPdf: input.ownedPdf || Boolean(input.serverPdf),
    status: input.status,
    serverPdf: input.serverPdf || undefined,
    custom: true,
  };
  doc = { ...doc, customBooks: [item, ...doc.customBooks] };
  emit();
  scheduleFlush(true);
}

export function removeBook(id: string) {
  if (blocked || syncState === 'loading') return;
  if (doc.customBooks.some((b) => b.id === id)) {
    doc = { ...doc, customBooks: doc.customBooks.filter((b) => b.id !== id) };
  } else if (!doc.hiddenIds.includes(id)) {
    doc = { ...doc, hiddenIds: [...doc.hiddenIds, id] };
  }
  emit();
  scheduleFlush(true);
}

export function mergeBooks(d: BookshelfDoc): BookItem[] {
  const hidden = new Set(d.hiddenIds);
  const builtins = DEFAULT_BOOKS.filter((b) => !hidden.has(b.id)).map((b) => {
    const ov = d.overrides[b.id];
    return ov ? { ...b, ...ov } : b;
  });
  return [...d.customBooks, ...builtins];
}

export async function fetchServerPdfs(): Promise<ServerPdfFile[]> {
  try {
    const token = auth.get()?.accessToken;
    const res = await fetch('/lab-grade/library/files', {
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { ok?: boolean; files?: ServerPdfFile[] };
    return Array.isArray(json.files) ? json.files : [];
  } catch {
    return [];
  }
}

export function serverPdfUrl(filename: string): string {
  return `/lab-grade/library/file/${encodeURIComponent(filename)}`;
}

export async function openServerPdf(filename: string): Promise<void> {
  const token = auth.get()?.accessToken;
  const res = await fetch(serverPdfUrl(filename), {
    cache: 'no-store',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) return;
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  window.open(objectUrl, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

export function useBookshelf() {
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
    books: mergeBooks(doc),
    syncState,
    blocked,
    patchBook,
    addCustomBook,
    removeBook,
  };
}
