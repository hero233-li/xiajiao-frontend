import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Shield, UserPlus } from 'lucide-react';
import { ApiError } from '../lib/api';
import {
  adminPermissionsApi,
  type AdminUserPermissionSummary,
  type PermissionItem,
} from '../lib/permissions';

export function AdminPermissionsPanel() {
  const [catalog, setCatalog] = useState<PermissionItem[]>([]);
  const [users, setUsers] = useState<AdminUserPermissionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPerms, setNewPerms] = useState<string[]>(['other:ai-trainer']);
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});

  const assignableCatalog = catalog.filter((item) => item.code !== 'other' && item.code !== 'admin');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cat, list] = await Promise.all([
        adminPermissionsApi.catalog(),
        adminPermissionsApi.listUsers(),
      ]);
      setCatalog(cat);
      setUsers(list);
      const nextDrafts: Record<string, string[]> = {};
      for (const u of list) {
        nextDrafts[u.id] = u.directPermissions;
      }
      setDrafts(nextDrafts);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '读取权限配置失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function toggleDraft(userId: string, code: string) {
    setDrafts((prev) => {
      const current = new Set(prev[userId] ?? []);
      if (current.has(code)) current.delete(code);
      else current.add(code);
      return { ...prev, [userId]: Array.from(current) };
    });
  }

  function toggleNewPerm(code: string) {
    setNewPerms((prev) => (prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]));
  }

  async function savePermissions(userId: string) {
    setBusyId(userId);
    setError(null);
    setNotice(null);
    try {
      const updated = await adminPermissionsApi.replacePermissions(userId, drafts[userId] ?? []);
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      setDrafts((prev) => ({ ...prev, [userId]: updated.directPermissions }));
      setNotice(`已更新 ${updated.username} 的权限并写入数据库`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '保存权限失败');
    } finally {
      setBusyId(null);
    }
  }

  async function toggleEnabled(u: AdminUserPermissionSummary) {
    setBusyId(u.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await adminPermissionsApi.setUserEnabled(u.id, !u.enabled);
      setUsers((prev) => prev.map((item) => (item.id === u.id ? updated : item)));
      setNotice(`已${updated.enabled ? '启用' : '停用'}账号 ${updated.username}`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '更新账号状态失败');
    } finally {
      setBusyId(null);
    }
  }

  async function createUser(event: React.FormEvent) {
    event.preventDefault();
    if (creating) return;
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const created = await adminPermissionsApi.createUser({
        username: newUsername.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: 'USER',
        permissions: newPerms,
      });
      setUsers((prev) => [...prev, created]);
      setDrafts((prev) => ({ ...prev, [created.id]: created.directPermissions }));
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      setNewPerms(['other:ai-trainer']);
      setNotice(`已创建用户 ${created.username} 并落库权限`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '创建用户失败');
    } finally {
      setCreating(false);
    }
  }

  return (
    <section className="glass p-4 sm:p-5" aria-labelledby="admin-permissions-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="bg-brand-soft text-brand-ink grid size-9 shrink-0 place-items-center rounded-full">
            <Shield size={16} strokeWidth={1.8} />
          </span>
          <div>
            <h2 id="admin-permissions-heading" className="text-ink text-[16px] font-semibold">
              用户与权限管理
            </h2>
            <p className="text-muted text-[12px]">权限配置实时落库持久化</p>
          </div>
        </div>
      </div>

      {(error || notice) && (
        <p
          role={error ? 'alert' : 'status'}
          className={`mt-3 rounded-[12px] px-3 py-2 text-[13px] ${
            error ? 'bg-danger-soft text-danger-ink' : 'bg-success-soft text-success-ink'
          }`}
        >
          {error ?? notice}
        </p>
      )}

      {loading ? (
        <div className="text-secondary mt-4 flex items-center gap-2 text-[13px]">
          <Loader2 size={15} className="animate-spin" /> 正在读取用户与权限…
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-3">
            {users.map((u) => {
              const isAdmin = u.role === 'ADMIN';
              const selected = new Set(drafts[u.id] ?? []);
              const saving = busyId === u.id;
              return (
                <div key={u.id} className="hairline-t pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-ink text-[14px] font-medium">
                        {u.username}{' '}
                        <span className="text-muted text-[12px] font-normal">
                          ({isAdmin ? '管理员' : '学员'} {u.enabled ? '已启用' : '已停用'})
                        </span>
                      </p>
                      <p className="text-muted text-[12px]">{u.email}</p>
                    </div>
                    {!isAdmin ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void toggleEnabled(u)}
                          className="pill min-h-9 px-3 text-[12px] text-secondary"
                        >
                          {u.enabled ? '停用账号' : '启用账号'}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void savePermissions(u.id)}
                          className="pill pill--solid min-h-9 px-3 text-[12px]"
                        >
                          {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                          保存权限
                        </button>
                      </div>
                    ) : (
                      <span className="bg-brand-soft text-brand-ink rounded-full px-2.5 py-1 text-[12px]">
                        管理员默认全权限
                      </span>
                    )}
                  </div>

                  {!isAdmin ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {assignableCatalog.map((item) => {
                        const checked = selected.has(item.code);
                        return (
                          <button
                            key={item.code}
                            type="button"
                            onClick={() => toggleDraft(u.id, item.code)}
                            className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                              checked
                                ? 'bg-brand text-white'
                                : 'bg-surface-2 text-secondary hover:text-ink'
                            }`}
                          >
                            {item.name}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <form onSubmit={createUser} className="hairline-t flex flex-col gap-3 pt-4">
            <p className="text-ink flex items-center gap-1.5 text-[14px] font-medium">
              <UserPlus size={15} strokeWidth={1.8} /> 新建受控用户
            </p>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="用户名"
                className="field text-[13px]"
                required
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="邮箱"
                className="field text-[13px]"
                required
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="初始密码（至少 8 位）"
                className="field text-[13px]"
                minLength={8}
                required
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {assignableCatalog.map((item) => {
                const checked = newPerms.includes(item.code);
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => toggleNewPerm(item.code)}
                    className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                      checked ? 'bg-brand text-white' : 'bg-surface-2 text-secondary hover:text-ink'
                    }`}
                  >
                    {item.name}
                  </button>
                );
              })}
            </div>
            <div>
              <button
                type="submit"
                disabled={creating || !newUsername.trim() || !newEmail.trim() || newPassword.length < 8}
                className="pill pill--solid min-h-10 px-4 text-[13px]"
              >
                {creating ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
                创建用户
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
