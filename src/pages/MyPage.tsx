import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bot,
  ChevronRight,
  Database,
  HardDrive,
  Laptop,
  LogOut,
  MemoryStick,
  Menu,
  RefreshCw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  type LucideIcon,
} from 'lucide-react';
import { authApi, getPersist, type ApiEnvelope, type User } from '../lib/api';
import { DSH_IS_SAME_ORIGIN, DSH_WEB_URL } from '../lib/dsh';
import { useAccess } from '../lib/permissions';
import { useSession } from '../lib/useSession';
import { useStudyTracker, type SyncState } from '../lib/studyTracker';
import { useOpenNavDrawer } from '../app/NavDrawerContext';
import { filterNavGroups } from '../app/nav';
import { AdminPermissionsPanel } from '../components/AdminPermissionsPanel';
import { AdminApkRolloutPanel } from '../components/AdminApkRolloutPanel';
import { AdminXhsApiPanel } from '../components/AdminXhsApiPanel';
import { getVisibleMobileTabs, useCustomVisibleTabIds } from '../lib/tabPreferences';

type ProbeState = 'checking' | 'up' | 'warn' | 'down';

interface Probe {
  state: ProbeState;
  latencyMs?: number;
  detail?: string;
}

interface ResourceUsage {
  usedBytes: number;
  totalBytes: number;
  percent: number;
}

interface SystemMetrics {
  status: string;
  memory: ResourceUsage | null;
  disk: ResourceUsage | null;
}

interface MacDshStatus {
  online?: boolean;
  state?: string;
  detail?: string;
  checkedAt?: string;
}

interface SystemProbe extends Probe {
  memory?: ResourceUsage | null;
  disk?: ResourceUsage | null;
}

const CHECKING: Probe = { state: 'checking' };
const CHECKING_SYSTEM: SystemProbe = { state: 'checking' };

const SYNC_LABEL: Record<SyncState, string> = {
  loading: '正在同步',
  ready: '已同步',
  saving: '保存中',
  saved: '已保存',
  offline: '离线（本地暂存）',
};

function errorText(error: unknown) {
  if ((error as { name?: string } | null)?.name === 'AbortError') return '请求超时';
  return error instanceof Error && error.message ? error.message : '无法连接';
}

async function fetchEnvelope<T>(path: string, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`/api/v1${path}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    const body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
    if (!res.ok || !body || body.code !== 0) {
      throw new Error(body?.message || (res.status === 503 ? '服务暂不可用' : `HTTP ${res.status}`));
    }
    return body.data;
  } finally {
    window.clearTimeout(timer);
  }
}

async function probeApi(): Promise<Probe> {
  const started = performance.now();
  try {
    const data = await fetchEnvelope<{ status: string }>('/health');
    const latencyMs = Math.round(performance.now() - started);
    return data.status === 'UP'
      ? { state: 'up', latencyMs }
      : { state: 'warn', latencyMs, detail: `状态 ${data.status}` };
  } catch (error) {
    return { state: 'down', detail: errorText(error) };
  }
}

async function probeDatabase(): Promise<Probe> {
  const started = performance.now();
  try {
    const data = await fetchEnvelope<{ status: string; database: string }>('/health/readiness');
    const latencyMs = Math.round(performance.now() - started);
    const ready = data.status === 'UP' && data.database === 'UP';
    return ready
      ? { state: 'up', latencyMs, detail: '数据库就绪' }
      : { state: 'warn', latencyMs, detail: `数据库 ${data.database}` };
  } catch (error) {
    return { state: 'down', detail: errorText(error) };
  }
}

async function probeDsh(): Promise<Probe> {
  const started = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(DSH_WEB_URL, {
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'include',
      signal: controller.signal,
      ...(DSH_IS_SAME_ORIGIN ? {} : { mode: 'no-cors' as const }),
    });
    const latencyMs = Math.round(performance.now() - started);
    if (!DSH_IS_SAME_ORIGIN || res.type === 'opaque') return { state: 'up', latencyMs, detail: '在线' };
    if (res.ok) return { state: 'up', latencyMs, detail: '在线（已登录）' };
    if (res.status === 401 || res.status === 403) {
      return { state: 'up', latencyMs, detail: '在线（需登录）' };
    }
    return { state: 'down', latencyMs, detail: `HTTP ${res.status}` };
  } catch (error) {
    return { state: 'down', detail: errorText(error) };
  } finally {
    window.clearTimeout(timer);
  }
}

async function probeMacDsh(): Promise<Probe> {
  const started = performance.now();
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}mac-dsh.json`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(res.status === 404 ? '尚未生成状态' : `HTTP ${res.status}`);
    const data = (await res.json()) as MacDshStatus;
    const checkedAt = data.checkedAt ? Date.parse(data.checkedAt) : Number.NaN;
    if (Number.isFinite(checkedAt) && Date.now() - checkedAt > 90_000) {
      return { state: 'warn', detail: '状态数据已过期' };
    }
    const latencyMs = Math.round(performance.now() - started);
    if (data.online) return { state: 'up', latencyMs, detail: data.detail || '在线' };
    const state = data.state === 'no_port' || data.state === 'no_dsh' ? 'warn' : 'down';
    return {
      state,
      detail: data.detail || (state === 'warn' ? 'DSH 未运行' : 'Mac 离线或反向 SSH 不通'),
    };
  } catch (error) {
    return { state: 'down', detail: errorText(error) };
  }
}

async function probeSystem(): Promise<SystemProbe> {
  const started = performance.now();
  try {
    const data = await fetchEnvelope<SystemMetrics>('/health/system');
    const latencyMs = Math.round(performance.now() - started);
    const missing = !data.memory || !data.disk;
    return {
      state: data.status === 'UP' && !missing ? 'up' : 'warn',
      latencyMs,
      memory: data.memory,
      disk: data.disk,
      detail: missing ? '部分资源指标不可用' : data.status === 'UP' ? undefined : `状态 ${data.status}`,
    };
  } catch (error) {
    return { state: 'down', detail: errorText(error) };
  }
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
}

function overallStatus(api: Probe, db: Probe, dsh: Probe, system: SystemProbe) {
  if ([api, db, dsh, system].some((probe) => probe.state === 'checking')) {
    return { label: '检测中', tone: 'neutral' as const };
  }
  if (api.state === 'down') return { label: '服务异常', tone: 'danger' as const };
  if (db.state === 'down' || dsh.state === 'down' || system.state === 'down') {
    return { label: '部分异常', tone: 'warn' as const };
  }
  if (api.state === 'warn' || db.state === 'warn' || system.state === 'warn') {
    return { label: '需要关注', tone: 'warn' as const };
  }
  return { label: '运行正常', tone: 'ok' as const };
}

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

const PROBE_META: Record<ProbeState, { label: string; dot: string; text: string }> = {
  checking: { label: '检测中', dot: 'bg-[var(--slate-8)]', text: 'text-muted' },
  up: { label: '在线', dot: 'bg-success', text: 'text-success-ink' },
  warn: { label: '注意', dot: 'bg-warn', text: 'text-warn' },
  down: { label: '离线', dot: 'bg-danger-solid', text: 'text-danger-ink' },
};

function StatusRow({
  icon: Icon,
  label,
  probe,
}: {
  icon: LucideIcon;
  label: string;
  probe: Probe;
}) {
  const meta = PROBE_META[probe.state];
  return (
    <div className="flex items-start gap-3 py-3">
      <span className="bg-brand-soft text-brand-ink mt-0.5 grid size-9 shrink-0 place-items-center rounded-full">
        <Icon size={16} strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-ink text-[14px] font-medium">{label}</span>
          <span className={`inline-flex items-center gap-1 text-[12px] font-medium ${meta.text}`}>
            <span className={`size-1.5 rounded-full ${meta.dot}`} />
            {meta.label}
          </span>
        </div>
        {probe.detail ? <p className="text-muted mt-0.5 break-words text-[12px]">{probe.detail}</p> : null}
      </div>
      <span className="text-secondary shrink-0 pt-0.5 text-[12px] tabular-nums">
        {probe.latencyMs != null ? `${probe.latencyMs} ms` : '—'}
      </span>
    </div>
  );
}

function UsageRow({
  icon: Icon,
  label,
  usage,
  checking,
  detail,
}: {
  icon: LucideIcon;
  label: string;
  usage?: ResourceUsage | null;
  checking: boolean;
  detail?: string;
}) {
  const percent = usage ? Math.min(100, Math.max(0, usage.percent)) : null;
  const fill =
    percent == null
      ? 'bg-[var(--slate-8)]'
      : percent >= 90
        ? 'bg-danger-solid'
        : percent >= 75
          ? 'bg-warn'
          : 'bg-brand';

  return (
    <div className="flex items-start gap-3 py-3">
      <span className="bg-brand-soft text-brand-ink mt-0.5 grid size-9 shrink-0 place-items-center rounded-full">
        <Icon size={16} strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <span className="text-ink text-[14px] font-medium">{label}</span>
          <span className="text-ink shrink-0 text-[13px] font-semibold tabular-nums">
            {percent != null ? `${Math.round(percent)}%` : checking ? '检测中' : '—'}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={`${label}占用率`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? undefined}
          className="bg-surface-2 mt-2 h-1.5 overflow-hidden rounded-full"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${fill}`}
            style={{ width: `${percent ?? 0}%` }}
          />
        </div>
        <p className="text-muted mt-1 text-[12px] tabular-nums">
          {usage
            ? `已用 ${formatBytes(usage.usedBytes)} / 共 ${formatBytes(usage.totalBytes)}`
            : checking
              ? '读取中…'
              : detail || '无法读取'}
        </p>
      </div>
    </div>
  );
}

export function MyPage() {
  const isApk = import.meta.env.MODE === 'apk';
  const session = useSession();
  const access = useAccess();
  const cachedUser = session?.user ?? null;
  const navigate = useNavigate();
  const customVisibleTabIds = useCustomVisibleTabIds();
  const openDrawer = useOpenNavDrawer();

  const [profile, setProfile] = useState<User | null>(cachedUser);
  const [api, setApi] = useState<Probe>(CHECKING);
  const [db, setDb] = useState<Probe>(CHECKING);
  const [dsh, setDsh] = useState<Probe>(CHECKING);
  const [mac, setMac] = useState<Probe>(CHECKING);
  const [system, setSystem] = useState<SystemProbe>(CHECKING_SYSTEM);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [checking, setChecking] = useState(false);
  const runningRef = useRef(false);

  const user = profile ?? cachedUser;
  const isAdmin = user?.role === 'ADMIN' && access.permissionSet.has('admin');
  const showServerPanel = isAdmin;
  const canUseStudyTracker =
    access.permissionSet.has('today') ||
    access.permissionSet.has('tasks') ||
    access.permissionSet.has('english') ||
    access.permissionSet.has('code');

  const check = useCallback(async () => {
    if (!showServerPanel || runningRef.current) return;
    runningRef.current = true;
    setChecking(true);
    try {
      const [nextApi, nextDb, nextDsh, nextMac, nextSystem] = await Promise.all([
        probeApi(),
        probeDatabase(),
        probeDsh(),
        probeMacDsh(),
        probeSystem(),
      ]);
      setApi(nextApi);
      setDb(nextDb);
      setDsh(nextDsh);
      setMac(nextMac);
      setSystem(nextSystem);
      setCheckedAt(new Date());
    } finally {
      setChecking(false);
      runningRef.current = false;
    }
  }, [showServerPanel]);

  useEffect(() => {
    if (!showServerPanel) return;
    void check();
    const timer = window.setInterval(() => void check(), 30_000);
    return () => window.clearInterval(timer);
  }, [showServerPanel, check]);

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
  const overall = overallStatus(api, db, dsh, system);
  const overallTone =
    overall.tone === 'ok'
      ? 'bg-success-soft text-success-ink'
      : overall.tone === 'danger'
        ? 'bg-danger-soft text-danger-ink'
        : overall.tone === 'warn'
          ? 'bg-warn-soft text-warn'
          : 'bg-surface-2 text-secondary';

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
          <h1 className="page-title">我的</h1>
          <p className="page-note">{showServerPanel ? '账号信息与系统管理' : '账号信息'}</p>
        </div>
        {showServerPanel ? (
          <button
            type="button"
            onClick={() => void check()}
            disabled={checking}
            aria-label="刷新服务器状态"
            className="pill min-h-11 shrink-0 px-3 text-[13px]"
          >
            <RefreshCw size={15} strokeWidth={1.8} className={checking ? 'animate-spin' : ''} />
            {checking ? '检测中' : '刷新'}
          </button>
        ) : null}
      </div>

      <div className={showServerPanel ? 'grid gap-4 lg:grid-cols-2' : 'max-w-[560px]'}>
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

        {showServerPanel ? (
          <section className="glass p-4 sm:p-5" aria-labelledby="server-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="bg-brand-soft text-brand-ink grid size-9 shrink-0 place-items-center rounded-full">
                  <Server size={16} strokeWidth={1.8} />
                </span>
                <div>
                  <h2 id="server-heading" className="text-ink text-[16px] font-semibold">
                    服务器监测
                  </h2>
                  <p className="text-muted text-[12px]">主站、数据库、AI 对话、Mac DSH 与资源占用</p>
                </div>
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium ${overallTone}`}>
                <span className="size-1.5 rounded-full bg-current" />
                {overall.label}
              </span>
            </div>

            <div className="hairline-t divide-line/70 mt-4 divide-y">
              <StatusRow icon={Server} label="主站接口" probe={api} />
              <StatusRow icon={Database} label="数据库" probe={db} />
              <StatusRow icon={Bot} label="AI 对话（DSH）" probe={dsh} />
              <StatusRow icon={Laptop} label="Mac DSH" probe={mac} />
              <UsageRow
                icon={MemoryStick}
                label="内存"
                usage={system.memory}
                checking={system.state === 'checking'}
                detail={system.detail}
              />
              <UsageRow
                icon={HardDrive}
                label="磁盘"
                usage={system.disk}
                checking={system.state === 'checking'}
                detail={system.detail}
              />
            </div>

            <div className="text-muted mt-3 flex flex-wrap items-center justify-between gap-1 text-[12px]">
              <span>每 30 秒自动检测</span>
              <span className="tabular-nums">
                最近检测：{checkedAt ? checkedAt.toLocaleTimeString('zh-CN', { hour12: false }) : '—'}
              </span>
            </div>
          </section>
        ) : null}
      </div>

      {isAdmin ? <AdminXhsApiPanel /> : null}
      {!isApk && isAdmin ? <AdminPermissionsPanel /> : null}
      {!isApk && isAdmin ? <AdminApkRolloutPanel /> : null}

      <Link
        to="/me/tabs"
        className={`glass flex items-center gap-3 p-4 transition-colors hover:bg-glass-fill-quiet sm:p-5${showServerPanel ? '' : ' max-w-[560px]'}${isApk ? '' : ' lg:hidden'}`}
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

      <section
        className={`glass flex flex-wrap items-center gap-3 p-4 sm:p-5${showServerPanel ? '' : ' max-w-[560px]'}`}
        aria-labelledby="android-heading"
      >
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
  );
}
