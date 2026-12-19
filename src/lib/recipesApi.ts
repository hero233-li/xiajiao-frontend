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

export const recipesApi = {
  getDaily: (date?: string) =>
    request.get<DailyPlan>('/recipes/daily', date ? { date } : undefined),

  drawDaily: (input: DrawRecipeInput) =>
    request.post<DailyPlan>('/recipes/daily/draw', input),

  setSlot: (date: string, mealType: MealType, recipeId: string) =>
    request.put<DailyPlan>('/recipes/daily/slot', { date, mealType, recipeId }),

  setSlotEaten: (date: string, mealType: MealType, eaten: boolean) =>
    request.patch<DailyPlan>('/recipes/daily/slot/eaten', { date, mealType, eaten }),

  listItems: (mealType?: MealType) =>
    request.get<RecipeItem[]>('/recipes/items', mealType ? { mealType } : undefined),

  createItem: (input: CreateRecipeInput) =>
    request.post<RecipeItem>('/recipes/items', input),

  toggleFavorite: (id: string, favorite: boolean) =>
    request.patch<RecipeItem>(`/recipes/items/${encodeURIComponent(id)}/favorite`, { favorite }),

  deleteItem: (id: string) =>
    request.delete<void>(`/recipes/items/${encodeURIComponent(id)}`),
};
