import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent as ReactDragEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  RotateCcw,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react';
import { filterNavGroups, type NavGroup } from '../app/nav';
import { useUser } from '../lib/useSession';
import {
  controllableChildren,
  navChildKey,
  navItemKey,
  useNavPreferences,
  type NavPreferenceItem,
} from '../lib/navPreferences';

/* ------------------------------------------------------------------ */
/* 弹窗内部的编辑模型                                                  */
/* ------------------------------------------------------------------ */

interface EditorChild {
  key: string;
  label: string;
  hidden: boolean;
}

interface EditorItem {
  key: string;
  label: string;
  icon: LucideIcon;
  /** 父级自身的隐藏标记（子项全隐藏时父级也会被侧边栏一起隐藏）。 */
  ownHidden: boolean;
  children: EditorChild[];
}

interface EditorGroup {
  title: string;
  items: EditorItem[];
}

type DropPosition = 'before' | 'after';

interface DragState {
  scope: string;
  index: number;
}

interface DropState extends DragState {
  position: DropPosition;
}

function positionOf(prefs: readonly NavPreferenceItem[], key: string): number {
  const found = prefs.find((item) => item.key === key);
  const position = found?.position;
  return typeof position === 'number' && Number.isFinite(position)
    ? position
    : Number.MAX_SAFE_INTEGER;
}

/** 由「权限过滤后的菜单」+「已保存偏好」还原出可编辑列表（含被隐藏项）。 */
function buildEditor(groups: readonly NavGroup[], prefs: readonly NavPreferenceItem[]): EditorGroup[] {
  return groups.map((group) => ({
    title: group.title,
    items: [...group.items]
      .sort((a, b) => positionOf(prefs, navItemKey(a)) - positionOf(prefs, navItemKey(b)))
      .map((item) => {
        const key = navItemKey(item);
        const children = controllableChildren(item)
          .map((child) => ({
            key: navChildKey(item, child),
            label: child.label,
            hidden: prefs.find((pref) => pref.key === navChildKey(item, child))?.hidden === true,
          }))
          .sort((a, b) => positionOf(prefs, a.key) - positionOf(prefs, b.key));
        return {
          key,
          label: item.label,
          icon: item.icon,
          ownHidden: prefs.find((pref) => pref.key === key)?.hidden === true,
          children,
        };
      }),
  }));
}

/** 父级是否整体不展示：自己被隐藏，或所有子项都被隐藏。 */
function isItemOff(item: EditorItem): boolean {
  if (item.ownHidden) return true;
  return item.children.length > 0 && item.children.every((child) => child.hidden);
}

function countVisibleTopLevel(groups: readonly EditorGroup[]): number {
  let count = 0;
  for (const group of groups) {
    for (const item of group.items) if (!isItemOff(item)) count += 1;
  }
  return count;
}

/** 编辑模型 → 保存给后端的偏好项（遍历顺序即 position）。 */
function toPreferenceItems(groups: readonly EditorGroup[]): NavPreferenceItem[] {
  const items: NavPreferenceItem[] = [];
  let position = 0;
  for (const group of groups) {
    for (const item of group.items) {
      items.push({ key: item.key, hidden: item.ownHidden, position: position++ });
      for (const child of item.children) {
        items.push({ key: child.key, hidden: child.hidden, position: position++ });
      }
    }
  }
  return items;
}

/** 把 element 从 from 移动到 to（按插入点计算），返回新数组。 */
function moveWithin<T>(list: readonly T[], from: number, to: number, position: DropPosition): T[] {
  if (from === to) return [...list];
  const next = [...list];
  const [moved] = next.splice(from, 1);
  let insertAt = position === 'after' ? to + 1 : to;
  if (from < insertAt) insertAt -= 1;
  next.splice(Math.max(0, Math.min(insertAt, next.length)), 0, moved);
  return next;
}

function swapWithin<T>(list: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return [...list];
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/* ------------------------------------------------------------------ */
/* 小组件                                                              */
/* ------------------------------------------------------------------ */

function Toggle({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      title={disabled ? '至少保留 1 个可见菜单' : undefined}
      onClick={onChange}
      className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors duration-[var(--duration)] ease-[var(--ease-out)] ${
        checked ? 'bg-brand' : 'bg-line'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-[var(--duration)] ease-[var(--ease-out)] ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

const ICON_BUTTON =
  'text-muted hover:bg-surface-2 hover:text-ink grid size-7 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-30 disabled:hover:bg-transparent';

function InsertLine() {
  return <span aria-hidden className="bg-brand pointer-events-none absolute inset-x-1 h-[2px] rounded-full" />;
}

/* ------------------------------------------------------------------ */
/* 弹窗                                                                */
/* ------------------------------------------------------------------ */

export interface NavManagerModalProps {
  open: boolean;
  permissions: ReadonlySet<string>;
  onClose: () => void;
}

/**
 * 「菜单控制」弹窗：当前账号可独立设置每个菜单（含子菜单）的显隐与顺序，
 * 支持拖拽排序与上移/下移按钮，保存后立即同步侧边栏。
 */
export function NavManagerModal({ open, permissions, onClose }: NavManagerModalProps) {
  const user = useUser();
  const { items: prefs, save, reset } = useNavPreferences(user?.id);

  const permittedGroups = useMemo(() => filterNavGroups(permissions), [permissions]);
  const [editor, setEditor] = useState<EditorGroup[]>(() => buildEditor(permittedGroups, []));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [drop, setDrop] = useState<DropState | null>(null);
  const toastTimer = useRef<number | null>(null);

  const prefsSignature = useMemo(
    () => prefs.map((item) => `${item.key}:${item.hidden ? 1 : 0}:${item.position}`).join('|'),
    [prefs],
  );

  // 打开弹窗 / 账号偏好变化时，用「已保存偏好」重建编辑模型
  useEffect(() => {
    if (!open) return;
    setEditor(buildEditor(permittedGroups, prefs));
    setError(null);
    setHint(null);
    setDrag(null);
    setDrop(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefsSignature, permittedGroups]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const visibleCount = useMemo(() => countVisibleTopLevel(editor), [editor]);
  const updateGroup = useCallback(
    (groupIndex: number, updater: (group: EditorGroup) => EditorGroup) => {
      setEditor((prev) => prev.map((group, index) => (index === groupIndex ? updater(group) : group)));
    },
    [],
  );

  const updateItem = useCallback(
    (groupIndex: number, itemIndex: number, updater: (item: EditorItem) => EditorItem) => {
      updateGroup(groupIndex, (group) => ({
        ...group,
        items: group.items.map((item, index) => (index === itemIndex ? updater(item) : item)),
      }));
    },
    [updateGroup],
  );

  function toggleItem(groupIndex: number, itemIndex: number) {
    setHint(null);
    updateItem(groupIndex, itemIndex, (item) => {
      if (isItemOff(item)) {
        // 重新打开：父级与（被全部隐藏的）子项一起恢复显示
        return {
          ...item,
          ownHidden: false,
          children: item.children.map((child) => ({ ...child, hidden: false })),
        };
      }
      if (countVisibleTopLevel(editor) <= 1) {
        setHint('至少保留 1 个可见菜单，无法继续隐藏');
        return item;
      }
      return { ...item, ownHidden: true };
    });
  }

  function toggleChild(groupIndex: number, itemIndex: number, childIndex: number) {
    setHint(null);
    updateItem(groupIndex, itemIndex, (item) => ({
      ...item,
      children: item.children.map((child, index) =>
        index === childIndex ? { ...child, hidden: !child.hidden } : child,
      ),
    }));
  }

  function moveItem(groupIndex: number, from: number, to: number) {
    updateGroup(groupIndex, (group) => ({
      ...group,
      items: swapWithin(group.items, from, to),
    }));
  }

  function moveChild(groupIndex: number, itemIndex: number, from: number, to: number) {
    updateItem(groupIndex, itemIndex, (item) => ({
      ...item,
      children: swapWithin(item.children, from, to),
    }));
  }

  function handleDrop(event: ReactDragEvent) {
    event.preventDefault();
    if (!drag || !drop || drag.scope !== drop.scope) {
      setDrag(null);
      setDrop(null);
      return;
    }
    const [kind, groupIndexRaw, itemIndexRaw] = drop.scope.split(':');
    const groupIndex = Number(groupIndexRaw);
    if (kind === 'g') {
      updateGroup(groupIndex, (group) => ({
        ...group,
        items: moveWithin(group.items, drag.index, drop.index, drop.position),
      }));
    } else if (kind === 'c') {
      updateItem(groupIndex, Number(itemIndexRaw), (item) => ({
        ...item,
        children: moveWithin(item.children, drag.index, drop.index, drop.position),
      }));
    }
    setDrag(null);
    setDrop(null);
  }

  function dragOver(scope: string, index: number) {
    return (event: ReactDragEvent<HTMLDivElement>) => {
      if (!drag || drag.scope !== scope) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const rect = event.currentTarget.getBoundingClientRect();
      const position: DropPosition = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      setDrop({ scope, index, position });
    };
  }

  function dragStart(scope: string, index: number) {
    return (event: ReactDragEvent<HTMLDivElement>) => {
      setDrag({ scope, index });
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', `${scope}#${index}`);
    };
  }

  function indicator(scope: string, index: number) {
    return drop && drop.scope === scope && drop.index === index ? drop.position : null;
  }

  async function handleSave() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await save(toPreferenceItems(editor));
      onClose();
      showToast('菜单设置已保存');
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : '保存失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await reset();
      setEditor(buildEditor(permittedGroups, []));
      setHint(null);
      setDrag(null);
      setDrop(null);
      showToast('已恢复默认菜单');
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : '恢复默认失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  }

  const dialog = open
    ? createPortal(
        <div
          className="fixed inset-0 z-[150] flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="自定义菜单显示与排序"
          data-testid="nav-manager-modal"
          onClick={() => {
            if (!busy) onClose();
          }}
        >
          <div
            className="glass-panel flex max-h-[min(88dvh,760px)] w-full max-w-lg flex-col overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="hairline-b flex items-center gap-2 px-4 py-3">
              <span className="bg-brand-soft text-brand-ink grid size-8 shrink-0 place-items-center rounded-full">
                <SlidersHorizontal size={15} strokeWidth={1.9} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-ink text-[15px] font-semibold">自定义菜单</h3>
                <p className="text-muted truncate text-[12px]">
                  {user?.username ? `${user.username} 的账号菜单配置` : '账号菜单配置'} · 拖拽或按钮调整顺序
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭"
                disabled={busy}
                onClick={onClose}
                className="text-secondary hover:bg-surface-2 hover:text-ink grid size-8 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-40"
              >
                <X size={16} strokeWidth={1.8} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5">
              {editor.length === 0 ? (
                <p className="text-muted px-2 py-6 text-center text-[13px]">当前账号还没有可用菜单</p>
              ) : null}

              {editor.map((group, groupIndex) => (
                <section key={group.title} className="mb-3 last:mb-0">
                  <p className="text-muted px-2 pb-1 text-[12px]">{group.title}</p>
                  <div className="flex flex-col gap-1">
                    {group.items.map((item, itemIndex) => {
                      const scope = `g:${groupIndex}:0`;
                      const Icon = item.icon;
                      const off = isItemOff(item);
                      const locked = !off && visibleCount <= 1;
                      const dropAt = indicator(scope, itemIndex);
                      const dragging = drag?.scope === scope && drag.index === itemIndex;
                      return (
                        <div key={item.key} className="relative">
                          {dropAt === 'before' ? <InsertLine /> : null}
                          <div
                            draggable={!busy}
                            onDragStart={dragStart(scope, itemIndex)}
                            onDragOver={dragOver(scope, itemIndex)}
                            onDrop={handleDrop}
                            onDragEnd={() => {
                              setDrag(null);
                              setDrop(null);
                            }}
                            className={`glass-tile flex items-center gap-1.5 px-2 py-1.5 ${
                              dragging ? 'opacity-45' : ''
                            } ${off ? 'opacity-70' : ''}`}
                          >
                            <GripVertical
                              size={14}
                              strokeWidth={1.8}
                              className="text-muted shrink-0 cursor-grab active:cursor-grabbing"
                              aria-hidden
                            />
                            <Icon size={15} strokeWidth={1.8} className="text-secondary shrink-0" aria-hidden />
                            <span
                              className={`min-w-0 flex-1 truncate text-[13px] ${
                                off ? 'text-muted line-through' : 'text-ink'
                              }`}
                            >
                              {item.label}
                            </span>
                            <button
                              type="button"
                              aria-label={`上移${item.label}`}
                              title="上移"
                              disabled={busy || itemIndex === 0}
                              onClick={() => moveItem(groupIndex, itemIndex, itemIndex - 1)}
                              className={ICON_BUTTON}
                            >
                              <ChevronUp size={14} strokeWidth={2} />
                            </button>
                            <button
                              type="button"
                              aria-label={`下移${item.label}`}
                              title="下移"
                              disabled={busy || itemIndex === group.items.length - 1}
                              onClick={() => moveItem(groupIndex, itemIndex, itemIndex + 1)}
                              className={ICON_BUTTON}
                            >
                              <ChevronDown size={14} strokeWidth={2} />
                            </button>
                            <Toggle
                              checked={!off}
                              disabled={busy || locked}
                              label={`${off ? '显示' : '隐藏'}${item.label}`}
                              onChange={() => toggleItem(groupIndex, itemIndex)}
                            />
                          </div>
                          {dropAt === 'after' ? <InsertLine /> : null}

                          {item.children.length > 0 ? (
                            <div className="hairline-l mt-1 ml-[18px] flex flex-col gap-1 pl-2.5">
                              {item.children.map((child, childIndex) => {
                                const childScope = `c:${groupIndex}:${itemIndex}`;
                                const childDrop = indicator(childScope, childIndex);
                                const childDragging =
                                  drag?.scope === childScope && drag.index === childIndex;
                                return (
                                  <div key={child.key} className="relative">
                                    {childDrop === 'before' ? <InsertLine /> : null}
                                    <div
                                      draggable={!busy}
                                      onDragStart={dragStart(childScope, childIndex)}
                                      onDragOver={dragOver(childScope, childIndex)}
                                      onDrop={handleDrop}
                                      onDragEnd={() => {
                                        setDrag(null);
                                        setDrop(null);
                                      }}
                                      className={`glass-tile flex items-center gap-1.5 px-2 py-1 ${
                                        childDragging ? 'opacity-45' : ''
                                      }`}
                                    >
                                      <GripVertical
                                        size={13}
                                        strokeWidth={1.8}
                                        className="text-muted shrink-0 cursor-grab active:cursor-grabbing"
                                        aria-hidden
                                      />
                                      <span
                                        className={`min-w-0 flex-1 truncate text-[12.5px] ${
                                          child.hidden ? 'text-muted line-through' : 'text-secondary'
                                        }`}
                                      >
                                        {child.label}
                                      </span>
                                      <button
                                        type="button"
                                        aria-label={`上移${child.label}`}
                                        title="上移"
                                        disabled={busy || childIndex === 0}
                                        onClick={() => moveChild(groupIndex, itemIndex, childIndex, childIndex - 1)}
                                        className={ICON_BUTTON}
                                      >
                                        <ChevronUp size={13} strokeWidth={2} />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`下移${child.label}`}
                                        title="下移"
                                        disabled={busy || childIndex === item.children.length - 1}
                                        onClick={() => moveChild(groupIndex, itemIndex, childIndex, childIndex + 1)}
                                        className={ICON_BUTTON}
                                      >
                                        <ChevronDown size={13} strokeWidth={2} />
                                      </button>
                                      <Toggle
                                        checked={!child.hidden}
                                        disabled={busy}
                                        label={`${child.hidden ? '显示' : '隐藏'}${child.label}`}
                                        onChange={() => toggleChild(groupIndex, itemIndex, childIndex)}
                                      />
                                    </div>
                                    {childDrop === 'after' ? <InsertLine /> : null}
                                  </div>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}

              {hint ? (
                <p className="text-warn bg-warn-soft mt-2 rounded-[12px] px-3 py-2 text-[12px]">{hint}</p>
              ) : null}
              {visibleCount <= 1 && !hint ? (
                <p className="text-muted mt-2 px-1 text-[12px]">已仅剩 1 个可见主菜单，无法再隐藏。</p>
              ) : null}
            </div>

            {error ? (
              <p
                className="text-danger bg-danger-soft mx-3 mb-2 rounded-[12px] px-3 py-2 text-[12px]"
                role="alert"
              >
                {error}
              </p>
            ) : null}

            <div className="hairline-t flex items-center gap-2 px-3 py-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleReset()}
                className="pill text-secondary min-h-10 px-3 text-[13px] disabled:opacity-50"
              >
                <RotateCcw size={14} strokeWidth={1.8} /> 恢复默认
              </button>
              <div className="flex-1" />
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="pill text-secondary min-h-10 px-4 text-[13px] disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy || visibleCount === 0}
                onClick={() => void handleSave()}
                className="pill pill--solid min-h-10 px-4 text-[13px] disabled:opacity-60"
              >
                {busy ? '保存中…' : '保存设置'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <>
      {dialog}
      {toast
        ? createPortal(
            <div
              role="status"
              className="glass-panel text-ink fixed bottom-6 left-1/2 z-[160] -translate-x-1/2 px-4 py-2 text-[13px]"
            >
              {toast}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export default NavManagerModal;
