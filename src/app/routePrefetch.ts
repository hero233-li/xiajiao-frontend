/**
 * 路由 chunk 预取：鼠标悬停或触摸按下导航链接时提前加载对应页面模块，
 * 让真正点击后的渲染直接命中已下载的 chunk。
 */
const ROUTE_LOADERS: Array<[string, () => Promise<unknown>]> = [
  ['/today', () => import('../pages/HomePage')],
  ['/tasks', () => import('../pages/TasksPage')],
  ['/books', () => import('../pages/BooksPage')],
  ['/zikao/courses', () => import('../pages/zikao/CoursesPage')],
  ['/zikao/exercises', () => import('../pages/zikao/ExercisesPage')],
  ['/zikao/plan', () => import('../pages/zikao/PlanPage')],
  ['/zikao/schedule', () => import('../pages/zikao/SchedulePage')],
  ['/kaoyan/subjects', () => import('../pages/kaoyan/SubjectsPage')],
  ['/kaoyan/exercises', () => import('../pages/kaoyan/ExercisesPage')],
  ['/english/schedule', () => import('../pages/english/EnglishSchedulePage')],
  ['/recipes', () => import('../pages/RecipesPage')],
  ['/code/roadmap', () => import('../pages/code/RoadmapPage')],
  ['/code/', () => import('../pages/code/TrackPage')],
  ['/backend/java', () => import('../pages/code/JavaTutorialPage')],
  ['/backend/', () => import('../pages/code/PythonFdeStudioPage')],
  ['/other/ai-trainer', () => import('../pages/other/AiTrainerPage')],
  ['/ai', () => import('../pages/AiPage')],
  ['/me/profile', () => import('../pages/MeProfilePage')],
  ['/me/server', () => import('../pages/MeServerPage')],
  ['/me/users', () => import('../pages/MeUsersPage')],
  ['/me/apk-rollout', () => import('../pages/MeApkRolloutPage')],
  ['/me/tabs', () => import('../pages/TabSettingsPage')],
  ['/login', () => import('../pages/LoginPage')],
];

export function prefetchRoute(path: string) {
  if (!path) return;
  const match = ROUTE_LOADERS.find(([prefix]) => path === prefix || path.startsWith(prefix));
  if (!match) return;
  const load = match[1];
  const key = `__xj_prefetch_${match[0]}`;
  const store = window as unknown as Record<string, Promise<unknown> | undefined>;
  if (store[key]) return;
  store[key] = load().catch(() => {
    // 预取失败不影响后续导航，真正跳转时仍会重试加载
    store[key] = undefined;
  });
}
