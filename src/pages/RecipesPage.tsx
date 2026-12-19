import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Cloud,
  Dices,
  Flame,
  Heart,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  recipesApi,
  type DailyMealSlot,
  type DailyPlan,
  type MealType,
  type RecipeItem,
} from '../lib/recipesApi';
import { XhsRecipeSheet } from '../components/XhsRecipeSheet';
import { XhsBoardSection } from '../components/XhsBoardSection';
import { xhsRecipesApi, type XhsBoardCard } from '../lib/xhsRecipesApi';
import { recipesSnapshot } from '../lib/recipesSnapshot';

const MEAL_META: Record<
  MealType,
  { label: string; emoji: string; badgeClass: string }
> = {
  BREAKFAST: {
    label: '早餐',
    emoji: '🌅',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  LUNCH: {
    label: '午餐',
    emoji: '☀️',
    badgeClass: 'bg-brand-soft text-brand-ink',
  },
  DINNER: {
    label: '晚餐',
    emoji: '🌙',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  },
  SNACK: {
    label: '加餐',
    emoji: '🍎',
    badgeClass: 'bg-success-soft text-success-ink',
  },
};

const MEAL_TYPES: MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];
const PRESET_TAGS = ['快手', '高蛋白', '减脂', '家常', '暖胃', '下饭'];

function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function todayDateStr(): string {
  return formatDate(new Date());
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const next = new Date(y, m - 1, d + deltaDays);
  return formatDate(next);
}

function displayDateLabel(dateStr: string): string {
  const today = todayDateStr();
  if (dateStr === today) return '今天';
  if (dateStr === shiftDate(today, -1)) return '昨天';
  if (dateStr === shiftDate(today, 1)) return '明天';
  const [, m, d] = dateStr.split('-');
  return `${Number(m)}月${Number(d)}日`;
}

export function RecipesPage() {
  const [date, setDate] = useState(todayDateStr);
  const [activeTab, setActiveTab] = useState<'today' | 'pool' | 'board'>('today');
  const [plan, setPlan] = useState<DailyPlan | null>(() => recipesSnapshot.getPlan(todayDateStr()));
  const [items, setItems] = useState<RecipeItem[]>(() => recipesSnapshot.getItems() ?? []);
  const [loading, setLoading] = useState(() => recipesSnapshot.getPlan(todayDateStr()) === null);
  const [drawingSlot, setDrawingSlot] = useState<MealType | 'ALL' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // 抽签偏好
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [includeSnack, setIncludeSnack] = useState(false);

  // 展开查看做法的餐次
  const [expandedSlots, setExpandedSlots] = useState<Record<string, boolean>>({});

  // APK：小红书做法抽屉（菜名、内置食材做法用于失败降级）
  const [xhsDish, setXhsDish] = useState<{
    name: string;
    ingredients?: string;
    steps?: string;
  } | null>(null);
  const [xhsBoardNote, setXhsBoardNote] = useState<XhsBoardCard | null>(null);

  // 菜谱池筛选与新增表单
  const [poolFilter, setPoolFilter] = useState<MealType | 'ALL'>('ALL');
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMealType, setNewMealType] = useState<MealType>('LUNCH');
  const [newTags, setNewTags] = useState<string[]>(['家常']);
  const [newCalories, setNewCalories] = useState('450');
  const [newPrepMinutes, setNewPrepMinutes] = useState('15');
  const [newIngredients, setNewIngredients] = useState('');
  const [newSteps, setNewSteps] = useState('');
  const [poolVisible, setPoolVisible] = useState(20);
  const poolLoadedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const loadDaily = useCallback(async (targetDate: string) => {
    const cached = recipesSnapshot.getPlan(targetDate);
    setPlan(cached);
    setLoading(cached === null);
    setError(null);
    try {
      const data = await recipesApi.getDaily(targetDate);
      setPlan(data);
      recipesSnapshot.setPlan(data);
    } catch (err) {
      if (!cached) setError(err instanceof Error ? err.message : '加载今日食谱失败');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPool = useCallback(async () => {
    try {
      const list = await recipesApi.listItems();
      setItems(list);
      recipesSnapshot.setItems(list);
    } catch (err) {
      poolLoadedRef.current = false;
      setError(err instanceof Error ? err.message : '加载菜谱池失败');
    }
  }, []);

  useEffect(() => {
    void loadDaily(date);
  }, [date, loadDaily]);

  useEffect(() => {
    if (activeTab === 'pool' && !poolLoadedRef.current) {
      poolLoadedRef.current = true;
      if ((recipesSnapshot.getItems()?.length ?? 0) === 0) {
        void loadPool();
      }
    }
  }, [activeTab, loadPool]);

  useEffect(() => {
    setPoolVisible(20);
  }, [poolFilter]);

  const handleDrawAll = async () => {
    setDrawingSlot('ALL');
    setError(null);
    try {
      const next = await recipesApi.drawDaily({
        date,
        tag: selectedTag || undefined,
        favoritesOnly,
        includeSnack,
      });
      setPlan(next);
      showToast('已生成今日食谱搭配 ✨');
    } catch (err) {
      setError(err instanceof Error ? err.message : '抽签失败，请稍后重试');
    } finally {
      setDrawingSlot(null);
    }
  };

  const handleDrawSlot = async (mealType: MealType) => {
    setDrawingSlot(mealType);
    setError(null);
    try {
      const next = await recipesApi.drawDaily({
        date,
        mealType,
        tag: selectedTag || undefined,
        favoritesOnly,
      });
      setPlan(next);
      showToast(`已为你换了一道${MEAL_META[mealType].label}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '换菜失败');
    } finally {
      setDrawingSlot(null);
    }
  };

  const handleToggleEaten = async (slot: DailyMealSlot) => {
    try {
      const next = await recipesApi.setSlotEaten(date, slot.mealType, !slot.eaten);
      setPlan(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新打卡状态失败');
    }
  };

  const handleUseForToday = async (item: RecipeItem) => {
    try {
      const next = await recipesApi.setSlot(date, item.mealType, item.id);
      setPlan(next);
      showToast(`已将「${item.name}」设为${displayDateLabel(date)}${MEAL_META[item.mealType].label}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '设置食谱失败');
    }
  };

  const handleToggleFavorite = async (item: RecipeItem) => {
    try {
      const updated = await recipesApi.toggleFavorite(item.id, !item.favorite);
      setItems((prev) => prev.map((x) => (x.id === item.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新收藏失败');
    }
  };

  const handleDeleteItem = async (item: RecipeItem) => {
    try {
      await recipesApi.deleteItem(item.id);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      setPlan((prev) => (prev ? { ...prev, poolCount: Math.max(0, prev.poolCount - 1) } : prev));
      showToast(`已删除「${item.name}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除菜谱失败');
    }
  };

  const handleCreateRecipe = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await recipesApi.createItem({
        name: newName.trim(),
        mealType: newMealType,
        tags: newTags,
        calories: Number(newCalories) || 0,
        prepMinutes: Number(newPrepMinutes) || 15,
        ingredients: newIngredients.trim(),
        steps: newSteps.trim(),
      });
      setItems((prev) => [created, ...prev]);
      setPlan((prev) => (prev ? { ...prev, poolCount: prev.poolCount + 1 } : prev));
      setNewName('');
      setNewIngredients('');
      setNewSteps('');
      setShowAddForm(false);
      showToast(`已加入菜谱池：${created.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '新增菜谱失败');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleNewTag = (tag: string) => {
    setNewTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 4 ? [...prev, tag] : prev,
    );
  };

  const filteredPoolAll = useMemo(() => {
    if (poolFilter === 'ALL') return items;
    return items.filter((item) => item.mealType === poolFilter);
  }, [items, poolFilter]);
  const filteredPool = useMemo(
    () => filteredPoolAll.slice(0, poolVisible),
    [filteredPoolAll, poolVisible],
  );

  const openXhsDish = useCallback((name: string, ingredients?: string, steps?: string) => {
    setXhsBoardNote(null);
    setXhsDish({ name, ingredients, steps });
  }, []);
  const openXhsBoardNote = useCallback((card: XhsBoardCard) => {
    setXhsDish(null);
    setXhsBoardNote(card);
  }, []);

  // 打开今日食谱页时静默预热抓取桥 Chrome，用户点开「小红书做法」时首次搜索更快
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) void xhsRecipesApi.warm().catch(() => {});
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);
  const closeXhsDish = useCallback(() => {
    setXhsDish(null);
    setXhsBoardNote(null);
  }, []);
  const handleBoardImported = useCallback(
    (noteId: string, duplicate: boolean) => {
      void loadPool();
      void noteId;
      if (!duplicate) showToast('已加入你的菜谱池');
    },
    [loadPool, showToast],
  );

  const isApk = import.meta.env.MODE === 'apk';

  return (
    <div
      className="flex flex-col gap-4 pb-24 lg:pb-8"
      style={isApk ? { paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' } : undefined}
    >
      {/* 顶部标题 + 视图切换 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-ink flex items-center gap-2 text-[22px] font-semibold tracking-tight">
            <span className="bg-brand-soft text-brand-ink grid size-9 place-items-center rounded-full">
              <UtensilsCrossed size={18} strokeWidth={2} />
            </span>
            今日食谱
          </h1>
          <p className="text-secondary mt-1 text-[13px]">
            不知道吃什么？一键随机抽签，多端云端同步。
          </p>
        </div>

        <div
          className={`glass-panel grid w-full items-center gap-1 rounded-full p-1 sm:inline-flex sm:w-auto ${
            isApk ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            data-testid="recipes-tab-today"
            onClick={() => setActiveTab('today')}
            className={`min-h-9 min-w-0 flex-1 whitespace-nowrap rounded-full px-2 text-[13px] font-medium transition-colors sm:flex-none sm:px-3.5 ${
              activeTab === 'today'
                ? 'bg-brand-soft text-brand-ink'
                : 'text-secondary hover:text-ink'
            }`}
          >
            今天
          </button>
          <button
            type="button"
            data-testid="recipes-tab-pool"
            onClick={() => setActiveTab('pool')}
            className={`min-h-9 min-w-0 flex-1 whitespace-nowrap rounded-full px-2 text-[13px] font-medium transition-colors sm:flex-none sm:px-3.5 ${
              activeTab === 'pool'
                ? 'bg-brand-soft text-brand-ink'
                : 'text-secondary hover:text-ink'
            }`}
          >
            菜谱池
          </button>
          {isApk ? (
            <button
              type="button"
              onClick={() => setActiveTab('board')}
              data-testid="recipes-tab-board"
              className={`min-h-9 min-w-0 flex-1 whitespace-nowrap rounded-full px-2 text-[13px] font-medium transition-colors sm:flex-none sm:px-3.5 ${
                activeTab === 'board'
                  ? 'bg-brand-soft text-brand-ink'
                  : 'text-secondary hover:text-ink'
              }`}
            >
              榜单
            </button>
          ) : null}
        </div>
      </div>

      {/* 提示消息 */}
      {toast ? (
        <div className="bg-success-soft text-success-ink rounded-[16px] px-4 py-2.5 text-[13px] font-medium">
          {toast}
        </div>
      ) : null}

      {error ? (
        <div className="bg-danger-soft text-danger-ink flex items-center justify-between gap-2 rounded-[16px] px-4 py-2.5 text-[13px]">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="关闭错误提示">
            <X size={15} />
          </button>
        </div>
      ) : null}

      {activeTab === 'today' ? (
        <>
          {/* 日期切换 + 今日抽签主控卡片 */}
          <section className="glass p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDate((d) => shiftDate(d, -1))}
                  aria-label="前一天"
                  className="pill size-9 justify-center p-0"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setDate(todayDateStr())}
                  className="pill h-9 px-3 text-[13px] font-medium"
                >
                  {displayDateLabel(date)} · {date.slice(5)}
                </button>
                <button
                  type="button"
                  onClick={() => setDate((d) => shiftDate(d, 1))}
                  aria-label="后一天"
                  className="pill size-9 justify-center p-0"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="text-muted inline-flex items-center gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1">
                  <Flame size={13} className="text-amber-500" />
                  {plan?.totalCalories ?? 0} kcal
                </span>
                <span className="inline-flex items-center gap-1">
                  <Cloud size={12} className="text-brand-ink" />
                  云端同步
                </span>
              </div>
            </div>

            {/* 抽签偏好标签 */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedTag('')}
                className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  selectedTag === ''
                    ? 'bg-brand-soft text-brand-ink'
                    : 'bg-surface-2/70 text-secondary hover:text-ink'
                }`}
              >
                全部口味
              </button>
              {PRESET_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag((prev) => (prev === tag ? '' : tag))}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                    selectedTag === tag
                      ? 'bg-brand-soft text-brand-ink'
                      : 'bg-surface-2/70 text-secondary hover:text-ink'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            {/* 选项开关 + 主抽签按钮 */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-3 text-[12px]">
                <label className="text-secondary inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={favoritesOnly}
                    onChange={(e) => setFavoritesOnly(e.target.checked)}
                    className="accent-brand size-3.5 rounded"
                  />
                  优先收藏
                </label>
                <label className="text-secondary inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={includeSnack}
                    onChange={(e) => setIncludeSnack(e.target.checked)}
                    className="accent-brand size-3.5 rounded"
                  />
                  包含加餐
                </label>
              </div>

              <button
                type="button"
                onClick={() => void handleDrawAll()}
                disabled={drawingSlot !== null}
                className="pill pill--solid min-h-11 gap-2 px-5 text-[14px] font-medium"
              >
                {drawingSlot === 'ALL' ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Dices size={16} strokeWidth={2} />
                )}
                {plan && plan.meals.length > 0 ? '重新生成今日搭配' : '一键生成今日搭配'}
              </button>
            </div>
          </section>

          {/* 今日三餐卡片列表 */}
          {loading ? (
            <div className="glass flex items-center justify-center gap-2 py-12 text-[13px] text-secondary">
              <Loader2 size={16} className="animate-spin" />
              正在同步云端食谱…
            </div>
          ) : !plan || plan.meals.length === 0 ? (
            <div className="glass flex flex-col items-center gap-3 px-6 py-10 text-center">
              <span className="bg-brand-soft text-brand-ink grid size-12 place-items-center rounded-full">
                <Sparkles size={22} strokeWidth={1.8} />
              </span>
              <div>
                <p className="text-ink text-[15px] font-semibold">
                  {displayDateLabel(date)}还没有安排食谱
                </p>
                <p className="text-secondary mt-1 text-[13px]">
                  点击下方按钮，随机抽签生成早/午/晚营养搭配，也可以去「菜谱池」手动挑选。
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleDrawAll()}
                disabled={drawingSlot !== null}
                className="pill pill--solid mt-1 min-h-11 gap-2 px-5 text-[14px]"
              >
                <Dices size={16} />
                今天吃什么？抽一签！
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {plan.meals.map((slot) => {
                const meta = MEAL_META[slot.mealType];
                const expanded = !!expandedSlots[slot.mealType];
                const isRolling = drawingSlot === slot.mealType || drawingSlot === 'ALL';

                return (
                  <article
                    key={slot.mealType}
                    className={`glass p-4 transition-opacity sm:p-5 ${
                      slot.eaten ? 'opacity-80' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-medium ${meta.badgeClass}`}
                          >
                            <span>{meta.emoji}</span>
                            {meta.label}
                          </span>
                          <span className="text-muted inline-flex items-center gap-1 text-[12px]">
                            <Flame size={12} /> {slot.calories} kcal
                          </span>
                          <span className="text-muted inline-flex items-center gap-1 text-[12px]">
                            <Clock size={12} /> {slot.prepMinutes} 分钟
                          </span>
                        </div>

                        <h2
                          className={`text-ink mt-2 text-[17px] font-semibold ${
                            slot.eaten ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {isApk ? (
                            <button
                              type="button"
                              onClick={() =>
                                openXhsDish(slot.recipeName, slot.ingredients, slot.steps)
                              }
                              className="text-left underline decoration-dotted underline-offset-4"
                            >
                              {slot.recipeName}
                            </button>
                          ) : (
                            slot.recipeName
                          )}
                        </h2>

                        {slot.tags.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {slot.tags.map((tag) => (
                              <span
                                key={tag}
                                className="bg-surface-2/80 text-secondary rounded-full px-2 py-0.5 text-[11px]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                        {isApk ? (
                          <button
                            type="button"
                            onClick={() =>
                              openXhsDish(slot.recipeName, slot.ingredients, slot.steps)
                            }
                            className="pill h-9 gap-1 px-3 text-[12px]"
                          >
                            <BookOpen size={13} />
                            小红书做法
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => void handleDrawSlot(slot.mealType)}
                          disabled={isRolling}
                          className="pill h-9 gap-1 px-3 text-[12px]"
                          title="重抽这一餐"
                        >
                          <RefreshCw size={13} className={isRolling ? 'animate-spin' : ''} />
                          换一道
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleEaten(slot)}
                          className={`pill h-9 gap-1 px-3 text-[12px] ${
                            slot.eaten
                              ? 'bg-success-soft text-success-ink border-transparent font-medium'
                              : ''
                          }`}
                        >
                          <Check size={13} />
                          {slot.eaten ? '已吃' : '打卡'}
                        </button>
                      </div>
                    </div>

                    {/* 展开查看食材和做法 */}
                    {(slot.ingredients || slot.steps) ? (
                      <div className="hairline-t mt-3 pt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSlots((prev) => ({
                              ...prev,
                              [slot.mealType]: !prev[slot.mealType],
                            }))
                          }
                          className="text-secondary hover:text-ink inline-flex items-center gap-1 text-[12px] font-medium"
                        >
                          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          {expanded ? '收起食材与做法' : '查看食材与做法'}
                        </button>

                        {expanded ? (
                          <div className="mt-2.5 space-y-2 text-[13px] leading-relaxed">
                            {slot.ingredients ? (
                              <p className="text-secondary">
                                <span className="text-ink font-medium">食材：</span>
                                {slot.ingredients}
                              </p>
                            ) : null}
                            {slot.steps ? (
                              <p className="text-secondary">
                                <span className="text-ink font-medium">做法：</span>
                                {slot.steps}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                );
              })}

              {/* 快捷补充加餐入口 */}
              {!plan.meals.some((m) => m.mealType === 'SNACK') ? (
                <button
                  type="button"
                  onClick={() => void handleDrawSlot('SNACK')}
                  disabled={drawingSlot !== null}
                  className="glass text-secondary hover:text-ink flex min-h-11 items-center justify-center gap-1.5 py-2.5 text-[13px] transition-colors"
                >
                  <Plus size={15} />
                  抽一道今日加餐
                </button>
              ) : null}
            </div>
          )}
        </>
      ) : activeTab === 'board' && isApk ? (
        /* 榜单 Tab：单独挂载，首次切到才加载；会话内缓存复用 */
        <XhsBoardSection onOpenNote={openXhsBoardNote} onImported={handleBoardImported} />
      ) : (
        /* 菜谱池 Tab：只保留个人菜谱池 */
        <section className="flex flex-col gap-3">
          <div className="glass flex flex-wrap items-center justify-between gap-2 p-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPoolFilter('ALL')}
                className={`rounded-full px-3 py-1 text-[12px] font-medium ${
                  poolFilter === 'ALL'
                    ? 'bg-brand-soft text-brand-ink'
                    : 'bg-surface-2/70 text-secondary hover:text-ink'
                }`}
              >
                全部 ({items.length})
              </button>
              {MEAL_TYPES.map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setPoolFilter(mt)}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium ${
                    poolFilter === mt
                      ? 'bg-brand-soft text-brand-ink'
                      : 'bg-surface-2/70 text-secondary hover:text-ink'
                  }`}
                >
                  {MEAL_META[mt].label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="pill pill--solid h-9 gap-1.5 px-3.5 text-[12px]"
            >
              {showAddForm ? <X size={14} /> : <Plus size={14} />}
              {showAddForm ? '取消' : '添加私房菜'}
            </button>
          </div>

          {showAddForm ? (
            <form onSubmit={handleCreateRecipe} className="glass flex flex-col gap-3 p-4 sm:p-5">
              <h2 className="text-ink text-[15px] font-semibold">添加新菜谱（云端保存）</h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="菜名，例如：番茄肥牛面"
                  className="field text-[13px]"
                />
                <select
                  value={newMealType}
                  onChange={(e) => setNewMealType(e.target.value as MealType)}
                  className="field text-[13px]"
                >
                  {MEAL_TYPES.map((mt) => (
                    <option key={mt} value={mt}>
                      {MEAL_META[mt].label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={newCalories}
                  onChange={(e) => setNewCalories(e.target.value)}
                  placeholder="热量 (kcal)"
                  className="field text-[13px]"
                />
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={newPrepMinutes}
                  onChange={(e) => setNewPrepMinutes(e.target.value)}
                  placeholder="耗时 (分钟)"
                  className="field text-[13px]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {PRESET_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleNewTag(tag)}
                    className={`rounded-full px-2.5 py-1 text-[12px] ${
                      newTags.includes(tag)
                        ? 'bg-brand-soft text-brand-ink font-medium'
                        : 'bg-surface-2/70 text-secondary'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={newIngredients}
                onChange={(e) => setNewIngredients(e.target.value)}
                placeholder="主要食材（选填）"
                className="field text-[13px]"
              />
              <textarea
                rows={2}
                value={newSteps}
                onChange={(e) => setNewSteps(e.target.value)}
                placeholder="简要做法（选填）"
                className="field text-[13px]"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="pill h-10 px-4 text-[13px]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting || !newName.trim()}
                  className="pill pill--solid h-10 gap-1.5 px-5 text-[13px]"
                >
                  {submitting ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  保存菜谱
                </button>
              </div>
            </form>
          ) : null}

          <div className="glass divide-line/70 divide-y">
            {filteredPool.map((item) => {
              const meta = MEAL_META[item.mealType];
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {isApk ? (
                        <button
                          type="button"
                          onClick={() =>
                            openXhsDish(item.name, item.ingredients, item.steps)
                          }
                          className="text-ink max-w-full truncate text-left text-[14px] font-medium underline decoration-dotted underline-offset-4"
                        >
                          {item.name}
                        </button>
                      ) : (
                        <p className="text-ink truncate text-[14px] font-medium">{item.name}</p>
                      )}
                    </div>
                    <p className="text-muted mt-1 text-[12px]">
                      {item.calories} kcal · {item.prepMinutes} 分钟
                      {item.tags.length > 0 ? ` · ${item.tags.join(' / ')}` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isApk ? (
                      <button
                        type="button"
                        onClick={() =>
                          openXhsDish(item.name, item.ingredients, item.steps)
                        }
                        aria-label={`查看 ${item.name} 的小红书做法`}
                        title="小红书做法"
                        className="pill text-secondary hover:text-ink size-9 justify-center p-0"
                      >
                        <BookOpen size={15} strokeWidth={1.8} />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleToggleFavorite(item)}
                      aria-label={item.favorite ? '取消收藏' : '收藏'}
                      className={`pill size-9 justify-center p-0 ${
                        item.favorite ? 'text-rose-500' : 'text-secondary'
                      }`}
                    >
                      <Heart
                        size={15}
                        fill={item.favorite ? 'currentColor' : 'none'}
                        strokeWidth={1.8}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUseForToday(item)}
                      className="pill h-9 px-3 text-[12px]"
                    >
                      设为{displayDateLabel(date)}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem(item)}
                      aria-label={`删除 ${item.name}`}
                      className="pill text-secondary hover:text-danger-ink size-9 justify-center p-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredPool.length === 0 ? (
              <div className="text-secondary py-10 text-center text-[13px]">
                该分类下暂无菜谱，点击右上角「添加私房菜」新增一道吧。
              </div>
            ) : null}
            {filteredPoolAll.length > filteredPool.length ? (
              <button
                type="button"
                data-testid="recipe-pool-more"
                onClick={() => setPoolVisible((value) => value + 20)}
                className="pill min-h-11 w-full justify-center text-[13px]"
              >
                加载更多菜谱（还有 {filteredPoolAll.length - filteredPool.length} 道）
              </button>
            ) : null}
          </div>
        </section>
      )}

      {isApk ? (
        <XhsRecipeSheet
          open={xhsDish !== null || xhsBoardNote !== null}
          dishName={xhsDish?.name ?? ''}
          fallbackIngredients={xhsDish?.ingredients}
          fallbackSteps={xhsDish?.steps}
          initialNote={xhsBoardNote}
          onImported={handleBoardImported}
          onClose={closeXhsDish}
        />
      ) : null}
    </div>
  );
}
