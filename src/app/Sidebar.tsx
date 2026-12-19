import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, LogOut, Moon, Sun } from 'lucide-react';
import type { User } from '../lib/api';
import qGirl from '../assets/q-girl.svg';
import { filterNavGroups } from './nav';

export function BrandLink({ to = '/' }: { to?: string }) {
  const isApk = import.meta.env.MODE === 'apk';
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
      {isApk ? null : <span className="whitespace-nowrap">菲比啾比卷卷卷</span>}
    </Link>
  );
}

function NavTree({
  variant,
  permissions,
  onNavigate,
}: {
  variant: 'sidebar' | 'drawer';
  permissions: ReadonlySet<string>;
  onNavigate?: () => void;
}) {
  const { pathname } = useLocation();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const alwaysOpen = variant === 'drawer';
  const visibleGroups = filterNavGroups(permissions);

  return (
    <nav aria-label={alwaysOpen ? '全部入口' : '侧边导航'} className="flex flex-col gap-0.5">
      {visibleGroups.map((group) => (
        <div key={group.title} className="contents">
          {group.items.map((item) => {
            const children = (item.children ?? []).filter((child) => child.to !== item.to);
            const childActive = children.some((child) => pathname === child.to);
            const active =
              pathname === item.to || childActive || (!item.children && pathname.startsWith(`${item.to}/`));
            const hasChildren = children.length > 0;
            const open = alwaysOpen || (openGroups[item.to] ?? (active && hasChildren));
            const Icon = item.icon;
            const singleChild =
              item.children && item.children.length === 1 ? item.children[0] : null;

            return (
              <div key={item.to}>
                <div
                  className={`flex items-center rounded-[14px] text-[13px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)] ${
                    active
                      ? 'bg-brand-soft text-brand-ink font-medium'
                      : 'text-secondary hover:bg-surface-2/60 hover:text-ink'
                  }`}
                >
                  <Link
                    to={item.to}
                    onClick={onNavigate}
                    aria-current={pathname === item.to ? 'page' : undefined}
                    className="flex min-h-11 flex-1 items-center gap-2.5 px-3 py-2 lg:min-h-0"
                  >
                    <Icon size={16} strokeWidth={active ? 2 : 1.75} className="shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                  {!alwaysOpen && hasChildren ? (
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

interface DesktopSidebarProps {
  user: User | null;
  permissions: ReadonlySet<string>;
  defaultRoute: string;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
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

  return (
    <aside className="glass sticky top-5 hidden max-h-[calc(100dvh-2.5rem)] w-[236px] shrink-0 flex-col p-2 lg:flex">
      <div className="px-2 pt-1.5 pb-2">
        <BrandLink to={defaultRoute} />
      </div>

      <div className="hairline-t flex min-h-0 flex-1 flex-col pt-2">
        <p className="text-muted px-3 pb-1.5 text-[12px]">学习</p>
        <div className="min-h-0 overflow-y-auto">
          <NavTree variant="sidebar" permissions={permissions} />
        </div>
      </div>

      <div className="hairline-t mt-2 pt-2">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
          className="text-secondary hover:bg-surface-2/60 hover:text-ink flex min-h-10 w-full items-center gap-2.5 rounded-[14px] px-3 text-[13px] transition-colors duration-[var(--duration)] ease-[var(--ease-out)]"
        >
          {dark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
          {dark ? '浅色模式' : '深色模式'}
        </button>

        <div className="mt-1 flex items-center gap-2 rounded-[14px] px-2 py-1.5">
          <span className="bg-brand-soft text-brand-ink grid size-8 shrink-0 place-items-center rounded-full text-[12px] font-semibold">
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-ink truncate text-[13px] font-medium">{user?.username ?? '未登录'}</p>
            <p className="text-muted text-[12px]">{user?.role === 'ADMIN' ? '管理员' : '学员'}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="退出登录"
            title="退出登录"
            className="text-muted hover:bg-surface-2 hover:text-ink grid size-9 shrink-0 place-items-center rounded-full transition-colors"
          >
            <LogOut size={15} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </aside>
  );
}

export { NavTree };
