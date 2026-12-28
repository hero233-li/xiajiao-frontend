import { useEffect, useLayoutEffect, useRef } from 'react';

/** 系统返回（APK WebView 的返回键 / 从左往右滑）时，当前弹层压入的 history 哨兵标记。 */
const OVERLAY_KEY = '__xiajiaoRecipeOverlay';
/** 同一弹层的多级哨兵各自对应的弹层层级：1 为最外层，越大越深。 */
const OVERLAY_DEPTH_KEY = '__xiajiaoRecipeOverlayDepth';

/**
 * 读取当前 history 状态中属于该弹层的层级。
 * 不属于该弹层（已被退回到底层页面）时返回 0；层级缺失/非法时按 1 处理。
 */
function readOverlayDepth(overlay: string): number {
  const state = (window.history.state ?? {}) as Record<string, unknown>;
  if (state[OVERLAY_KEY] !== overlay) return 0;
  const depth = state[OVERLAY_DEPTH_KEY];
  return typeof depth === 'number' && Number.isFinite(depth) && depth > 0 ? Math.floor(depth) : 1;
}

/**
 * 弹层多级返回：打开弹层 / 进入下一级时，按层级逐条压入 history 哨兵，每条记录自己的层级。
 *
 * - 入栈放在 useLayoutEffect 里同步执行：pushState 必须落在用户点击手势的激活窗口内，
 *   否则 Chromium / Android WebView 会把底层页面标记为 skippable，一次返回直接越过整页。
 * - 系统返回触发 popstate 时只「读当前层级 -> 通知组件收起对应层」，**绝不在 popstate 里 pushState**
 *   （在非用户手势的 popstate 回调里操作历史正是 History Manipulation Intervention 的触发条件）。
 * - 用户点界面上的返回/关闭按钮（depth 变小）时，用 history.go(-steps) 把多余的哨兵退掉，
 *   并在卸载时做同样的清理，避免在浏览历史里留下死条目。
 */
export function useHistoryOverlay(
  depth: number,
  overlay: string,
  onPopToDepth: (targetDepth: number) => void,
): void {
  const onPopToDepthRef = useRef(onPopToDepth);
  onPopToDepthRef.current = onPopToDepth;
  /** 已经压入 history 的哨兵层级，0 表示当前没有哨兵。 */
  const pushedDepthRef = useRef(0);
  /** 自己发起的 history.go 次数：由此产生的 popstate 只抵消计数，不再通知组件。 */
  const pendingBackRef = useRef(0);
  const normalizedDepth = Number.isFinite(depth) && depth > 0 ? Math.floor(depth) : 0;

  useLayoutEffect(() => {
    if (import.meta.env.MODE !== 'apk') return;

    if (normalizedDepth > pushedDepthRef.current) {
      // 逐级入栈：在 layout 阶段同步完成，保证 pushState 仍处于用户点击的手势激活窗口内。
      try {
        for (let level = pushedDepthRef.current + 1; level <= normalizedDepth; level += 1) {
          const previous = (window.history.state ?? {}) as Record<string, unknown>;
          window.history.pushState(
            {
              ...previous,
              idx: typeof previous.idx === 'number' ? previous.idx + 1 : 0,
              [OVERLAY_KEY]: overlay,
              [OVERLAY_DEPTH_KEY]: level,
            },
            '',
          );
          pushedDepthRef.current = level;
        }
      } catch {
        /* history 不可用时退化为普通弹层 */
      }
      return;
    }

    if (normalizedDepth < pushedDepthRef.current) {
      // 界面上的返回/关闭：退掉多出来的哨兵，让浏览器历史和界面层级保持一致。
      const delta = pushedDepthRef.current - normalizedDepth;
      const stateDepth = readOverlayDepth(overlay);
      const steps = Math.min(delta, stateDepth);
      if (steps <= 0) {
        pushedDepthRef.current = normalizedDepth;
        return;
      }
      pendingBackRef.current += 1;
      pushedDepthRef.current = Math.max(0, stateDepth - steps);
      try {
        window.history.go(-steps);
      } catch {
        /* ignore */
      }
    }
  }, [normalizedDepth, overlay]);

  useEffect(() => {
    if (import.meta.env.MODE !== 'apk') return;

    const onPopState = () => {
      if (pendingBackRef.current > 0) {
        pendingBackRef.current -= 1;
        return;
      }
      if (pushedDepthRef.current <= 0) return;
      const targetDepth = readOverlayDepth(overlay);
      if (targetDepth >= pushedDepthRef.current) return;
      pushedDepthRef.current = targetDepth;
      onPopToDepthRef.current(targetDepth);
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      const remaining = pushedDepthRef.current;
      if (remaining <= 0) return;
      const stateDepth = readOverlayDepth(overlay);
      const steps = Math.min(remaining, stateDepth);
      if (steps <= 0) return;
      pendingBackRef.current += 1;
      pushedDepthRef.current = Math.max(0, stateDepth - steps);
      try {
        window.history.go(-steps);
      } catch {
        /* ignore */
      }
    };
  }, [overlay]);
}
