import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plug } from 'lucide-react';
import { ApiError, request } from '../lib/api';

interface ExternalApiSetting {
  enabled: boolean;
  searchProvider: string;
  detailMode: string;
  tikhubConfigured: boolean;
  tikhubBalance?: number | null;
  tikhubFreeCredit?: number | null;
}

export function AdminXhsApiPanel() {
  const [setting, setSetting] = useState<ExternalApiSetting | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await request.get<ExternalApiSetting>('/admin/xhs-recipe/external-api');
      setSetting(data);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '读取外部接口开关状态失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle() {
    if (!setting || saving) return;
    const nextEnabled = !setting.enabled;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await request.put<ExternalApiSetting>('/admin/xhs-recipe/external-api', {
        enabled: nextEnabled,
      });
      setSetting(updated);
      setNotice(
        updated.enabled
          ? '已打开 TikHub 计费接口：缓存未命中时将调用外部搜索与详情兜底'
          : '已关闭 TikHub 计费接口：未缓存搜索提示“接口开关为关”，免费访客详情保持可用',
      );
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '更新开关状态失败');
    } finally {
      setSaving(false);
    }
  }

  const enabled = Boolean(setting?.enabled);

  return (
    <section className="glass p-4 sm:p-5" aria-labelledby="admin-xhs-api-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="bg-brand-soft text-brand-ink grid size-9 shrink-0 place-items-center rounded-full">
            <Plug size={16} strokeWidth={1.8} />
          </span>
          <div>
            <h2 id="admin-xhs-api-heading" className="text-ink text-[16px] font-semibold">
              调用 TikHub 外部接口
            </h2>
            <p className="text-muted text-[12px]">
              {loading
                ? '正在读取当前开关状态…'
                : enabled
                  ? '已打开：缓存未命中时调用 TikHub 计费搜索/详情兜底，并启用后台预热'
                  : '已关闭：停用 TikHub 计费接口（未缓存搜索提示“接口开关为关”），免费访客详情正常可用'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!loading && setting?.tikhubBalance != null ? (
            <span
              className="bg-surface-2 text-ink inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium tabular-nums"
              title={
                setting.tikhubFreeCredit != null && setting.tikhubFreeCredit > 0
                  ? `账户余额 $${setting.tikhubBalance.toFixed(2)}，赠送额度 $${setting.tikhubFreeCredit.toFixed(2)}`
                  : `TikHub 剩余余额 $${setting.tikhubBalance.toFixed(2)}`
              }
            >
              余额 ${setting.tikhubBalance.toFixed(2)}
            </span>
          ) : null}
          {!loading && setting ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium ${
                enabled ? 'bg-success-soft text-success-ink' : 'bg-warn-soft text-warn'
              }`}
            >
              <span className="size-1.5 rounded-full bg-current" />
              {enabled ? '已打开' : '已关闭'}
            </span>
          ) : null}

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="调用 TikHub 外部接口开关"
            disabled={loading || saving || !setting}
            onClick={() => void toggle()}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              enabled ? 'bg-brand' : 'bg-surface-2 ring-1 ring-inset ring-line'
            }`}
          >
            <span
              className={`inline-flex size-5 items-center justify-center rounded-full bg-white shadow transition-transform ${
                enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            >
              {saving ? <Loader2 size={12} className="text-brand animate-spin" /> : null}
            </span>
          </button>
        </div>
      </div>

      {error || notice ? (
        <p
          role={error ? 'alert' : 'status'}
          className={`mt-3 rounded-[12px] px-3 py-2 text-[13px] ${
            error ? 'bg-danger-soft text-danger-ink' : 'bg-success-soft text-success-ink'
          }`}
        >
          {error ?? notice}
        </p>
      ) : null}
    </section>
  );
}
