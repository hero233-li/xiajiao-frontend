import { Suspense, lazy, type ReactNode } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { AppShell } from './AppShell';
import { useSession } from '../lib/useSession';
import { refreshAccess, useAccess } from '../lib/permissions';
import { CODE_TRACKS } from '../data/codeTracks';
import { RouteFallback } from '../components/RouteFallback';
import { DesktopUpdateModal } from '../components/DesktopUpdateModal';

const HomePage = lazy(() => import('../pages/HomePage').then((m) => ({ default: m.HomePage })));
const TasksPage = lazy(() => import('../pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const BooksPage = lazy(() => import('../pages/BooksPage').then((m) => ({ default: m.BooksPage })));
const LoginPage = lazy(() => import('../pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const Placeholder = lazy(() => import('../pages/Placeholder').then((m) => ({ default: m.Placeholder })));
const CoursesPage = lazy(() =>
  import('../pages/zikao/CoursesPage').then((m) => ({ default: m.CoursesPage })),
);
const ZikaoExercisesPage = lazy(() =>
  import('../pages/zikao/ExercisesPage').then((m) => ({ default: m.ZikaoExercisesPage })),
);
const PlanPage = lazy(() => import('../pages/zikao/PlanPage').then((m) => ({ default: m.PlanPage })));
const ZikaoZonePage = lazy(() =>
  import('../pages/zikao/ZikaoZonePage').then((m) => ({ default: m.ZikaoZonePage })),
);
const SchedulePage = lazy(() =>
  import('../pages/zikao/SchedulePage').then((m) => ({ default: m.SchedulePage })),
);
const PostgradSubjectsPage = lazy(() =>
  import('../pages/kaoyan/SubjectsPage').then((m) => ({ default: m.PostgradSubjectsPage })),
);
const KaoyanExercisesPage = lazy(() =>
  import('../pages/kaoyan/ExercisesPage').then((m) => ({ default: m.KaoyanExercisesPage })),
);
const EnglishSchedulePage = lazy(() =>
  import('../pages/english/EnglishSchedulePage').then((m) => ({ default: m.EnglishSchedulePage })),
);
const RecipesPage = lazy(() =>
  import('../pages/RecipesPage').then((m) => ({ default: m.RecipesPage })),
);
const RoadmapPage = lazy(() =>
  import('../pages/code/RoadmapPage').then((m) => ({ default: m.RoadmapPage })),
);
const TrackPage = lazy(() =>
  import('../pages/code/TrackPage').then((m) => ({ default: m.TrackPage })),
);
const PythonFdeStudioPage = lazy(() =>
  import('../pages/code/PythonFdeStudioPage').then((m) => ({ default: m.PythonFdeStudioPage })),
);
const JavaTutorialPage = lazy(() =>
  import('../pages/code/JavaTutorialPage').then((m) => ({ default: m.JavaTutorialPage })),
);
const AiTrainerPage = lazy(() =>
  import('../pages/other/AiTrainerPage').then((m) => ({ default: m.AiTrainerPage })),
);
const MeProfilePage = lazy(() =>
  import('../pages/MeProfilePage').then((m) => ({ default: m.MeProfilePage })),
);
const MeServerPage = lazy(() =>
  import('../pages/MeServerPage').then((m) => ({ default: m.MeServerPage })),
);
const MeUsersPage = lazy(() =>
  import('../pages/MeUsersPage').then((m) => ({ default: m.MeUsersPage })),
);
const MeApkRolloutPage = lazy(() =>
  import('../pages/MeApkRolloutPage').then((m) => ({ default: m.MeApkRolloutPage })),
);
const TabSettingsPage = lazy(() =>
  import('../pages/TabSettingsPage').then((m) => ({ default: m.TabSettingsPage })),
);
const Pets3PlaceholderPage = lazy(() =>
  import('../pages/Pets3PlaceholderPage').then((m) => ({ default: m.Pets3PlaceholderPage })),
);
const Pets3OverviewPage = lazy(() =>
  import('../pages/pets3/Pets3OverviewPage').then((m) => ({ default: m.Pets3OverviewPage })),
);

function RequireAuth() {
  const session = useSession();
  const location = useLocation();
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <AppShell />;
}

/**
 * 只做登录校验、不套 AppShell 的裸布局：
 * 给需要 100% 宽屏的专注页面（如 Python 编程学习模式）使用。
 */
function RequireAuthBare() {
  const session = useSession();
  const location = useLocation();
  const access = useAccess();
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (access.status === 'idle' || access.status === 'loading') {
    return (
      <div className="min-h-dvh px-4 py-5 sm:px-6 lg:px-8">
        <RouteFallback />
      </div>
    );
  }
  if (access.status === 'error') {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4">
        <div className="glass flex w-full max-w-[380px] flex-col items-center gap-3 p-6 text-center">
          <h1 className="page-title">权限校验失败</h1>
          <p className="text-secondary text-[13px]">{access.error || '无法从服务端读取权限配置'}</p>
          <button
            type="button"
            onClick={() => void refreshAccess(true)}
            className="pill pill--solid mt-2 min-h-11 px-5 text-[13px]"
          >
            <RefreshCw size={15} strokeWidth={1.8} /> 重试
          </button>
        </div>
      </main>
    );
  }
  return <Outlet />;
}

function ForbiddenView({ title = '无访问权限', note = '当前账号未开通该页面或考试模块的权限。' }: { title?: string; note?: string }) {
  const access = useAccess();
  const location = useLocation();
  const rawHome = access.summary?.defaultRoute;
  const home = rawHome && rawHome !== location.pathname ? rawHome : '/me';
  return (
    <div className="glass mx-auto mt-6 flex max-w-[460px] flex-col items-center gap-3 p-6 text-center">
      <span className="bg-danger-soft text-danger-ink grid size-11 place-items-center rounded-full">
        <ShieldAlert size={20} strokeWidth={1.8} />
      </span>
      <h1 className="page-title">{title}</h1>
      <p className="text-secondary text-[13px]">{note}</p>
      <Link to={home} replace className="pill pill--solid mt-1 min-h-11 px-5 text-[13px]">
        返回已授权入口
      </Link>
    </div>
  );
}

function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const access = useAccess();
  if (access.status !== 'ready') return null;
  if (!access.permissionSet.has(permission)) {
    return <ForbiddenView />;
  }
  return <>{children}</>;
}

function IndexRedirect() {
  const access = useAccess();
  if (access.status !== 'ready') return null;
  const target = access.summary?.defaultRoute;
  if (!target) {
    return <ForbiddenView title="暂未分配权限" note="当前账号尚未配置可访问的模块，请联系管理员授权。" />;
  }
  return <Navigate to={target} replace />;
}

function NotFound() {
  return <ForbiddenView title="页面不存在" note="地址可能已经调整，或当前账号没有访问权限。" />;
}

function AiRoute() {
  return null;
}

export function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      {/* 桌面端美化更新弹窗：挂在根部，任何页面（含全屏专注学习模式）都能响应 */}
      <DesktopUpdateModal />
      <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route index element={<IndexRedirect />} />
        <Route
          path="/today"
          element={
            <RequirePermission permission="today">
              <HomePage />
            </RequirePermission>
          }
        />
        <Route
          path="/tasks"
          element={
            <RequirePermission permission="tasks">
              <Navigate to="/tasks/daily" replace />
            </RequirePermission>
          }
        />
        <Route
          path="/tasks/daily"
          element={
            <RequirePermission permission="tasks">
              <TasksPage view="daily" />
            </RequirePermission>
          }
        />
        <Route
          path="/tasks/weekly"
          element={
            <RequirePermission permission="tasks">
              <TasksPage view="weekly" />
            </RequirePermission>
          }
        />
        <Route
          path="/tasks/monthly"
          element={
            <RequirePermission permission="tasks">
              <TasksPage view="monthly" />
            </RequirePermission>
          }
        />
        <Route
          path="/books"
          element={
            <RequirePermission permission="books">
              <BooksPage />
            </RequirePermission>
          }
        />
        <Route
          path="/zikao/courses"
          element={
            <RequirePermission permission="zikao">
              <CoursesPage />
            </RequirePermission>
          }
        />
        <Route
          path="/zikao/exercises"
          element={
            <RequirePermission permission="zikao">
              <ZikaoExercisesPage />
            </RequirePermission>
          }
        />
        <Route
          path="/zikao/schedule"
          element={
            <RequirePermission permission="zikao">
              <SchedulePage />
            </RequirePermission>
          }
        />
        <Route
          path="/zikao/exams"
          element={
            <RequirePermission permission="zikao">
              <Placeholder title="历年试卷" note="历年真题与答案解析，稍后补充。" />
            </RequirePermission>
          }
        />
        <Route
          path="/zikao/plan"
          element={
            <RequirePermission permission="zikao">
              <PlanPage />
            </RequirePermission>
          }
        />
        <Route
          path="/courses"
          element={
            <RequirePermission permission="zikao">
              <Navigate to="/zikao/courses" replace />
            </RequirePermission>
          }
        />
        <Route
          path="/kaoyan/subjects"
          element={
            <RequirePermission permission="kaoyan">
              <PostgradSubjectsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/kaoyan/exercises"
          element={
            <RequirePermission permission="kaoyan">
              <KaoyanExercisesPage />
            </RequirePermission>
          }
        />
        <Route
          path="/english/schedule"
          element={
            import.meta.env.MODE === 'apk' ? (
              <Navigate to="/recipes" replace />
            ) : (
              <RequirePermission permission="english">
                <EnglishSchedulePage />
              </RequirePermission>
            )
          }
        />
        <Route
          path="/recipes"
          element={
            <RequirePermission permission="recipes">
              <RecipesPage />
            </RequirePermission>
          }
        />
        <Route
          path="/code/roadmap"
          element={
            <RequirePermission permission="code">
              <RoadmapPage />
            </RequirePermission>
          }
        />
        <Route
          path="/code/frontend"
          element={
            <RequirePermission permission="code">
              <TrackPage
                title={CODE_TRACKS.frontend.title}
                note={CODE_TRACKS.frontend.note}
                topics={CODE_TRACKS.frontend.topics}
              />
            </RequirePermission>
          }
        />
        <Route
          path="/code/backend"
          element={
            <RequirePermission permission="code">
              <TrackPage
                title={CODE_TRACKS.backend.title}
                note={CODE_TRACKS.backend.note}
                topics={CODE_TRACKS.backend.topics}
              />
            </RequirePermission>
          }
        />
        <Route
          path="/code/ai"
          element={
            <RequirePermission permission="code">
              <TrackPage
                title={CODE_TRACKS.ai.title}
                note={CODE_TRACKS.ai.note}
                topics={CODE_TRACKS.ai.topics}
              />
            </RequirePermission>
          }
        />
        <Route
          path="/backend/java"
          element={
            <RequirePermission permission="code">
              <JavaTutorialPage />
            </RequirePermission>
          }
        />
        <Route
          path="/code/java"
          element={
            <RequirePermission permission="code">
              <Navigate to="/backend/java" replace />
            </RequirePermission>
          }
        />
        <Route
          path="/other/ai-trainer"
          element={
            <RequirePermission permission="other:ai-trainer">
              <AiTrainerPage />
            </RequirePermission>
          }
        />
        <Route
          path="/ai"
          element={
            <RequirePermission permission="ai">
              <AiRoute />
            </RequirePermission>
          }
        />
        <Route path="/me" element={<Navigate to="/me/profile" replace />} />
        <Route path="/me/profile" element={<MeProfilePage />} />
        <Route path="/me/server" element={<MeServerPage />} />
        <Route path="/me/users" element={<MeUsersPage />} />
        <Route path="/me/apk-rollout" element={<MeApkRolloutPage />} />
        <Route path="/me/tabs" element={<TabSettingsPage />} />
        <Route path="/tab-settings" element={<TabSettingsPage />} />
        <Route
          path="/pets3"
          element={
            <RequirePermission permission="english">
              <Navigate to="/pets3/overview" replace />
            </RequirePermission>
          }
        />
        <Route
          path="/pets3/overview"
          element={
            <RequirePermission permission="english">
              <Pets3OverviewPage />
            </RequirePermission>
          }
        />
        <Route
          path="/pets3/practice"
          element={
            <RequirePermission permission="english">
              <Pets3PlaceholderPage
                tab="practice"
                title="PETS-3 专项练习"
                note="PETS-3 专区占位页面 2，后续补充词汇、阅读与真题练习。"
              />
            </RequirePermission>
          }
        />
        <Route
          path="/zikao-zone"
          element={
            <RequirePermission permission="zikao">
              <ZikaoZonePage />
            </RequirePermission>
          }
        />
        <Route
          path="/exams"
          element={
            <RequirePermission permission="zikao">
              <Placeholder title="历年试卷" note="试卷列表、成绩与工作台。" />
            </RequirePermission>
          }
        />
        <Route
          path="/settings"
          element={
            <RequirePermission permission="me">
              <Placeholder title="设置" note="账号与偏好。" />
            </RequirePermission>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Route>
      {/* 全屏专注页面：有登录态但没有左侧主菜单栏 */}
      <Route element={<RequireAuthBare />}>
        <Route
          path="/backend"
          element={
            <RequirePermission permission="code">
              <Navigate to="/backend/python" replace />
            </RequirePermission>
          }
        />
        <Route
          path="/backend/python"
          element={
            <RequirePermission permission="code">
              <PythonFdeStudioPage />
            </RequirePermission>
          }
        />
      </Route>
      </Routes>
    </Suspense>
  );
}
