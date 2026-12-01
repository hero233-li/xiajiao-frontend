import { ExerciseWorkspace } from '../../components/ExerciseWorkspace';
import { KAOYAN_EXERCISE_COURSES } from '../../data/exercises/registry';

export function KaoyanExercisesPage() {
  return (
    <ExerciseWorkspace
      title="考研习题"
      subtitle="302 数学二 · 408 专业基础 · 204 英语二 · 刷题、错题本与笔记云端同步"
      courses={KAOYAN_EXERCISE_COURSES}
    />
  );
}
