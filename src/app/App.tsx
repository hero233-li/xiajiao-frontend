import type { ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from './AppShell';
import { useSession } from '../lib/useSession';
import { useAccess } from '../lib/permissions';
import { CODE_TRACKS } from '../data/codeTracks';
import { HomePage } from '../pages/HomePage';
import { TasksPage } from '../pages/TasksPage';
import { BooksPage } from '../pages/BooksPage';
import { LoginPage } from '../pages/LoginPage';
import { Placeholder } from '../pages/Placeholder';
import { CoursesPage } from '../pages/zikao/CoursesPage';
import { ZikaoExercisesPage } from '../pages/zikao/ExercisesPage';
import { PlanPage } from '../pages/zikao/PlanPage';
import { SchedulePage } from '../pages/zikao/SchedulePage';
import { PostgradSubjectsPage } from '../pages/kaoyan/SubjectsPage';
import { KaoyanExercisesPage } from '../pages/kaoyan/ExercisesPage';
import { EnglishSchedulePage } from '../pages/english/EnglishSchedulePage';
import { RecipesPage } from '../pages/RecipesPage';
import { RoadmapPage } from '../pages/code/RoadmapPage';
import { TrackPage } from '../pages/code/TrackPage';
import { AiTrainerPage } from '../pages/other/AiTrainerPage';
import { MyPage } from '../pages/MyPage';

function RequireAuth() {
  const session = useSession();
  const location = useLocation();
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <AppShell />;
}

function ForbiddenView({ title = '无访问权限', note = '当前账号未开通该页面或考试模块的权限。' }: { title?: string; note?: string }) {
  const access = useAccess();
  const home = access.summary?.defaultRoute;
  return (
    <div className="glass mx-auto mt-6 flex max-w-[460px] flex-col items-center gap-3 p-6 text-center">
      <span className="bg-danger-soft text-danger-ink grid size-11 place-items-center rounded-full">
        <ShieldAlert size={20} strokeWidth={1.8} />
      </span>
      <h1 className="page-title">{title}</h1>
      <p className="text-secondary text-[13px]">{note}</p>
      {home ? (
        <Link to={home} replace className="pill pill--solid mt-1 min-h-11 px-5 text-[13px]">
          返回已授权入口
        </Link>
      ) : null}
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
        {import.meta.env.MODE === 'apk' ? (
          <Route
            path="/recipes"
            element={
              <RequirePermission permission="recipes">
                <RecipesPage />
              </RequirePermission>
            }
          />
        ) : null}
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
        <Route path="/me" element={<MyPage />} />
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
    </Routes>
  );
}
