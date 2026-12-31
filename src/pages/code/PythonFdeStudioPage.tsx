/**
 * Python 编程学习模式（正式版，路由 /backend/python）。
 *
 * 设计要点：
 * - 数据零拷贝：工单 / 监控 / 加餐来自 STORY_DAYS，报错日志 / 案发代码 / 线索 / 复盘
 *   来自 BUG_CASES（统一放在 data/pythonTutorial/fdeCases），章节知识点来自 data/pythonTutorial，
 *   引擎复用 lib/pyodideRunner。
 * - 左栏 = D 的工单监控 + F 的导师结对对话；右栏 = E 的案发现场指认 + 常驻 IDE 实验室。
 * - 两边实时联动：右侧指认 / 运行 / 判题的真实结果，会立刻变成导师的一句点评。
 * - 判题通过 → 当天工单上线，监控面板从告警红翻成上线绿；已上线天数存 localStorage，职级随之晋升。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Laptop,
  Lightbulb,
  Play,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { PYTHON_TUTORIAL_CHAPTERS } from '../../data/pythonTutorial';
import type { TutorialChapter } from '../../data/pythonTutorial';
import { CHAPTER_INTERACTIVE_MAP } from '../../data/pythonTutorial/interactive';
import type { ChapterStepper } from '../../data/pythonTutorial/interactive';
import { StepVisualizer } from '../../components/python/StepVisualizer';
import { getPyodideStatus, runPythonCode, subscribePyodideStatus } from '../../lib/pyodideRunner';
import type { PyRunResult, PyodideStatus } from '../../lib/pyodideRunner';
import { STORY_DAYS, BUG_CASES } from '../../data/pythonTutorial/fdeCases';
import type { StoryDay, BugCase } from '../../data/pythonTutorial/fdeCases';
import { WORK_READINESS_MAP } from '../../data/pythonTutorial/workReadiness';
import { getDesktopBridge } from '../../lib/desktopBridge';
import type {
  ExternalReviewPayload,
  FileChangedPayload,
  RunLocalResult,
} from '../../lib/desktopBridge';

/* ------------------------------ 数据装配 ------------------------------ */

interface DayPair {
  day: StoryDay;
  bugCase: BugCase;
}

/** 工单与事故案件按章节一一配对（同一 chapterId 就是同一天）。 */
const DAY_PAIRS: DayPair[] = STORY_DAYS.map((day) => ({
  day,
  bugCase: BUG_CASES.find((item) => item.chapterId === day.chapterId) ?? BUG_CASES[0],
}));

const CHAPTER_BY_ID = new Map(PYTHON_TUTORIAL_CHAPTERS.map((chapter) => [chapter.id, chapter]));

function chapterOf(chapterId: string): TutorialChapter | undefined {
  return CHAPTER_BY_ID.get(chapterId);
}

const PRIORITY_TONE: Record<StoryDay['priority'], string> = {
  P0: 'bg-danger-soft text-danger-ink',
  P1: 'bg-warn-soft text-warn',
  P2: 'bg-surface-2 text-secondary',
};

/* ------------------------------ 职级体系 ------------------------------ */

const RANKS: Array<{ min: number; label: string }> = [
  { min: 0, label: '试用期实习生' },
  { min: 1, label: '初级后端' },
  { min: 3, label: '中级后端' },
  { min: 6, label: 'AI 工程主力' },
  { min: 9, label: 'Agent 架构师' },
];

function rankOf(shipped: number): string {
  let label = RANKS[0].label;
  for (const item of RANKS) {
    if (shipped >= item.min) label = item.label;
  }
  return label;
}

/* ------------------------------ 本地存储 ------------------------------ */

const SHIPPED_KEY = 'xiajiao:py-fde-shipped';
const SCRATCH_KEY = 'xiajiao:py-fde-scratch-passed';
const LAB_CHECKS_KEY = 'xiajiao:py-fde-lab-checks';

function loadNumberList(key: string): number[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is number => typeof value === 'number');
  } catch {
    return [];
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 隐私模式下写不进去也不影响当前会话
  }
}

function loadLabChecks(): Record<string, boolean[]> {
  try {
    const raw = window.localStorage.getItem(LAB_CHECKS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, boolean[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(v)) out[k] = v.map(Boolean);
    }
    return out;
  } catch {
    return {};
  }
}

/* ------------------------------ 引擎与报错解释 ------------------------------ */

const ENGINE_LABEL: Record<PyodideStatus, string> = {
  idle: '引擎待命',
  loading: '引擎加载中…',
  ready: '引擎就绪',
  error: '引擎加载失败，点运行重试',
};

const ENGINE_TONE: Record<PyodideStatus, string> = {
  idle: 'bg-surface-2 text-secondary',
  loading: 'bg-warn-soft text-warn',
  ready: 'bg-success-soft text-success-ink',
  error: 'bg-danger-soft text-danger-ink',
};

/** 报错名 → 一句能直接动手改的建议。 */
const ERROR_HINTS: Array<[string, string]> = [
  ['IndentationError', '缩进对不齐：同一层的语句左边缘要对齐，冒号那一行下面才缩进。'],
  ['SyntaxError', '语法写错了：看报错指的那一行，是不是少了冒号、括号或引号。'],
  ['NameError', '这个名字还没被赋值：拼写对不对？变量是不是定义在别的分支里没走到。'],
  ['KeyError', '字典里没有这个键：先用 in 判断，或者改用 .get(键, 默认值)。'],
  ['IndexError', '下标越界了：下标从 0 开始，最大只能到长度减 1。'],
  ['TypeError', '类型对不上：字符串和数字不能直接相加，先 int() / str() 转一下。'],
  ['ValueError', '值不合法：int() 只能转纯数字字符串，检查输入里有没有空格或字母。'],
  ['AttributeError', '对象没有这个属性或方法：确认手里到底是什么类型，注意 None 上取属性会炸。'],
  ['ZeroDivisionError', '除以零了：算之前先判断分母是不是 0。'],
  ['ModuleNotFoundError', '浏览器里只装了标准库，第三方库需要在本机环境装好再跑。'],
  ['AssertionError', '断言没过：结果和需求不一致，对着题目一行行核对。'],
];

function friendlyHint(error: string): string {
  for (const [name, hint] of ERROR_HINTS) {
    if (error.includes(name)) return hint;
  }
  return '看报错的最后一行：它写明了出错类型；再顺着 Traceback 找到你自己的代码行号，先盯那一行。';
}

/** 报错最后一行（异常类型 + 消息），用来给导师一句话引用。 */
function errorSummary(error: string): string {
  const lines = error.trim().split('\n').filter((line) => line.trim().length > 0);
  return lines.length > 0 ? lines[lines.length - 1].trim() : '未知错误';
}

/* ------------------------------ 桌面端：PyCharm 联动 ------------------------------ */

/** 扫出匹配某个特征的行号（1 起，注释行不算）。 */
function matchLines(source: string, pattern: RegExp): number[] {
  const hits: number[] = [];
  source.split('\n').forEach((line, index) => {
    if (line.trim().startsWith('#')) return;
    if (pattern.test(line)) hits.push(index + 1);
  });
  return hits;
}

/**
 * 给 PyCharm / IDEA 推过来的代码做一次「资深同事式」的自动 Code Review。
 * 纯函数：只吃 payload，吐一段能直接贴进导师对话、带行号的点评。
 */
function reviewExternalCode(payload: ExternalReviewPayload): string {
  const code = (payload.code ?? '').replace(/\r\n/g, '\n');
  const allLines = code.split('\n');
  const effective = allLines.filter((line) => {
    const text = line.trim();
    return text.length > 0 && !text.startsWith('#');
  });
  const fileName = payload.fileName || '未命名文件';
  const bytes = payload.bytes > 0 ? payload.bytes : code.length;
  const note = payload.note ? `，你留的备注是「${payload.note}」` : '';
  const head = `收到你从 ${fileName} 推过来的代码${note}（有效代码 ${effective.length} 行 / ${bytes} 字节）。我按我们组 Review 的老规矩过了一遍：`;

  if (effective.length === 0) {
    return `${head}\n\n里面全是空行和注释，没东西可评。先把实现写出来，再在 PyCharm 里推一次给我。`;
  }

  const findings: string[] = [];

  // 1) 裸 except：吞掉异常，线上就变成「查不到原因的黑洞」
  const bareExcept = matchLines(code, /^\s*except\s*:/);
  if (bareExcept.length > 0) {
    findings.push(
      `第 ${bareExcept.join('、')} 行是裸 \`except:\` —— 它会连 Ctrl+C 和真正的 Bug 一起吞掉，出事了没人知道。改成 \`except Exception as exc:\` 并把 exc 记进日志，能不捕获就别捕获。`,
    );
  }

  // 2) 拿 print 当日志用
  const printLines = matchLines(code, /(^|[^\w.])print\s*\(/);
  const usesLogging = /\b(?:import|from)\s+logging\b|logging\.getLogger|logger\.(?:debug|info|warning|error)/.test(
    code,
  );
  if (printLines.length > 0 && !usesLogging) {
    findings.push(
      `第 ${printLines.join('、')} 行用 print 在打日志（一共 ${printLines.length} 处），而且整个文件没 import logging。线上要的是 \`logging.basicConfig(level=logging.INFO)\` + \`logger.info(...)\`，带时间戳、级别和模块名，排查才有的查。`,
    );
  }

  // 3) 函数缺返回值类型注解
  const untypedDefs: number[] = [];
  allLines.forEach((line, index) => {
    const text = line.trim();
    if (text.startsWith('#')) return;
    if (!/^(?:async\s+)?def\s+[A-Za-z_]\w*\s*\(/.test(text)) return;
    if (text.includes('->') || !/:\s*$/.test(text)) return; // 已注解，或多行签名先放过
    untypedDefs.push(index + 1);
  });
  if (untypedDefs.length > 0) {
    findings.push(
      `第 ${untypedDefs.join('、')} 行的函数只写了参数、没写返回值注解。加上 \`-> dict[str, int]\` 这类注解，IDE 和 mypy 才能真帮你抓类型错。`,
    );
  }

  // 4) 疑似硬编码密钥
  const secretLines = matchLines(
    code,
    /sk-[A-Za-z0-9_-]{12,}|(api[_-]?key|secret|token|password)\s*[:=]\s*['"][^'"]{6,}['"]/i,
  );
  if (secretLines.length > 0) {
    findings.push(
      `🚨 第 ${secretLines.join('、')} 行疑似把密钥写死在代码里。立刻删掉，改成 \`os.environ["OPENAI_API_KEY"]\` 或读 .env；这种密钥一旦提交过就视为已泄漏，要去后台吊销重建。`,
    );
  }

  // 5) 遗留 TODO
  const todoLines = matchLines(code, /(#|\/\/)\s*(TODO|FIXME|XXX)/);
  if (todoLines.length > 0) {
    findings.push(
      `第 ${todoLines.join('、')} 行留着 TODO/FIXME。合进主线前要么补掉，要么转成工单并写上编号，别把待办埋在代码里。`,
    );
  }

  const parts: string[] = [head];

  if (findings.length === 0) {
    parts.push(
      '整体干净：没有裸 except、没有拿 print 当日志、函数都带返回注解、也没留 TODO 和明文密钥。这份我愿意给你 approve 👍',
    );
  } else {
    parts.push(`拎出 ${findings.length} 处值得改的地方，按优先级排：\n${findings.map((item, i) => `${i + 1}. ${item}`).join('\n')}`);
  }

  if (effective.length > 120) {
    parts.push(
      `另外这个文件 ${effective.length} 行非空代码，一屏半都放不下了：把「准备数据 / 校验 / 主流程」拆成三个小函数，Review 的人才看得动。`,
    );
  } else if (effective.length < 8) {
    parts.push(`只有 ${effective.length} 行非空代码，是不是还没写完就推过来了？`);
  }

  parts.push('改完在 PyCharm 里 Cmd+S 保存，我这边监听会立刻拿到新版本，顺手跑一遍本机真机判题。');

  return parts.join('\n\n');
}

/** 把判题脚本包成一个 `python3 test_solution.py` 就能直接跑的本机脚本。 */
function buildTestSolutionSource(testCode: string): string {
  const body = testCode.trim().length > 0 ? testCode.trim() : 'assert True  # 这一关暂时没有判题脚本';
  return [
    '# 由「小焦 · Python 学习模式」自动生成的本机判题脚本，别手改（下次打开会覆盖）。',
    '# 用法：在本目录执行  python3 test_solution.py',
    'import solution  # noqa: F401  —— 被评测的实现写在 solution.py',
    '',
    '# 把 solution.py 里的函数 / 常量注入本脚本命名空间，判题断言就能直接调它们。',
    'for _name, _value in list(vars(solution).items()):',
    '    if not _name.startswith("__"):',
    '        globals()[_name] = _value',
    '',
    '# ------------------------------ 判题脚本 ------------------------------',
    body,
    '',
  ].join('\n');
}

/** 本机 RunLocalResult → 页面统一的 PyRunResult（终端渲染 / 判题结论都用它）。 */
function toPyRunResult(local: RunLocalResult): PyRunResult {
  const stdout = local.stdout ?? '';
  const stderr = local.stderr ?? '';
  const ok = Boolean(local.ok) && local.exitCode === 0 && !local.timedOut;
  const error = ok
    ? ''
    : local.error ||
      (local.timedOut
        ? `本机执行超时被强杀${local.signal ? `（signal=${local.signal}）` : ''}：八成是死循环或卡在 input() 上。`
        : stderr.trim() || `本机 python 进程退出码 ${local.exitCode ?? 'null'}`);
  return {
    ok,
    stdout,
    stderr,
    error: error || undefined,
    durationMs: local.durationMs ?? 0,
  };
}

/* ------------------------------ 对话模型 ------------------------------ */

type WorkMode = 'accuse' | 'fix' | 'scratch' | 'readiness' | 'bonus';

const WORK_MODES: Array<{ key: WorkMode; label: string }> = [
  { key: 'accuse', label: '① 锁定嫌疑行' },
  { key: 'fix', label: '② 修复上线' },
  { key: 'scratch', label: '③ 从 0 手写' },
  { key: 'readiness', label: '④ 面试 & 真机' },
  { key: 'bonus', label: '⑤ 加餐' },
];

type ActionKind = 'hint' | 'stepper' | 'pitfalls' | 'keypoints' | 'solution' | 'nextDay' | 'toFix';

interface ChatAction {
  label: string;
  kind: ActionKind;
}

type ChatAttachment =
  | { kind: 'stepper'; stepper: ChapterStepper }
  | { kind: 'snippet'; code: string; caption?: string };

interface ChatMessage {
  id: string;
  role: 'mentor' | 'user';
  text: string;
  attachments?: ChatAttachment[];
  actions?: ChatAction[];
}

const QUICK_ASKS: ChatAction[] = [
  { label: '给我提示', kind: 'hint' },
  { label: '看步进图解', kind: 'stepper' },
  { label: '这关避坑', kind: 'pitfalls' },
  { label: '核心要点', kind: 'keypoints' },
  { label: '参考答案', kind: 'solution' },
];

let messageSeq = 0;
function nextId(): string {
  messageSeq += 1;
  return `fde-msg-${messageSeq}`;
}

/** 切换 Day 时的导师开场白：同事口吻交代工单背景 + 红色事故现象。 */
function openingMessage(pair: DayPair): ChatMessage {
  const { day, bugCase } = pair;
  return {
    id: nextId(),
    role: 'mentor',
    text: `${day.from} 刚把 ${day.taskNo}（${day.priority}）甩过来了，标题是「${day.subject}」。\n${day.brief}\n\n线上现在是红的，事故日志长这样：\n${bugCase.symptom.join(
      '\n',
    )}\n\n先别急着改代码。切到右边「① 锁定嫌疑行」，把日志里真正炸掉的那一行点出来，我陪你一起盯。`,
    actions: [
      { label: '给我提示', kind: 'hint' },
      { label: '看步进图解', kind: 'stepper' },
    ],
  };
}

/* ------------------------------ 页面组件 ------------------------------ */

type AccuseState = 'idle' | 'wrong' | 'hit' | 'skipped';

export function PythonFdeStudioPage() {
  const navigate = useNavigate();
  const [shipped, setShipped] = useState<number[]>(() => loadNumberList(SHIPPED_KEY));
  const [scratchPassed, setScratchPassed] = useState<number[]>(() => loadNumberList(SCRATCH_KEY));
  const [labChecks, setLabChecks] = useState<Record<string, boolean[]>>(() => loadLabChecks());
  const [openInterviews, setOpenInterviews] = useState<Record<string, boolean>>({});
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [dayNumber, setDayNumber] = useState<number>(() => DAY_PAIRS[0].day.day);
  const [mode, setMode] = useState<WorkMode>('accuse');
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const [accuse, setAccuse] = useState<AccuseState>('idle');
  const [wrongTries, setWrongTries] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [openingMessage(DAY_PAIRS[0])]);
  const [draft, setDraft] = useState('');
  const [code, setCode] = useState<string>(() => DAY_PAIRS[0].bugCase.buggyCode);
  const [result, setResult] = useState<PyRunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [judging, setJudging] = useState(false);
  const [status, setStatus] = useState<PyodideStatus>(() => getPyodideStatus());
  const [copied, setCopied] = useState(false);
  // 桌面端（Electron）专属状态：普通浏览器里 desktop 恒为 null，这些状态永远不参与渲染。
  const [ideWatching, setIdeWatching] = useState(false);
  const [ideDir, setIdeDir] = useState<string | null>(null);
  const [ideBusy, setIdeBusy] = useState(false);
  const desktop = useMemo(() => getDesktopBridge(), []);
  const runLocalRef = useRef<(codeOverride?: string) => Promise<void>>(async () => {});

  const chatRef = useRef<HTMLDivElement | null>(null);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => subscribePyodideStatus(setStatus), []);

  useEffect(() => {
    saveJson(SHIPPED_KEY, shipped);
  }, [shipped]);

  useEffect(() => {
    saveJson(SCRATCH_KEY, scratchPassed);
  }, [scratchPassed]);

  useEffect(() => {
    saveJson(LAB_CHECKS_KEY, labChecks);
  }, [labChecks]);

  const pair = DAY_PAIRS.find((item) => item.day.day === dayNumber) ?? DAY_PAIRS[0];
  const { day, bugCase } = pair;
  const chapter = chapterOf(day.chapterId);
  const stepper = CHAPTER_INTERACTIVE_MAP[day.chapterId]?.stepper;
  const readiness = WORK_READINESS_MAP[day.chapterId];
  const isShipped = shipped.includes(day.day);
  const isScratchPassed = scratchPassed.includes(day.day);
  const currentLabChecks = useMemo(() => {
    const len = readiness?.realWorldLab.checklist.length ?? 0;
    const saved = labChecks[day.chapterId] ?? [];
    return Array.from({ length: len }, (_, idx) => Boolean(saved[idx]));
  }, [day.chapterId, labChecks, readiness]);
  const isLabDone = currentLabChecks.length > 0 && currentLabChecks.every(Boolean);
  const totalLabsDone = useMemo(
    () =>
      DAY_PAIRS.filter((item) => {
        const len = WORK_READINESS_MAP[item.day.chapterId]?.realWorldLab.checklist.length ?? 0;
        const saved = labChecks[item.day.chapterId] ?? [];
        return len > 0 && Array.from({ length: len }, (_, idx) => Boolean(saved[idx])).every(Boolean);
      }).length,
    [labChecks],
  );
  const lines = useMemo(() => bugCase.buggyCode.split('\n'), [bugCase]);
  const clueVisible = accuse === 'hit' || isShipped;
  const rank = rankOf(shipped.length);

  /* ---------------- 对话小工具 ---------------- */

  const push = useCallback((message: Omit<ChatMessage, 'id'>): void => {
    setMessages((prev) => [...prev, { ...message, id: nextId() }]);
  }, []);

  const pushMentor = useCallback(
    (text: string, attachments?: ChatAttachment[], actions?: ChatAction[]): void => {
      push({ role: 'mentor', text, attachments, actions });
    },
    [push],
  );

  // 新消息自动滚到底
  useEffect(() => {
    const el = chatRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  /* ---------------- Day / 模式切换 ---------------- */

  const markShipped = useCallback((target: number): void => {
    setShipped((prev) => (prev.includes(target) ? prev : [...prev, target].sort((a, b) => a - b)));
  }, []);

  const markScratchPassed = useCallback((target: number): void => {
    setScratchPassed((prev) => (prev.includes(target) ? prev : [...prev, target].sort((a, b) => a - b)));
  }, []);

  const toggleLabCheck = useCallback(
    (index: number): void => {
      const len = readiness?.realWorldLab.checklist.length ?? 0;
      if (len === 0) return;
      setLabChecks((prev) => {
        const current = Array.from({ length: len }, (_, i) => Boolean(prev[day.chapterId]?.[i]));
        current[index] = !current[index];
        return { ...prev, [day.chapterId]: current };
      });
    },
    [day.chapterId, readiness],
  );

  const scratchStarter = useCallback((chapterId: string): string => {
    const item = WORK_READINESS_MAP[chapterId]?.scratch;
    if (!item) return '# 从空白开始实现需求\n';
    return `# 从 0 手写：${item.title}\n# 建议签名：\n# ${item.signatureHint.split('\n').join('\n# ')}\n\n`;
  }, []);

  const selectDay = useCallback((next: number): void => {
    const target = DAY_PAIRS.find((item) => item.day.day === next) ?? DAY_PAIRS[0];
    setDayNumber(target.day.day);
    setMode('accuse');
    setSelectedLine(null);
    setAccuse('idle');
    setWrongTries(0);
    setResult(null);
    setOpenInterviews({});
    setCode(target.bugCase.buggyCode);
    setMessages([openingMessage(target)]);
  }, []);

  const switchMode = useCallback(
    (next: WorkMode): void => {
      if (next === mode) return;
      setMode(next);
      setResult(null);
      if (next === 'bonus') {
        setCode(day.bonus.starterCode);
      } else if (next === 'scratch') {
        setCode(scratchStarter(day.chapterId));
      } else {
        setCode(bugCase.buggyCode);
      }
      if (next === 'accuse') {
        pushMentor(
          `案发现场回到右边了：红色日志 + ${lines.length} 行案发代码。点一行，再点「🔍 指认嫌疑行」，我听听你的判断。`,
        );
        return;
      }
      if (next === 'fix') {
        pushMentor(
          `右边切到「② 修复上线」，${day.taskNo} 的判题脚本我已经挂好了。把第 ${bugCase.suspectLines.join(
            '、',
          )} 行改对，点「✓ 提交上线（判题）」，过了我就让监控变绿。`,
        );
        return;
      }
      if (next === 'scratch') {
        const sc = readiness?.scratch;
        pushMentor(
          sc
            ? `进入硬核检验「③ 从 0 手写」：${sc.title}\n这次不给现成模板，完全从空白写起，判题脚本会测全套边界条件。卡住了随时点「参考答案」。`
            : '切到「③ 从 0 手写」，试着不看模板独立写出来。',
        );
        return;
      }
      if (next === 'readiness') {
        pushMentor(
          `切到「④ 面试 & 真机」：先口头答一遍那 2 道面试官高频追问，再切回你本机终端按真机交付卡跑一遍，跑完逐条打勾才算真正达到工作标准。`,
        );
        return;
      }
      pushMentor(
        `「⑤ 加餐」：${day.bonus.title}\n${day.bonus.prompt}\n写完照样能提交判题，我照常点评。`,
      );
    },
    [bugCase, day, lines.length, mode, pushMentor, readiness, scratchStarter],
  );

  /* ---------------- 右侧：指认嫌疑行 ---------------- */

  const handleAccuse = useCallback((): void => {
    if (selectedLine === null) {
      pushMentor('先在右边的案发代码里点一行，再来点「🔍 指认嫌疑行」—— 我得知道你说的是哪一行。');
      return;
    }
    push({ role: 'user', text: `我指认第 ${selectedLine} 行是嫌疑行` });

    if (bugCase.suspectLines.includes(selectedLine)) {
      setAccuse('hit');
      pushMentor(
        `✅ 眼光毒！第 ${bugCase.suspectLines.join('、')} 行就是元凶。\n侦探线索：${bugCase.clue}\n\n现在切到右边「② 修复上线（主线）」，把这一行改对，点「✓ 提交上线（判题）」交给我验收。`,
        undefined,
        [
          { label: '切到 ② 修复上线', kind: 'toFix' },
          { label: '看步进图解', kind: 'stepper' },
        ],
      );
      return;
    }

    setAccuse('wrong');
    setWrongTries((prev) => prev + 1);
    pushMentor(
      `❌ 第 ${selectedLine} 行不太像元凶（第 ${
        wrongTries + 1
      } 次猜了，没事）。把范围缩小：先看日志第一行的报错类型「${
        bugCase.symptom[0]
      }」，再去案发代码里找「哪一行真正触发这个异常」—— 往往是真正干活的那一行，不是上面几行准备数据的地方。`,
    );
  }, [bugCase, push, pushMentor, selectedLine, wrongTries]);

  const skipAccuse = useCallback((): void => {
    setAccuse('skipped');
    setMode('fix');
    setResult(null);
    setCode(bugCase.buggyCode);
    pushMentor(
      `跳过指认也行，直接进「② 修复上线」修代码。修好提交判题通过，线索和复盘照样给你。`,
      undefined,
      [{ label: '给我提示', kind: 'hint' }],
    );
  }, [bugCase, pushMentor]);

  /* ---------------- 导师动作 ---------------- */

  const respond = useCallback(
    (kind: ActionKind): void => {
      switch (kind) {
        case 'hint': {
          if (mode === 'bonus') {
            pushMentor(
              `加餐思路：${day.bonus.prompt}\n先想清楚数据结构，再写循环，最后加一句 print 看中间结果。写完点「✓ 提交上线（判题）」我验收。`,
            );
            return;
          }
          const pitfall = chapter?.pitfalls[0] ?? bugCase.clue;
          pushMentor(
            `提示只给一半：${pitfall}\n再回看日志第一行 —— ${bugCase.symptom[0]} —— 顺着它在案发代码里找触发它的那一行，元凶一共 ${bugCase.suspectLines.length} 行。`,
            undefined,
            [
              { label: '看步进图解', kind: 'stepper' },
              { label: '参考答案', kind: 'solution' },
            ],
          );
          return;
        }
        case 'stepper': {
          if (!stepper) {
            pushMentor('这一章暂时没有逐帧图解，我们直接读代码更实在。');
            return;
          }
          pushMentor(
            `来，${stepper.title}。一格一格点下去，右边是这一刻的变量快照：`,
            [{ kind: 'stepper', stepper }],
            [{ label: '这关避坑', kind: 'pitfalls' }],
          );
          return;
        }
        case 'pitfalls': {
          const bullets = (chapter?.pitfalls ?? [])
            .slice(0, 4)
            .map((item, i) => `${i + 1}. ${item}`)
            .join('\n');
          pushMentor(
            bullets
              ? `这关的坑，按新人踩到的频率排的：\n${bullets}\n\n踩到哪一个了？直接说，我陪你拆。`
              : `这关的坑我先记一句：${bugCase.clue}`,
          );
          return;
        }
        case 'keypoints': {
          const rows = (chapter?.sections ?? [])
            .slice(0, 3)
            .map((section) => `· ${section.heading}：${section.bullets[0] ?? ''}`)
            .join('\n');
          pushMentor(
            rows
              ? `极简核心要点：\n${rows}\n\n右边跑一遍，再回来看这三行，基本就记住了。`
              : `核心就一句：${chapter?.goal ?? bugCase.clue}`,
            undefined,
            [{ label: '看步进图解', kind: 'stepper' }],
          );
          return;
        }
        case 'solution': {
          if (mode === 'scratch' && readiness?.scratch.referenceSolution) {
            pushMentor(
              `这是「③ 从 0 手写」的参考实现，建议先把自己的边界条件补齐再对照看：`,
              [
                {
                  kind: 'snippet',
                  code: readiness.scratch.referenceSolution,
                  caption: `${readiness.scratch.title} · 参考实现`,
                },
              ],
            );
            return;
          }
          const solution = chapter?.exercises[0]?.solution;
          if (solution) {
            pushMentor(
              `参考答案给你对照，建议先自己改一遍再看。\n思路是——${bugCase.clue}`,
              [{ kind: 'snippet', code: solution, caption: '同一知识点的参考写法（别照抄，对着改）' }],
              [{ label: '切到 ② 修复上线', kind: 'toFix' }],
            );
            return;
          }
          pushMentor(
            `参考思路：${bugCase.clue}\n把第 ${bugCase.suspectLines.join('、')} 行改对，然后点「✓ 提交上线（判题）」。`,
            undefined,
            [{ label: '切到 ② 修复上线', kind: 'toFix' }],
          );
          return;
        }
        case 'toFix': {
          switchMode('fix');
          return;
        }
        case 'nextDay': {
          if (day.day >= STORY_DAYS.length) {
            pushMentor('十张工单全上线，收工。想复盘哪天直接点上面的任务条切回去。');
            return;
          }
          selectDay(day.day + 1);
          return;
        }
        default:
          return;
      }
    },
    [bugCase, chapter, day, mode, pushMentor, selectDay, stepper, switchMode],
  );

  const askBubble = useCallback(
    (action: ChatAction): void => {
      push({ role: 'user', text: action.label });
      respond(action.kind);
    },
    [push, respond],
  );

  /* ---------------- 自由输入智能回复 ---------------- */

  const reply = useCallback(
    (input: string): void => {
      const q = input.toLowerCase();
    if (/提示|hint|卡住|没思路|不会|帮帮|指点/.test(q)) {
      respond('hint');
      return;
    }
    if (/坑|易错|陷阱|注意|小心/.test(q)) {
      respond('pitfalls');
      return;
    }
    if (/图解|可视化|动画|过程|一步步|怎么执行/.test(q)) {
      respond('stepper');
      return;
    }
    if (/要点|核心|总结|重点|知识点|提纲/.test(q)) {
      respond('keypoints');
      return;
    }
    if (/答案|参考|完整代码|solution|怎么写|怎么改/.test(q)) {
      respond('solution');
      return;
    }
    if (/报错|错误|error|失败|异常|崩|traceback|跑不起来/.test(q)) {
      if (result && !result.ok) {
        const error = result.error ?? '';
        pushMentor(
          `刚才那次是：${errorSummary(error)}\n${friendlyHint(error)}\n如果你说的是别的地方报错，把最后一行贴给我。`,
        );
      } else {
        pushMentor(
          '现在没报错。担心会挂的话，先把最可疑的那一行单独 print 一下中间值；真挂了就点「▶ 运行」，我看现场给你断。',
        );
      }
      return;
    }
    if (/怎么|如何|为什么|啥意思|是什么|区别/.test(q)) {
      const match = (chapter?.sections ?? []).find((section) =>
        section.heading.split(/[\s、,，/]/).some((word) => word.length > 1 && q.includes(word.toLowerCase())),
      );
      if (match) {
        pushMentor(
          `这块正文的说法是「${match.heading}」：\n${match.bullets
            .map((b) => `· ${b}`)
            .join('\n')}\n\n讲完不如跑一遍，右边改个数看输出怎么变。`,
        );
        return;
      }
    }
    pushMentor(
      `我们现在卡在 ${day.taskNo}「${day.subject}」上：${day.brief}\n你说说打算从哪一行下手，我帮你看思路；也可以直接点下面的「给我提示」。`,
    );
    },
    [chapter, day, pushMentor, respond, result],
  );

  /** 发送输入框里的自由提问：先落用户气泡，再让导师接话，最后清空输入。 */
  const submitDraft = useCallback((): void => {
    const text = draft.trim();
    if (!text) return;
    push({ role: 'user', text });
    setDraft('');
    reply(text);
  }, [draft, push, reply]);

  /* ---------------- 右侧：运行 / 提交上线 ---------------- */

  const execute = useCallback(
    async (judge: boolean): Promise<void> => {
      if (running) return;
      const isBonus = mode === 'bonus';
      const isScratch = mode === 'scratch';
      const testCode = isScratch
        ? (readiness?.scratch.testCode ?? bugCase.testCode)
        : isBonus
          ? day.bonus.testCode
          : bugCase.testCode;
      if (!code.trim()) {
        pushMentor('编辑器是空的，先写两行再跑 —— 哪怕是 print("hi") 也行。');
        return;
      }

      setRunning(true);
      setJudging(judge);
      setResult(null);
      try {
        const next = await runPythonCode(code, judge ? testCode : undefined);
        setResult(next);

        if (!judge) {
          if (next.ok) {
            const outLines = next.stdout.trim().split('\n').filter((line) => line.trim().length > 0);
            const preview = outLines.slice(0, 3).join(' / ');
            pushMentor(
              outLines.length > 0
                ? `跑通了，${next.durationMs} 毫秒。输出是：${preview}${
                    outLines.length > 3 ? ' ……' : ''
                  }\n对着需求看看输出和预期差在哪，就知道该动哪一行了。`
                : `代码跑通了（${next.durationMs} 毫秒），但一行 print 都没有，终端是空的。想看结果就加一句 print()。`,
            );
          } else {
            const error = next.error ?? '';
            pushMentor(
              `跑挂了：${errorSummary(error)}\n${friendlyHint(error)}\n改完再点一次「▶ 运行」，我盯着输出。`,
            );
          }
          return;
        }

        // 判题分支
        if (next.ok) {
          const review = `三句话复盘：\n1. ${bugCase.takeaways[0]}\n2. ${bugCase.takeaways[1]}\n3. ${bugCase.takeaways[2]}`;
          if (isScratch) {
            markScratchPassed(day.day);
            pushMentor(
              `🎉 硬核「从 0 手写」全部边界断言通过！这说明你不是背答案，是真能独立写出来。\n建议顺手切到「④ 面试 & 真机」过一遍面试追问和本机终端验收。`,
              undefined,
              [
                { label: '进入下一天 →', kind: 'nextDay' },
                { label: '核心要点', kind: 'keypoints' },
              ],
            );
            return;
          }
          if (isBonus) {
            pushMentor(`🎉 加餐也过了，这套写法你拿下了。\n${review}`, undefined, [
              { label: '进入下一天 →', kind: 'nextDay' },
              { label: '核心要点', kind: 'keypoints' },
            ]);
            return;
          }
          markShipped(day.day);
          pushMentor(
            `🎉 ${day.taskNo} 上线了！左边的监控面板已经从告警红翻成上线绿，${day.metrics[0]?.name ?? '关键指标'} 恢复到 ${
              day.metrics[0]?.afterVal ?? '正常'
            }。\n${review}\n\n想检验自己是不是真掌握，可以接着挑战「③ 从 0 手写」和「④ 面试 & 真机」。`,
            undefined,
            [
              { label: '进入下一天 →', kind: 'nextDay' },
              { label: '看步进图解', kind: 'stepper' },
            ],
          );
          return;
        }

        const error = next.error ?? '';
        pushMentor(
          `判题没过：${errorSummary(error)}\n${friendlyHint(error)}\n一次只改一处，改完再提交，别一口气改五行。`,
          undefined,
          [
            { label: '给我提示', kind: 'hint' },
            { label: '参考答案', kind: 'solution' },
          ],
        );
      } finally {
        setRunning(false);
        setJudging(false);
      }
    },
    [bugCase, code, day, markScratchPassed, markShipped, mode, pushMentor, readiness, running],
  );

  /* ---------------- 编辑器小工具 ---------------- */

  const handleEditorKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>): void => {
      if (event.key !== 'Tab') return;
      event.preventDefault();
      const el = event.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const caret = start + 4;
      setCode(`${code.slice(0, start)}    ${code.slice(end)}`);
      requestAnimationFrame(() => {
        const target = areaRef.current;
        if (!target) return;
        target.selectionStart = caret;
        target.selectionEnd = caret;
      });
    },
    [code],
  );

  const copyCode = useCallback(async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // 剪贴板不可用时静默失败，用户可以手动选中复制
    }
  }, [code]);

  const resetCode = useCallback((): void => {
    if (mode === 'bonus') {
      setCode(day.bonus.starterCode);
    } else if (mode === 'scratch') {
      setCode(scratchStarter(day.chapterId));
    } else {
      setCode(bugCase.buggyCode);
    }
    setResult(null);
  }, [bugCase, day, mode, scratchStarter]);

  const copyCommand = useCallback(async (cmd: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => setCopiedCmd((prev) => (prev === cmd ? null : prev)), 1500);
    } catch {
      // 忽略剪贴板不可用
    }
  }, []);

  /* ---------------- 桌面端：PyCharm 联动 + 保存自动真机判题 ---------------- */

  /** 当前模式下真正要跑的判题脚本（和 execute 同一套取值逻辑）。 */
  const currentTestCode = useMemo(() => {
    if (mode === 'scratch') return readiness?.scratch.testCode ?? bugCase.testCode;
    if (mode === 'bonus') return day.bonus.testCode;
    return bugCase.testCode;
  }, [bugCase, day.bonus, mode, readiness]);

  /** 写进 ~/xiajiao-labs/<labId>/README.md 的工单说明与验收要求。 */
  const buildLabReadme = useCallback((): string => {
    const requirement =
      mode === 'scratch' && readiness
        ? [
            `从 0 手写：${readiness.scratch.title}`,
            '',
            readiness.scratch.spec,
            '',
            '验收条件：',
            ...readiness.scratch.requirements.map((item) => `- [ ] ${item}`),
          ]
        : mode === 'bonus'
          ? [day.bonus.title, '', day.bonus.prompt]
          : [
              `把 solution.py 里第 ${bugCase.suspectLines.join('、')} 行的问题改掉，让 test_solution.py 的断言全绿。`,
              '',
              `线索：${bugCase.clue}`,
            ];
    return `${[
      `# ${day.taskNo} · ${day.subject}`,
      '',
      `- 工单来源：${day.from}`,
      `- 优先级：${day.priority}`,
      `- 关卡：Day ${day.day}（chapterId: ${day.chapterId}）`,
      '',
      '## 工单背景',
      day.brief,
      '',
      '## 线上现象',
      ...bugCase.symptom.map((line) => `- \`${line}\``),
      '',
      '## 你要做的',
      ...requirement,
      '',
      '## 验收命令',
      '```bash',
      'python3 test_solution.py',
      '```',
      '',
      '改完在 PyCharm 里按 Cmd+S 保存，小焦会自动跑一遍本机真机判题并把结果发到导师对话里。',
      '',
    ].join('\n')}`;
  }, [bugCase, day, mode, readiness]);

  const buildLabFiles = useCallback(
    (codeOverride?: string): Record<string, string> => ({
      'README.md': buildLabReadme(),
      'solution.py': codeOverride ?? code,
      'test_solution.py': buildTestSolutionSource(currentTestCode),
    }),
    [buildLabReadme, code, currentTestCode],
  );

  /** 把当前关卡工程丢进 PyCharm，并开启 solution.py 的保存监听。 */
  const openInPyCharm = useCallback(async (): Promise<void> => {
    if (!desktop || ideBusy) return;
    setIdeBusy(true);
    try {
      const opened = await desktop.openInIde({
        labId: day.chapterId,
        ide: 'pycharm',
        files: buildLabFiles(),
      });
      if (!opened.ok) {
        pushMentor(
          `PyCharm 没打开成功：${opened.message || '未知原因'}\n文件已经准备好放在 ${opened.labDir}，你可以自己用 PyCharm 打开这个目录；只想先看结果的话点「本机真机跑」。`,
        );
        return;
      }
      const watched = await desktop.watchLab({ labId: day.chapterId, files: ['solution.py'] });
      setIdeWatching(Boolean(watched.watching));
      setIdeDir(opened.labDir);
      const kept = (opened.skipped ?? []).map((item) => item.file);
      pushMentor(
        `${day.taskNo} 的工程已经丢进 PyCharm 了：\n${opened.labDir}\n里面三个文件 —— README.md 是工单与验收要求，solution.py 是你现在的实现，test_solution.py 是判题脚本。\n改完 solution.py 按 Cmd+S 保存，我这边正在监听，保存的一瞬间会自动用本机 python3 跑一遍真机判题，结果直接发到这个对话里。\n${
          kept.length > 0 ? `（这些文件保留了你本地的改动没覆盖：${kept.join('、')}）\n` : ''
        }想让我评审你在 PyCharm 里写的其他文件：点上面的「快捷键配置」，配好 External Tool 就能选中代码一键推给我。`,
      );
    } catch (error) {
      pushMentor(
        `跟桌面端通信失败了：${error instanceof Error ? error.message : String(error)}\n确认你是从「小焦桌面端」打开的 —— 普通浏览器里没有本机能力。`,
      );
    } finally {
      setIdeBusy(false);
    }
  }, [buildLabFiles, day.chapterId, day.taskNo, desktop, ideBusy, pushMentor]);

  /** 直接用本机 python3 跑 test_solution.py（真机判题，不进浏览器沙箱）。 */
  const runLocalNative = useCallback(
    async (codeOverride?: string): Promise<void> => {
      if (!desktop) return;
      if (running) return;
      const source = codeOverride ?? code;
      const testSource = buildTestSolutionSource(currentTestCode);
      setRunning(true);
      setResult(null);
      try {
        // 先把 ~/xiajiao-labs/<labId> 里的文件对齐到当前编辑器内容。
        // 磁盘一致就不落盘（openInIde 会把 PyCharm 唤到前台，能省则省）。
        const [diskSolution, diskTest] = await Promise.all([
          desktop.readFile({ labId: day.chapterId, fileName: 'solution.py' }),
          desktop.readFile({ labId: day.chapterId, fileName: 'test_solution.py' }),
        ]);
        const needSync =
          !diskSolution.exists ||
          (diskSolution.content ?? '') !== source ||
          !diskTest.exists ||
          (diskTest.content ?? '') !== testSource;
        if (needSync) {
          const synced = await desktop.openInIde({
            labId: day.chapterId,
            ide: 'pycharm',
            files: { 'solution.py': source, 'test_solution.py': testSource, 'README.md': buildLabReadme() },
            overwriteExisting: true,
          });
          if (synced.labDir) setIdeDir(synced.labDir);
        }

        const local = await desktop.runLocal({
          labId: day.chapterId,
          runtime: 'python',
          entryFile: 'test_solution.py',
        });
        const next = toPyRunResult(local);
        setResult(next);

        if (next.ok) {
          if (mode === 'scratch') markScratchPassed(day.day);
          else if (mode !== 'bonus') markShipped(day.day);
          pushMentor(
            `🖥️ 本机真机判题通过（python3 test_solution.py，退出码 0，${next.durationMs} 毫秒）—— 这是真在你本机 Python 上跑的，不是浏览器里模拟的。\n${
              mode === 'scratch'
                ? '「从 0 手写」这关的边界断言在本机全绿，硬核能力认证拿到手。'
                : mode === 'bonus'
                  ? '加餐的真机断言也过了，这套写法你拿下了。'
                  : `${day.taskNo} 在本机跑通了，左边的监控面板已经翻成上线绿。`
            }`,
          );
          return;
        }

        const error = next.error || next.stderr;
        pushMentor(
          `本机跑挂了：${errorSummary(error)}\n${friendlyHint(error)}\n改完在 PyCharm 里 Cmd+S 保存（或点「本机真机跑」）我立刻重跑。`,
        );
      } catch (error) {
        pushMentor(
          `本机执行出错了：${error instanceof Error ? error.message : String(error)}\n检查一下本机有没有 python3，或者点「在 PyCharm 打开」重新落一次文件。`,
        );
      } finally {
        setRunning(false);
      }
    },
    [
      buildLabReadme,
      code,
      currentTestCode,
      day,
      desktop,
      markScratchPassed,
      markShipped,
      mode,
      pushMentor,
      running,
    ],
  );

  useEffect(() => {
    runLocalRef.current = runLocalNative;
  }, [runLocalNative]);

  /** 告诉用户怎么在 PyCharm 里配 External Tool，把选中代码一键推到本机 /review。 */
  const showExternalToolGuide = useCallback(async (): Promise<void> => {
    if (!desktop) return;
    try {
      const guide = await desktop.getExternalToolGuide();
      const endpoint = guide.endpoint || 'http://127.0.0.1:17890/review';
      const tool = guide.externalTools.find((item) => item.ide === 'PyCharm') ?? guide.externalTools[0];
      pushMentor(
        `想在 PyCharm 里选中一段代码就丢给我评审，配一次 External Tool 就行（推送地址 ${endpoint}）：\n` +
          `1) PyCharm → Preferences（Cmd+,）→ Tools → External Tools → 点「+」；\n` +
          `2) Name：${tool?.name ?? '小焦：发送当前文件评审'}\n` +
          `3) Program：${tool?.program ?? '/usr/bin/curl'}\n` +
          `4) Arguments（整行粘贴）：\n${tool?.parameters ?? `-sS -X POST ${endpoint} -H "Content-Type: application/json" --data-binary "@$FilePath$"`}\n` +
          `5) Working directory：${tool?.workingDirectory ?? '$FileDir$'}，把 Open console 勾掉；\n` +
          `6) 保存后回到编辑器，右键 → External Tools → ${guide.groupName ?? '小焦'} → ${
            tool?.name ?? '小焦：发送当前文件评审'
          }，代码就推到 ${endpoint}，我这边立刻点评。\n` +
          `连不通先看健康检查：${guide.healthUrl}\n` +
          `不想配也行，直接把文件贴到下面输入框发我。`,
      );
    } catch (error) {
      pushMentor(
        `拿不到 External Tools 配置指南：${error instanceof Error ? error.message : String(error)}\n手写一份也行：Program 填 /usr/bin/curl，Arguments 填 -sS -X POST http://127.0.0.1:17890/review -H "Content-Type: application/json" --data-binary "@$FilePath$"。`,
      );
    }
  }, [desktop, pushMentor]);

  // 桌面端事件订阅：保存自动判题 + PyCharm 推送自动评审。切 Day / 卸载时全部清干净，防止泄漏。
  useEffect(() => {
    if (!desktop) return;
    const offFileChanged = desktop.onFileChanged((payload: FileChangedPayload) => {
      if (payload.labId !== day.chapterId) return;
      if (payload.fileName !== 'solution.py') return;
      setCode(payload.content);
      pushMentor(
        `看到你在 PyCharm 里保存 solution.py 了（${payload.size} 字节），同步进右边编辑器，我这就拿本机 python3 跑一遍真机判题…`,
      );
      void runLocalRef.current(payload.content);
    });
    const offExternalReview = desktop.onExternalReview((payload: ExternalReviewPayload) => {
      pushMentor(reviewExternalCode(payload), [
        {
          kind: 'snippet',
          code: payload.code,
          caption: `PyCharm 推送 · ${payload.fileName || '未命名文件'}${
            payload.note ? ` · ${payload.note}` : ''
          }`,
        },
      ]);
    });
    return () => {
      offFileChanged();
      offExternalReview();
      void desktop.stopWatch();
      setIdeWatching(false);
      setIdeDir(null);
    };
  }, [day.chapterId, desktop, pushMentor]);

  const modeLabel = WORK_MODES.find((item) => item.key === mode)?.label ?? '';

  return (
    <div className="bg-canvas min-h-screen">
      <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-3 px-3 pt-2 pb-4 lg:px-5">
        {/* ------------------------------ 顶部栏 ------------------------------ */}
        <header className="glass glass--sheen flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-3">
          <button
            type="button"
            className="pill px-3 py-1.5 text-[12.5px]"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/today'))}
          >
            <ArrowLeft size={14} strokeWidth={2.2} />
            返回
          </button>
          <div className="flex min-w-0 flex-col">
            <h1 className="text-ink text-[15px] leading-[1.4] font-semibold">
              Python 编程学习模式
            </h1>
            <p className="text-muted truncate text-[12px]">
              职场工单 + 破案排障 + 导师结对，10 天打通 Python 到 Agent 工程
            </p>
          </div>

        <span className="bg-success-soft text-success-ink flex flex-none items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium">
          <span className="relative flex size-2">
            <span className="bg-success absolute inline-flex size-2 animate-ping rounded-full opacity-70" />
            <span className="bg-success relative inline-flex size-2 rounded-full" />
          </span>
          导师在线
        </span>

        <span className="bg-brand-soft text-brand-ink flex flex-none items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium">
          <Sparkles size={13} strokeWidth={2} />
          {rank}
        </span>

        <span className="bg-surface-2 text-secondary flex flex-none items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px]">
          主线 {shipped.length}/{STORY_DAYS.length} · 从0手写 {scratchPassed.length}/{STORY_DAYS.length} · 真机 {totalLabsDone}/{STORY_DAYS.length}
        </span>

      </header>

      {/* ------------------------------ Day 1..10 任务条 ------------------------------ */}
      <nav className="glass flex items-center gap-2 overflow-x-auto px-3 py-2.5" aria-label="10 天任务条">
        {DAY_PAIRS.map((item) => {
          const done = shipped.includes(item.day.day);
          const active = item.day.day === day.day;
          return (
            <button
              key={item.day.day}
              type="button"
              onClick={() => selectDay(item.day.day)}
              aria-current={active}
              className={`flex flex-none items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] transition-colors ${
                active
                  ? 'bg-brand text-white'
                  : done
                    ? 'bg-success-soft text-success-ink'
                    : 'bg-surface-2 text-secondary hover:text-ink'
              }`}
            >
              {done ? <Check size={13} strokeWidth={2.8} /> : null}
              <span className={active || done ? 'font-medium' : 'text-muted'}>
                Day {item.day.day} · {item.day.taskNo}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ------------------------------ 双栏核心工作台 ------------------------------ */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* 左 5 列：工单监控 + 导师结对 */}
        <div className="flex flex-col gap-3 lg:col-span-5 lg:h-[calc(100vh-148px)]">
          {/* 紧凑工单 & 线上监控卡 */}
          <section className="glass glass--sheen flex-none p-4" aria-label="工单与线上监控">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-surface-2 text-secondary rounded-full px-2.5 py-1 font-mono text-[12px]">
                {day.taskNo}
              </span>
              <span
                className={`flex-none rounded-full px-2.5 py-1 text-[12px] font-medium ${
                  PRIORITY_TONE[day.priority]
                }`}
              >
                {day.priority}
              </span>
              <span className="text-muted text-[12px]">{day.from}</span>
              {isShipped ? (
                <span className="bg-success-soft text-success-ink ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium">
                  <Check size={13} strokeWidth={2.8} />
                  已上线
                </span>
              ) : (
                <span className="bg-danger-soft text-danger-ink ml-auto rounded-full px-2.5 py-1 text-[12px] font-medium">
                  线上告警中
                </span>
              )}
            </div>

            <h2 className="text-ink mt-2 text-[14.5px] leading-[1.5] font-medium">{day.subject}</h2>

            <ul className="mt-2.5 flex flex-col gap-1.5">
              {day.metrics.map((metric) => (
                <li
                  key={metric.name}
                  className={`hairline flex items-center justify-between gap-3 rounded-[12px] px-3 py-2 ${
                    isShipped ? 'bg-success-soft' : 'bg-danger-soft'
                  }`}
                >
                  <span
                    className={`min-w-0 flex-1 truncate text-[12.5px] ${
                      isShipped ? 'text-success-ink' : 'text-danger-ink'
                    }`}
                  >
                    {metric.name}
                  </span>
                  <span className="flex-none font-mono text-[12px]">
                    {isShipped ? (
                      <>
                        <span className="text-muted line-through">{metric.beforeVal}</span>
                        <span className="text-muted"> → </span>
                        <span className="text-success-ink font-medium">{metric.afterVal}</span>
                      </>
                    ) : (
                      <span className="text-danger-ink">{metric.beforeVal}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* 资深导师结对对话流 */}
          <section
            className="glass flex min-h-[420px] flex-1 flex-col lg:min-h-0"
            aria-label="导师结对对话"
          >
            <div className="hairline-b flex flex-none items-center gap-2 px-3.5 py-2.5">
              <span className="bg-brand-soft text-brand-ink grid size-8 flex-none place-items-center rounded-full">
                <Bot size={16} strokeWidth={1.9} />
              </span>
              <div className="min-w-0">
                <p className="text-ink truncate text-[13px] font-medium">结对导师 · 老周</p>
                <p className="text-muted truncate text-[12px]">
                  {chapter
                    ? `第 ${chapter.number} 章 ${chapter.title}`
                    : `Day ${day.day} · ${day.taskNo}`}
                </p>
              </div>
              <span className="bg-surface-2 text-secondary ml-auto flex-none rounded-full px-2.5 py-1 text-[12px]">
                {modeLabel}
              </span>
            </div>

            <div
              ref={chatRef}
              className="flex min-h-[200px] flex-1 flex-col gap-3 overflow-y-auto px-3.5 py-3"
            >
              {messages.map((message) => {
                const isUser = message.role === 'user';
                return (
                  <div
                    key={message.id}
                    className={`flex items-end gap-2 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <span
                      className={`grid size-7 flex-none place-items-center rounded-full ${
                        isUser ? 'bg-brand text-white' : 'bg-brand-soft text-brand-ink'
                      }`}
                      aria-hidden="true"
                    >
                      {isUser ? (
                        <Sparkles size={13} strokeWidth={2} />
                      ) : (
                        <Bot size={14} strokeWidth={1.9} />
                      )}
                    </span>

                    <div
                      className={`max-w-[86%] min-w-0 rounded-[16px] px-3.5 py-2.5 text-[13px] leading-[1.75] whitespace-pre-wrap ${
                        isUser ? 'bg-brand text-white' : 'hairline bg-surface text-ink'
                      }`}
                    >
                      {message.text}

                      {message.attachments?.map((attachment, index) => {
                        if (attachment.kind === 'snippet') {
                          return (
                            <div key={index} className="mt-2">
                              {attachment.caption ? (
                                <p className="text-muted mb-1 text-[11.5px]">{attachment.caption}</p>
                              ) : null}
                              <pre className="hairline overflow-x-auto rounded-[12px] bg-[#1b1f26] px-3 py-2.5 font-mono text-[12px] leading-[1.7] text-[#e6e9ef]">
                                <code>{attachment.code}</code>
                              </pre>
                            </div>
                          );
                        }
                        return (
                          <div key={index} className="mt-2 overflow-hidden rounded-[16px]">
                            <StepVisualizer stepper={attachment.stepper} />
                          </div>
                        );
                      })}

                      {message.actions && message.actions.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {message.actions.map((action) => (
                            <button
                              key={action.label}
                              type="button"
                              onClick={() => respond(action.kind)}
                              className="pill px-3 py-1.5 text-[12.5px]"
                            >
                              <Lightbulb size={13} strokeWidth={1.9} />
                              {action.label}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 快捷气泡 + 自由输入 */}
            <div className="hairline-t flex-none px-3.5 py-2.5">
              <div className="flex flex-wrap gap-2">
                {QUICK_ASKS.map((action) => (
                  <button
                    key={action.kind}
                    type="button"
                    onClick={() => askBubble(action)}
                    className="pill px-3 py-1.5 text-[12.5px]"
                  >
                    {action.label}
                  </button>
                ))}
              </div>

              <div className="mt-2 flex items-center gap-2">
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      submitDraft();
                    }
                  }}
                  placeholder="问导师：这行为什么报错？/ 帮我看看嫌疑行是哪一行"
                  aria-label="向导师提问"
                  className="hairline bg-surface-2 text-ink placeholder:text-muted h-10 min-w-0 flex-1 rounded-full px-4 text-[13px] outline-none focus:border-brand/70"
                />
                <button
                  type="button"
                  onClick={submitDraft}
                  className="pill pill--solid h-10 flex-none px-4 text-[13px]"
                  aria-label="发送"
                >
                  <Send size={14} strokeWidth={2} />
                  发送
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* 右 7 列：案发现场指认 + 常驻 IDE 实验室 */}
        <section
          className="glass flex flex-col lg:col-span-7 lg:h-[calc(100vh-148px)]"
          aria-label="案发现场与代码实验室"
        >
          {/* 模式胶囊 */}
          <div className="hairline-b flex flex-none flex-wrap items-center gap-2 px-3.5 py-2.5">
            {WORK_MODES.map((item) => {
              const active = item.key === mode;
              const done =
                (item.key === 'accuse' && clueVisible) ||
                (item.key === 'fix' && isShipped) ||
                (item.key === 'scratch' && isScratchPassed) ||
                (item.key === 'readiness' && isLabDone);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => switchMode(item.key)}
                  className={`pill px-3 py-1.5 text-[12.5px] ${active ? 'pill--solid' : ''}`}
                >
                  {done ? <Check size={13} strokeWidth={2.6} className="text-success" /> : null}
                  {item.label}
                </button>
              );
            })}
            <span className="text-muted ml-auto text-[12px]">
              {bugCase.caseNo} · Day {day.day}
            </span>
          </div>

          {/* PyCharm 联动工具条：只有桌面端（Electron）才有本机能力，普通浏览器里整条不渲染 */}
          {desktop ? (
            <div className="hairline-b flex flex-none flex-wrap items-center gap-2 px-3.5 py-2">
              <span className="text-secondary inline-flex flex-none items-center gap-1.5 text-[11.5px] font-medium">
                <Laptop size={13} strokeWidth={2} />
                PyCharm 联动
              </span>
              <button
                type="button"
                onClick={() => void openInPyCharm()}
                disabled={ideBusy}
                className="pill px-2.5 py-1 text-[12px] disabled:opacity-50"
              >
                <Terminal size={12} strokeWidth={2} />
                在 PyCharm 打开
              </button>
              <button
                type="button"
                onClick={() => void runLocalNative()}
                disabled={running || ideBusy}
                className="pill px-2.5 py-1 text-[12px] disabled:opacity-50"
              >
                <Play size={12} strokeWidth={2} />
                本机真机跑
              </button>
              <span
                className="text-muted inline-flex flex-none items-center gap-1.5 text-[11.5px]"
                title={ideDir ?? undefined}
              >
                <span
                  className={`inline-block size-1.5 flex-none rounded-full ${ideWatching ? 'bg-success' : 'bg-muted'}`}
                />
                {ideWatching ? '监听中 · Cmd+S 自动判题' : '未监听'}
              </span>
              <button
                type="button"
                onClick={() => void showExternalToolGuide()}
                className="pill ml-auto px-2.5 py-1 text-[11.5px]"
              >
                快捷键配置
              </button>
            </div>
          ) : null}

          {mode === 'accuse' ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 py-3">
              {/* 红色报错日志 */}
              <div className="bg-danger-soft flex-none rounded-[14px] px-3.5 py-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert size={15} strokeWidth={2} className="text-danger-ink" />
                  <span className="text-danger-ink text-[12.5px] font-medium">🚨 线上报错日志</span>
                  <span className="text-danger-ink ml-auto truncate text-[11.5px]">
                    {bugCase.incidentTitle}
                  </span>
                </div>
                <div className="mt-2 overflow-x-auto">
                  {bugCase.symptom.map((line) => (
                    <p
                      key={line}
                      className="text-danger-ink font-mono text-[12px] leading-[1.75] whitespace-pre-wrap"
                    >
                      {line}
                    </p>
                  ))}
                </div>
              </div>

              {/* 可点击的案发代码行 */}
              <div className="hairline flex-none overflow-x-auto rounded-[14px] bg-[#1b1f26] py-2.5 font-mono text-[12.5px] leading-[1.7]">
                {lines.map((line, index) => {
                  const lineNo = index + 1;
                  const selected = selectedLine === lineNo;
                  const hit = clueVisible && bugCase.suspectLines.includes(lineNo);
                  return (
                    <button
                      key={lineNo}
                      type="button"
                      onClick={() => {
                        setSelectedLine((prev) => (prev === lineNo ? null : lineNo));
                        if (accuse === 'wrong') setAccuse('idle');
                      }}
                      aria-pressed={selected}
                      className={`flex w-full items-start text-left transition-colors ${
                        hit
                          ? 'bg-[rgba(46,160,67,0.28)] text-[#f2f4f8]'
                          : selected
                            ? 'bg-[rgba(94,106,210,0.34)] text-[#f2f4f8]'
                            : 'text-[#a8b0bd] hover:bg-[rgba(255,255,255,0.05)]'
                      }`}
                    >
                      <span className="w-9 flex-none pr-2 text-right text-[#6c7480] select-none">
                        {lineNo}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`mr-2.5 w-[3px] flex-none self-stretch rounded-full ${
                          hit ? 'bg-[#3fb950]' : selected ? 'bg-[#8b93f8]' : 'bg-transparent'
                        }`}
                      />
                      <span className="min-w-0 flex-1 pr-3 whitespace-pre">{line || ' '}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-none flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAccuse}
                  disabled={isShipped}
                  className="pill pill--solid px-3.5 py-1.5 text-[13px] disabled:opacity-50"
                >
                  <Search size={14} strokeWidth={2} />
                  {selectedLine === null ? '指认嫌疑行' : `指认第 ${selectedLine} 行为嫌疑行`}
                </button>
                <button
                  type="button"
                  onClick={skipAccuse}
                  disabled={isShipped}
                  className="pill px-3 py-1.5 text-[13px] disabled:opacity-50"
                >
                  跳过指认直接修代码
                </button>
                <span className="text-muted ml-auto text-[12px]">
                  {selectedLine === null ? '还没选中任何行' : `已选中第 ${selectedLine} 行`}
                </span>
              </div>

              {accuse === 'hit' || isShipped ? (
                <p className="bg-success-soft text-success-ink flex-none rounded-[14px] px-3.5 py-3 text-[13px] leading-[1.75] font-medium">
                  ✅ 指认命中！第 {bugCase.suspectLines.join('、')} 行就是元凶 —— 线索：{bugCase.clue}
                </p>
              ) : null}

              {accuse === 'wrong' ? (
                <p className="bg-warn-soft text-warn flex-none rounded-[14px] px-3.5 py-3 text-[13px] leading-[1.75]">
                  {selectedLine === null
                    ? '先在案发代码里点一行，再点「指认嫌疑行」—— 排障也要先指出位置。'
                    : `第 ${selectedLine} 行不是元凶（已猜 ${wrongTries} 次）。再看一眼日志里的报错行号和它上一步的变量状态。`}
                </p>
              ) : null}

              {accuse === 'skipped' ? (
                <p className="bg-surface-2 text-secondary flex-none rounded-[14px] px-3.5 py-3 text-[13px] leading-[1.75]">
                  已跳过指认，直接去 ② 修代码。修好提通过，线索和复盘照样会给你。
                </p>
              ) : null}
            </div>
          ) : mode === 'readiness' && readiness ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3.5 py-3">
              {/* 面试拷打 2 连问 */}
              <div className="glass-tile flex flex-none flex-col gap-2.5 p-3.5">
                <div className="flex items-center gap-2">
                  <Sparkles size={15} strokeWidth={2} className="text-brand-ink" />
                  <h3 className="text-ink text-[13.5px] font-semibold">
                    面试拷打 2 连问（先自己口述一遍，再展开对标）
                  </h3>
                </div>

                {readiness.interviews.map((qa, idx) => {
                  const key = `${day.chapterId}-qa-${idx}`;
                  const opened = Boolean(openInterviews[key]);
                  return (
                    <div key={key} className="hairline rounded-[12px] bg-surface-2/60 p-3">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenInterviews((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        className="flex w-full items-start gap-2 text-left"
                      >
                        <span className="bg-brand-soft text-brand-ink mt-0.5 flex-none rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                          Q{idx + 1}
                        </span>
                        <span className="text-ink min-w-0 flex-1 text-[13px] leading-[1.6] font-medium">
                          {qa.question}
                        </span>
                        <span className="text-muted mt-0.5 flex-none">
                          {opened ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </span>
                      </button>

                      {opened ? (
                        <div className="mt-2.5 space-y-2 border-t border-black/5 pt-2.5 text-[12.5px] leading-[1.7] dark:border-white/10">
                          <div>
                            <p className="text-success-ink font-medium">面试官想听的得分点：</p>
                            <ul className="text-secondary mt-1 list-disc space-y-1 pl-4">
                              {qa.keyPoints.map((pt) => (
                                <li key={pt}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                          <p className="bg-warn-soft text-warn rounded-[10px] px-2.5 py-2">
                            ⚠️ 常见翻车回答：{qa.badAnswerTrap}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* 本地真机实操交付卡 */}
              <div className="glass-tile flex flex-none flex-col gap-2.5 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Laptop size={15} strokeWidth={2} className="text-brand-ink" />
                  <h3 className="text-ink text-[13.5px] font-semibold">
                    本地真机交付卡：{readiness.realWorldLab.title}
                  </h3>
                  {isLabDone ? (
                    <span className="bg-success-soft text-success-ink ml-auto rounded-full px-2.5 py-0.5 text-[11.5px] font-medium">
                      ✓ 真机验收完成
                    </span>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[#1b1f26] px-3 py-2 font-mono text-[12px] text-[#e6e9ef]">
                    <span className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap">
                      $ {readiness.realWorldLab.setupCmd}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyCommand(readiness.realWorldLab.setupCmd)}
                      className="flex-none text-[11.5px] text-[#8b93f8] hover:underline"
                    >
                      {copiedCmd === readiness.realWorldLab.setupCmd ? '已复制' : '复制环境命令'}
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-secondary text-[12px] font-medium">实操步骤：</p>
                  <ol className="text-ink mt-1 list-decimal space-y-1 pl-4 text-[12.5px] leading-[1.7]">
                    {readiness.realWorldLab.taskSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[#1b1f26] px-3 py-2 font-mono text-[12px] text-[#7bd88f]">
                  <span className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap">
                    验收命令：$ {readiness.realWorldLab.verifyCmd}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyCommand(readiness.realWorldLab.verifyCmd)}
                    className="flex-none text-[11.5px] text-[#8b93f8] hover:underline"
                  >
                    {copiedCmd === readiness.realWorldLab.verifyCmd ? '已复制' : '复制'}
                  </button>
                </div>

                <div>
                  <p className="text-secondary text-[12px] font-medium">
                    真机验收清单（在自己电脑跑通后逐条勾选）：
                  </p>
                  <div className="mt-1.5 space-y-1.5">
                    {readiness.realWorldLab.checklist.map((item, idx) => {
                      const checked = Boolean(currentLabChecks[idx]);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleLabCheck(idx)}
                          className={`flex w-full items-start gap-2 rounded-[10px] px-2.5 py-2 text-left text-[12.5px] leading-[1.6] transition-colors ${
                            checked
                              ? 'bg-success-soft text-success-ink'
                              : 'bg-surface-2/70 text-ink hover:bg-surface-2'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex size-4 flex-none items-center justify-center rounded border ${
                              checked
                                ? 'border-success bg-success text-white'
                                : 'border-black/20 dark:border-white/25'
                            }`}
                          >
                            {checked ? <Check size={11} strokeWidth={3} /> : null}
                          </span>
                          <span className="min-w-0 flex-1">{item}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* 任务说明卡 */}
              <div className="bg-brand-soft mx-3.5 mt-2.5 flex-none rounded-[14px] px-3.5 py-2.5 text-[12.5px] leading-[1.7]">
                <p className="text-ink font-medium">
                  {mode === 'scratch'
                    ? `从 0 手写：${readiness?.scratch.title ?? day.subject}`
                    : mode === 'bonus'
                      ? day.bonus.title
                      : bugCase.incidentTitle}
                </p>
                {mode === 'scratch' && readiness ? (
                  <div className="mt-1 space-y-1">
                    <p className="text-secondary">{readiness.scratch.spec}</p>
                    <ul className="text-secondary list-disc space-y-0.5 pl-4 text-[12px]">
                      {readiness.scratch.requirements.map((req) => (
                        <li key={req}>{req}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-secondary mt-0.5">
                    {mode === 'bonus'
                      ? day.bonus.prompt
                      : `把第 ${bugCase.suspectLines.join('、')} 行改对，判题通过 ${day.taskNo} 就上线${
                          isShipped ? '（已上线，可以反复验）' : ''
                        }。`}
                  </p>
                )}
              </div>

              {/* 工具栏 */}
              <div className="flex flex-none flex-wrap items-center gap-2 px-3.5 py-2.5">
                <span
                  className={`flex-none rounded-full px-2.5 py-1 text-[12px] font-medium ${ENGINE_TONE[status]}`}
                >
                  {ENGINE_LABEL[status]}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    void copyCode();
                  }}
                  className="pill px-3 py-1.5 text-[12.5px]"
                >
                  {copied ? (
                    <Check size={14} strokeWidth={2} className="text-success" />
                  ) : (
                    <Copy size={14} strokeWidth={2} />
                  )}
                  {copied ? '已复制' : '复制'}
                </button>

                <button type="button" onClick={resetCode} className="pill px-3 py-1.5 text-[12.5px]">
                  <RotateCcw size={14} strokeWidth={2} />
                  重置
                </button>

                <button
                  type="button"
                  disabled={running}
                  onClick={() => {
                    void execute(false);
                  }}
                  className="pill pill--solid ml-auto px-3.5 py-1.5 text-[13px] disabled:opacity-50"
                >
                  <Play size={14} strokeWidth={2.2} />
                  {running && !judging ? '运行中…' : '运行'}
                </button>

                <button
                  type="button"
                  disabled={running}
                  onClick={() => {
                    void execute(true);
                  }}
                  className="pill hairline border-success/70 bg-success-soft text-success-ink px-3.5 py-1.5 text-[13px] font-medium disabled:opacity-50"
                >
                  <Check size={14} strokeWidth={2.4} />
                  {running && judging ? '判题中…' : '提交上线（判题）'}
                </button>
              </div>

              {/* 编辑器 + 实时终端 */}
              <div className="flex min-h-0 flex-1 flex-col gap-2.5 px-3.5 pb-3.5">
                <textarea
                  ref={areaRef}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  onKeyDown={handleEditorKeyDown}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  rows={10}
                  aria-label="Python 代码编辑器"
                  className="hairline min-h-[200px] w-full flex-1 resize-none overflow-auto rounded-[14px] bg-[#1b1f26] px-3.5 py-3 font-mono text-[12.5px] leading-[1.7] text-[#e6e9ef] outline-none"
                />

                <div className="hairline flex h-[34%] max-h-[260px] min-h-[120px] flex-none flex-col overflow-hidden rounded-[14px] bg-[#12151a]">
                  <div className="hairline-b flex flex-none items-center gap-2 px-3 py-2">
                    <Terminal size={13} strokeWidth={2} className="text-[#8b93f8]" />
                    <span className="font-mono text-[11.5px] text-[#a8b0bd]">终端</span>
                    {result ? (
                      <span
                        className={`ml-auto font-mono text-[11.5px] ${
                          result.ok ? 'text-[#7bd88f]' : 'text-[#f2777a]'
                        }`}
                      >
                        {result.ok ? 'exit 0' : 'exit 1'} · {result.durationMs}ms
                      </span>
                    ) : null}
                  </div>

                  <div className="min-h-0 flex-1 overflow-auto px-3 py-2.5 font-mono text-[12px] leading-[1.7]">
                    {running ? (
                      <p className="text-[#a8b0bd]">正在运行…</p>
                    ) : result ? (
                      <>
                        {result.stdout ? (
                          <pre className="whitespace-pre-wrap text-[#e6e9ef]">
                            <code>{result.stdout}</code>
                          </pre>
                        ) : null}
                        {result.stderr ? (
                          <pre className="mt-1.5 whitespace-pre-wrap text-[#e8c07a]">
                            <code>{result.stderr}</code>
                          </pre>
                        ) : null}
                        {result.error ? (
                          <pre className="mt-1.5 whitespace-pre-wrap text-[#f2777a]">
                            <code>{result.error}</code>
                          </pre>
                        ) : null}
                        {result.ok && !result.stdout && !result.stderr ? (
                          <p className="text-[#8b93f8]">运行成功，但没有任何 print 输出。</p>
                        ) : null}
                      </>
                    ) : (
                      <p className="text-[#6c7480]">
                        点「▶ 运行」看真实输出；改完点「✓ 提交上线（判题）」，判题通过当天工单就上线。
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
      </div>
    </div>
  );
}

export default PythonFdeStudioPage;
