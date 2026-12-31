/** 工作级验收数据结构：每一关（一天）三道关卡。
 *  1) scratch：从空白写完整函数/类，纯标准库，浏览器 Pyodide 直接判题；
 *  2) interviews：恰好 2 道面试高频拷打追问，带得分点与踩雷答案；
 *  3) realWorldLab：本机终端真实工具链（uv / git / pytest / docker / curl）的实操交付卡。
 *  与 types.ts 的章节正文分离，页面按 chapterId 关联。
 */

/** 一道面试追问。 */
export interface InterviewQA {
  /** 面试官的原话式提问。 */
  question: string;
  /** 答到这几条才算过关的得分点。 */
  keyPoints: string[];
  /** 大多数人会脱口而出的错误回答，以及为什么错。 */
  badAnswerTrap: string;
}

/** 空白从 0 写的编程挑战：只给规格和边界条件，不给骨架逻辑。 */
export interface ScratchChallenge {
  /** 挑战标题。 */
  title: string;
  /** 真实业务规格：要解决什么问题、输入输出是什么。 */
  spec: string;
  /** 必须满足的边界条件与异常行为，判题脚本逐条断言。 */
  requirements: string[];
  /** 只给签名与参数说明（不给实现），便于从空白起步。 */
  signatureHint: string;
  /** 判题脚本：纯标准库 Python，和用户代码同一命名空间执行，断言失败即判错。 */
  testCode: string;
  /** 参考实现：完整可运行，能通过上面的判题脚本。 */
  referenceSolution: string;
}

/** 本机终端真实工具链的实操交付卡。 */
export interface RealWorldLab {
  /** 交付卡标题。 */
  title: string;
  /** 一次性环境准备命令（复制到终端就能跑）。 */
  setupCmd: string;
  /** 按顺序要做的操作步骤。 */
  taskSteps: string[];
  /** 3 条可验收的交付清单，每条都要能明确判定对错。 */
  checklist: string[];
  /** 验收命令：跑完自己就能判断是否达标。 */
  verifyCmd: string;
}

/** 一天（一章）的工作级验收包。 */
export interface DayWorkReadiness {
  /** 对应 TutorialChapter.id。 */
  chapterId: string;
  scratch: ScratchChallenge;
  /** 恰好 2 道追问。 */
  interviews: [InterviewQA, InterviewQA];
  realWorldLab: RealWorldLab;
}
