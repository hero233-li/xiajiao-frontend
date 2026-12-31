/** 教程交互层的数据结构：悬念 Hook + 一格一格步进图解 + 在线判题。
 *  与 types.ts 里的章节正文分离，页面按 chapterId 关联。
 */

/** 开篇悬念：先抛问题让人猜，选错也有反馈，最后给答案。 */
export interface ChapterHook {
  question: string;
  /** 可选的一小段代码，勾出问题所在的那几行。 */
  codeSnippet?: string;
  /** 2~4 个选项，短句。 */
  options: string[];
  /** 正确选项的下标，从 0 开始。 */
  correctIndex: number;
  /** 揭晓文案：解释为什么，以及本章要讲的知识点。 */
  reveal: string;
}

/** 步进图解里的一格：高亮几行代码 + 展示这一刻的内存/状态。 */
export interface StepFrame {
  /** 这一格的小标题，比如「第 1 次循环：i = 1」。 */
  title: string;
  /** 这一格发生了什么，一到两句话。 */
  caption: string;
  /** 高亮的代码行号，从 1 开始（对应 ChapterStepper.code）。 */
  activeLines: number[];
  /** 这一刻的可视化状态：变量名 → 当前值。 */
  state: Array<{
    label: string;
    value: string;
    /** 颜色语义：品牌色 / 正常 / 警告 / 报错。 */
    accent?: 'brand' | 'ok' | 'warn' | 'err';
  }>;
}

/** 一段代码的逐帧执行过程。 */
export interface ChapterStepper {
  title: string;
  subtitle: string;
  /** 完整代码，frames 里的 activeLines 按行号引用它。 */
  code: string;
  frames: StepFrame[];
}

/** 在线判题：把 starterCode 发给浏览器里的 Pyodide，再跑 testCode 断言。 */
export interface ExerciseChallenge {
  /** 对应 TutorialExercise.id。 */
  exerciseId: string;
  /** 打开判题区时预填的骨架代码。 */
  starterCode: string;
  /** 判题脚本：能用 assert 和 print，跑在同一命名空间里。 */
  testCode: string;
  /** 是否能在浏览器内直接跑通（纯标准库）。 */
  runnableInBrowser: boolean;
}

/** 一章的全部交互数据。 */
export interface ChapterInteractive {
  /** 对应 TutorialChapter.id。 */
  chapterId: string;
  hook: ChapterHook;
  stepper: ChapterStepper;
  /** 每章两道练习，与 TutorialChapter.exercises 一一对应。 */
  challenges: [ExerciseChallenge, ExerciseChallenge];
}
