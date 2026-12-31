import { ShieldAlert } from 'lucide-react';
import { useAccess } from '../lib/permissions';
import { useSession } from '../lib/useSession';
import { AdminApkRolloutPanel } from '../components/AdminApkRolloutPanel';

/**
 * 「APK 更新灰度控制」独立页面（路由 /me/apk-rollout）。
 * 从原「我的」页面剥离而来：灰度策略面板仅对管理员账号开放，
 * 非管理员直接访问时给出与原页面一致的权限提示，不发任何管理端请求。
 */
export function MeApkRolloutPage() {
  const session = useSession();
  const access = useAccess();
  const user = session?.user ?? null;
  const showAdminPanel = user?.role === 'ADMIN' && access.permissionSet.has('admin');

  return (
    <div className="flex flex-col gap-4 pb-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">APK 更新灰度控制</h1>
          <p className="page-note">安装包版本策略与账号灰度名单</p>
        </div>
      </div>

      {showAdminPanel ? (
        <div className="max-w-3xl">
          <AdminApkRolloutPanel />
        </div>
      ) : (
        <section className="glass flex items-start gap-3 p-4 sm:p-5">
          <span className="bg-surface-2 text-muted grid size-9 shrink-0 place-items-center rounded-full">
            <ShieldAlert size={16} strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-ink text-[15px] font-semibold">仅管理员可见</h2>
            <p className="text-muted mt-0.5 text-[12px]">
              APK 更新灰度控制仅对管理员账号开放。
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
