/** 交互数据汇总出口：按 chapterId 建索引，页面直接按章节取用。 */
import type { ChapterInteractive } from './interactiveTypes';
import { INTERACTIVE_PART1 } from './interactivePart1';
import { INTERACTIVE_PART2 } from './interactivePart2';

/** 全部章节的交互数据（第 1~5 章在 part1，第 6~10 章在 part2）。 */
export const CHAPTER_INTERACTIVE_MAP: Record<string, ChapterInteractive> = Object.fromEntries(
  [...INTERACTIVE_PART1, ...INTERACTIVE_PART2].map((item) => [item.chapterId, item]),
);

export type {
  ChapterHook,
  StepFrame,
  ChapterStepper,
  ExerciseChallenge,
  ChapterInteractive,
} from './interactiveTypes';
