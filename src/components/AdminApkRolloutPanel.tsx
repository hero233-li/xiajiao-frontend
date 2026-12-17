import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, RefreshCw, Smartphone } from 'lucide-react';
import { ApiError, request } from '../lib/api';

export type RolloutMode = 'DISABLED' | 'ALLOWLIST' | 'DENYLIST' | 'ALL';

export interface ApkReleaseConfig {
  id: string;
  versionCode: number;
  versionName: string;
  apkUrl: string;
  sha256: string;
  size: number;
  notes: string;
  rolloutMode: RolloutMode;
  enabled: boolean;
  publishedAt: string | null;
  updatedAt: string | null;
}

export interface ApkUserRolloutRow {
  userId: string;
  username: string;
  email: string;
  role: 'ADMIN' | 'USER';
  accountEnabled: boolean;
  allowUpdate: boolean | null;
  effectiveEligible: boolean;
  note: string;
  updatedAt: string | null;
}

export interface AdminApkRolloutOverview {
  release: ApkReleaseConfig;
  users: ApkUserRolloutRow[];
}

const MODE_OPTIONS: { value: RolloutMode; label: string }[] = [
  { value: 'ALLOWLIST', label: '白名单灰度' },
  { value: 'DENYLIST', label: '排除黑名单' },
  { value: 'ALL', label: '全量提示' },
  { value: 'DISABLED', label: '暂停更新' },
];

export const adminApkRolloutApi = {
  overview: () => request.get<AdminApkRolloutOverview>('/admin/apk/rollout'),
  update: (payload: {
    rolloutMode?: RolloutMode;
    enabled?: boolean;
    notes?: string;
    versionCode?: number;
    versionName?: string;
  }) => request.put<AdminApkRolloutOverview>('/admin/apk/rollout', payload),
  setUserTarget: (userId: string, allowUpdate: boolean | null, note = '') =>
    request.put<AdminApkRolloutOverview>(`/admin/apk/rollout/users/${encodeURIComponent(userId)}`, {
      allowUpdate,
      note,
    }),
};

function formatMb(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function AdminApkRolloutPanel() {
  const [data, setData] = useState<AdminApkRolloutOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [mode, setMode] = useState<RolloutMode>('ALLOWLIST');
  const [enabled, setEnabled] = useState(true);
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await adminApkRolloutApi.overview();
      setData(next);
      setMode(next.release.rolloutMode);
      setEnabled(next.release.enabled);
      setNotes(next.release.notes);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '读取 APK 灰度配置失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveStrategy() {
    setBusy('strategy');
    setError(null);
    setNotice(null);
    try {
      const next = await adminApkRolloutApi.update({
        rolloutMode: mode,
        enabled,
        notes,
      });
      setData(next);
      setNotice('APK 更新灰度策略已保存并落库');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '保存灰度策略失败');
    } finally {
      setBusy(null);
    }
  }

  async function toggleUser(row: ApkUserRolloutRow) {
    setBusy(row.userId);
    setError(null);
    setNotice(null);
    try {
      const nextAllow = !row.effectiveEligible;
      const next = await adminApkRolloutApi.setUserTarget(row.userId, nextAllow, '');
      setData(next);
      setNotice(`已${nextAllow ? '开启' : '关闭'} ${row.username} 的 APK 更新推送`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '更新账号灰度状态失败');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="glass p-4 sm:p-5" aria-labelledby="admin-apk-rollout-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="bg-brand-soft text-brand-ink grid size-9 shrink-0 place-items-center rounded-full">
            <Smartphone size={16} strokeWidth={1.8} />
          </span>
          <div>
            <h2 id="admin-apk-rollout-heading" className="text-ink text-[16px] font-semibold">
              APK 更新灰度控制
            </h2>
            <p className="text-muted text-[12px]">按账号控制是否收到客户端更新提示</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="pill min-h-9 px-3 text-[12px] text-secondary"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> 刷新
        </button>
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

      {loading || !data ? (
        <div className="text-secondary mt-4 flex items-center gap-2 text-[13px]">
          <Loader2 size={15} className="animate-spin" /> 正在读取灰度配置…
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <div className="hairline-t flex flex-wrap items-center justify-between gap-2 pt-3 text-[13px]">
            <div className="text-ink">
              当前发布版本：<strong>v{data.release.versionName}</strong>（Code {data.release.versionCode}，{formatMb(data.release.size)}）
            </div>
            <label className="text-secondary flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="check"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              开启更新检测
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMode(opt.value)}
                className={`rounded-full px-3 py-1.5 text-[12px] transition-colors ${
                  mode === opt.value
                    ? 'bg-brand text-white'
                    : 'bg-surface-2 text-secondary hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="更新说明"
              className="field flex-1 text-[13px]"
            />
            <button
              type="button"
              disabled={busy === 'strategy'}
              onClick={() => void saveStrategy()}
              className="pill pill--solid min-h-10 shrink-0 px-4 text-[13px]"
            >
              {busy === 'strategy' ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              保存策略
            </button>
          </div>

          <div className="hairline-t divide-line/70 divide-y pt-2">
            {data.users.map((u) => {
              const saving = busy === u.userId;
              const disabledSwitch = !data.release.enabled || data.release.rolloutMode === 'DISABLED' || data.release.rolloutMode === 'ALL';
              return (
                <div key={u.userId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                  <div className="min-w-0">
                    <p className="text-ink font-medium">
                      {u.username}{' '}
                      <span className="text-muted text-[12px] font-normal">
                        ({u.role === 'ADMIN' ? '管理员' : '学员'})
                      </span>
                    </p>
                    <p className="text-muted text-[12px]">{u.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[12px] font-medium ${
                        u.effectiveEligible
                          ? 'bg-success-soft text-success-ink'
                          : 'bg-surface-2 text-muted'
                      }`}
                    >
                      {u.effectiveEligible ? '会收到更新' : '不推送更新'}
                    </span>
                    <button
                      type="button"
                      disabled={saving || disabledSwitch}
                      onClick={() => void toggleUser(u)}
                      className="pill min-h-9 px-3 text-[12px] text-secondary disabled:opacity-45"
                    >
                      {saving ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : u.effectiveEligible ? (
                        '移出灰度'
                      ) : (
                        '加入灰度'
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
