export interface TrackTopic {
  id: string;
  title: string;
  detail?: string;
}

export interface CodeTrackDef {
  key: 'frontend' | 'backend' | 'ai';
  title: string;
  stageTitle: string;
  stageDetail: string;
  note: string;
  route: string;
  topics: TrackTopic[];
}

export const CODE_TRACKS: Record<CodeTrackDef['key'], CodeTrackDef> = {
  ai: {
    key: 'ai',
    title: 'Agent 工程 14 周实战路线（零基础 Python → 线上 v1.0）',
    stageTitle: '新时代后端：Agent 工程（10h/周）',
    stageDetail: '黑马 Python 核心 → FastAPI/MySQL/Redis 底座 → 手写原生 Agent/LangGraph → RAG/MCP → 自动评测 v1.0',
    note: '对接上海 BOSS 直聘真实 JD：不抄黑马烂大街 Demo，用 14 周把 1 个自己的真后端 Agent 系统从 v0.1 迭代到 v1.0 上线。',
    route: '/code/ai',
    topics: [
      { id: 'code-ai-env', title: '阶段 1（W2–W3）· 黑马 Python 核心语法 + 50 行调大模型 API', detail: '2 倍速跳过小游戏，掌握面向对象、uv/venv、httpx、pydantic 与 pytest' },
      { id: 'code-ai-async', title: '阶段 2（W4–W5 · v0.1）· Python 异步后端底座', detail: 'FastAPI 异步与 SSE 流式对话 + MySQL 落库 + Redis 缓存限流 + Docker 运行' },
      { id: 'code-ai-loop', title: '阶段 3a（W6–W7 · v0.2）· 零框架手写 100 行原生 Agent Loop', detail: '手写 Function Calling 工具循环、Pydantic 入参强校验、超时重试与防死循环' },
      { id: 'code-ai-llm', title: '阶段 3b（W8 · v0.2）· LangGraph 状态机与断点恢复', detail: '把原生循环升级为有状态图编排，支持 Checkpointer 断点续跑与人工审批' },
      { id: 'code-ai-rag', title: '阶段 4a（W9–W10 · v0.3）· 混合检索 RAG 与上下文压缩', detail: '文档切块 + 向量/BM25 混合召回 + Rerank 重排 + 长对话压缩与 Token 账本' },
      { id: 'code-ai-mcp', title: '阶段 4b（W11 · v0.3）· 自写标准 MCP Server 与权限隔离', detail: '按标准 MCP 协议暴露业务工具，做好 ACL 权限校验与防注入过滤' },
      { id: 'code-ai-eval', title: '阶段 5（W12–W14 · v1.0）· Trace 观测 + 自动化回归评测 + 上线', detail: '结合 2 年测试优势：pytest + LLM-as-a-Judge 评测流水线 + 云服务器公开 Demo' },
    ],
  },
  backend: {
    key: 'backend',
    title: 'AI 测试 / 大模型评测双投保底（2 年测试无缝升级）',
    stageTitle: 'AI 测试与大模型评测（上海 BOSS 稳妥跳板）',
    stageDetail: '接口自动化（Postman/JMeter/pytest）+ 大模型对话/幻觉/RAG 评测 + 线上排障故事',
    note: '上海 BOSS 直聘对专科+测试背景最友好的 AI 入口（中小 AI 公司 + 大厂 AI 外包项目），作为明年 3–4 月换工作稳底盘。',
    route: '/code/backend',
    topics: [
      { id: 'code-be-resume', title: '整理 2 年软件测试最硬经历 + 自建 AI 评测工具素材' },
      { id: 'code-be-qa-auto', title: '接口与性能测试复盘（Postman / JMeter / pytest 自动化）' },
      { id: 'code-be-eval-fw', title: '大模型评测方案设计（准确性 / 幻觉率 / 多轮稳定性 / 安全注入）' },
      { id: 'code-be-badcase', title: '构建评测数据集（Golden Set）与 Bad Case 归因闭环' },
      { id: 'code-be-mysql', title: 'MySQL 排查 / Redis 缓存 / Linux 日志与 Docker 基本功' },
      { id: 'code-be-resume-v1', title: '双投简历定稿（AI 测试评测岗 + 中小公司 Agent 开发岗）' },
    ],
  },
  frontend: {
    key: 'frontend',
    title: '前端（辅助 Demo 展示，按需）',
    stageTitle: '前端与 Demo 展示',
    stageDetail: '仅用于给 Agent v1.0 做可点开的交互展示界面，不抢主线时间',
    note: '按需勾选，不做主攻。',
    route: '/code/frontend',
    topics: [
      { id: 'code-fe-html', title: 'HTML 与语义化结构' },
      { id: 'code-fe-css', title: 'CSS 布局与响应式' },
      { id: 'code-fe-js', title: 'JavaScript 基础与异步（含 SSE 流式读取）' },
      { id: 'code-fe-ts', title: 'TypeScript 类型与泛型' },
      { id: 'code-fe-react', title: 'React 组件与状态管理' },
      { id: 'code-fe-router', title: '路由与数据请求' },
      { id: 'code-fe-build', title: '构建工具与工程化' },
    ],
  },
};
