import { WORK_READINESS_PART1 } from './workReadinessPart1';
import { WORK_READINESS_PART2 } from './workReadinessPart2';
import type { DayWorkReadiness } from './workReadinessTypes';

export const WORK_READINESS_LIST: DayWorkReadiness[] = [
  ...WORK_READINESS_PART1,
  ...WORK_READINESS_PART2,
];

export const WORK_READINESS_MAP: Record<string, DayWorkReadiness> = Object.fromEntries(
  WORK_READINESS_LIST.map((item) => [item.chapterId, item]),
);

export type {
  DayWorkReadiness,
  InterviewQA,
  RealWorldLab,
  ScratchChallenge,
} from './workReadinessTypes';
