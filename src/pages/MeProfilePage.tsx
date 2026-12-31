import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  LogOut,
  Menu,
  Rocket,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Users,
} from 'lucide-react';
import { authApi, getPersist, type User } from '../lib/api';
import { useAccess } from '../lib/permissions';
import { useSession } from '../lib/useSession';
import { useStudyTracker, type SyncState } from '../lib/studyTracker';
import { useOpenNavDrawer } from '../app/NavDrawerContext';
import { filterNavGroups } from '../app/nav';
import { getVisibleMobileTabs, useCustomVisibleTabIds } from '../lib/tabPreferences';

const SYNC_LABEL: Record<SyncState, string> = {
  loading: '正在同步',
  ready: '已同步',
  saving: '保存中',
  saved: '已保存',
  offline: '离线（本地暂存）',
};

function AccountRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-[13px]">
      <dt className="text-muted shrink-0">{label}</dt>
      <dd className={`min-w-0 break-words text-right ${tone ?? 'text-ink'}`}>{value}</dd>
    </div>
  );
}

function StudySyncRow() {
  const { syncState } = useStudyTracker();
  const syncTone =
    syncState === 'offline'
      ? 'text-warn'
      : syncState === 'ready' || syncState === 'saved'
        ? 'text-success-ink'
        : 'text-secondary';
  return <AccountRow label="学习数据" value={SYNC_LABEL[syncState]} tone={syncTone} />;
}

export function MeProfilePage() {
  const isApk = import.meta.env.MODE === 'apk';
  const session = useSession();
  const access = useAccess();
  const cachedUser = session?.user ?? null;
  const navigate = useNavigate();
  const customVisibleTabIds = useCustomVisibleTabIds();
  const openDrawer = useOpenNavDrawer();

  const [profile, setProfile] = useState<User | null>(cachedUser);

  const user = profile ?? cachedUser;
  const isAdmin = user?.role === 'ADMIN' && access.permissionSet.has('admin');
  const canUseStudyTracker =
    access.permissionSet.has('today') ||
    access.permissionSet.has('tasks') ||
    access.permissionSet.has('english') ||
    access.permissionSet.has('code');

  useEffect(() => {
    let cancelled = false;
    authApi
      .me()
      .then((next) => {
        if (!cancelled) setProfile(next);
      })
      .catch(() => {
        /* 离线时保留本地缓存资料。 */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function signOut() {
    await authApi.signOut();
    navigate('/login', { replace: true });
  }

  const initial = (user?.username ?? '?').slice(0, 1).toUpperCase();

  const grantedLabels = (access.summary?.items ?? [])
    .filter((item) => item.routePrefix != null && item.code !== 'me')
    .map((item) => item.name);
  const permissionLabel = isAdmin
    ? '全部模块（管理员）'
    : grantedLabels.length > 0
      ? grantedLabels.join('、')
      : '暂无授权模块';

  const visibleNavItems = filterNavGroups(access.permissionSet).flatMap((g) => g.items);
  const showDrawerButton = visibleNavItems.filter((item) => item.to !== '/me').length > 1;

  return (
    <div className="flex flex-col gap-4 pb-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">个人信息</h1>
          <p className="page-note">账号资料与登录状态</p>
        </div>
      </div>

      <div className="flex max-w-2xl flex-col gap-4">
        <section className="glass p-4 sm:p-5" aria-labelledby="account-heading">
          <div className="flex items-center gap-3">
            <span className="bg-brand-soft text-brand-ink grid size-12 shrink-0 place-items-center rounded-full text-[17px] font-semibold">
              {initial}
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="account-heading" className="text-ink truncate text-[16px] font-semibold">
                {user?.username ?? '未登录'}
              </h2>
              <p className="text-muted mt-0.5 text-[12px]">
                {user?.role === 'ADMIN' ? '管理员' : '学员'}（已登录）
              </p>
            </div>
            <span className="bg-success-soft text-success-ink inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium">
              <ShieldCheck size={13} strokeWidth={1.8} /> 正常
            </span>
          </div>

          <dl className="hairline-t divide-line/70 mt-4 divide-y">
            <AccountRow label="用户名" value={user?.username ?? '—'} />
            <AccountRow label="邮箱" value={user?.email || '未绑定'} />
            <AccountRow label="账号角色" value={user?.role === 'ADMIN' ? '管理员' : '学员'} />
            <AccountRow label="可用模块" value={permissionLabel} />
            <AccountRow
              label="登录状态"
              value={getPersist() ? '已登录（自动登录）' : '已登录（仅当前标签页）'}
            />
            {canUseStudyTracker ? <StudySyncRow /> : null}
          </dl>

          <button
            type="button"
            onClick={() => void signOut()}
            className="pill text-danger-ink mt-4 min-h-11 w-full px-4 text-[13px]"
          >
            <LogOut size={15} strokeWidth={1.8} /> 退出登录
          </button>
        </section>

        <Link
          to="/me/tabs"
          className={`glass flex items-center gap-3 p-4 transition-colors hover:bg-glass-fill-quiet sm:p-5${isApk ? '' : ' lg:hidden'}`}
          aria-label="底部导航栏设置"
        >
          <span className="bg-brand-soft text-brand-ink grid size-9 shrink-0 place-items-center rounded-full">
            <SlidersHorizontal size={16} strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-ink text-[15px] font-semibold">底部导航栏设置</h2>
            <p className="text-muted mt-0.5 truncate text-[12px]">
              当前显示：
              {getVisibleMobileTabs(
                access.status === 'ready' ? access.permissionSet : new Set<string>(),
                customVisibleTabIds,
              )
                .map((t) => t.label)
                .join('、')}
            </p>
          </div>
          <ChevronRight size={18} strokeWidth={1.8} className="text-muted shrink-0" />
        </Link>

        {/* 管理入口：原「我的」页内嵌的管理面板已拆成独立页面，这里保留（移动端）入口卡片 */}
        {!isApk && isAdmin ? (
          <>
            <Link
              to="/me/users"
              className="glass flex items-center gap-3 p-4 transition-colors hover:bg-glass-fill-quiet sm:p-5"
              aria-label="用户与权限管理"
            >
              <span className="bg-brand-soft text-brand-ink grid size-9 shrink-0 place-items-center rounded-full">
                <Users size={16} strokeWidth={1.8} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-ink text-[15px] font-semibold">用户与权限管理</h2>
                <p className="text-muted mt-0.5 truncate text-[12px]">账号列表、角色与模块授权</p>
              </div>
              <ChevronRight size={18} strokeWidth={1.8} className="text-muted shrink-0" />
            </Link>
            <Link
              to="/me/apk-rollout"
              className="glass flex items-center gap-3 p-4 transition-colors hover:bg-glass-fill-quiet sm:p-5"
              aria-label="APK 更新灰度控制"
            >
              <span className="bg-brand-soft text-brand-ink grid size-9 shrink-0 place-items-center rounded-full">
                <Rocket size={16} strokeWidth={1.8} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-ink text-[15px] font-semibold">APK 更新灰度控制</h2>
                <p className="text-muted mt-0.5 truncate text-[12px]">安装包版本策略与账号灰度名单</p>
              </div>
              <ChevronRight size={18} strokeWidth={1.8} className="text-muted shrink-0" />
            </Link>
          </>
        ) : null}

        <section className="glass flex flex-wrap items-center gap-3 p-4 sm:p-5" aria-labelledby="android-heading">
          <span className="bg-brand-soft text-brand-ink grid size-9 shrink-0 place-items-center rounded-full">
            <Smartphone size={16} strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="android-heading" className="text-ink text-[15px] font-semibold">
              安卓客户端
            </h2>
            <p className="text-muted mt-0.5 text-[12px]">安装包与网页版分开部署，点击可直接下载最新 APK</p>
          </div>
          <a
            href="/apk/downloads/xiajiao.apk"
            download
            className="pill min-h-11 shrink-0 px-4 text-[13px]"
            aria-label="下载安卓 APK 安装包"
          >
            下载 APK
          </a>
        </section>

        {showDrawerButton ? (
          <button
            type="button"
            onClick={openDrawer}
            className="pill min-h-11 w-full px-4 text-[13px] lg:hidden"
          >
            <Menu size={16} strokeWidth={1.8} /> 全部学习入口
          </button>
        ) : null}
      </div>
    </div>
  );
}
