import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Server,
  SlidersHorizontal,
  Sun,
  User as UserIcon,
  Users,
} from 'lucide-react';
import type { User } from '../lib/api';
import {
  getDesktopBridge,
  openDesktopUpdateModal,
  type DesktopUpdateInfo,
} from '../lib/desktopBridge';
import { applyNavPreferences, useNavPreferences } from '../lib/navPreferences';
import { useAccess } from '../lib/permissions';
import { useUser } from '../lib/useSession';
import { NavManagerModal } from '../components/NavManagerModal';
import qGirl from '../assets/q-girl.svg';
import { filterNavGroups } from './nav';

export function BrandLink({ to = '/' }: { to?: string }) {
  return (
    <Link
      to={to}
      className="text-ink inline-flex min-h-11 items-center gap-2 rounded-full pr-2 text-[15px] font-semibold tracking-tight"
    >
      <span
        className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full shadow-[0_0_0_2px_#fff,0_6px_16px_rgba(15,23,42,0.12)]"
        style={{ background: 'linear-gradient(160deg, var(--blue-2) 0%, var(--iris-3) 100%)' }}
      >
        <img src={qGirl} alt="" className="size-full object-cover" draggable={false} />
      </span>
      <span className="whitespace-nowrap">菲比啾比卷卷卷</span>
    </Link>
  );
}

/**
 * 桌面端（Mac Electron）专属的版本号 + 一键检查更新入口。
 * 普通浏览器 / APK 里 `getDesktopBridge()` 为 null，这里直接不渲染任何内容。
 */
function DesktopVersionBadge() {
  const desktop = getDesktopBridge();
  const [version, setVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [update, setUpdate] = useState<DesktopUpdateInfo | null>(null);
  const hintTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!desktop?.getVersion) return;
    let alive = true;
    void desktop
      .getVersion()
      .then((info) => {
        if (alive && info?.version) setVersion(info.version);
      })
      .catch(() => {
        /* 拿不到版本号就只显示 "Mac" */
      });
    return () => {
      alive = false;
    };
  }, [desktop]);

  // 主进程后台轮询 / 窗口聚焦检测到新版本时会推送 desktop:update-available，
  // 这里实时接住，让徽标立刻亮起「发现 vX.Y.Z」（点击打开美化更新弹窗）。
  useEffect(() => {
    if (!desktop?.onUpdateAvailable) return;
    const unsubscribe = desktop.onUpdateAvailable((info) => {
      if (!info) return;
      setUpdate(info);
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [desktop]);

  useEffect(
    () => () => {
      if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    },
    [],
  );

  if (!desktop) return null;

  const showHint = (text: string, ms = 2200) => {
    setHint(text);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), ms);
  };

  const latestVersion = update?.hasUpdate ? update.latestVersion : null;

  async function handleCheck() {
    if (checking || !desktop) return;
    if (!desktop.checkUpdate) {
      showHint('当前版本不支持检查更新');
      return;
    }
    setChecking(true);
    setHint(null);
    try {
      const info = await desktop.checkUpdate();
      setUpdate(info ?? null);
      if (!info?.ok) showHint('检查更新失败');
      else if (!info.hasUpdate) showHint('已是最新');
      else openDesktopUpdateModal();
    } catch {
      showHint('检查更新失败');
    } finally {
      setChecking(false);
    }
  }

  /** 点击「发现 vX.Y.Z」徽标：打开美化更新弹窗（不再静默下载 DMG） */
  function handleOpenUpdateModal() {
    openDesktopUpdateModal();
  }

  let label = version ? `Mac v${version}` : 'Mac';
  if (checking) label = '检查更新中…';
  else if (latestVersion) label = `发现 v${latestVersion}`;
  else if (hint) label = hint;

  return (
    <button
      type="button"
      onClick={() => (latestVersion ? handleOpenUpdateModal() : void handleCheck())}
      disabled={checking}
      title={latestVersion ? `点击查看 v${latestVersion} 更新详情` : '点击检查更新'}
      className={`hover:text-brand-ink inline-flex items-center gap-1 rounded-full text-left text-[11px] leading-none transition-colors disabled:opacity-60 ${
        latestVersion ? 'text-brand-ink font-medium' : 'text-muted'
      }`}
    >
      {label}
    </button>
  );
}

function NavTree({
  variant,
  permissions,
  onNavigate,
  collapsed = false,
  onExpandRequest,
}: {
  variant: 'sidebar' | 'drawer';
  permissions: ReadonlySet<string>;
  onNavigate?: () => void;
  /** 仅侧边栏使用：折叠态只渲染居中图标，点击带子菜单的分组会请求展开侧边栏 */
  collapsed?: boolean;
  onExpandRequest?: () => void;
}) {
  const { pathname } = useLocation();
  const user = useUser();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const alwaysOpen = variant === 'drawer';
  // 先按后端权限码过滤（无权限菜单永不展示），再套用当前账号的显隐与排序偏好
  const { items: navPreferences } = useNavPreferences(user?.id);
  const visibleGroups = useMemo(
    () => applyNavPreferences(filterNavGroups(permissions), navPreferences),
    [permissions, navPreferences],
  );

  // 折叠态（侧边栏缩进到 72px）：只渲染居中图标，保留高亮与 title 提示。
  if (collapsed) {
    return (
      <nav aria-label="侧边导航" className="flex flex-col items-center gap-1">
        {visibleGroups.flatMap((group) =>
          group.items.map((item) => {
            const declaredChildren = item.children ?? [];
            const children = declaredChildren.filter((child) => child.to !== item.to);
            const childActive = children.some((child) => pathname === child.to);
            const active =
              pathname === item.to ||
              childActive ||
              (!item.children && pathname.startsWith(`${item.to}/`));
            const hasChildren = children.length > 0;
            const Icon = item.icon;
            const itemClass = `grid size-10 place-items-center rounded-[14px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)] ${
              active
                ? 'bg-brand-soft text-brand-ink'
                : 'text-secondary hover:bg-surface-2/60 hover:text-ink'
            }`;

            if (hasChildren) {
              return (
                <button
                  key={item.to}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  onClick={() => {
                    // 点击分组：先展开侧边栏并展开该分组，再让用户选择子菜单
                    setOpenGroups((prev) => ({ ...prev, [item.to]: true }));
                    onExpandRequest?.();
                  }}
                  className={itemClass}
                >
                  <Icon size={18} strokeWidth={active ? 2 : 1.75} />
                </button>
              );
            }

            return (
              <Link
                key={item.to}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                onClick={onNavigate}
                aria-current={pathname === item.to ? 'page' : undefined}
                className={itemClass}
              >
                <Icon size={18} strokeWidth={active ? 2 : 1.75} />
              </Link>
            );
          }),
        )}
      </nav>
    );
  }

  return (
    <nav aria-label={alwaysOpen ? '全部入口' : '侧边导航'} className="flex flex-col gap-0.5">
      {visibleGroups.map((group) => (
        <div key={group.title} className="contents">
          {group.items.map((item) => {
            const declaredChildren = item.children ?? [];
            const children = declaredChildren.filter((child) => child.to !== item.to);
            const childActive = children.some((child) => pathname === child.to);
            const active =
              pathname === item.to || childActive || (!item.children && pathname.startsWith(`${item.to}/`));
            const hasChildren = children.length > 0;
            const open = alwaysOpen || (openGroups[item.to] ?? (active && hasChildren));
            const Icon = item.icon;
            // 父级没有自己的落地页（to 不在子菜单里，如「后端提升」的 /backend 会重定向进
            // 全屏提升模式）：这类纯分组只负责展开 / 收起，点击父级绝不跳转。
            const groupOnly = hasChildren && !declaredChildren.some((child) => child.to === item.to);
            const singleChild =
              !groupOnly && declaredChildren.length === 1 ? declaredChildren[0] : null;

            return (
              <div key={item.to}>
                <div
                  className={`flex items-center rounded-[14px] text-[13px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)] ${
                    active
                      ? 'bg-brand-soft text-brand-ink font-medium'
                      : 'text-secondary hover:bg-surface-2/60 hover:text-ink'
                  }`}
                >
                  {groupOnly ? (
                    alwaysOpen ? (
                      <div className="flex min-h-11 flex-1 items-center gap-2.5 px-3 py-2 lg:min-h-0">
                        <Icon size={16} strokeWidth={active ? 2 : 1.75} className="shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setOpenGroups((prev) => ({ ...prev, [item.to]: !open }))}
                        aria-label={open ? `收起${item.label}` : `展开${item.label}`}
                        aria-expanded={open}
                        className="flex min-h-11 flex-1 items-center gap-2.5 px-3 py-2 text-left lg:min-h-0"
                      >
                        <Icon size={16} strokeWidth={active ? 2 : 1.75} className="shrink-0" />
                        <span className="truncate">{item.label}</span>
                        <ChevronDown
                          size={14}
                          strokeWidth={1.8}
                          className={`ml-auto shrink-0 opacity-70 transition-transform duration-[var(--duration)] ease-[var(--ease-out)] ${
                            open ? '' : '-rotate-90'
                          }`}
                        />
                      </button>
                    )
                  ) : (
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      aria-current={pathname === item.to ? 'page' : undefined}
                      className="flex min-h-11 flex-1 items-center gap-2.5 px-3 py-2 lg:min-h-0"
                    >
                      <Icon size={16} strokeWidth={active ? 2 : 1.75} className="shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  )}
                  {!alwaysOpen && hasChildren && !groupOnly ? (
                    <button
                      type="button"
                      onClick={() => setOpenGroups((prev) => ({ ...prev, [item.to]: !open }))}
                      aria-label={open ? `收起${item.label}` : `展开${item.label}`}
                      aria-expanded={open}
                      className="grid size-9 shrink-0 place-items-center rounded-full text-current opacity-70 hover:opacity-100"
                    >
                      <ChevronDown
                        size={14}
                        strokeWidth={1.8}
                        className={`transition-transform duration-[var(--duration)] ease-[var(--ease-out)] ${
                          open ? '' : '-rotate-90'
                        }`}
                      />
                    </button>
                  ) : null}
                </div>

                {hasChildren && open ? (
                  <div className="hairline-l mt-1 ml-[23px] flex flex-col gap-0.5 pl-2.5">
                    {children.map((child) => {
                      const isActive = pathname === child.to;
                      return (
                        <Link
                          key={child.to}
                          to={child.to}
                          onClick={onNavigate}
                          aria-current={isActive ? 'page' : undefined}
                          className={`flex min-h-11 items-center rounded-[10px] px-2.5 py-1.5 text-[13px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)] lg:min-h-0 ${
                            isActive
                              ? 'bg-brand-soft/80 text-brand-ink font-medium'
                              : 'text-secondary hover:bg-surface-2/60 hover:text-ink'
                          }`}
                        >
                          {child.label}
                        </Link>
                      );
                    })}
                  </div>
                ) : singleChild ? (
                  <div className="hairline-l mt-1 ml-[23px] flex flex-col gap-0.5 pl-2.5">
                    <Link
                      to={singleChild.to}
                      onClick={onNavigate}
                      aria-current={pathname === singleChild.to ? 'page' : undefined}
                      className={`flex min-h-11 items-center rounded-[10px] px-2.5 py-1.5 text-[13px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)] lg:min-h-0 ${
                        pathname === singleChild.to
                          ? 'bg-brand-soft/80 text-brand-ink font-medium'
                          : 'text-secondary hover:bg-surface-2/60 hover:text-ink'
                      }`}
                    >
                      {singleChild.label}
                    </Link>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** 侧边栏折叠状态持久化 key（Web 与 Mac 通用） */
const SIDEBAR_COLLAPSED_KEY = 'xiajiao:sidebar-collapsed';

function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

interface DesktopSidebarProps {
  user: User | null;
  permissions: ReadonlySet<string>;
  defaultRoute: string;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
}

/** 账号弹出菜单项：图标 + 标题 + 副文案，当前路由命中时高亮。 */
function AccountMenuItem({
  icon: Icon,
  label,
  description,
  active,
  onClick,
}: {
  icon: typeof UserIcon;
  label: string;
  description: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-[14px] px-2.5 py-2 text-left transition-colors duration-[var(--duration)] ease-[var(--ease-out)] ${
        active ? 'bg-brand-soft text-brand-ink' : 'text-secondary hover:bg-surface-2/70 hover:text-ink'
      }`}
    >
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-full ${
          active ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2/70 text-muted'
        }`}
      >
        <Icon size={15} strokeWidth={active ? 2 : 1.8} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{label}</span>
        <span className="text-muted block truncate text-[11px] leading-tight">{description}</span>
      </span>
    </button>
  );
}

export function DesktopSidebar({
  user,
  permissions,
  defaultRoute,
  dark,
  onToggleTheme,
  onSignOut,
}: DesktopSidebarProps) {
  const initial = (user?.username ?? '?').slice(0, 1).toUpperCase();
  const access = useAccess();
  const [navManagerOpen, setNavManagerOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const onProfileRoute = pathname === '/me' || pathname === '/me/profile';
  const onServerRoute = pathname === '/me/server';
  const onUsersRoute = pathname === '/me/users';
  const onApkRolloutRoute = pathname === '/me/apk-rollout';
  // 用户与权限管理 / APK 更新灰度控制属管理员专属页面，非管理员不展示入口。
  const isAdmin = user?.role === 'ADMIN' && access.permissionSet.has('admin');

  // 点击菜单外部或按 ESC 关闭账号弹出菜单
  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  // 路由变化后自动收起（例如从别处跳转进个人信息页）
  useEffect(() => {
    setAccountMenuOpen(false);
  }, [pathname]);

  // 折叠状态持久化：刷新 / 重启后保持用户上次选择的「展开 / 缩进」
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      /* 隐私模式下忽略 */
    }
  }, [collapsed]);

  const closeAccountMenu = () => setAccountMenuOpen(false);

  function openProfile() {
    closeAccountMenu();
    navigate('/me/profile');
  }

  function openServerStatus() {
    closeAccountMenu();
    navigate('/me/server');
  }

  function openUsers() {
    closeAccountMenu();
    navigate('/me/users');
  }

  function openApkRollout() {
    closeAccountMenu();
    navigate('/me/apk-rollout');
  }

  function openNavManager() {
    closeAccountMenu();
    setNavManagerOpen(true);
  }

  return (
    <aside
      className={`glass sticky top-5 hidden max-h-[calc(100dvh-2.5rem)] shrink-0 flex-col p-2 transition-[width] duration-200 ease-out lg:flex ${
        collapsed ? 'w-[72px]' : 'w-[236px]'
      }`}
    >
      {collapsed ? (
        <div className="flex flex-col items-center gap-1 px-0.5 pt-1.5 pb-2">
          <Link
            to={defaultRoute}
            title="菲比啾比卷卷卷"
            aria-label="菲比啾比卷卷卷"
            className="inline-flex items-center justify-center rounded-full"
          >
            <span
              className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full shadow-[0_0_0_2px_#fff,0_6px_16px_rgba(15,23,42,0.12)]"
              style={{ background: 'linear-gradient(160deg, var(--blue-2) 0%, var(--iris-3) 100%)' }}
            >
              <img src={qGirl} alt="" className="size-full object-cover" draggable={false} />
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title="展开侧边栏"
            aria-label="展开侧边栏"
            className="text-muted hover:bg-surface-2/60 hover:text-ink grid size-8 shrink-0 place-items-center rounded-[12px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)]"
          >
            <PanelLeftOpen size={16} strokeWidth={1.8} />
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-0.5 px-2 pt-1.5 pb-2">
          <div className="flex items-center justify-between gap-1">
            <BrandLink to={defaultRoute} />
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="收起侧边栏"
              aria-label="收起侧边栏"
              className="text-muted hover:bg-surface-2/60 hover:text-ink grid size-8 shrink-0 place-items-center rounded-[12px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)]"
            >
              <PanelLeftClose size={16} strokeWidth={1.8} />
            </button>
          </div>
          <div className="pl-9">
            <DesktopVersionBadge />
          </div>
        </div>
      )}

      <div className={`hairline-t flex min-h-0 flex-1 flex-col pt-2 ${collapsed ? 'items-center' : ''}`}>
        {collapsed ? null : <p className="text-muted px-3 pb-1.5 text-[12px]">学习</p>}
        <div className={`min-h-0 overflow-y-auto ${collapsed ? 'flex w-full justify-center' : ''}`}>
          <NavTree
            variant="sidebar"
            permissions={permissions}
            collapsed={collapsed}
            onExpandRequest={() => setCollapsed(false)}
          />
        </div>
      </div>

      <div className={`hairline-t mt-2 pt-2 ${collapsed ? 'flex flex-col items-center' : ''}`}>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
          title={dark ? '浅色模式' : '深色模式'}
          className={`text-secondary hover:bg-surface-2/60 hover:text-ink flex items-center rounded-[14px] text-[13px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)] ${
            collapsed
              ? 'size-10 justify-center'
              : 'min-h-10 w-full gap-2.5 px-3'
          }`}
        >
          {dark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
          {collapsed ? null : dark ? '浅色模式' : '深色模式'}
        </button>

        <div ref={accountRef} className={`relative mt-1 ${collapsed ? 'flex justify-center' : ''}`}>
          {accountMenuOpen ? (
            <div
              role="menu"
              aria-label="账号与菜单设置"
              className={`glass-panel absolute z-40 rounded-2xl p-1.5 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.28)] ${
                collapsed
                  ? 'bottom-0 left-[calc(100%+0.6rem)] w-64'
                  : 'bottom-[calc(100%+0.5rem)] left-0 w-full'
              }`}
            >
              <p className="text-muted px-2.5 pt-1 pb-1.5 text-[11px]">
                {user?.username ?? '未登录'} · {user?.role === 'ADMIN' ? '管理员' : '学员'}
              </p>
              <div className="flex flex-col gap-0.5">
                <AccountMenuItem
                  icon={UserIcon}
                  label="个人信息"
                  description="账号资料与登录状态"
                  active={onProfileRoute}
                  onClick={openProfile}
                />
                <AccountMenuItem
                  icon={Server}
                  label="服务器状态"
                  description="服务监测与外部接口开关"
                  active={onServerRoute}
                  onClick={openServerStatus}
                />
                {isAdmin ? (
                  <AccountMenuItem
                    icon={Users}
                    label="用户与权限管理"
                    description="账号列表、角色与模块授权"
                    active={onUsersRoute}
                    onClick={openUsers}
                  />
                ) : null}
                {isAdmin ? (
                  <AccountMenuItem
                    icon={Rocket}
                    label="APK 更新灰度控制"
                    description="安装包版本策略与灰度名单"
                    active={onApkRolloutRoute}
                    onClick={openApkRollout}
                  />
                ) : null}
                <AccountMenuItem
                  icon={SlidersHorizontal}
                  label="菜单管理"
                  description="自定义菜单显示与排序"
                  onClick={openNavManager}
                />
              </div>
            </div>
          ) : null}

          <div
            role="button"
            tabIndex={0}
            aria-label="账号与菜单设置"
            aria-haspopup="menu"
            aria-expanded={accountMenuOpen}
            title={collapsed ? `账号与菜单设置（${user?.username ?? '未登录'}）` : '账号与菜单设置'}
            onClick={() => setAccountMenuOpen((open) => !open)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setAccountMenuOpen((open) => !open);
              }
            }}
            className={`group flex cursor-pointer items-center rounded-[14px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)] ${
              collapsed ? 'size-10 justify-center' : 'gap-2 px-2 py-1.5'
            } ${
              accountMenuOpen
                ? 'bg-surface-2/70 ring-1 ring-inset ring-[var(--glass-edge-strong)]'
                : 'hover:bg-surface-2/60'
            }`}
          >
            <span className="bg-brand-soft text-brand-ink grid size-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold">
              {initial}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-ink truncate text-[13px] font-medium">{user?.username ?? '未登录'}</p>
              <p className="text-muted text-[12px]">{user?.role === 'ADMIN' ? '管理员' : '学员'}</p>
            </div>
            <ChevronUp
              size={13}
              strokeWidth={1.8}
              aria-hidden
              className={`text-muted shrink-0 transition-all duration-[var(--duration)] ease-[var(--ease-out)] group-hover:opacity-100 ${
                accountMenuOpen ? 'rotate-180 opacity-100' : 'opacity-60'
              }`}
            />
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                closeAccountMenu();
                onSignOut();
              }}
              aria-label="退出登录"
              title="退出登录"
              className="text-muted hover:bg-surface-2 hover:text-ink grid size-9 shrink-0 place-items-center rounded-full transition-colors"
            >
              <LogOut size={15} strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </div>

      <NavManagerModal
        open={navManagerOpen}
        permissions={permissions}
        onClose={() => setNavManagerOpen(false)}
      />
    </aside>
  );
}

export { NavTree };
