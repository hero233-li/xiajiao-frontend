import type { TutorialChapter } from './types';
import { PYTHON_TUTORIAL_PART1 } from './part1';
import { CH06_PYDANTIC } from './ch06';
import { CH07_ASYNCIO } from './ch07';
import { CH08_FASTAPI } from './ch08';
import { CH09_RAG } from './ch09';
import { CH10_AGENT } from './ch10';

/** 全部章节：第 1~5 章在 part1，第 6~10 章各自一个文件。 */
export const PYTHON_TUTORIAL_CHAPTERS: TutorialChapter[] = [
  ...PYTHON_TUTORIAL_PART1,
  CH06_PYDANTIC,
  CH07_ASYNCIO,
  CH08_FASTAPI,
  CH09_RAG,
  CH10_AGENT,
];

export type {
  TutorialChapter,
  TutorialCodeExample,
  TutorialExercise,
  TutorialSection,
  TutorialStage,
} from './types';
