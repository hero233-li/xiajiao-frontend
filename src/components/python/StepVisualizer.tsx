import { useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import type { ChapterStepper, StepFrame } from '../../data/pythonTutorial/interactiveTypes';

interface StepVisualizerProps {
  stepper: ChapterStepper;
}

/** 自动播放每帧停留时长。 */
const AUTO_PLAY_MS = 2000;

const ACCENT_TONE: Record<NonNullable<StepFrame['state'][number]['accent']> | 'plain', string> =
  {
    brand: 'border-brand/60 bg-brand-soft',
    ok: 'border-success/60 bg-success-soft',
    warn: 'border-warn/60 bg-warn-soft',
    err: 'border-danger-solid/60 bg-danger-soft',
    plain: 'border-transparent',
  };

/**
 * 逐帧执行图解：点一下看一格，高亮当前执行到的代码行，同时把这一刻的状态摆在旁边。
 */
export function StepVisualizer({ stepper }: StepVisualizerProps) {
  const total = stepper.frames.length;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  const lines = useMemo(() => stepper.code.split('\n'), [stepper.code]);

  // 换一组数据就回到第 0 帧，并停掉自动播放
  useEffect(() => {
    setIndex(0);
    setPlaying(false);
  }, [stepper]);

  // 自动播放：到头就停，卸载或暂停时清掉定时器
  useEffect(() => {
    if (!playing || total <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev >= total - 1 ? prev : prev + 1));
    }, AUTO_PLAY_MS);
    return () => window.clearInterval(timer);
  }, [playing, total]);

  useEffect(() => {
    if (playing && index >= total - 1) setPlaying(false);
  }, [playing, index, total]);

  if (total === 0) return null;

  const current = Math.min(index, total - 1);
  const frame = stepper.frames[current];
  const activeLines = new Set(frame.activeLines);

  const go = (next: number): void => {
    setIndex(Math.max(0, Math.min(total - 1, next)));
  };

  const togglePlay = (): void => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (current >= total - 1) setIndex(0);
    setPlaying(true);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(current - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(current + 1);
    }
  };

  return (
    <section
      className="glass glass--sheen p-4 outline-none"
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label={stepper.title}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-ink text-[15px] leading-[1.5] font-medium">{stepper.title}</h3>
          <p className="text-secondary mt-1 text-[13px] leading-[1.6]">{stepper.subtitle}</p>
        </div>
        <span className="bg-brand-soft text-brand-ink flex-none rounded-full px-2.5 py-1 text-[12px] font-medium">
          第 {current + 1} / {total} 步
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => go(current - 1)}
          disabled={current === 0}
          className="pill px-3 py-1.5 text-[13px] disabled:opacity-45"
        >
          <ChevronLeft size={14} strokeWidth={2} />
          上一步
        </button>
        <button
          type="button"
          onClick={() => go(current + 1)}
          disabled={current >= total - 1}
          className="pill px-3 py-1.5 text-[13px] disabled:opacity-45"
        >
          下一步
          <ChevronRight size={14} strokeWidth={2} />
        </button>
        <button type="button" onClick={togglePlay} className="pill pill--solid px-3 py-1.5 text-[13px]">
          {playing ? (
            <Pause size={14} strokeWidth={2} />
          ) : (
            <Play size={14} strokeWidth={2} />
          )}
          {playing ? '暂停' : '自动播放'}
        </button>
        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            setIndex(0);
          }}
          className="pill px-3 py-1.5 text-[13px]"
        >
          <RotateCcw size={14} strokeWidth={2} />
          重头看
        </button>

        <div className="ml-auto flex items-center gap-1.5">
          {stepper.frames.map((item, i) => (
            <button
              key={item.title}
              type="button"
              onClick={() => go(i)}
              aria-label={`跳到第 ${i + 1} 步`}
              aria-current={i === current}
              className={`h-2.5 w-2.5 rounded-full transition-colors ${
                i === current ? 'bg-brand' : 'bg-line hover:bg-brand-ink/50'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <pre className="hairline col-span-1 overflow-x-auto rounded-[14px] bg-[#1b1f26] py-2.5 font-mono text-[12.5px] leading-[1.7] lg:col-span-7">
          <code>
            {lines.map((line, i) => {
              const lineNo = i + 1;
              const active = activeLines.has(lineNo);
              return (
                <span
                  key={lineNo}
                  className={`flex items-start ${
                    active ? 'bg-[rgba(94,106,210,0.30)] text-[#f2f4f8]' : 'text-[#a8b0bd]'
                  }`}
                >
                  <span className="w-9 flex-none pr-2 text-right text-[#6c7480] select-none">
                    {lineNo}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mr-2.5 w-[3px] flex-none self-stretch rounded-full ${
                      active ? 'bg-[#8b93f8]' : 'bg-transparent'
                    }`}
                  />
                  <span className="min-w-0 flex-1 pr-3 whitespace-pre">{line || ' '}</span>
                </span>
              );
            })}
          </code>
        </pre>

        <div className="col-span-1 flex flex-col gap-2 lg:col-span-5">
          <p className="text-ink text-[13px] leading-[1.6] font-medium">{frame.title}</p>
          <ul className="flex flex-col gap-2">
            {frame.state.map((item) => (
              <li
                key={item.label}
                className={`hairline flex items-start justify-between gap-3 rounded-[14px] px-3 py-2 ${
                  ACCENT_TONE[item.accent ?? 'plain']
                }`}
              >
                <span className="text-secondary flex-none text-[13px]">{item.label}</span>
                <span className="text-ink min-w-0 text-right font-mono text-[12.5px] leading-[1.6] break-words">
                  {item.value}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="bg-brand-soft text-ink mt-3 rounded-[14px] px-3.5 py-3 text-[13px] leading-[1.7]">
        {frame.caption}
      </p>
    </section>
  );
}
