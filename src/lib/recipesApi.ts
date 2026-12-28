import { request } from './api';

export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';

export interface RecipeItem {
  id: string;
  name: string;
  mealType: MealType;
  tags: string[];
  calories: number;
  prepMinutes: number;
  ingredients: string;
  steps: string;
  favorite: boolean;
}

export interface DailyMealSlot {
  id: string;
  mealType: MealType;
  recipeId: string | null;
  recipeName: string;
  tags: string[];
  calories: number;
  prepMinutes: number;
  ingredients: string;
  steps: string;
  eaten: boolean;
}

export interface DailyPlan {
  date: string;
  totalCalories: number;
  eatenCount: number;
  poolCount: number;
  meals: DailyMealSlot[];
}

export interface DrawRecipeInput {
  date?: string;
  mealType?: MealType;
  slotId?: string;
  tag?: string;
  favoritesOnly?: boolean;
  includeSnack?: boolean;
}

export interface CreateRecipeInput {
  name: string;
  mealType: MealType;
  tags: string[];
  calories: number;
  prepMinutes: number;
  ingredients: string;
  steps: string;
  favorite?: boolean;
}

export type CatalogSource = 'xhs' | 'classic' | 'viewed' | string;

export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  heat: number;
  noteCount: number;
  source: CatalogSource;
  tags: string[];
  favorite: boolean;
  viewed: boolean;
  cached?: boolean;
  lastViewedAt: string | null;
}

export interface CatalogPage {
  items: CatalogItem[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  totalAll: number;
  viewedTotal: number;
  favoriteTotal: number;
}

export interface CatalogQuery {
  q?: string;
  sort?: 'hot' | 'recent';
  category?: string;
  onlyViewed?: boolean;
  onlyFavorite?: boolean;
  offset?: number;
  limit?: number;
}

export interface CatalogCategory {
  category: string;
  count: number;
}

export interface CheckinInput {
  date?: string;
  mealType?: MealType;
  catalogId?: string;
  dishName?: string;
  replace?: boolean;
}

export interface CheckinResult {
  conflict: boolean;
  replaced: boolean;
  date: string;
  mealType: MealType;
  existingName: string | null;
  dishName: string;
  plan: DailyPlan;
}

export const recipesApi = {
  getDaily: (date?: string) =>
    request.get<DailyPlan>('/recipes/daily', date ? { date } : undefined),

  drawDaily: (input: DrawRecipeInput) =>
    request.post<DailyPlan>('/recipes/daily/draw', input),

  setSlot: (date: string, mealType: MealType, recipeId: string) =>
    request.put<DailyPlan>('/recipes/daily/slot', { date, mealType, recipeId }),

  setSlotEaten: (date: string, mealType: MealType, eaten: boolean, slotId?: string) =>
    request.patch<DailyPlan>('/recipes/daily/slot/eaten', { date, mealType, eaten, slotId }),

  deleteSlot: (id: string) =>
    request.delete<DailyPlan>(`/recipes/daily/slot/${encodeURIComponent(id)}`),

  listItems: (mealType?: MealType) =>
    request.get<RecipeItem[]>('/recipes/items', mealType ? { mealType } : undefined),

  createItem: (input: CreateRecipeInput) =>
    request.post<RecipeItem>('/recipes/items', input),

  toggleFavorite: (id: string, favorite: boolean) =>
    request.patch<RecipeItem>(`/recipes/items/${encodeURIComponent(id)}/favorite`, { favorite }),

  deleteItem: (id: string) =>
    request.delete<void>(`/recipes/items/${encodeURIComponent(id)}`),

  listCatalog: (query: CatalogQuery = {}) =>
    request.get<CatalogPage>('/recipes/catalog', query as Record<string, unknown>, { timeout: 30_000 }),

  listCatalogNames: () =>
    request.get<string[]>('/recipes/catalog/names', undefined, { timeout: 30_000 }),

  listCatalogFavorites: (offset = 0, limit = 20) =>
    request.get<CatalogPage>(
      '/recipes/catalog/favorites',
      { offset, limit },
      { timeout: 30_000 },
    ),

  listCatalogCategories: () =>
    request.get<CatalogCategory[]>('/recipes/catalog/categories', undefined, { timeout: 30_000 }),

  setCatalogFavorite: (id: string, favorite: boolean) =>
    request.post<CatalogItem>(
      `/recipes/catalog/${encodeURIComponent(id)}/favorite`,
      { favorite },
      { timeout: 30_000 },
    ),

  setCatalogFavoriteByName: (name: string, favorite: boolean) =>
    request.post<CatalogItem>(
      '/recipes/catalog/favorite-by-name',
      { name, favorite },
      { timeout: 30_000 },
    ),

  recordCatalogView: (id: string) =>
    request.post<CatalogItem>(
      `/recipes/catalog/${encodeURIComponent(id)}/view`,
      {},
      { timeout: 30_000 },
    ),

  recordCatalogViewByName: (name: string) =>
    request.post<CatalogItem>('/recipes/catalog/view', { name }, { timeout: 30_000 }),

  checkinDish: (input: CheckinInput) =>
    request.post<CheckinResult>('/recipes/today/checkin', input, { timeout: 30_000 }),
};
