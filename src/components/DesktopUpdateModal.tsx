import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Check,
  CircleAlert,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  formatBytes,
  getDesktopBridge,
  onOpenDesktopUpdateModal,
  type DesktopUpdateInfo,
  type DesktopUpdateProgress,
} from '../lib/desktopBridge';
import qGirl from '../assets/q-girl.svg';

/* ------------------------------------------------------------------ */
/* 类型与常量                                                          */
/* ------------------------------------------------------------------ */

type Phase = 'intro' | 'running' | 'error';

/** 四步状态指示条：获取安装包 → 校验完整性 → 自动替换应用 → 重启生效 */
const STEPS = ['获取安装包', '校验完整性', '自动替换应用', '重启生效'] as const;

const STAGE_STEP_INDEX: Record<DesktopUpdateProgress['stage'], number> = {
  downloading: 0,
  verifying: 1,
  installing: 2,
  restarting: 3,
  error: 0,
};

/** 把 release notes 拆成逐条要点（支持换行、•/-/* 前缀与 "1." 序号）。 */
function splitNotes(notes?: string | null): string[] {
  const raw = String(notes ?? '').trim();
  if (!raw) return [];
  return raw
    .split(/\r?\n+/)
    .map((line) => line.replace(/^\s*(?:[-*•·]|\d+[.、)])\s*/, '').trim())
    .filter((line) => line.length > 0);
}

/* ------------------------------------------------------------------ */
/* 组件                                                                */
/* ------------------------------------------------------------------ */

/**
 * 桌面端（Mac Electron）美化更新弹窗。
 * - 发现新版本：品牌头像 + 版本对比 + 来源标签 + 包大小 + 更新日志 + 双按钮；
 * - 更新中：平滑进度条 + 百分比 + 已传输/总大小 + 实时速度 + 四步状态条；
 * - 失败：明确报错 + 重新尝试 / 关闭。
 * 普通浏览器 / APK 里 `getDesktopBridge()` 为 null，直接不渲染任何内容。
 */
export function DesktopUpdateModal() {
  const desktop = getDesktopBridge();
  const [info, setInfo] = useState<DesktopUpdateInfo | null>(null);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('intro');
  const [progress, setProgress] = useState<DesktopUpdateProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  /** 平滑展示用的百分比（真实值可能因分块而跳跃，动画追平更顺滑）。 */
  const [shownPercent, setShownPercent] = useState(0);
  const infoRef = useRef<DesktopUpdateInfo | null>(null);

  infoRef.current = info;

  /* --- 订阅主进程推送：发现新版本 --- */
  useEffect(() => {
    if (!desktop) return;
    const offAvailable = desktop.onUpdateAvailable?.((payload) => {
      if (!payload || !payload.hasUpdate) return;
      setInfo(payload);
      // 同一版本仅首次 autoPrompt:true，避免反复弹窗打扰用户
      if (payload.autoPrompt) {
        setPhase('intro');
        setError(null);
        setProgress(null);
        setOpen(true);
      }
    });
    return () => {
      if (typeof offAvailable === 'function') offAvailable();
    };
  }, [desktop]);

  /* --- 订阅主进程推送：实时进度 --- */
  useEffect(() => {
    if (!desktop) return;
    const offProgress = desktop.onUpdateProgress?.((payload) => {
      if (!payload) return;
      setProgress(payload);
      if (payload.stage === 'error') {
        setPhase('error');
        setError(payload.error || payload.message || '更新失败');
      } else {
        setPhase('running');
      }
    });
    return () => {
      if (typeof offProgress === 'function') offProgress();
    };
  }, [desktop]);

  /* --- 挂载后索取当前可用更新（避免错过主进程早期广播）--- */
  useEffect(() => {
    if (!desktop?.getPendingUpdate) return;
    let alive = true;
    void desktop
      .getPendingUpdate()
      .then((payload) => {
        if (!alive || !payload || !payload.hasUpdate) return;
        setInfo((prev) => prev ?? payload);
        if (payload.autoPrompt) {
          setPhase('intro');
          setOpen(true);
        }
      })
      .catch(() => {
        /* 拿不到就不弹窗，保持静默 */
      });
    return () => {
      alive = false;
    };
  }, [desktop]);

  /* --- 侧边栏徽标点击 / 其他入口唤起弹窗 --- */
  useEffect(
    () =>
      onOpenDesktopUpdateModal(() => {
        if (!desktop) return;
        setError(null);
        setPhase('intro');
        setOpen(true);
        const current = infoRef.current;
        if (current?.hasUpdate) return;
        void desktop
          .checkUpdate?.()
          .then((payload) => {
            if (payload) setInfo(payload);
          })
          .catch(() => {
            /* 忽略 */
          });
      }),
    [desktop],
  );

  /* --- 百分比平滑追平 --- */
  const targetPercent = useMemo(() => {
    const raw = Number(progress?.percent);
    if (!Number.isFinite(raw)) return 0;
    return Math.max(0, Math.min(100, raw));
  }, [progress?.percent]);

  useEffect(() => {
    if (phase !== 'running') {
      setShownPercent(targetPercent);
      return;
    }
    setShownPercent((prev) => Math.max(prev, targetPercent));
  }, [phase, targetPercent]);

  /* --- ESC 关闭（仅发现新版本态允许关闭，进行中禁止误关）--- */
  const running = phase === 'running' || starting;
  const close = useCallback(() => {
    if (phase === 'running' || starting) return;
    setOpen(false);
    setError(null);
    setPhase('intro');
    setProgress(null);
    setShownPercent(0);
  }, [phase, starting]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  const handleInstall = useCallback(async () => {
    if (!desktop?.installUpdate || starting || phase === 'running') return;
    const current = infoRef.current;
    setStarting(true);
    setPhase('running');
    setError(null);
    setProgress({
      stage: 'downloading',
      source: current?.hasLocalSource ? 'local' : 'remote',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: current?.size ?? 0,
      speedBytesPerSec: 0,
      message: current?.hasLocalSource ? '正在复制本机新版本安装包…' : '正在下载新版本安装包…',
    });
    setShownPercent(0);
    try {
      const result = await desktop.installUpdate({
        version: current?.version ?? current?.latestVersion ?? undefined,
        latestVersion: current?.latestVersion ?? undefined,
        url: current?.url ?? undefined,
        localPath: current?.localPath ?? undefined,
        sha256: current?.sha256 ?? undefined,
        size: current?.size ?? undefined,
      });
      if (result && result.ok === false) {
        setPhase('error');
        setError(result.error || '更新失败');
      }
    } catch (err) {
      setPhase('error');
      setError((err as Error)?.message || '更新失败');
    } finally {
      setStarting(false);
    }
  }, [desktop, phase, starting]);

  if (!desktop || !open) return null;

  const latestVersion = info?.version ?? info?.latestVersion ?? null;
  const currentVersion = info?.currentVersion ?? null;
  const notes = splitNotes(info?.notes);
  const sourceLocal = Boolean(info?.hasLocalSource);
  const totalBytes = progress?.totalBytes || info?.size || 0;
  const downloadedBytes = progress?.downloadedBytes || 0;
  const speedMBps = (progress?.speedBytesPerSec || 0) / (1024 * 1024);
  const activeStep = progress ? STAGE_STEP_INDEX[progress.stage] : 0;
  const failedStep = phase === 'error';

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="发现小焦新版本"
      data-testid="desktop-update-modal"
      onClick={() => {
        if (!running) close();
      }}
    >
      <div
        className="glass-panel w-full max-w-[440px] overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        {/* ---------- 头部：品牌头像 + 标题 + 版本对比 ---------- */}
        <div className="relative flex items-start gap-3 px-5 pt-5 pb-4">
          <span
            className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full shadow-[0_0_0_2px_#fff,0_8px_20px_rgba(15,23,42,0.16)]"
            style={{ background: 'linear-gradient(160deg, var(--blue-2) 0%, var(--iris-3) 100%)' }}
          >
            <img src={qGirl} alt="" className="size-full object-cover" draggable={false} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Sparkles size={14} strokeWidth={1.9} className="text-brand-ink shrink-0" />
              <h3 className="text-ink truncate text-[15px] font-semibold">
                {phase === 'running' ? '正在自动更新小焦' : phase === 'error' ? '更新未完成' : '发现小焦新版本'}
              </h3>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="text-secondary inline-flex items-center gap-1 rounded-full bg-surface-2/70 px-2 py-[3px] text-[11px] font-medium tabular-nums">
                v{currentVersion ?? '?'}
                <ArrowRight size={11} strokeWidth={2} />
                <span className="text-brand-ink">v{latestVersion ?? '?'}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-medium ${
                  sourceLocal ? 'bg-success-soft text-success-ink' : 'bg-brand-soft text-brand-ink'
                }`}
              >
                {sourceLocal ? '本机镜像极速更新' : '云端安装包'}
              </span>
              {totalBytes > 0 ? (
                <span className="text-muted text-[11px] tabular-nums">{formatBytes(totalBytes)}</span>
              ) : null}
            </div>
          </div>
          {!running ? (
            <button
              type="button"
              aria-label="关闭"
              onClick={close}
              className="text-muted hover:bg-surface-2/70 hover:text-ink -mr-1 grid size-8 shrink-0 place-items-center rounded-full transition-colors"
            >
              <X size={15} strokeWidth={1.9} />
            </button>
          ) : null}
        </div>

        {/* ---------- 发现新版本态：更新日志卡片 ---------- */}
        {phase === 'intro' ? (
          <div className="px-5 pb-5">
            <div className="glass-tile max-h-[210px] overflow-y-auto px-3.5 py-3">
              {notes.length > 0 ? (
                <ul className="flex flex-col gap-1.5">
                  {notes.map((line, index) => (
                    <li key={`${index}-${line}`} className="text-secondary flex items-start gap-2 text-[13px] leading-[1.55]">
                      <span className="bg-brand-soft text-brand-ink mt-[3px] grid size-[15px] shrink-0 place-items-center rounded-full">
                        <Check size={10} strokeWidth={2.4} />
                      </span>
                      <span className="min-w-0 break-words">{line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-secondary text-[13px] leading-[1.6]">
                  本次更新包含体验优化与问题修复，安装完成后会自动重启并生效。
                </p>
              )}
            </div>
            {info?.publishedAt ? (
              <p className="text-muted mt-2 text-[11px]">发布时间：{info.publishedAt}</p>
            ) : null}

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={close}
                className="text-secondary hover:text-ink hover:bg-surface-2/70 min-h-11 flex-1 rounded-full px-4 text-[13px] font-medium transition-colors"
              >
                稍后提醒
              </button>
              <button
                type="button"
                onClick={() => void handleInstall()}
                disabled={starting}
                className="pill pill--solid min-h-11 flex-[1.4] justify-center px-5 text-[13px] font-medium"
              >
                <Download size={15} strokeWidth={1.9} />
                立即更新并自动安装
              </button>
            </div>
            <p className="text-muted mt-2.5 text-center text-[11px] leading-[1.5]">
              安装过程会复制安装包到临时目录，不会修改你的原始安装包文件。
            </p>
          </div>
        ) : null}

        {/* ---------- 更新进行中态：进度条 + 四步状态条 ---------- */}
        {phase === 'running' ? (
          <div className="px-5 pb-5">
            <div className="glass-tile px-4 py-4">
              <div className="flex items-end justify-between gap-3">
                <span className="text-ink text-[26px] leading-none font-semibold tabular-nums">
                  {Math.round(shownPercent)}
                  <span className="text-muted ml-0.5 text-[13px] font-medium">%</span>
                </span>
                <span className="text-muted text-[11px] tabular-nums">
                  {formatBytes(downloadedBytes)} / {formatBytes(totalBytes)}
                  {speedMBps > 0 && progress?.stage === 'downloading'
                    ? ` · ${speedMBps.toFixed(1)} MB/s`
                    : ''}
                </span>
              </div>

              <div className="bg-surface-2 mt-3 h-2.5 w-full overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full transition-[width] duration-300 ease-out"
                  style={{
                    width: `${Math.max(shownPercent, shownPercent > 0 ? 6 : 0)}%`,
                    background: 'linear-gradient(90deg, var(--iris-9) 0%, var(--blue-9) 100%)',
                  }}
                />
              </div>

              <p className="text-secondary mt-3 flex items-center gap-2 text-[12px] leading-[1.5]">
                <Loader2 size={13} strokeWidth={2} className="text-brand-ink shrink-0 animate-spin" />
                <span className="min-w-0 break-words">{progress?.message || '正在准备更新…'}</span>
              </p>
            </div>

            <ol className="mt-4 flex flex-col gap-1.5">
              {STEPS.map((label, index) => {
                const done = !failedStep && index < activeStep;
                const active = !failedStep && index === activeStep;
                return (
                  <li
                    key={label}
                    className={`flex items-center gap-2 rounded-[12px] px-2.5 py-1.5 text-[12px] transition-colors ${
                      active
                        ? 'bg-brand-soft text-brand-ink font-medium'
                        : done
                          ? 'text-secondary'
                          : 'text-muted'
                    }`}
                  >
                    <span
                      className={`grid size-[18px] shrink-0 place-items-center rounded-full text-[10px] font-semibold tabular-nums ${
                        done
                          ? 'bg-success-soft text-success-ink'
                          : active
                            ? 'bg-brand text-white'
                            : 'bg-surface-2 text-muted'
                      }`}
                    >
                      {done ? <Check size={11} strokeWidth={2.6} /> : index + 1}
                    </span>
                    <span className="truncate">{label}</span>
                    {active ? (
                      <span className="text-brand-ink ml-auto shrink-0 text-[11px]">进行中…</span>
                    ) : null}
                  </li>
                );
              })}
            </ol>

            <p className="text-muted mt-3 text-center text-[11px] leading-[1.5]">
              请勿关闭应用，替换完成后会自动重启到新版本。
            </p>
          </div>
        ) : null}

        {/* ---------- 失败态 ---------- */}
        {phase === 'error' ? (
          <div className="px-5 pb-5">
            <div className="bg-danger-soft flex items-start gap-2.5 rounded-[14px] px-3.5 py-3">
              <CircleAlert size={16} strokeWidth={1.9} className="text-danger-ink mt-[2px] shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-danger-ink text-[13px] font-medium">更新没有完成</p>
                <p className="text-secondary mt-1 break-words text-[12px] leading-[1.55]">
                  {error || progress?.message || '未知错误，请稍后重试。'}
                </p>
              </div>
            </div>
            <p className="text-muted mt-2.5 text-[11px] leading-[1.5]">
              临时文件已清理，你的原始安装包文件未受影响。
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={close}
                className="text-secondary hover:text-ink hover:bg-surface-2/70 min-h-11 flex-1 rounded-full px-4 text-[13px] font-medium transition-colors"
              >
                关闭
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('intro');
                  setError(null);
                  setProgress(null);
                  void handleInstall();
                }}
                disabled={starting}
                className="pill pill--solid min-h-11 flex-[1.4] justify-center px-5 text-[13px] font-medium"
              >
                <RefreshCw size={15} strokeWidth={1.9} />
                重新尝试
              </button>
            </div>
          </div>
        ) : null}

        {/* ---------- 底部安全提示 ---------- */}
        {phase !== 'error' ? (
          <div className="hairline-t px-5 pt-3 pb-4">
            <p className="text-muted flex items-center gap-1.5 text-[11px]">
              <ShieldCheck size={12} strokeWidth={1.9} className="shrink-0" />
              SHA-256 完整性校验 · 自动替换并重启
            </p>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
