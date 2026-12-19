import type { DailyPlan, RecipeItem } from './recipesApi';

/**
 * 菜谱数据的内存 + localStorage 快照：
 * 从底部导航切回「食谱」时先用上次数据秒开，再在后台刷新，避免每次进入都白屏等待。
 */
const STORAGE_KEY = 'xj.recipes.snapshot.v1';
const TTL_MS = 12 * 60 * 60 * 1000;

interface Snapshot {
  savedAt: number;
  plans: Record<string, DailyPlan>;
  items: RecipeItem[] | null;
}

let cache: Snapshot | null = null;
let loaded = false;

function load(): Snapshot {
  if (loaded && cache) return cache;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Snapshot>;
      if (parsed && typeof parsed.savedAt === 'number' && Date.now() - parsed.savedAt < TTL_MS) {
        cache = {
          savedAt: parsed.savedAt,
          plans: parsed.plans && typeof parsed.plans === 'object' ? parsed.plans : {},
          items: Array.isArray(parsed.items) ? parsed.items : null,
        };
        return cache;
      }
    }
  } catch {
    // 损坏或不可用的本地存储按无缓存处理
  }
  cache = { savedAt: Date.now(), plans: {}, items: null };
  return cache;
}

function persist() {
  if (!cache) return;
  cache.savedAt = Date.now();
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // 存储已满或被禁用时保留内存快照
  }
}

export const recipesSnapshot = {
  getPlan(date: string): DailyPlan | null {
    const plan = load().plans[date];
    return plan && plan.date === date ? plan : null;
  },
  setPlan(plan: DailyPlan) {
    const current = load();
    current.plans[plan.date] = plan;
    persist();
  },
  getItems(): RecipeItem[] | null {
    const items = load().items;
    return items === null ? null : [...items];
  },
  setItems(items: RecipeItem[]) {
    const current = load();
    current.items = [...items];
    persist();
  },
};
