import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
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
  type CatalogItem,
  type DailyMealSlot,
  type DailyPlan,
  type MealType,
  type RecipeItem,
} from '../lib/recipesApi';
import { XhsRecipeSheet } from '../components/XhsRecipeSheet';
import { XhsBoardSection } from '../components/XhsBoardSection';
import { RecipeCatalogSection } from '../components/RecipeCatalogSection';
import { RecipesHome } from '../components/RecipesHome';
import { RecipesSearchPage } from '../components/RecipesSearchPage';
import { useHistoryOverlay } from '../lib/historyOverlay';
import type { XhsBoardCard } from '../lib/xhsRecipesApi';
import { recipesSnapshot } from '../lib/recipesSnapshot';

type RecipesTab = 'home' | 'today' | 'pool' | 'mine' | 'catalog' | 'board' | 'search';
const RECIPES_TABS: RecipesTab[] = ['home', 'today', 'pool', 'mine', 'catalog', 'board', 'search'];
const RECIPES_HISTORY_KEY = '__xiajiaoRecipesTab';
const RECIPES_QUERY_KEY = '__xiajiaoRecipesQuery';

function recipeTabFromHistory(isApk: boolean): RecipesTab {
  if (!isApk || typeof window === 'undefined') return 'today';
  const saved = (window.history.state as Record<string, unknown> | null)?.[RECIPES_HISTORY_KEY];
  return typeof saved === 'string' && (RECIPES_TABS as string[]).includes(saved)
    ? (saved as RecipesTab)
    : 'home';
}

function recipeQueryFromHistory(isApk: boolean): string {
  if (!isApk || typeof window === 'undefined') return '';
  const saved = (window.history.state as Record<string, unknown> | null)?.[RECIPES_QUERY_KEY];
  return typeof saved === 'string' ? saved : '';
}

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
  // Web 与 APK 统一启用完整食谱体验（首页 / 搜索页 / 小红书做法抽屉 / 多级返回栈）
  const isApk = true;
  const [date, setDate] = useState(todayDateStr);
  const [activeTab, setActiveTab] = useState<RecipesTab>(() => recipeTabFromHistory(isApk));
  const [searchQuery, setSearchQuery] = useState(() => recipeQueryFromHistory(isApk));
  const [visitedTabs, setVisitedTabs] = useState<Record<string, boolean>>({
    today: true,
    home: true,
  });
  const [favoriteVersion, setFavoriteVersion] = useState(0);
  const [plan, setPlan] = useState<DailyPlan | null>(() => recipesSnapshot.getPlan(todayDateStr()));
  const [items, setItems] = useState<RecipeItem[]>(() => recipesSnapshot.getItems() ?? []);
  const [loading, setLoading] = useState(() => recipesSnapshot.getPlan(todayDateStr()) === null);
  const [drawingSlot, setDrawingSlot] = useState<MealType | 'ALL' | null>(null);
  const [drawingSlotId, setDrawingSlotId] = useState<string | null>(null);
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

  // 今日打卡确认面板：来源只能是全菜谱/我的收藏（个人菜谱沿用原「设为今天」）
  const [checkinTarget, setCheckinTarget] = useState<{ catalogId: string; name: string } | null>(null);
  const [checkinMeal, setCheckinMeal] = useState<MealType>('LUNCH');
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [checkinConflict, setCheckinConflict] = useState<string | null>(null);
  const [checkinError, setCheckinError] = useState<string | null>(null);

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

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  /** 页面内入口统一 push 一条 history，Android 返回键/左滑回到上一级而不是退出功能区。 */
  const openRecipesTab = useCallback(
    (tab: RecipesTab, query?: string) => {
      if (tab === 'search' && query !== undefined) setSearchQuery(query);
      setActiveTab(tab);
      if (!isApk) return;
      try {
        const previous = (window.history.state ?? {}) as Record<string, unknown>;
        window.history.pushState(
          {
            ...previous,
            idx: typeof previous.idx === 'number' ? previous.idx + 1 : 0,
            [RECIPES_HISTORY_KEY]: tab,
            ...(tab === 'search' ? { [RECIPES_QUERY_KEY]: query ?? '' } : {}),
          },
          '',
        );
      } catch {
        /* history 不可用时退化为组件内切换 */
      }
    },
    [isApk],
  );

  const goBackRecipes = useCallback(() => {
    if (!isApk) {
      setActiveTab('today');
      return;
    }
    const state = window.history.state as Record<string, unknown> | null;
    const saved = state?.[RECIPES_HISTORY_KEY];
    if (typeof saved === 'string' && saved !== 'home') {
      try {
        window.history.back();
        return;
      } catch {
        /* fallthrough */
      }
    }
    setActiveTab('home');
  }, [isApk]);

  useEffect(() => {
    if (!isApk) return;
    const current = (window.history.state ?? {}) as Record<string, unknown>;
    if (current[RECIPES_HISTORY_KEY] !== activeTab) {
      try {
        window.history.replaceState({ ...current, [RECIPES_HISTORY_KEY]: activeTab }, '');
      } catch {
        /* ignore */
      }
    }
    const onPopState = () => {
      setActiveTab(recipeTabFromHistory(true));
      setSearchQuery(recipeQueryFromHistory(true));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [activeTab, isApk]);

  // 今日打卡弹层同样接入系统返回：冲突确认返回选餐次，选餐次再返回关闭弹层
  const checkinDepth = checkinTarget === null ? 0 : checkinConflict ? 2 : 1;
  useHistoryOverlay(checkinDepth, 'checkin', (targetDepth) => {
    if (targetDepth >= 1) {
      setCheckinConflict(null);
      return;
    }
    setCheckinTarget(null);
    setCheckinConflict(null);
    setCheckinError(null);
  });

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
    if ((activeTab === 'pool' || activeTab === 'mine') && !poolLoadedRef.current) {
      poolLoadedRef.current = true;
      if ((recipesSnapshot.getItems()?.length ?? 0) === 0) {
        void loadPool();
      }
    }
  }, [activeTab, loadPool]);

  useEffect(() => {
    setVisitedTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
  }, [activeTab]);

  useEffect(() => {
    setPoolVisible(20);
  }, [poolFilter]);

  // 组件卸载时清理 toast 定时器，避免卸载后 setState
  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    },
    [],
  );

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

  const handleDrawSlot = async (mealType: MealType, slotId?: string) => {
    setDrawingSlot(mealType);
    setDrawingSlotId(slotId ?? null);
    setError(null);
    try {
      const next = await recipesApi.drawDaily({
        date,
        mealType,
        slotId,
        tag: selectedTag || undefined,
        favoritesOnly,
      });
      setPlan(next);
      showToast(`已为你换了一道${MEAL_META[mealType].label}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '换菜失败');
    } finally {
      setDrawingSlot(null);
      setDrawingSlotId(null);
    }
  };

  const handleToggleEaten = async (slot: DailyMealSlot) => {
    try {
      const next = await recipesApi.setSlotEaten(date, slot.mealType, !slot.eaten, slot.id);
      setPlan(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新打卡状态失败');
    }
  };

  const handleDeleteSlot = async (slot: DailyMealSlot) => {
    try {
      const next = await recipesApi.deleteSlot(slot.id);
      setPlan(next);
      recipesSnapshot.setPlan(next);
      setExpandedSlots((prev) => {
        if (!(slot.id in prev)) return prev;
        const rest = { ...prev };
        delete rest[slot.id];
        return rest;
      });
      showToast(`已移除：${slot.recipeName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '移除菜品失败');
    }
  };

  const handleUseForToday = async (item: RecipeItem) => {
    try {
      const next = await recipesApi.setSlot(date, item.mealType, item.id);
      setPlan(next);
      recipesSnapshot.setPlan(next);
      showToast(
        `已添加到${displayDateLabel(date)}${MEAL_META[item.mealType].label}：${item.name}`,
      );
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

  /** 打卡弹窗：所选餐次当前已有几道菜（用于提示可继续添加）。 */
  const existingInMealCount = useMemo(
    () => (plan?.meals ?? []).filter((meal) => meal.mealType === checkinMeal).length,
    [plan, checkinMeal],
  );

  const openXhsDish = useCallback((name: string, ingredients?: string, steps?: string) => {
    setXhsBoardNote(null);
    setXhsDish({ name, ingredients, steps });
    void recipesApi.recordCatalogViewByName(name).catch(() => {});
  }, []);
  const openXhsBoardNote = useCallback((card: XhsBoardCard) => {
    setXhsDish(null);
    setXhsBoardNote(card);
  }, []);
  const handleXhsNoteViewed = useCallback((title: string) => {
    // 详情真正拿到缓存后再记浏览；标题已在后端按正文/目录规范成菜名。
    void recipesApi.recordCatalogViewByName(title).catch(() => {});
  }, []);

  /** 全菜谱/我的收藏点击菜名：异步记浏览，立即打开小红书做法抽屉不阻塞首屏搜索。 */
  const openCatalogItem = useCallback((item: CatalogItem) => {
    void recipesApi.recordCatalogView(item.id).catch(() => {});
    setXhsBoardNote(null);
    setXhsDish({ name: item.name });
  }, []);

  const requestCheckin = useCallback((item: CatalogItem) => {
    setCheckinTarget({ catalogId: item.id, name: item.name });
    setCheckinMeal('LUNCH');
    setCheckinConflict(null);
    setCheckinError(null);
  }, []);

  const submitCheckin = useCallback(
    async (replace: boolean) => {
      if (!checkinTarget || checkinBusy) return;
      setCheckinBusy(true);
      setCheckinError(null);
      try {
        const result = await recipesApi.checkinDish({
          date: todayDateStr(),
          mealType: checkinMeal,
          catalogId: checkinTarget.catalogId,
          replace,
        });
        if (result.conflict) {
          setCheckinConflict(result.existingName || '其他菜');
          return;
        }
        setPlan(result.plan);
        recipesSnapshot.setPlan(result.plan);
        if (result.date !== date) setDate(result.date);
        showToast(
          result.existingName === result.dishName
            ? `「${result.dishName}」已在今日${MEAL_META[result.mealType].label}中`
            : `已添加到今日${MEAL_META[result.mealType].label}：${result.dishName}`,
        );
        setCheckinTarget(null);
        setCheckinConflict(null);
      } catch (err) {
        setCheckinError(err instanceof Error ? err.message : '加入今日打卡失败，请稍后重试');
      } finally {
        setCheckinBusy(false);
      }
    },
    [checkinBusy, checkinMeal, checkinTarget, date, showToast],
  );

  const closeXhsDish = useCallback(() => {
    setXhsDish(null);
    setXhsBoardNote(null);
  }, []);
  const handleBoardImported = useCallback(
    (noteId: string, duplicate: boolean, dishName?: string) => {
      void loadPool();
      if (dishName) void recipesApi.recordCatalogViewByName(dishName).catch(() => {});
      void noteId;
      if (!duplicate) showToast('已加入你的菜谱池');
    },
    [loadPool, showToast],
  );

  const isApkHome = isApk && activeTab === 'home';

  return (
    <div
      className={`flex flex-col gap-4 ${isApkHome ? '' : 'pb-24 lg:pb-8'}`}
      style={
        isApk
          ? {
              paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
              ...(isApkHome
                ? { marginBottom: 'calc(-5.5rem - env(safe-area-inset-bottom, 0px))' }
                : {}),
            }
          : undefined
      }
    >
      {/* APK 子页面：只保留返回首页与当前页标题；首页由 RecipesHome 展示自己的标题 */}
      {isApk && activeTab !== 'home' && activeTab !== 'search' ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="recipes-home-back"
            onClick={goBackRecipes}
            className="pill h-9 gap-1 px-3 text-[13px] font-medium"
          >
            <ChevronLeft size={16} />
            返回
          </button>
          <span className="text-ink text-[15px] font-semibold">
            {activeTab === 'today'
              ? '今日打卡'
              : activeTab === 'mine'
                ? '我的收藏'
                : activeTab === 'catalog'
                  ? '菜谱大全'
                  : '热度排行'}
          </span>
        </div>
      ) : null}

      {/* Web 端保持原有标题与视图切换 */}
      {!isApk ? (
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

          <div className="glass-panel grid w-full grid-cols-2 items-center gap-1 rounded-full p-1 sm:inline-flex sm:w-auto">
            {(
              [
                ['today', '今天'],
                ['pool', '菜谱池'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-testid={`recipes-tab-${id}`}
                onClick={() => setActiveTab(id)}
                className={`min-h-9 min-w-0 flex-1 whitespace-nowrap rounded-full px-1.5 text-[13px] font-medium transition-colors sm:flex-none sm:px-3.5 ${
                  activeTab === id ? 'bg-brand-soft text-brand-ink' : 'text-secondary hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {isApk && activeTab === 'home' ? (
        <RecipesHome
          onOpenTab={(tab) => openRecipesTab(tab)}
          onOpenSearch={(query) => openRecipesTab('search', query)}
        />
      ) : null}

      {isApk && activeTab === 'search' ? (
        <RecipesSearchPage
          initialQuery={searchQuery}
          onBack={goBackRecipes}
          onOpenItem={openCatalogItem}
          onSearchXhs={(dish) => {
            setXhsBoardNote(null);
            setXhsDish({ name: dish });
          }}
          onCheckin={requestCheckin}
          onFavoriteChanged={() => setFavoriteVersion((v) => v + 1)}
        />
      ) : null}

      {/* 提示消息（Portal 到 body，视口顶部居中） */}
      {toast
        ? createPortal(
            <div
              className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[160] flex justify-center"
              role="status"
              aria-live="polite"
              data-testid="recipes-toast"
            >
              <div
                className="pointer-events-auto inline-flex max-w-sm items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-medium shadow-lg"
                style={{
                  backgroundColor: 'var(--green-9)',
                  color: 'var(--slate-1)',
                }}
              >
                <Check size={15} strokeWidth={2.4} className="shrink-0" />
                <span>{toast}</span>
              </div>
            </div>,
            document.body,
          )
        : null}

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
                const expanded = !!expandedSlots[slot.id];
                const isRolling =
                  drawingSlot === 'ALL' ||
                  (drawingSlot === slot.mealType &&
                    (drawingSlotId === null || drawingSlotId === slot.id));

                return (
                  <article
                    key={slot.id}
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
                          onClick={() => void handleDrawSlot(slot.mealType, slot.id)}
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
                        <button
                          type="button"
                          onClick={() => void handleDeleteSlot(slot)}
                          className="pill text-secondary hover:text-danger-ink h-9 gap-1 px-2.5 text-[12px]"
                          aria-label={`移除${slot.recipeName}`}
                          title="从该餐次移除"
                        >
                          <Trash2 size={13} />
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
                              [slot.id]: !prev[slot.id],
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
      ) : null}

      {/* 我的收藏：首次进入「我的菜谱池」后保持挂载，切 Tab 不重复请求 */}
      {isApk && visitedTabs.mine ? (
        <div className={activeTab === 'mine' ? 'flex flex-col gap-3' : 'hidden'}>
          <RecipeCatalogSection
            variant="favorites"
            refreshToken={favoriteVersion}
            onOpenItem={openCatalogItem}
            onCheckin={requestCheckin}
            onFavoriteChanged={() => setFavoriteVersion((v) => v + 1)}
            onGoCatalog={() => openRecipesTab('catalog')}
          />
        </div>
      ) : null}

      {/* 全菜谱：首次切到才加载，之后保持挂载 */}
      {isApk && visitedTabs.catalog ? (
        <div className={activeTab === 'catalog' ? '' : 'hidden'}>
          <RecipeCatalogSection
            variant="catalog"
            refreshToken={favoriteVersion}
            onOpenItem={openCatalogItem}
            onCheckin={requestCheckin}
            onFavoriteChanged={() => setFavoriteVersion((v) => v + 1)}
          />
        </div>
      ) : null}

      {/* 榜单 Tab：首次切到才加载；保持挂载复用已有数据 */}
      {isApk && visitedTabs.board ? (
        <div className={activeTab === 'board' ? '' : 'hidden'}>
          <XhsBoardSection
            onOpenNote={openXhsBoardNote}
            onFavoriteChanged={() => setFavoriteVersion((v) => v + 1)}
          />
        </div>
      ) : null}

      {(!isApk && activeTab === 'pool') || (isApk && activeTab === 'mine') ? (
        /* 个人菜谱池：Web 用「菜谱池」；APK 并入「我的菜谱池」 */
        <section className="flex flex-col gap-3">
          {isApk ? (
            <div className="text-ink px-1 text-[15px] font-semibold">我的菜谱</div>
          ) : null}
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
      ) : null}

      {isApk ? (
        <XhsRecipeSheet
          open={xhsDish !== null || xhsBoardNote !== null}
          dishName={xhsDish?.name ?? ''}
          fallbackIngredients={xhsDish?.ingredients}
          fallbackSteps={xhsDish?.steps}
          initialNote={xhsBoardNote}
          onNoteViewed={handleXhsNoteViewed}
          onImported={handleBoardImported}
          onClose={closeXhsDish}
        />
      ) : null}

      {checkinTarget
        ? createPortal(
            <div
              className="fixed inset-0 z-[140] flex items-end justify-center bg-black/40 p-4 sm:items-center"
              role="dialog"
              aria-modal="true"
              aria-label="加入今日打卡"
              data-testid="checkin-modal"
              onClick={() => {
                if (!checkinBusy) {
                  setCheckinTarget(null);
                  setCheckinConflict(null);
                  setCheckinError(null);
                }
              }}
            >
              <div
                className="glass w-full max-w-sm p-4"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-ink text-[15px] font-semibold">加入今日打卡</h3>
                  <button
                    type="button"
                    aria-label="关闭"
                    disabled={checkinBusy}
                    onClick={() => {
                      setCheckinTarget(null);
                      setCheckinConflict(null);
                      setCheckinError(null);
                    }}
                    className="text-secondary hover:text-ink grid size-8 place-items-center rounded-full"
                  >
                    <X size={16} />
                  </button>
                </div>
                <p className="text-ink mt-1 text-[15px] font-medium">{checkinTarget.name}</p>

                {checkinConflict ? (
                  <>
                    <p className="text-secondary mt-3 text-[13px]" data-testid="checkin-conflict">
                      {MEAL_META[checkinMeal].label}已经有「{checkinConflict}」了，要替换成这道菜吗？
                    </p>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        data-testid="checkin-cancel-replace"
                        disabled={checkinBusy}
                        onClick={() => setCheckinConflict(null)}
                        className="pill min-h-10 flex-1 justify-center text-[13px]"
                      >
                        不替换
                      </button>
                      <button
                        type="button"
                        data-testid="checkin-replace"
                        disabled={checkinBusy}
                        onClick={() => void submitCheckin(true)}
                        className="pill pill--solid min-h-10 flex-1 justify-center text-[13px]"
                      >
                        {checkinBusy ? '正在替换…' : '替换并加入'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-4 gap-1.5">
                      {MEAL_TYPES.map((mt) => (
                        <button
                          key={mt}
                          type="button"
                          data-testid={`checkin-meal-${mt}`}
                          onClick={() => {
                            setCheckinMeal(mt);
                            setCheckinConflict(null);
                            setCheckinError(null);
                          }}
                          className={`min-h-9 rounded-full px-1 text-[12px] font-medium transition-colors ${
                            checkinMeal === mt
                              ? 'bg-brand-soft text-brand-ink'
                              : 'bg-surface-2/70 text-secondary hover:text-ink'
                          }`}
                        >
                          {MEAL_META[mt].label}
                        </button>
                      ))}
                    </div>
                    {existingInMealCount > 0 ? (
                      <p className="text-muted mt-2 text-[12px]" data-testid="checkin-meal-hint">
                        当前{MEAL_META[checkinMeal].label}已有 {existingInMealCount} 道菜，可继续添加
                      </p>
                    ) : null}
                    {checkinError ? (
                      <p className="text-danger-ink mt-2 text-[12px]" data-testid="checkin-error">
                        {checkinError}
                      </p>
                    ) : null}
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        data-testid="checkin-cancel"
                        disabled={checkinBusy}
                        onClick={() => setCheckinTarget(null)}
                        className="pill min-h-10 flex-1 justify-center text-[13px]"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        data-testid="checkin-confirm"
                        disabled={checkinBusy}
                        onClick={() => void submitCheckin(false)}
                        className="pill pill--solid min-h-10 flex-1 justify-center text-[13px]"
                      >
                        {checkinBusy ? '正在加入…' : `加入${MEAL_META[checkinMeal].label}`}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
