import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  Info,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { PETS3_SIGNUP_STEPS, type Pets3SignupStepId } from '../../data/pets3Signup';
import { togglePets3SignupStep, usePets3SignupDone } from '../../lib/pets3Signup';
import {
  PETS3_NOTICE_INDEX_URL,
  fetchPets3Notices,
  type Pets3NoticesResult,
} from '../../lib/pets3Notices';

const SUB_TABS = [
  { to: '/pets3/overview', key: 'overview', label: '备考概览' },
  { to: '/pets3/practice', key: 'practice', label: '专项练习' },
] as const;

/** 2027 上半年 PETS-3 笔试（3 月第 3 个周六）：9:00 开考，100 分钟（2025 版大纲）。 */
const EXAM_START = new Date(2027, 2, 20, 9, 0, 0).getTime();
const EXAM_END = new Date(2027, 2, 20, 10, 40, 0).getTime();

const EXAM_FACTS = [
  { label: '考试时间', value: '2027-03-20（周六）9:00–10:40' },
  { label: '入场', value: '8:30–8:45，8:45 后禁入' },
  { label: '考区', value: '上海 · 报名时选考点' },
  { label: '目标', value: '笔试 80–85 分（60 合格）' },
  { label: '报名费', value: '三级 170 元（以 2027 公告为准）' },
  { label: '免考', value: '笔试合格免考自考 13000' },
] as const;

interface Countdown {
  phase: 'before' | 'during' | 'after';
  days: number;
  hours: number;
  minutes: number;
}

function useExamCountdown(): Countdown {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  if (now >= EXAM_END) return { phase: 'after', days: 0, hours: 0, minutes: 0 };
  if (now >= EXAM_START) return { phase: 'during', days: 0, hours: 0, minutes: 0 };
  const totalMinutes = Math.ceil((EXAM_START - now) / 60_000);
  return {
    phase: 'before',
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
  };
}

function ExamCard() {
  const countdown = useExamCountdown();

  return (
    <section aria-labelledby="pets3-exam-title" className="glass glass--sheen p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="pets3-exam-title" className="page-title text-balance">
              全国英语等级考试三级（PETS-3 · 笔试）
            </h2>
            <span className="bg-brand-soft text-brand-ink rounded-full px-2.5 py-0.5 text-[12px] font-medium tabular-nums">
              2027 上半年
            </span>
          </div>
          <p className="text-secondary mt-1.5 text-[13px] leading-relaxed">
            上海考区 · 只报笔试不报口语 · 100 分钟 · 60 分合格。考试时间已由地方教育考试院公告确认（3 月 20–21
            日）；上海 2027 报名公告待发布，预计 12 月底信息采集、1 月上旬报名。
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:flex-col sm:flex-nowrap sm:items-end">
          {countdown.phase === 'before' ? (
            <>
              <span className="flex items-baseline gap-1">
                <span className="text-brand-ink text-[36px] leading-none font-semibold tracking-[-0.04em] tabular-nums sm:text-[56px]">
                  {countdown.days}
                </span>
                <span className="text-secondary text-[13px] font-medium">天</span>
              </span>
              <span className="text-muted text-[12px] tabular-nums">
                {countdown.hours} 小时 {countdown.minutes} 分后 · 3/20 9:00 开考
              </span>
            </>
          ) : (
            <span className="bg-brand-soft text-brand-ink rounded-full px-3 py-1 text-[12px] font-medium">
              {countdown.phase === 'during' ? '正在笔试 · 9:00–10:40' : '2027 上半年笔试已结束'}
            </span>
          )}
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {EXAM_FACTS.map((fact) => (
          <div key={fact.label} className="bg-glass-fill-quiet rounded-[14px] px-3 py-2">
            <dt className="text-muted text-[12px]">{fact.label}</dt>
            <dd className="text-ink mt-0.5 text-[13px] leading-snug font-medium tabular-nums">
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function SignupProgressCard() {
  const done = usePets3SignupDone();
  const baseId = useId();
  const [expanded, setExpanded] = useState<ReadonlySet<Pets3SignupStepId>>(() => new Set());

  const total = PETS3_SIGNUP_STEPS.length;
  const doneCount = PETS3_SIGNUP_STEPS.filter((step) => done.includes(step.id)).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  function toggleExpanded(id: Pets3SignupStepId) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section aria-labelledby="pets3-signup-title" className="glass p-5 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id="pets3-signup-title"
            className="text-ink flex items-center gap-2 text-[15px] font-semibold"
          >
            <ClipboardList size={16} strokeWidth={1.8} className="text-brand-ink" />
            报考进度
          </h2>
          <p className="text-muted mt-1 text-[12px] leading-relaxed">
            从注册通行证到查成绩，做完一步勾一步；点「怎么做」看窗口期和注意点。
          </p>
        </div>
        <span className="text-brand-ink text-[13px] font-medium tabular-nums">
          {doneCount}/{total} 已完成
        </span>
      </header>

      <div
        className="bg-surface-2 mt-3 h-1.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-label="报考进度"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={doneCount}
        aria-valuetext={`${doneCount}/${total}`}
      >
        <div
          className="bg-brand h-full rounded-full transition-[width] duration-[var(--duration)] ease-[var(--ease-out)]"
          style={{ width: `${pct}%` }}
        />
      </div>

      <ol className="mt-4 space-y-2">
        {PETS3_SIGNUP_STEPS.map((step, index) => {
          const isDone = done.includes(step.id);
          const isOpen = expanded.has(step.id);
          const panelId = `${baseId}-${step.id}`;

          return (
            <li key={step.id} className="bg-glass-fill-quiet rounded-[14px]">
              <div className="flex items-start gap-3 p-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  aria-label={step.title}
                  onClick={() => togglePets3SignupStep(step.id)}
                  className={`mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border transition-colors ${
                    isDone
                      ? 'bg-brand border-brand text-white'
                      : 'border-[color:var(--glass-hairline-strong)] text-muted hover:border-brand hover:text-brand-ink'
                  }`}
                >
                  {isDone ? (
                    <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    <span className="text-[11px] leading-none font-medium tabular-nums" aria-hidden="true">
                      {index + 1}
                    </span>
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[14px] leading-snug font-medium ${
                      isDone ? 'text-muted line-through' : 'text-ink'
                    }`}
                  >
                    {step.title}
                  </p>
                  <p className="text-muted mt-1 text-[12px] leading-relaxed tabular-nums">{step.when}</p>
                </div>

                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleExpanded(step.id)}
                  className="pill min-h-11 shrink-0 cursor-pointer px-3 py-0 text-[12px] font-medium"
                >
                  怎么做
                  <ChevronDown
                    size={14}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className={`transition-transform duration-[var(--duration)] ease-[var(--ease-out)] ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {isOpen ? (
                <div
                  id={panelId}
                  className="border-t border-[color:var(--glass-hairline)] px-3 pt-2.5 pb-3 pl-12"
                >
                  <ul className="space-y-1.5">
                    {step.how.map((line) => (
                      <li key={line} className="text-secondary flex gap-1.5 text-[13px] leading-relaxed">
                        <span
                          className="bg-brand mt-[8px] size-1 shrink-0 rounded-full"
                          aria-hidden="true"
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {step.links.map((link) => (
                      <a
                        key={link.href}
                        href={link.href}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="pill bg-brand-soft text-brand-ink inline-flex min-h-11 items-center gap-1 px-3 text-[12px] font-medium"
                      >
                        {link.label}
                        <ExternalLink size={13} strokeWidth={1.8} aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      <p className="text-muted mt-3 flex items-start gap-1.5 text-[12px] leading-relaxed">
        <Sparkles size={13} strokeWidth={1.8} className="text-brand-ink mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          勾选只记在这台设备的浏览器里（不占云端同步）；时间点来自官网 2025–2026 年考次实例，2027
          上海公告发布后以官网为准。
        </span>
      </p>
    </section>
  );
}

function formatCheckedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** PETS-3 官网最新报名动态检测：自动检测 + 手动刷新 + 官网直达。 */
function NeaaNoticesCard() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [result, setResult] = useState<Pets3NoticesResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setStatus('loading');
    setErrorMsg('');
    fetchPets3Notices()
      .then((res) => {
        if (!alive) return;
        setResult(res);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setErrorMsg(error instanceof Error ? error.message : '官网公告抓取失败');
        setStatus('error');
      });
    return () => {
      alive = false;
    };
  }, [tick]);

  const latest = result?.latestJanSignup ?? null;
  const recent = (result?.notices ?? []).slice(0, 5);

  return (
    <section aria-labelledby="pets3-neaa-title" className="glass glass--sheen p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1">
          <h2 id="pets3-neaa-title" className="page-title flex items-center gap-2 text-balance">
            <Bell size={16} strokeWidth={1.8} className="text-brand-ink shrink-0" aria-hidden="true" />
            PETS-3 官网最新报名动态检测
          </h2>
          <p className="text-secondary mt-1.5 text-[13px] leading-relaxed">
            自动读取中国教育考试网 PETS 公告列表，检测是否已发布 2027 上半年（一月）报名通知。
            {result ? (
              <span className="text-muted tabular-nums"> 上次检测：{formatCheckedAt(result.checkedAt)}</span>
            ) : null}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTick((value) => value + 1)}
            disabled={status === 'loading'}
            className="pill inline-flex min-h-11 cursor-pointer items-center gap-1 px-3 text-[12px] font-medium disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              size={13}
              strokeWidth={1.8}
              className={status === 'loading' ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
            {status === 'loading' ? '检测中…' : '刷新检测'}
          </button>
          <a
            href={PETS3_NOTICE_INDEX_URL}
            target="_blank"
            rel="noreferrer noopener"
            className="pill bg-brand-soft text-brand-ink inline-flex min-h-11 items-center gap-1 px-3 text-[12px] font-medium"
          >
            官网公告直达
            <ExternalLink size={13} strokeWidth={1.8} aria-hidden="true" />
          </a>
        </div>
      </div>

      {latest ? (
        <div className="bg-brand-soft mt-4 rounded-[14px] border border-[color:var(--glass-hairline-strong)] p-4">
          <p className="text-brand-ink flex items-center gap-1.5 text-[14px] font-semibold">
            <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
            已发布最新报名通知！
          </p>
          <p className="text-ink mt-2 text-[14px] leading-snug font-medium">{latest.title}</p>
          <p className="text-secondary mt-1 text-[12px] tabular-nums">
            发布日期：{latest.date || '官网未标注'}
          </p>
          <a
            href={latest.url}
            target="_blank"
            rel="noreferrer noopener"
            className="pill pill--solid mt-3 inline-flex min-h-11 items-center gap-1 px-4 text-[13px] font-medium"
          >
            查看公告原文
            <ExternalLink size={13} strokeWidth={1.8} aria-hidden="true" />
          </a>
        </div>
      ) : status === 'loading' ? (
        <p className="text-secondary mt-4 text-[13px] leading-relaxed">正在检测官网最新公告…</p>
      ) : status === 'error' ? (
        <p className="text-secondary mt-4 flex items-start gap-1.5 text-[13px] leading-relaxed">
          <Info size={14} strokeWidth={1.8} className="text-muted mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            暂时无法读取官网公告（{errorMsg || '网络异常'}）。下方静态报名指引不受影响，可稍后点击「刷新检测」或直接前往官网查看。
          </span>
        </p>
      ) : (
        <>
          <p className="text-secondary mt-4 text-[13px] leading-relaxed">
            暂未检测到最新一月/上半年报名通知。
          </p>
          {recent.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {recent.map((item) => (
                <li
                  key={`${item.url}|${item.title}`}
                  className="bg-glass-fill-quiet flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-[14px] px-3 py-2"
                >
                  <span className="text-muted shrink-0 text-[12px] tabular-nums">
                    {item.date || '—'}
                  </span>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-ink hover:text-brand-ink text-[13px] leading-relaxed underline-offset-2 hover:underline"
                  >
                    {item.title}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted mt-2 text-[12px]">官网公告列表为空，或页面结构已变化。</p>
          )}
        </>
      )}
    </section>
  );
}

export function Pets3OverviewPage() {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">PETS-3 备考概览</h1>
          <p className="page-note">2027 上半年 · 上海 · 只报三级笔试</p>
        </div>
        <div className="glass-panel inline-flex items-center gap-1 rounded-full p-1">
          {SUB_TABS.map((item) => {
            const active = item.key === 'overview';
            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`rounded-full px-3.5 py-1.5 text-[13px] transition-colors ${
                  active
                    ? 'bg-brand-soft text-brand-ink font-medium'
                    : 'text-secondary hover:text-ink'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>

      <NeaaNoticesCard />
      <ExamCard />
      <SignupProgressCard />

      <div className="flex flex-wrap items-center gap-2">
        <Link to="/pets3/practice" className="pill pill--solid min-h-11 px-4 py-2 text-[13px] font-medium">
          去专项练习
          <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
        </Link>
        <span className="text-muted text-[12px]">专项练习页建设中</span>
      </div>
    </section>
  );
}
