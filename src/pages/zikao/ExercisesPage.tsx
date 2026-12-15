import { ExerciseWorkspace } from '../../components/ExerciseWorkspace';
import { ZIKAO_EXERCISE_COURSES } from '../../data/exercises/registry';

export function ZikaoExercisesPage() {
  return (
    <ExerciseWorkspace
      title="教材习题"
      subtitle="看教材 → 做习题 → 按错题整理笔记 · 进度与错题自动云端同步"
      courses={ZIKAO_EXERCISE_COURSES}
    />
  );
}
