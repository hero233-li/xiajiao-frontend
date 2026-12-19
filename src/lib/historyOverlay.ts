import { useEffect, useRef } from 'react';

/** 系统返回（APK WebView 的返回键 / 从左往右滑）时，当前弹层压入的 history 哨兵标记。 */
const OVERLAY_KEY = '__xiajiaoRecipeOverlay';

/**
 * 弹层逐级返回：打开弹层时压入一条 history 哨兵，系统返回先触发 popstate 交给 onBack 处理。
 *
 * onBack 返回 true 表示「还有下一层」：关掉当前子层后需要重新压入哨兵，继续拦截下一次返回；
 * 返回 false 表示「整个弹层已关闭」：让这次返回自然回到原页面。
 * 用户点关闭按钮/提交成功等程序化关闭时，cleanup 会移除哨兵，避免在浏览历史里留下死条目。
 */
export function useHistoryOverlay(open: boolean, overlay: string, onBack: () => boolean): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    if (!open || import.meta.env.MODE !== 'apk') return;
    try {
      const previous = (window.history.state ?? {}) as Record<string, unknown>;
      if (previous[OVERLAY_KEY] !== overlay) {
        window.history.pushState({ ...previous, [OVERLAY_KEY]: overlay }, '');
      }
    } catch {
      /* history 不可用时退化为普通弹层 */
    }

    const onPopState = () => {
      if (!openRef.current) return;
      const current = (window.history.state ?? {}) as Record<string, unknown>;
      if (current[OVERLAY_KEY] === overlay) return;
      const keepOpen = onBackRef.current();
      if (!keepOpen) return;
      try {
        const base = (window.history.state ?? {}) as Record<string, unknown>;
        window.history.pushState({ ...base, [OVERLAY_KEY]: overlay }, '');
      } catch {
        /* ignore */
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      try {
        const current = (window.history.state ?? {}) as Record<string, unknown>;
        if (current[OVERLAY_KEY] === overlay) window.history.back();
      } catch {
        /* ignore */
      }
    };
  }, [open, overlay]);
}
