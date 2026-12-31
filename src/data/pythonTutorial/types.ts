/** Python 从零到 Agent 工程教程的数据结构。
 *  页面只负责渲染，文案与代码全部来自 src/data/pythonTutorial/ 下的章节文件。
 */

/** 学习阶段，用于章节分组与进度展示。 */
export type TutorialStage = '零基础入门' | '工程化底座' | '后端与并发' | 'AI 与 Agent 实战';

/** 一段可直接复制运行的示例代码。 */
export interface TutorialCodeExample {
  title: string;
  description?: string;
  /** 完整可运行的代码，复制保存为 .py 就能跑。 */
  code: string;
  /** 上述代码的真实运行输出。 */
  expectedOutput: string;
  /** 运行命令，不写时页面默认按 python3 脚本名运行。 */
  runCmd?: string;
}

/** 章末小练习。 */
export interface TutorialExercise {
  id: string;
  title: string;
  /** 具体任务要求。 */
  prompt: string;
  /** 一句话提示。 */
  hint: string;
  /** 完整可运行的参考代码。 */
  solution: string;
  /** 1 到 2 句关键点解析。 */
  explanation: string;
}

/** 知识点小节。 */
export interface TutorialSection {
  heading: string;
  bullets: string[];
}

/** 一章教程。 */
export interface TutorialChapter {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  stage: TutorialStage;
  /** 学完这一章能做到什么。 */
  goal: string;
  estimatedMinutes: number;
  sections: TutorialSection[];
  examples: TutorialCodeExample[];
  pitfalls: string[];
  exercises: [TutorialExercise, TutorialExercise];
}
