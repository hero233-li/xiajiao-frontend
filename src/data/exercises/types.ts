export type ExamTrack = 'zikao' | 'kaoyan';

export type QuestionType =
  | 'choice'
  | 'fill'
  | 'code-fill'
  | 'analysis'
  | 'coding'
  | 'calc'
  | 'proof'
  | 'solve';

export type AnswerSource = 'appendix' | 'reference';

export interface ExerciseOption {
  key: 'A' | 'B' | 'C' | 'D';
  text: string;
}

export interface ExerciseQuestion {
  /** 全局唯一且稳定，例：cpp04737-ch1-choice-1 */
  id: string;
  type: QuestionType;
  /** 教材内原始小节标题，如「一、单项选择题」 */
  sectionTitle: string;
  /** 节内题号 */
  no: number;
  /** 题干正文（可包含行内 `code` 或 ```cpp 代码块） */
  stem: string;
  /** 题干附带的独立 C++ 代码块 */
  code?: string;
  /** 选择题选项 */
  options?: ExerciseOption[];
  /** 参考答案（选择题为 A/B/C/D；其余为文本或简答） */
  answer: string;
  /** 可选参考代码（编程题或完整代码解答） */
  answerCode?: string;
  /** 简短解析或教材原题勘误说明 */
  explanation?: string;
  /** appendix = 教材附录 B 原答案；reference = 参考答案（教材附录未附） */
  answerSource: AnswerSource;
}

export interface ExerciseChapter {
  id: string;
  no: number;
  title: string;
  shortTitle: string;
  pdfPages: string;
  questions: ExerciseQuestion[];
}

export interface ExerciseCourseBank {
  courseId: string;
  examType: ExamTrack;
  code: string;
  name: string;
  textbook: string;
  chapters: ExerciseChapter[];
}

export interface ExerciseCourseMeta {
  courseId: string;
  examType: ExamTrack;
  code: string;
  name: string;
  subtitle: string;
  /** 教材 / 资料来源说明 */
  sourceNote: string;
  /** 未导入时的本地目录提示 */
  importHint?: string;
  /** 懒加载题库，缺省表示暂未导入 */
  loader?: () => Promise<ExerciseCourseBank>;
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  choice: '单选',
  fill: '填空',
  'code-fill': '程序填空',
  analysis: '程序分析',
  coding: '程序设计',
  calc: '计算题',
  proof: '证明题',
  solve: '解答题',
};
