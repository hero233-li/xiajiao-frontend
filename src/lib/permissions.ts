import { useEffect, useSyncExternalStore } from 'react';
import { auth, request, type User } from './api';
import { useSession } from './useSession';

export interface PermissionItem {
  code: string;
  name: string;
  category: string;
  parentCode: string | null;
  routePrefix: string | null;
  sortOrder: number;
  enabled: boolean;
}

export interface UserAccessSummary {
  userId: string;
  username: string;
  role: User['role'];
  permissions: string[];
  defaultRoute: string | null;
  items: PermissionItem[];
}

export interface AdminUserPermissionSummary {
  id: string;
  username: string;
  email: string;
  role: User['role'];
  enabled: boolean;
  permissions: string[];
  directPermissions: string[];
}

export interface CreateAdminUserInput {
  username: string;
  email: string;
  password: string;
  role: User['role'];
  permissions: string[];
}

export type AccessStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface AccessState {
  status: AccessStatus;
  userId: string | null;
  summary: UserAccessSummary | null;
  permissionSet: ReadonlySet<string>;
  error: string | null;
}

const EMPTY_SET: ReadonlySet<string> = new Set();

let state: AccessState = {
  status: 'idle',
  userId: null,
  summary: null,
  permissionSet: EMPTY_SET,
  error: null,
};

let inflight: Promise<UserAccessSummary | null> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function setState(next: AccessState) {
  state = next;
  emit();
}

export function resetAccessState() {
  inflight = null;
  setState({
    status: 'idle',
    userId: null,
    summary: null,
    permissionSet: EMPTY_SET,
    error: null,
  });
}

auth.subscribe(() => {
  const currentUserId = auth.get()?.user.id ?? null;
  if (!currentUserId) {
    if (state.status !== 'idle' || state.userId !== null) {
      resetAccessState();
    }
    return;
  }
  if (state.userId && state.userId !== currentUserId) {
    resetAccessState();
  }
});

export async function refreshAccess(force = false): Promise<UserAccessSummary | null> {
  const session = auth.get();
  if (!session) {
    resetAccessState();
    return null;
  }
  const userId = session.user.id;
  if (!force && state.status === 'ready' && state.userId === userId && state.summary) {
    return state.summary;
  }
  if (!force && inflight && state.userId === userId) {
    return inflight;
  }

  setState({
    status: 'loading',
    userId,
    summary: state.userId === userId ? state.summary : null,
    permissionSet: state.userId === userId ? state.permissionSet : EMPTY_SET,
    error: null,
  });

  inflight = request
    .get<UserAccessSummary>('/permissions/me')
    .then((summary) => {
      if (auth.get()?.user.id !== userId) return null;
      setState({
        status: 'ready',
        userId,
        summary,
        permissionSet: new Set(summary.permissions),
        error: null,
      });
      return summary;
    })
    .catch((err) => {
      if (auth.get()?.user.id !== userId) return null;
      const message = err instanceof Error ? err.message : '权限信息加载失败';
      setState({
        status: 'error',
        userId,
        summary: null,
        permissionSet: EMPTY_SET,
        error: message,
      });
      return null;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export function getAccessState(): AccessState {
  return state;
}

export function hasPermission(code: string): boolean {
  return state.permissionSet.has(code);
}

export function useAccess(): AccessState {
  const session = useSession();
  const snap = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getAccessState,
    getAccessState,
  );

  useEffect(() => {
    if (!session) return;
    if (snap.userId !== session.user.id || snap.status === 'idle') {
      void refreshAccess();
    }
  }, [session, snap.status, snap.userId]);

  return snap;
}

export const adminPermissionsApi = {
  catalog: () => request.get<PermissionItem[]>('/admin/permissions/catalog'),
  listUsers: () => request.get<AdminUserPermissionSummary[]>('/admin/users'),
  createUser: (payload: CreateAdminUserInput) =>
    request.post<AdminUserPermissionSummary>('/admin/users', payload),
  replacePermissions: (userId: string, permissions: string[]) =>
    request.put<AdminUserPermissionSummary>(`/admin/users/${encodeURIComponent(userId)}/permissions`, {
      permissions,
    }),
  setUserEnabled: (userId: string, enabled: boolean) =>
    request.patch<AdminUserPermissionSummary>(`/admin/users/${encodeURIComponent(userId)}/status`, {
      enabled,
    }),
};
