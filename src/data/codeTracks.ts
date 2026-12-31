export interface TrackTopic {
  id: string;
  title: string;
  detail?: string;
}

export interface CodeTrackDef {
  key: 'frontend' | 'backend' | 'ai' | 'python';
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
  python: {
    key: 'python',
    title: 'Python 提升（脚本级 → 后端 / Agent 工程级补课清单）',
    stageTitle: 'Python 工程级补课（从会写脚本到能交付后端）',
    stageDetail:
      '类型注解与工程环境 → Pydantic / asyncio / FastAPI 后端底座 → RAG 与 Agent 核心骨架 → 可观测性评测 → 准生产级交付',
    note: '按顺序勾选：先补工程基本功（1–3），再做后端能力（4–6），最后攻 Agent 与上线交付（7–10）；每个专题都以「能写进简历的产出物」为验收标准。',
    route: '/backend/python',
    topics: [
      {
        id: 'py-oop-typing',
        title: '面向对象与类型注解（Class / dataclass / 继承与组合 / Type Hints）',
        detail:
          '掌握 class、__init__、dataclass、继承与组合的取舍，以及 typing 模块：Optional、Union、Literal、Protocol、泛型 TypeVar；让 IDE 与 mypy 能真正帮你查错。',
      },
      {
        id: 'py-error-logging',
        title: '异常处理体系与结构化日志（自定义业务异常 + logging 替代 print）',
        detail:
          '搭自定义业务异常层级、划清 try/except/finally 的精准边界（不吞异常、不裸 except）；用 logging 输出结构化日志，固定带时间、级别、trace_id，替代散落的 print。',
      },
      {
        id: 'py-env-git-test',
        title: '现代 Python 工程环境与测试（uv/venv + Git 协作 + .env + pytest + Docker）',
        detail:
          '用 uv 或 venv 做依赖与锁版本、Git 分支与 PR 协作流程；配置用 .env + pydantic-settings 做环境隔离；pytest 写单测并 mock 外部依赖；Docker / docker-compose 打包运行。',
      },
      {
        id: 'py-pydantic',
        title: 'Pydantic v2 数据校验与结构化输出',
        detail:
          '用 BaseModel / Field / field_validator 做接口入参与 Tool 参数校验；约束 LLM 输出 JSON 结构，校验失败时把错误信息回传模型自纠错重试。',
      },
      {
        id: 'py-asyncio-httpx',
        title: '异步并发编程（asyncio 事件循环 + asyncio.gather + httpx.AsyncClient）',
        detail:
          '吃透事件循环与 async/await；用 asyncio.gather 搭配 Semaphore 做并发控制；httpx.AsyncClient 连接池 + 超时 + 指数退避重试，实现多工具并发调用。',
      },
      {
        id: 'py-fastapi-sse',
        title: 'FastAPI 后端接口与 SSE 流式输出',
        detail:
          '路由分层、依赖注入 Depends、统一异常处理与中间件；用 StreamingResponse 实现 SSE 实时推送，输出流式 token 与状态事件（工具调用、结束标记）。',
      },
      {
        id: 'py-rag-advanced',
        title: '高级 RAG 工程实战（向量库 → 混合检索 → 精排）',
        detail:
          '选型 Pgvector / Qdrant / Milvus / Chroma；做父子分块与语义切片、Query 改写、向量 + BM25 混合检索召回，再接 BGE-Reranker 精排提升命中率。',
      },
      {
        id: 'py-agent-core',
        title: 'Agent 工程核心骨架（对齐 namiai.tech 体系）',
        detail:
          '最小 Agent Loop、Tool Calling 与参数自纠错、权限边界与危险操作拦截、上下文压缩与 Token 账本、Skills、MCP Server/Client、子 Agent / 多 Agent、Planning、Memory、Steer / Follow-up 队列、沙箱隔离原理；手写 GPT-2/LLaMA 训练先跳过。',
      },
      {
        id: 'py-observability-eval',
        title: '可观测性与自动化评测（Trace + Golden Dataset + LLM-as-a-Judge）',
        detail:
          '用 Langfuse 或自建结构化 Trace 日志追踪每次请求的 Token、耗时与工具调用链；维护 30–50 条 Golden Dataset 跑自动化评测脚本，并用 LLM-as-a-Judge 做回归，防止迭代退化。',
      },
      {
        id: 'py-prod-project',
        title: '准生产级项目交付与算法手感',
        detail:
          '把项目做成可交互 Web 界面；补齐重试、参数自纠错、最大步数防死循环、超时限流兜底；准备优化前后量化对比数据、架构图与踩坑讲稿；同时保持 LeetCode 高频手写题感。',
      },
    ],
  },
};
