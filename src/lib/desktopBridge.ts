/**
 * 小焦桌面端（Electron）桥接层。
 *
 * 桌面端通过 `desktop-mac/electron/preload.cjs` 的 contextBridge 在 `window.xiajiaoDesktop`
 * 上暴露能力；普通浏览器 / APK 里这个对象不存在，所有消费方都要先走 `getDesktopBridge()`
 * 判空，做到 Web 端零影响。
 *
 * 本文件的类型定义与 preload.cjs / main.cjs 的 IPC 载荷 100% 对齐，改主进程时请同步这里。
 */

/** getEnv() 里单个本机命令的探测结果。 */
export interface DesktopCommandInfo {
  name: string;
  found: boolean;
  path: string | null;
}

/** getEnv() 返回的本机环境快照（主进程 detectEnvironment）。 */
export interface DesktopEnvInfo {
  ok: boolean;
  app: string;
  appName: string;
  platform: string;
  arch: string;
  labsRoot: string;
  reviewPort: number;
  reviewEndpoint: string;
  appUrl: string;
  commands: Record<string, DesktopCommandInfo>;
  ideApps: { pycharm: string | null; idea: string | null };
  versions: { electron: string; chrome: string; node: string };
  checkedAt: string;
}

export type DesktopIde = 'pycharm' | 'idea';

/** openInIde() 参数：把文件写进 ~/xiajiao-labs/<labId> 并用本机 IDE 打开。 */
export interface OpenInIdePayload {
  labId: string;
  ide: DesktopIde;
  /** 相对 lab 目录的文件名 → 内容，例如 { 'solution.py': '...' }。 */
  files?: Record<string, string>;
  /** 默认 false：已存在的非模板文件会被保留（不覆盖用户改动）。 */
  overwriteExisting?: boolean;
}

export interface OpenInIdeResult {
  ok: boolean;
  labId: string;
  labDir: string;
  ide: DesktopIde;
  launched: boolean;
  via: string;
  written: string[];
  skipped: Array<{ file: string; reason: string }>;
  message: string;
  openedAt: string;
}

export interface ReadFilePayload {
  labId: string;
  fileName: string;
}

export interface ReadFileResult {
  ok: boolean;
  exists: boolean;
  labId: string;
  fileName: string;
  content: string | null;
  size?: number;
  updatedAt?: string;
  message?: string;
}

export interface WatchLabPayload {
  labId: string;
  /** 只关心这些相对路径（省略则监听整个 lab 目录）。 */
  files?: string[];
}

export interface WatchLabResult {
  ok: boolean;
  labId: string;
  labDir: string;
  recursive: boolean;
  watching: boolean;
}

export interface StopWatchPayload {
  /** 省略 labId 表示停掉全部监听。 */
  labId?: string;
}

export interface StopWatchResult {
  ok: boolean;
  labId?: string;
  stopped: boolean | 'all';
}

export type DesktopRuntime = 'python' | 'pytest' | 'java';

export interface RunLocalPayload {
  labId: string;
  runtime: DesktopRuntime;
  /** runtime='python' / 'java' 时的入口文件（相对 lab 目录）。 */
  entryFile?: string;
  /** runtime='pytest' 时的测试文件；不填时主进程回退使用 entryFile。 */
  testFile?: string;
}

export interface RunLocalResult {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut?: boolean;
  signal?: string | null;
  command?: string;
  runtime?: DesktopRuntime;
  entryFile?: string;
  testFile?: string;
  className?: string;
  stage?: 'compile' | 'run';
  labId?: string;
  error?: string;
}

export interface OpenFolderPayload {
  labId: string;
}

export interface OpenFolderResult {
  ok: boolean;
  labDir: string;
  message: string;
}

export interface ExternalToolEntry {
  ide: string;
  name: string;
  description: string;
  program: string;
  parameters: string;
  workingDirectory: string;
  confirmBeforeRun: boolean;
}

/** getExternalToolGuide() 返回的 External Tools 配置指南。 */
export interface ExternalToolGuide {
  ok: boolean;
  port: number;
  endpoint: string;
  healthUrl: string;
  externalTools: ExternalToolEntry[];
  groupName: string;
  steps: string[];
  jsonTemplate: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body: Record<string, unknown>;
  };
  shellSnippet: string;
  limits: { maxBodyBytes: number; bindAddress: string };
  verifiedWith: { method: string; url: string; expect: Record<string, unknown> };
}

/** onFileChanged 事件载荷（主进程 broadcast('desktop:file-changed')）。 */
export interface FileChangedPayload {
  labId: string;
  fileName: string;
  content: string;
  size: number;
  updatedAt: string;
}

/** onExternalReview 事件载荷（PyCharm / IDEA External Tools 推送到 /review）。 */
export interface ExternalReviewPayload {
  fileName: string;
  code: string;
  language: string;
  note: string;
  bytes: number;
  source: string;
  receivedAt: string;
}

/** getVersion() 返回的当前运行版本（主进程 app.getVersion()）。 */
export interface DesktopVersionInfo {
  ok: boolean;
  appName: string;
  version: string;
  platform: string;
  arch: string;
}

/** checkUpdate() / onUpdateAvailable 返回的更新检测结果（主进程 checkForUpdate / buildUpdateEvent）。 */
export interface DesktopUpdateInfo {
  ok: boolean;
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string | null;
  /** 与 latestVersion 同值，语义化别名（美化弹窗用）。 */
  version?: string | null;
  url: string | null;
  fileName: string | null;
  sha256: string | null;
  notes: string;
  publishedAt: string | null;
  /** 安装包字节数（本机镜像存在时由主进程 stat 兜底给出）。 */
  size?: number | null;
  /** 本机 Mac DMG 绝对路径（更新清单 localPath 字段，可选）。 */
  localPath?: string | null;
  /** 本机镜像是否真实存在（true 时主进程走「复制副本」极速更新，绝不改动源文件）。 */
  hasLocalSource?: boolean;
  /** 是否为该版本首次自动弹窗提示（同一版本仅首次为 true）。 */
  autoPrompt?: boolean;
  error?: string;
}

/** onUpdateProgress 事件载荷（主进程 broadcast('desktop:update-progress')）。 */
export interface DesktopUpdateProgress {
  stage: 'downloading' | 'verifying' | 'installing' | 'restarting' | 'error';
  /** downloading 阶段的有效来源：local=复制本机镜像，remote=云端下载。 */
  source?: 'local' | 'remote';
  /** 0–100 */
  percent: number;
  downloadedBytes?: number;
  totalBytes?: number;
  speedBytesPerSec?: number;
  message: string;
  error?: string;
  at?: number;
}

/** installUpdate() 参数（缺省字段由主进程用最近一次检测结果补齐）。 */
export interface InstallUpdatePayload {
  version?: string;
  latestVersion?: string | null;
  url?: string | null;
  localPath?: string | null;
  sha256?: string | null;
  size?: number | null;
}

/** installUpdate() 返回结果。 */
export interface InstallUpdateResult {
  ok: boolean;
  version?: string;
  source?: 'local' | 'remote';
  sha256?: string;
  bytes?: number;
  verified?: boolean;
  restarted?: boolean;
  message?: string;
  error?: string;
}

/** downloadUpdate() 参数：仅支持 https://xiajiao.cloud/ 下的安装包地址。 */
export interface DownloadUpdatePayload {
  url: string;
  fileName?: string;
  sha256?: string;
}

/** downloadUpdate() 返回的下载 + 校验结果。 */
export interface DownloadUpdateResult {
  ok: boolean;
  filePath?: string;
  sha256?: string;
  bytes?: number;
  verified?: boolean;
  message?: string;
  error?: string;
}

/** 撤销监听函数（preload 的 subscribe 返回）。 */
export type Unsubscribe = () => void;

/**
 * window.xiajiaoDesktop 的完整契约，方法名 / 参数 / 返回值与 preload.cjs 严格一致。
 */
export interface XiajiaoDesktopBridge {
  readonly isDesktop: true;
  readonly platform: string;
  readonly arch: string;
  readonly versions: { electron: string; chrome: string };

  getEnv(): Promise<DesktopEnvInfo>;
  openInIde(payload: OpenInIdePayload): Promise<OpenInIdeResult>;
  readFile(payload: ReadFilePayload): Promise<ReadFileResult>;
  watchLab(payload: WatchLabPayload): Promise<WatchLabResult>;
  stopWatch(payload?: StopWatchPayload): Promise<StopWatchResult>;
  runLocal(payload: RunLocalPayload): Promise<RunLocalResult>;
  openFolder(payload: OpenFolderPayload): Promise<OpenFolderResult>;
  getExternalToolGuide(): Promise<ExternalToolGuide>;

  onFileChanged(callback: (payload: FileChangedPayload) => void): Unsubscribe;
  onExternalReview(callback: (payload: ExternalReviewPayload) => void): Unsubscribe;

  // --- 自动更新（老版本桌面端可能没有这些方法，所以全部可选）---
  getVersion?(): Promise<DesktopVersionInfo>;
  checkUpdate?(): Promise<DesktopUpdateInfo>;
  getPendingUpdate?(): Promise<DesktopUpdateInfo>;
  installUpdate?(payload?: InstallUpdatePayload): Promise<InstallUpdateResult>;
  downloadUpdate?(payload: DownloadUpdatePayload): Promise<DownloadUpdateResult>;
  onUpdateAvailable?(callback: (payload: DesktopUpdateInfo) => void): Unsubscribe;
  onUpdateProgress?(callback: (payload: DesktopUpdateProgress) => void): Unsubscribe;
}

declare global {
  interface Window {
    xiajiaoDesktop?: XiajiaoDesktopBridge;
  }
}

/** 拿到桌面端桥；普通浏览器 / APK 里返回 null。 */
export function getDesktopBridge(): XiajiaoDesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.xiajiaoDesktop;
  if (!bridge || typeof bridge !== 'object' || bridge.isDesktop !== true) return null;
  return bridge;
}

/** 是否运行在小焦桌面端（Electron）。 */
export function isDesktopApp(): boolean {
  return getDesktopBridge() !== null;
}

/* ------------------------------------------------------------------ */
/* 轻量前端事件总线：供侧边栏徽标唤起「美化更新弹窗」                    */
/* ------------------------------------------------------------------ */

const updateModalListeners = new Set<() => void>();

/** 订阅「请打开更新弹窗」（由侧边栏「发现 vX.Y.Z」徽标触发）。 */
export function onOpenDesktopUpdateModal(callback: () => void): Unsubscribe {
  if (typeof callback !== 'function') return () => {};
  updateModalListeners.add(callback);
  return () => {
    updateModalListeners.delete(callback);
  };
}

/** 通知弹窗组件打开（幂等：没有订阅者时静默忽略）。 */
export function openDesktopUpdateModal(): void {
  for (const listener of Array.from(updateModalListeners)) {
    try {
      listener();
    } catch {
      /* 单个订阅者异常不影响其它订阅者 */
    }
  }
}

/** 把字节数格式化成 MB / GB 文本。 */
export function formatBytes(bytes?: number | null): string {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '未知大小';
  const mb = value / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}
