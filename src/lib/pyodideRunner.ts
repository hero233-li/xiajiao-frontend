/**
 * 浏览器内 Python 运行引擎（Pyodide / WebAssembly）。
 *
 * 设计要点：
 * - 懒加载：只有真正要跑代码时才注入 CDN 脚本（约 10MB），此后走浏览器缓存。
 * - 单例：并发调用 runPythonCode 只加载一次，其余调用等同一个 Promise。
 * - 隔离：每段用户代码都跑在全新的 globals dict 里，变量互不污染。
 * - 输出捕获：sys.stdout / sys.stderr 重定向到 StringIO，print 与 traceback 一起收回来。
 * - 顶层 await：用 PyCF_ALLOW_TOP_LEVEL_AWAIT 编译，asyncio 示例可以直接写 await。
 */

/** Pyodide 版本号与 CDN 地址，升级时只改这两行。 */
const PYODIDE_VERSION = 'v0.26.4';
const PYODIDE_BASE_URL = `https://cdn.jsdelivr.net/pyodide/${PYODIDE_VERSION}/full/`;
const PYODIDE_SCRIPT_URL = `${PYODIDE_BASE_URL}pyodide.js`;
/** 注入 CDN 脚本的等待上限。 */
const SCRIPT_TIMEOUT_MS = 60_000;

/** 引擎状态：idle 未开始 → loading 加载中 → ready 可运行 / error 加载失败。 */
export type PyodideStatus = 'idle' | 'loading' | 'ready' | 'error';

/** 一次运行的结果。 */
export interface PyRunResult {
  /** 没有抛出异常就算成功（断言失败也会让 ok 变成 false）。 */
  ok: boolean;
  /** print 出来的内容。 */
  stdout: string;
  /** 写进 sys.stderr 的内容。 */
  stderr: string;
  /** 异常的简洁 traceback，成功时为空。 */
  error?: string;
  /** 从取引擎到跑完的耗时，毫秒。 */
  durationMs: number;
}

/** Pyodide 暴露给 JS 的最小能力集，只声明我们用到的部分。 */
interface PyodideApi {
  runPython: (code: string) => unknown;
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    set: (name: string, value: unknown) => void;
  };
}

type LoadPyodideFn = (options: { indexURL: string }) => Promise<PyodideApi>;

interface PyodideGlobalScope {
  loadPyodide?: LoadPyodideFn;
}

/**
 * 注入到 Python 端的运行器源码。
 * 说明：JS 模板字符串会吞掉 `\n` 之外的反斜杠转义，所以 Python 里的 "\n" 一律写成 "\\n"。
 */
const PYTHON_RUNNER_SOURCE = `
import ast as _ast
import inspect as _inspect
import io as _io
import json as _json
import sys as _sys
import traceback as _traceback

_XJ_USER_FILES = ("<your_code>", "<test_code>")
_XJ_MAX_OUTPUT = 20000


def _xj_truncate(text):
    if len(text) <= _XJ_MAX_OUTPUT:
        return text
    return text[:_XJ_MAX_OUTPUT] + "\\n... 输出过长，已截断 ..."


async def _xj_exec(source, filename, namespace):
    """在指定命名空间执行源码，允许顶层 await，模块级变量语义不变。"""
    code = compile(
        source,
        filename,
        "exec",
        flags=_ast.PyCF_ALLOW_TOP_LEVEL_AWAIT,
        dont_inherit=True,
    )
    result = eval(code, namespace)  # noqa: S307 - 用户代码必须执行
    if _inspect.isawaitable(result):
        await result


def _xj_frames(tb):
    """只保留用户脚本的栈帧，把引擎与标准库的内部栈噪音全部丢掉。"""
    frames = []
    while tb is not None:
        code = tb.tb_frame.f_code
        if code.co_filename in _XJ_USER_FILES:
            frames.append(_traceback.FrameSummary(code.co_filename, tb.tb_lineno, code.co_name))
        tb = tb.tb_next
    return frames


def _xj_one(exc):
    lines = []
    frames = _xj_frames(exc.__traceback__)
    if frames:
        lines.append("Traceback (most recent call last):")
        for chunk in _traceback.format_list(frames):
            lines.append(chunk.rstrip("\\n"))
    if isinstance(exc, SyntaxError):
        for line in _traceback.format_exception_only(type(exc), exc):
            lines.append(line.rstrip("\\n"))
    else:
        message = str(exc)
        lines.append(type(exc).__name__ + ": " + message if message else type(exc).__name__)
    return lines


def _xj_format(exc, depth=0):
    """把异常链（from e / 处理中再次抛出）串成一段人能读的文字。"""
    lines = []
    cause = exc.__cause__
    context = None if getattr(exc, "__suppress_context__", False) else exc.__context__
    previous = cause if cause is not None else context
    if previous is not None and depth < 3:
        lines.extend(_xj_format(previous, depth + 1))
        if cause is not None:
            lines.append("The above exception was the direct cause of the following exception:")
        else:
            lines.append("During handling of the above exception, another exception occurred:")
    lines.extend(_xj_one(exc))
    return lines


async def __xj_run__():
    """执行 __xj_code__，可选再执行 __xj_test__，返回 JSON 结果。"""
    code = globals().get("__xj_code__", "")
    test_code = globals().get("__xj_test__", "")
    namespace = {"__name__": "__main__", "__file__": "<browser>"}
    out = _io.StringIO()
    err = _io.StringIO()
    saved = (_sys.stdout, _sys.stderr)
    _sys.stdout, _sys.stderr = out, err
    error = ""
    try:
        await _xj_exec(code, "<your_code>", namespace)
        if test_code.strip():
            await _xj_exec(test_code, "<test_code>", namespace)
    except BaseException as exc:  # noqa: BLE001 - 用户代码抛什么都要收回来
        error = "\\n".join(_xj_format(exc))
    finally:
        _sys.stdout, _sys.stderr = saved
    return _json.dumps(
        {
            "stdout": _xj_truncate(out.getvalue()),
            "stderr": _xj_truncate(err.getvalue()),
            "error": error,
        }
    )
`;

let currentStatus: PyodideStatus = 'idle';
let pyodideInstance: PyodideApi | null = null;
let loadPromise: Promise<PyodideApi> | null = null;
let scriptPromise: Promise<void> | null = null;
const statusListeners = new Set<(status: PyodideStatus) => void>();

function setStatus(next: PyodideStatus): void {
  if (currentStatus === next) return;
  currentStatus = next;
  for (const listener of Array.from(statusListeners)) {
    try {
      listener(next);
    } catch {
      // 订阅方自己的异常不能影响引擎状态
    }
  }
}

/** 当前引擎状态，页面首次渲染时同步读取。 */
export function getPyodideStatus(): PyodideStatus {
  return currentStatus;
}

/** 订阅状态变化，返回取消订阅函数。 */
export function subscribePyodideStatus(cb: (status: PyodideStatus) => void): () => void {
  statusListeners.add(cb);
  return () => {
    statusListeners.delete(cb);
  };
}

function getLoadPyodide(): LoadPyodideFn | undefined {
  return (globalThis as unknown as PyodideGlobalScope).loadPyodide;
}

/** 动态注入 pyodide.js，防并发重复注入。 */
function injectPyodideScript(): Promise<void> {
  if (getLoadPyodide()) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  if (typeof document === 'undefined') {
    return Promise.reject(new Error('当前环境没有 document，无法在浏览器里运行 Python'));
  }
  scriptPromise = new Promise<void>((resolve, reject) => {
    const el = document.createElement('script');
    el.src = PYODIDE_SCRIPT_URL;
    el.async = true;
    const timer = window.setTimeout(() => {
      cleanup();
      el.remove();
      scriptPromise = null;
      reject(new Error(`Pyodide CDN 加载超时（${SCRIPT_TIMEOUT_MS / 1000} 秒）`));
    }, SCRIPT_TIMEOUT_MS);
    function cleanup(): void {
      window.clearTimeout(timer);
      el.onload = null;
      el.onerror = null;
    }
    el.onload = () => {
      cleanup();
      resolve();
    };
    el.onerror = () => {
      cleanup();
      el.remove();
      scriptPromise = null;
      reject(new Error('Pyodide CDN 脚本加载失败，请检查网络后重试'));
    };
    document.head.appendChild(el);
  });
  return scriptPromise;
}

/** 取得（必要时加载）Pyodide 单例；并发调用共享同一个 Promise。 */
function ensurePyodide(): Promise<PyodideApi> {
  if (pyodideInstance) return Promise.resolve(pyodideInstance);
  if (loadPromise) return loadPromise;
  setStatus('loading');
  loadPromise = (async () => {
    try {
      if (!getLoadPyodide()) await injectPyodideScript();
      const loadPyodide = getLoadPyodide();
      if (!loadPyodide) throw new Error('pyodide.js 已加载但没有挂载 loadPyodide()');
      const py = await loadPyodide({ indexURL: PYODIDE_BASE_URL });
      py.runPython(PYTHON_RUNNER_SOURCE);
      pyodideInstance = py;
      setStatus('ready');
      return py;
    } catch (err) {
      // 失败时清掉 Promise，允许用户点击重试
      loadPromise = null;
      setStatus('error');
      throw err;
    }
  })();
  return loadPromise;
}

/** 预热引擎（进页面/点开交互区时调用），永远不会抛异常。 */
export async function preloadPyodide(): Promise<boolean> {
  try {
    await ensurePyodide();
    return true;
  } catch {
    return false;
  }
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

/**
 * 运行一段 Python 代码。
 * @param code 学习者的代码
 * @param testCode 可选的判题脚本，在同一命名空间里紧接着执行（断言失败即判错）
 */
export async function runPythonCode(code: string, testCode?: string): Promise<PyRunResult> {
  const startedAt = nowMs();
  const duration = (): number => Math.max(0, Math.round(nowMs() - startedAt));

  let py: PyodideApi;
  try {
    py = await ensurePyodide();
  } catch (err) {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      error: `Python 运行环境加载失败：${describeError(err)}`,
      durationMs: duration(),
    };
  }

  try {
    py.globals.set('__xj_code__', code);
    py.globals.set('__xj_test__', testCode ?? '');
    const raw = await py.runPythonAsync('await __xj_run__()');
    const parsed = JSON.parse(String(raw)) as {
      stdout?: string;
      stderr?: string;
      error?: string;
    };
    const error = (parsed.error ?? '').trim();
    return {
      ok: error === '',
      stdout: parsed.stdout ?? '',
      stderr: parsed.stderr ?? '',
      error: error === '' ? undefined : error,
      durationMs: duration(),
    };
  } catch (err) {
    // 走到这里说明引擎自身出了问题（helper 没定义 / 结果不是 JSON）
    return {
      ok: false,
      stdout: '',
      stderr: '',
      error: `运行引擎内部错误：${describeError(err)}`,
      durationMs: duration(),
    };
  } finally {
    py.globals.set('__xj_code__', '');
    py.globals.set('__xj_test__', '');
  }
}
