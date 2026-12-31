import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Database,
  HardDrive,
  Laptop,
  MemoryStick,
  RefreshCw,
  Server,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import type { ApiEnvelope } from '../lib/api';
import { DSH_IS_SAME_ORIGIN, DSH_WEB_URL } from '../lib/dsh';
import { useAccess } from '../lib/permissions';
import { useSession } from '../lib/useSession';
import { AdminXhsApiPanel } from '../components/AdminXhsApiPanel';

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

export function MeServerPage() {
  const session = useSession();
  const access = useAccess();
  const user = session?.user ?? null;

  const [api, setApi] = useState<Probe>(CHECKING);
  const [db, setDb] = useState<Probe>(CHECKING);
  const [dsh, setDsh] = useState<Probe>(CHECKING);
  const [mac, setMac] = useState<Probe>(CHECKING);
  const [system, setSystem] = useState<SystemProbe>(CHECKING_SYSTEM);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [checking, setChecking] = useState(false);
  const runningRef = useRef(false);

  // 与拆分前保持一致：服务器监测与 TikHub 开关仅管理员可见。
  const showServerPanel = user?.role === 'ADMIN' && access.permissionSet.has('admin');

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

  const overall = overallStatus(api, db, dsh, system);
  const overallTone =
    overall.tone === 'ok'
      ? 'bg-success-soft text-success-ink'
      : overall.tone === 'danger'
        ? 'bg-danger-soft text-danger-ink'
        : overall.tone === 'warn'
          ? 'bg-warn-soft text-warn'
          : 'bg-surface-2 text-secondary';

  return (
    <div className="flex flex-col gap-4 pb-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">服务器状态</h1>
          <p className="page-note">服务健康监测与外部接口开关</p>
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
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium ${overallTone}`}
            >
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
      ) : (
        <section className="glass flex items-start gap-3 p-4 sm:p-5">
          <span className="bg-surface-2 text-muted grid size-9 shrink-0 place-items-center rounded-full">
            <ShieldAlert size={16} strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-ink text-[15px] font-semibold">仅管理员可见</h2>
            <p className="text-muted mt-0.5 text-[12px]">
              服务器监测与外部接口开关仅对管理员账号开放。
            </p>
          </div>
        </section>
      )}

      {showServerPanel ? <AdminXhsApiPanel /> : null}
    </div>
  );
}
