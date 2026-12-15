import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bot, KeyRound, Loader2, RefreshCw, ShieldAlert, WifiOff } from 'lucide-react';
import { DSH_IS_SAME_ORIGIN, DSH_WEB_URL } from '../lib/dsh';
import { request } from '../lib/api';

type DshState = 'checking' | 'ready' | 'auth' | 'offline';

export function AiPage() {
  const [state, setState] = useState<DshState>('checking');
  const [token, setToken] = useState('');
  const [authError, setAuthError] = useState('');
  const [launchUrl, setLaunchUrl] = useState<string | null>(null);
  const [autoError, setAutoError] = useState('');

  const check = useCallback(async () => {
    setState('checking');
    // 本地/开发环境若配置了跨源地址，无法用 HEAD 读状态（可能被 CORS 拦），直接交给 iframe。
    if (!DSH_IS_SAME_ORIGIN) {
      setState('ready');
      return;
    }
    try {
      const res = await fetch(DSH_WEB_URL, {
        method: 'HEAD',
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.ok) {
        setState('ready');
        return;
      }
      if (res.status === 401 || res.status === 403) {
        // 主站已登录时，向后端换取 DSH 当前启动令牌；iframe 加载一次即可写入 DSH 会话 cookie。
        try {
          const { token: launchToken } = await request.get<{ token: string }>('/ai/dsh-login');
          const target = new URL(DSH_WEB_URL, window.location.origin);
          target.searchParams.set('token', launchToken);
          setLaunchUrl(target.toString());
          setAutoError('');
          setState('ready');
        } catch (error) {
          setAutoError(error instanceof Error ? error.message : '');
          setState('auth');
        }
        return;
      }
      setState('offline');
    } catch {
      setState('offline');
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  // 登录后从新标签页回到这里时，自动重新检测一次。
  useEffect(() => {
    if (state !== 'auth') return;
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [state, check]);

  // 服务刚重启或网络短暂抖动时，稍后自动再试。
  useEffect(() => {
    if (state !== 'offline') return;
    const timer = window.setInterval(() => void check(), 15_000);
    return () => window.clearInterval(timer);
  }, [state, check]);

  function loginWithToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let value = token.trim();
    if (!value) {
      setAuthError('请先粘贴 DSH 访问令牌或完整访问地址。');
      return;
    }
    // 允许直接粘贴服务器打印的完整地址。
    const match = value.match(/[?&]token=([^&#\s]+)/);
    if (match) {
      try {
        value = decodeURIComponent(match[1]);
      } catch {
        value = match[1];
      }
    }
    const target = new URL(DSH_WEB_URL, window.location.origin);
    target.searchParams.set('token', value);
    setAuthError('');
    window.open(target.toString(), '_blank', 'noopener');
  }

  if (state === 'ready') {
    return (
      <section
        className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-none border-0 shadow-none lg:rounded-[22px] lg:border lg:shadow-[var(--glass-shadow-soft)]"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <iframe
          src={launchUrl ?? DSH_WEB_URL}
          title="AI 对话 · DeepSeekRuntime"
          className="min-h-0 w-full flex-1 border-0 bg-white"
          allow="clipboard-read; clipboard-write; microphone; autoplay"
        />
      </section>
    );
  }

  const isAuth = state === 'auth';
  const isOffline = state === 'offline';

  return (
    <section className="flex min-h-0 flex-1 items-center justify-center px-4 py-8">
      <div className="glass w-full max-w-md p-6 text-center">
        <span
          className={`mx-auto grid size-12 place-items-center rounded-full ${
            isAuth ? 'bg-warn-soft text-warn' : isOffline ? 'bg-danger-soft text-danger-ink' : 'bg-brand-soft text-brand-ink'
          }`}
        >
          {isAuth ? (
            <ShieldAlert size={21} strokeWidth={1.8} />
          ) : isOffline ? (
            <WifiOff size={21} strokeWidth={1.8} />
          ) : (
            <Loader2 size={21} strokeWidth={1.8} className="animate-spin" />
          )}
        </span>

        <h1 className="text-ink mt-4 text-[17px] font-semibold">
          {isAuth ? '先登录 DSH Web' : isOffline ? 'AI 服务暂时不可用' : '正在连接 AI 服务…'}
        </h1>
        <p className="text-secondary mt-2 text-[13px] leading-relaxed">
          {isAuth
            ? autoError
              ? '自动进入 AI 对话没有成功，请确认主站登录态有效后重新检测；也可以手动粘贴服务器提供的 DSH 令牌。'
              : 'AI 对话由站内 DSH Web 提供。请先确认主站已登录，再重新检测。'
            : isOffline
              ? '暂时无法连接到 DSH Web。请稍后重试，或确认服务器上的 dsh web 服务正在运行。'
              : `正在检测 ${DSH_WEB_URL} 的可用状态。`}
        </p>
        {isAuth ? (
          <form onSubmit={loginWithToken} className="mt-4 flex flex-col gap-2 text-left">
            <label htmlFor="dsh-token" className="text-muted text-[12px]">
              粘贴服务器 dsh web 启动时打印的访问地址或令牌
            </label>
            <input
              id="dsh-token"
              type="password"
              value={token}
              onChange={(event) => {
                setToken(event.target.value);
                if (authError) setAuthError('');
              }}
              autoComplete="off"
              spellCheck={false}
              placeholder="token 或带 token= 的地址"
              className="field-solid w-full text-[13px]"
            />
            {authError ? <p className="text-danger-ink text-[12px]">{authError}</p> : null}
            <button type="submit" className="pill pill--solid min-h-11 w-full px-4 text-[13px]">
              <KeyRound size={14} strokeWidth={1.8} /> 登录 DSH
            </button>
            <p className="text-muted text-[12px] leading-relaxed">
              只需登录一次，登录态约 30 天有效；完成后回到这里会自动继续。
            </p>
          </form>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {isOffline || isAuth ? (
            <button type="button" onClick={() => void check()} className="pill min-h-11 px-4 text-[13px]">
              <RefreshCw size={14} strokeWidth={1.8} />
              {isAuth ? '已登录，重新检测' : '重新检测'}
            </button>
          ) : null}
        </div>

        {!isAuth && !isOffline ? (
          <div className="text-muted mt-5 flex items-center justify-center gap-1.5 text-[12px]">
            <Bot size={14} strokeWidth={1.8} /> DSH Web 内嵌模式
          </div>
        ) : null}
      </div>
    </section>
  );
}
