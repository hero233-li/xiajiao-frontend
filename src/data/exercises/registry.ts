import type { ExerciseCourseBank, ExerciseCourseMeta } from './types';

/**
 * 自考教材习题注册表：后续新增 02331 数据结构 / 02333 软件工程 / 04747 Java 等，
 * 只需补充对应 JSON 与一项注册即可自动接入课程切换与云端错题本。
 */
export const ZIKAO_EXERCISE_COURSES: ExerciseCourseMeta[] = [
  {
    courseId: 'cpp04737',
    examType: 'zikao',
    code: '04737',
    name: 'C++程序设计',
    subtitle: '2019年版 · 辛运帏 陈朔鹰（全 9 章课后习题）',
    sourceNote: '教材全部课后习题；单选/填空匹配附录 B 原答案，程序题附验证参考答案',
    loader: async () => {
      const mod = await import('./cpp04737.json');
      return mod.default as ExerciseCourseBank;
    },
  },
];

/**
 * 考研习题注册表：先打通三科结构与同一套刷题/错题闭环，
 * 待教材或习题资料放入 `/Users/huagu/IDEA/复旦大学考研` 后按同样 JSON 结构接入。
 */
export const KAOYAN_EXERCISE_COURSES: ExerciseCourseMeta[] = [
  {
    courseId: 'ky-math302',
    examType: 'kaoyan',
    code: '302',
    name: '数学二',
    subtitle: '高等数学（约 80%）+ 线性代数（约 20%）',
    sourceNote: '暂未导入教材习题',
    importHint: '将资料放入 /Users/huagu/IDEA/复旦大学考研 后即可按同样结构导入',
  },
  {
    courseId: 'ky-cs408',
    examType: 'kaoyan',
    code: '408',
    name: '专业基础',
    subtitle: '数据结构 · 计算机组成原理 · 操作系统 · 计算机网络',
    sourceNote: '暂未导入教材习题',
    importHint: '将资料放入 /Users/huagu/IDEA/复旦大学考研 后即可按同样结构导入',
  },
  {
    courseId: 'ky-eng204',
    examType: 'kaoyan',
    code: '204',
    name: '英语二',
    subtitle: '阅读 · 完型 · 新题型 · 翻译 · 写作',
    sourceNote: '暂未导入教材习题',
    importHint: '将资料放入 /Users/huagu/IDEA/复旦大学考研 后即可按同样结构导入',
  },
];
