import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  CalendarCheck,
  Languages,
  ListChecks,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  RefreshCw,
  Sun,
  UserRound,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { authApi } from '../lib/api';
import { refreshAccess, useAccess } from '../lib/permissions';
import { applyTheme, initialTheme } from '../lib/theme';
import { NavDrawerContext } from './NavDrawerContext';
import { DesktopSidebar, NavTree, BrandLink } from './Sidebar';
import { SiteFooter } from './SiteFooter';
import { useUser } from '../lib/useSession';
import { RouteFallback } from '../components/RouteFallback';
import { prefetchRoute } from './routePrefetch';
import { prefetchDshLaunchUrl } from '../lib/dshAuth';

const IS_APK_BUILD = import.meta.env.MODE === 'apk';
const AiPage = lazy(() => import('../pages/AiPage').then((m) => ({ default: m.AiPage })));

const MOBILE_TABS = [
  { to: '/today', label: '备考', permission: 'today', icon: CalendarCheck, active: (p: string) => p === '/today' },
  {
    to: '/tasks/daily',
    label: '任务',
    permission: 'tasks',
    icon: ListChecks,
    active: (p: string) => p.startsWith('/tasks'),
  },
  { to: '/ai', label: 'AI对话', permission: 'ai', icon: MessageSquare, active: (p: string) => p.startsWith('/ai') },
  {
    to: '/recipes',
    label: '食谱',
    permission: 'recipes',
    icon: UtensilsCrossed,
    active: (p: string) => p.startsWith('/recipes'),
  },
  ...(IS_APK_BUILD
    ? []
    : [
        {
          to: '/english/schedule',
          label: '英语',
          permission: 'english',
          icon: Languages,
          active: (p: string) => p.startsWith('/english'),
        },
      ]),
  {
    to: '/other/ai-trainer',
    label: '人工智能三级',
    permission: 'other:ai-trainer',
    icon: Award,
    active: (p: string) => p.startsWith('/other/ai-trainer'),
  },
  {
    to: '/me',
    label: '我的',
    permission: null as string | null,
    icon: UserRound,
    active: (p: string) => p === '/me',
  },
];

function MobileTabBar({ permissions }: { permissions: ReadonlySet<string> }) {
  const { pathname } = useLocation();
  const hasFullClassicTabs =
    permissions.has('today') &&
    permissions.has('tasks') &&
    permissions.has('ai') &&
    (IS_APK_BUILD ? permissions.has('recipes') : permissions.has('english'));
  const visibleTabs = MOBILE_TABS.filter((tab) => {
    if (tab.permission === null) return true;
    if (tab.permission === 'other:ai-trainer' && hasFullClassicTabs) return false;
    return permissions.has(tab.permission);
  });

  if (visibleTabs.length <= 1) return null;

  const isAi = pathname.startsWith('/ai');
  const itemClass = (active: boolean) =>
    `flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] px-1 py-1 ${
      isAi ? 'text-[13px]' : 'text-[12px]'
    } leading-none transition-colors duration-[var(--duration)] ease-[var(--ease-out)] ${
      active
        ? 'bg-brand-soft text-brand-ink font-medium'
        : 'text-secondary hover:bg-glass-fill-quiet hover:text-ink'
    }`;

  return (
    <nav
      aria-label="快捷导航"
      className="fixed left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-[430px] -translate-x-1/2 lg:hidden"
      style={{ bottom: 'max(0.65rem, env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="glass-panel flex items-stretch gap-1 rounded-[26px] p-1.5">
        {visibleTabs.map(({ to, label, icon: Icon, active }) => {
          const isActive = active(pathname);
          return (
            <Link
              key={to}
              to={to}
              aria-current={isActive ? 'page' : undefined}
              className={itemClass(isActive)}
            >
              <Icon size={19} strokeWidth={isActive ? 2 : 1.75} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function AppShell() {
  const user = useUser();
  const access = useAccess();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [accountOpen, setAccountOpen] = useState(false);
  const [dark, setDark] = useState(() => initialTheme());
  const canAccessAi = access.status === 'ready' && access.permissionSet.has('ai');

  // 悬停、按下或聚焦导航链接时预取目标路由 chunk，减少点击后的等待
  useEffect(() => {
    const onIntent = (event: Event) => {
      const target = event.target as Element | null;
      const anchor = target?.closest?.('a[href]');
      const href = anchor?.getAttribute('href');
      if (href && href.startsWith('/')) prefetchRoute(href);
    };
    document.addEventListener('pointerover', onIntent, { passive: true });
    document.addEventListener('pointerdown', onIntent, { passive: true });
    document.addEventListener('focusin', onIntent);
    return () => {
      document.removeEventListener('pointerover', onIntent);
      document.removeEventListener('pointerdown', onIntent);
      document.removeEventListener('focusin', onIntent);
    };
  }, []);
  const defaultRoute = access.summary?.defaultRoute || '/';

  const [aiMounted, setAiMounted] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const drawerRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (!canAccessAi) {
      setAiMounted(false);
      return;
    }
    prefetchDshLaunchUrl();
    if (import.meta.env.MODE === 'apk' || pathname.startsWith('/ai')) {
      setAiMounted(true);
    }
  }, [canAccessAi, pathname]);

  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  useEffect(() => {
    setAccountOpen(false);
    if (drawerRef.current?.open) drawerRef.current.close();
  }, [pathname]);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    applyTheme(next);
  }

  function openDrawer() {
    setAccountOpen(false);
    if (!drawerRef.current?.open) {
      drawerRef.current?.showModal();
      drawerRef.current?.querySelector<HTMLButtonElement>('button[aria-label="关闭导航"]')?.focus();
    }
  }

  function closeDrawer() {
    drawerRef.current?.close();
  }

  async function signOut() {
    await authApi.signOut();
    navigate('/login', { replace: true });
  }

  if (access.status === 'idle' || access.status === 'loading') {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4">
        <div className="glass flex items-center gap-2.5 px-5 py-3.5 text-[14px] text-secondary">
          <Loader2 size={16} className="animate-spin text-brand" />
          正在加载账号权限…
        </div>
      </main>
    );
  }

  if (access.status === 'error') {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4">
        <div className="glass flex w-full max-w-[380px] flex-col items-center gap-3 p-6 text-center">
          <h1 className="page-title">权限校验失败</h1>
          <p className="text-secondary text-[13px]">{access.error || '无法从服务端读取权限配置'}</p>
          <div className="mt-2 flex w-full gap-2">
            <button
              type="button"
              onClick={() => void refreshAccess(true)}
              className="pill pill--solid min-h-11 flex-1 px-4 text-[13px]"
            >
              <RefreshCw size={15} strokeWidth={1.8} /> 重试
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="pill text-secondary min-h-11 flex-1 px-4 text-[13px]"
            >
              <LogOut size={15} strokeWidth={1.8} /> 退出登录
            </button>
          </div>
        </div>
      </main>
    );
  }

  const initial = (user?.username ?? '?').slice(0, 1).toUpperCase();
  const isAi = canAccessAi && pathname.startsWith('/ai');
  const isApk = import.meta.env.MODE === 'apk';
  const showMobileHeader = !isApk || pathname === '/me';

  return (
    <NavDrawerContext.Provider value={openDrawer}>
      <div className={isAi ? 'flex h-dvh flex-col overflow-hidden' : 'min-h-dvh'}>
        {showMobileHeader ? (
          <header
            className="sticky top-0 z-30 px-4 pb-1.5 sm:px-6 lg:hidden"
            style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
          >
            <div className="glass-panel flex items-center justify-between gap-2 rounded-full py-1.5 pr-1.5 pl-2">
              <BrandLink to={defaultRoute} />

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
                  title={dark ? '浅色模式' : '深色模式'}
                  className="pill size-11 justify-center p-0 text-secondary hover:text-ink"
                >
                  {dark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
                </button>

                <div ref={accountRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountOpen((v) => !v)}
                    aria-expanded={accountOpen}
                    aria-label="账号菜单"
                    className="pill h-11 gap-2 px-2 text-[13px]"
                  >
                    <span className="bg-brand-soft text-brand-ink grid size-7 place-items-center rounded-full text-[12px] font-semibold">
                      {initial}
                    </span>
                    <span className="text-ink hidden max-w-[6rem] truncate pr-1 sm:inline">
                      {user?.username ?? '未登录'}
                    </span>
                  </button>

                  {accountOpen ? (
                    <div className="glass-panel absolute top-12 right-0 z-30 w-48 p-1.5">
                      <p className="text-muted truncate px-3 pt-1.5 pb-2 text-[12px]">
                        {user?.role === 'ADMIN' ? '管理员' : '学员'}
                      </p>
                      <div className="hairline-t pt-1">
                        <button
                          type="button"
                          onClick={() => void signOut()}
                          className="text-secondary hover:bg-surface-2/70 hover:text-ink flex min-h-11 w-full items-center gap-2 rounded-[14px] px-3 text-[13px] transition-colors"
                        >
                          <LogOut size={15} strokeWidth={1.8} /> 退出登录
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </header>
        ) : null}

        <div
          className={`app-main-wrap mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 gap-6 ${
            isAi
              ? `items-stretch px-0 lg:px-8${isApk ? ' apk-ai-main' : ''}`
              : 'items-start px-4 sm:px-6 lg:px-8'
          }`}
        >
          <DesktopSidebar
            user={user}
            permissions={access.permissionSet}
            defaultRoute={defaultRoute}
            dark={dark}
            onToggleTheme={toggleTheme}
            onSignOut={() => void signOut()}
          />

          <div className={`min-w-0 flex-1 lg:pt-5 ${isAi ? 'flex min-h-0 flex-col' : ''}`}>
            <main className={isAi ? 'flex min-h-0 flex-1 flex-col' : undefined}>
              <Suspense fallback={<RouteFallback />}>
                <Outlet />
                {canAccessAi && (aiMounted || isAi) ? <AiPage active={isAi} /> : null}
              </Suspense>
            </main>
            {!isAi && !isApk && <SiteFooter />}
          </div>
        </div>

        <MobileTabBar permissions={access.permissionSet} />

        <dialog
          ref={drawerRef}
          aria-label="全部导航"
          className="nav-drawer lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) e.currentTarget.close();
          }}
        >
          <div className="glass-panel nav-drawer__sheet">
            <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-1">
              <p className="text-ink text-[15px] font-semibold">全部入口</p>
              <form method="dialog">
                <button type="submit" aria-label="关闭导航" className="pill size-11 justify-center p-0">
                  <X size={17} strokeWidth={1.8} />
                </button>
              </form>
            </div>

            <div className="hairline-t mt-1 px-1.5 py-2">
              <NavTree variant="drawer" permissions={access.permissionSet} onNavigate={closeDrawer} />
            </div>

            <div className="hairline-t mt-1 flex items-center gap-2 px-2 pt-2 pb-1">
              <button
                type="button"
                onClick={toggleTheme}
                className="pill text-secondary min-h-11 flex-1 px-3 text-[13px]"
              >
                {dark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
                {dark ? '浅色模式' : '深色模式'}
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="pill text-secondary min-h-11 flex-1 px-3 text-[13px]"
              >
                <LogOut size={16} strokeWidth={1.8} /> 退出登录
              </button>
            </div>
          </div>
        </dialog>
      </div>
    </NavDrawerContext.Provider>
  );
}
