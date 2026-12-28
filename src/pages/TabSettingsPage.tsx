import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronLeft, Lock, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useAccess } from '../lib/permissions';
import {
  MAX_VISIBLE_TABS,
  getDefaultVisibleTabIds,
  getEligibleMobileTabs,
  getVisibleMobileTabs,
  resetCustomVisibleTabIds,
  setCustomVisibleTabIds,
  useCustomVisibleTabIds,
  type MobileTabId,
} from '../lib/tabPreferences';

export function TabSettingsPage() {
  const navigate = useNavigate();
  const access = useAccess();
  const customIds = useCustomVisibleTabIds();
  const [notice, setNotice] = useState<{ tone: 'info' | 'warn'; text: string } | null>(null);

  const permissions = access.status === 'ready' ? access.permissionSet : new Set<string>();
  const eligibleTabs = getEligibleMobileTabs(permissions);
  const visibleTabs = getVisibleMobileTabs(permissions, customIds);
  const visibleIds = visibleTabs.map((t) => t.id);
  const visibleIdSet = new Set<MobileTabId>(visibleIds);
  const defaultIds = getDefaultVisibleTabIds(permissions);

  const isDefault =
    customIds === null ||
    (visibleIds.length === defaultIds.length &&
      defaultIds.every((id, index) => visibleIds[index] === id));
  const atLimit = visibleTabs.length >= MAX_VISIBLE_TABS;

  function toggleTab(id: MobileTabId, locked?: boolean) {
    if (locked) return;
    if (visibleIdSet.has(id)) {
      const next = visibleIds.filter((item) => item !== id);
      setCustomVisibleTabIds(next);
      setNotice(null);
      return;
    }
    if (visibleIds.length >= MAX_VISIBLE_TABS) {
      setNotice({
        tone: 'warn',
        text: `底部最多同时显示 ${MAX_VISIBLE_TABS} 个标签（含「我的」），请先关闭一个再开启。`,
      });
      return;
    }
    // 新增项默认插在「我的」前面（如果「我的」在最后一位），方便保持习惯布局
    const next = [...visibleIds];
    const meIdx = next.indexOf('me');
    if (meIdx === next.length - 1 && meIdx >= 0) {
      next.splice(meIdx, 0, id);
    } else {
      next.push(id);
    }
    setCustomVisibleTabIds(next);
    setNotice(null);
  }

  function moveTab(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= visibleIds.length) return;
    const next = [...visibleIds];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setCustomVisibleTabIds(next);
    setNotice(null);
  }

  function handleReset() {
    resetCustomVisibleTabIds();
    setNotice({ tone: 'info', text: '已恢复默认菜单与默认顺序' });
  }

  return (
    <div className="mx-auto max-w-[560px] space-y-4 pb-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/me')}
          className="pill min-h-10 shrink-0 px-3.5 text-[13px]"
        >
          <ChevronLeft size={16} strokeWidth={1.8} /> 返回
        </button>
        {!isDefault ? (
          <button
            type="button"
            onClick={handleReset}
            className="pill min-h-10 shrink-0 px-3.5 text-[13px]"
          >
            <RotateCcw size={14} strokeWidth={1.8} /> 恢复默认
          </button>
        ) : null}
      </div>

      <div className="px-0.5">
        <h1 className="page-title flex items-center gap-2">
          <SlidersHorizontal size={20} strokeWidth={1.8} className="text-brand-ink" />
          底部导航栏设置
        </h1>
        <p className="text-secondary mt-1 text-[13px]">
          可任选底部显示的标签（最多 {MAX_VISIBLE_TABS} 项，含「我的」），并调整 1～{MAX_VISIBLE_TABS} 的排列顺序。
        </p>
      </div>

      <section className="glass p-4 sm:p-5" aria-label="当前显示顺序">
        <div className="flex items-center justify-between gap-2">
          <span className="text-ink text-[14px] font-semibold">当前底部顺序（从左到右 1～{visibleTabs.length}）</span>
          <span className="text-muted text-[12px] tabular-nums">
            {visibleTabs.length} / {MAX_VISIBLE_TABS}
          </span>
        </div>

        <div className="bg-glass-fill-quiet mt-3 flex items-stretch gap-1 rounded-[20px] p-1.5">
          {visibleTabs.map(({ id, label, icon: Icon }, idx) => (
            <div
              key={id}
              className="text-ink flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-[14px] px-1 py-1 text-[11px] leading-none"
            >
              <Icon size={17} strokeWidth={1.8} />
              <span className="truncate">{idx + 1}.{label}</span>
            </div>
          ))}
        </div>

        <div className="hairline-t divide-line/70 mt-3.5 divide-y">
          {visibleTabs.map((tab, idx) => {
            const Icon = tab.icon;
            const isFirst = idx === 0;
            const isLast = idx === visibleTabs.length - 1;
            return (
              <div
                key={tab.id}
                className="flex items-center justify-between gap-2 py-2.5 first:pt-2.5 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="bg-brand-soft text-brand-ink grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold tabular-nums">
                    {idx + 1}
                  </span>
                  <Icon size={16} strokeWidth={1.8} className="text-secondary shrink-0" />
                  <span className="text-ink truncate text-[14px] font-medium">{tab.title}</span>
                  {tab.label !== tab.title ? (
                    <span className="text-muted shrink-0 text-[12px]">({tab.label})</span>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => moveTab(idx, -1)}
                    aria-label={`将${tab.title}上移一位`}
                    className={`pill grid size-8 place-items-center p-0 ${
                      isFirst ? 'cursor-not-allowed opacity-35' : ''
                    }`}
                  >
                    <ArrowUp size={14} strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => moveTab(idx, 1)}
                    aria-label={`将${tab.title}下移一位`}
                    className={`pill grid size-8 place-items-center p-0 ${
                      isLast ? 'cursor-not-allowed opacity-35' : ''
                    }`}
                  >
                    <ArrowDown size={14} strokeWidth={2} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {notice ? (
          <p
            className={`mt-3 text-[12px] ${
              notice.tone === 'warn' ? 'text-danger-ink' : 'text-success-ink'
            }`}
          >
            {notice.text}
          </p>
        ) : null}
      </section>

      <section className="glass overflow-hidden p-4 sm:p-5" aria-label="全部备选菜单">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-ink text-[15px] font-semibold">全部备选菜单（共 {eligibleTabs.length} 项）</h2>
          {atLimit ? <span className="text-muted text-[12px]">已满 5 项，先关一个可换</span> : null}
        </div>
        <div className="hairline-t divide-line/70 mt-3 divide-y">
          {eligibleTabs.map((tab) => {
            const Icon = tab.icon;
            const checked = visibleIdSet.has(tab.id);
            const isLocked = Boolean(tab.locked);
            const dimUnchecked = !checked && atLimit;
            return (
              <div
                key={tab.id}
                className="flex items-center justify-between gap-3 py-3.5 first:pt-3 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-full ${
                      checked
                        ? 'bg-brand-soft text-brand-ink'
                        : 'bg-glass-fill-quiet text-muted'
                    }`}
                  >
                    <Icon size={17} strokeWidth={1.8} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-ink text-[14px] font-medium">{tab.title}</span>
                      {tab.label !== tab.title ? (
                        <span className="bg-glass-fill-quiet text-muted rounded px-1.5 py-0.5 text-[11px] leading-none">
                          底栏显示「{tab.label}」
                        </span>
                      ) : null}
                    </div>
                    <div className="text-muted mt-0.5 truncate text-[12px]">{tab.description}</div>
                  </div>
                </div>

                {isLocked ? (
                  <span className="bg-glass-fill-quiet text-muted inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px]">
                    <Lock size={12} strokeWidth={1.8} /> 固定显示
                  </span>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={`${checked ? '隐藏' : '显示'}${tab.title}标签`}
                    onClick={() => toggleTab(tab.id, tab.locked)}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 ${
                      checked ? 'bg-brand' : dimUnchecked ? 'bg-line/50 opacity-60' : 'bg-line'
                    }`}
                  >
                    <span
                      className={`pointer-events-none block size-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                        checked ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <p className="text-muted px-1 text-[12px] leading-relaxed">
        提示：关闭某个标签仅隐藏底部快捷入口，不会删除任何数据；未放到底栏的模块仍可从「我的 → 全部学习入口」进入。
      </p>
    </div>
  );
}
