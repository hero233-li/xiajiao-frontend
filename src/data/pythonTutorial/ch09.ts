import type { TutorialChapter } from './types';

/** 第 9 章：RAG 进阶——切片、混合检索（向量 + BM25 + RRF）、Rerank。 */
export const CH09_RAG: TutorialChapter = {
  id: 'ch09-rag-advanced',
  number: 9,
  title: 'RAG 进阶：切片、混合检索与重排',
  subtitle: 'chunk 与 overlap、零依赖向量 + BM25 混合召回、RRF 融合、Rerank 精排',
  stage: 'AI 与 Agent 实战',
  goal: '把一堆文档切好块、建好索引，用混合检索召回并重排，让"检索不到"和"检索不准"两个问题同时改善。',
  estimatedMinutes: 90,
  sections: [
    {
      heading: '1. 切片：RAG 效果的上限在切块这一步',
      bullets: [
        '切块优先按文档结构（标题、段落、代码块），实在没有结构才按字数硬切。按句子切是最省事的起点。',
        '经验值：中文 300~800 字一块，overlap 取 10%~20%。块太小丢上下文，块太大语义被"平均化"，向量检索就模糊。',
        'overlap 的作用是防止关键句被切断，代价是索引变大、可能召回重复内容，所以不要设到 50%。',
        '每个 chunk 必须带 metadata：来源文件、序号、所属标题。没有 metadata 就没法溯源、没法在答案里给引用，也没法做增量更新。',
        '别把整篇文档塞成一块：既要 embedding 成本，也会让检索命中率断崖下跌。',
      ],
    },
    {
      heading: '2. 混合检索：向量抓语义，BM25 抓关键词',
      bullets: [
        '向量检索（稠密）擅长同义改写、语义相近，但对型号、报错码、人名这类专有名词经常不敏感。',
        'BM25（稀疏）就是经典的词频 + 逆文档频率打分，tf 饱和 + 长度归一化，专有名词和精确词命中极强，但不懂同义词。',
        '混合 = 两路各自召回 20~50 条，用 RRF（倒数排名融合）合并：score(d) = Σ 1/(k + rank)，k 一般取 60。',
        'RRF 只吃名次不吃原始分数，所以天然解决"向量分是 0.83、BM25 分是 12.4"这种量纲不可比的问题，比自己拍权重稳得多。',
        '分词影响很大：中文用单字只是最小可用方案，生产里换 jieba 或直接用模型自带 tokenizer。',
      ],
    },
    {
      heading: '3. Rerank 与拼上下文：把最相关的 3~5 条喂给模型',
      bullets: [
        '召回阶段追求不遗漏（top_k 大），重排阶段追求准确：用交叉编码器（如 bge-reranker）对 query + chunk 逐对打分，取最高的 3~5 条。',
        '没有 rerank 模型时可以先加简单特征：查询词覆盖率、精确短语是否命中、chunk 是否包含标题词。',
        '拼上下文要控预算：按 token 上限截断，每条前面加编号 [1][2]，并明确要求"只根据资料回答，没有就说不知道"。',
        '让模型输出引用编号，答案就能回溯到原文，出问题好排查。',
        '离线评测要看两个指标：召回率@k（该出现的 chunk 有没有进前 k）和最终答案命中率。没有评测就别说"效果变好了"。',
      ],
    },
  ],
  examples: [
    {
      title: '按句子切片 + overlap，并打印每块内容',
      description: '保存成 chunk.py 运行，重点看 chunk 数量与相邻块的重叠部分',
      code: `# chunk.py
SENTENCES = [
    "RAG 的第一步是把文档切成小块。",
    "块太小会丢上下文，块太大检索会不准。",
    "常用参数是 300 到 800 字，重叠 10% 到 20%。",
    "重叠是为了避免关键句被切断。",
    "切完之后要保留来源和序号，方便溯源。",
    "检索时先召回一批，再用 rerank 精排。",
]


def chunk_by_sentences(sents: list[str], size: int = 2, overlap: int = 1) -> list[str]:
    """每块取 size 句，相邻块重叠 overlap 句，保证不切断上下文。"""
    chunks: list[str] = []
    i = 0
    while i < len(sents):
        chunks.append("".join(sents[i:i + size]))
        if i + size >= len(sents):
            break
        i += size - overlap
    return chunks


chunks = chunk_by_sentences(SENTENCES)
print("句子数:", len(SENTENCES), "-> chunk 数:", len(chunks))
for idx, chunk in enumerate(chunks, 1):
    print(f"[{idx}] {chunk}")
`,
      expectedOutput: `句子数: 6 -> chunk 数: 5
[1] RAG 的第一步是把文档切成小块。块太小会丢上下文，块太大检索会不准。
[2] 块太小会丢上下文，块太大检索会不准。常用参数是 300 到 800 字，重叠 10% 到 20%。
[3] 常用参数是 300 到 800 字，重叠 10% 到 20%。重叠是为了避免关键句被切断。
[4] 重叠是为了避免关键句被切断。切完之后要保留来源和序号，方便溯源。
[5] 切完之后要保留来源和序号，方便溯源。检索时先召回一批，再用 rerank 精排。
`,
      runCmd: 'python3 chunk.py',
    },
    {
      title: '零依赖混合检索：TF 向量 + BM25 + RRF + 重排',
      description: '不装任何包就能跑通整套流程；生产里把 cosine 换成 embedding，把覆盖率换成 reranker',
      code: `# hybrid_retrieve.py
import math
import re
from collections import Counter

DOCS = {
    "d0": "asyncio 事件循环 驱动 协程",
    "d1": "httpx 异步 客户端 连接池 复用",
    "d2": "requests 阻塞 事件循环",
    "d3": "Semaphore 限制 并发 数量",
    "d4": "FastAPI Depends 依赖 注入",
}


def tokenize(text: str) -> list[str]:
    """零依赖分词：英文整词 + 中文单字（生产换 jieba 或模型 tokenizer）。"""
    return re.findall(r"[a-zA-Z_]+|\\d+|[\\u4e00-\\u9fff]", text.lower())


def cosine(query: str, doc: str) -> float:
    """用词频向量算余弦相似度，替代稠密向量检索。"""
    cq, cd = Counter(tokenize(query)), Counter(tokenize(doc))
    dot = sum(v * cd[k] for k, v in cq.items() if k in cd)
    nq = math.sqrt(sum(v * v for v in cq.values()))
    nd = math.sqrt(sum(v * v for v in cd.values()))
    return dot / (nq * nd) if nq and nd else 0.0


def bm25(query: str, docs: dict, k1: float = 1.5, b: float = 0.75) -> dict[str, float]:
    toks = {i: tokenize(t) for i, t in docs.items()}
    avgdl = sum(len(t) for t in toks.values()) / len(toks)
    df = Counter()
    for t in toks.values():
        df.update(set(t))
    n = len(docs)
    scores: dict[str, float] = {}
    for i, t in toks.items():
        tf = Counter(t)
        s = 0.0
        for term in tokenize(query):
            if term not in tf:
                continue
            idf = math.log(1 + (n - df[term] + 0.5) / (df[term] + 0.5))
            f = tf[term]
            s += idf * f * (k1 + 1) / (f + k1 * (1 - b + b * len(t) / avgdl))
        scores[i] = s
    return scores


def rank(scores: dict[str, float]) -> list[str]:
    return [i for i, s in sorted(scores.items(), key=lambda kv: (-kv[1], kv[0])) if s > 0]


query = "事件循环 阻塞"
vec_rank = rank({i: cosine(query, d) for i, d in DOCS.items()})
bm_rank = rank(bm25(query, DOCS))
print("向量召回排序:", vec_rank)
print("BM25 召回排序:", bm_rank)

# RRF：只看名次，k=60 平滑掉头部差异
rrf: Counter = Counter()
for ranklist in (vec_rank, bm_rank):
    for pos, doc_id in enumerate(ranklist, 1):
        rrf[doc_id] += 1 / (60 + pos)
fused = [i for i, _ in sorted(rrf.items(), key=lambda kv: -kv[1])]
print("RRF 融合排序:", fused)

# 重排：RRF 分 + 查询词覆盖率特征（生产换成 bge-reranker）
q_terms = set(tokenize(query))
final = {i: rrf[i] + 0.05 * len(q_terms & set(tokenize(DOCS[i]))) / len(q_terms) for i in fused}
for doc_id, score in sorted(final.items(), key=lambda kv: -kv[1]):
    print(f"final {doc_id} {score:.4f} {DOCS[doc_id]}")
`,
      expectedOutput: `向量召回排序: ['d2', 'd0']
BM25 召回排序: ['d2', 'd0']
RRF 融合排序: ['d2', 'd0']
final d2 0.0828 requests 阻塞 事件循环
final d0 0.0656 asyncio 事件循环 驱动 协程
`,
      runCmd: 'python3 hybrid_retrieve.py',
    },
  ],
  pitfalls: [
    '把整篇文档当一块塞进向量库：语义被平均化，检索什么都"有点像"，答案全是含糊的。先按结构或句子切，再补 overlap。',
    '只做向量检索：遇到报错码、型号、函数名就失灵。一定要同时跑 BM25，再把两路结果融合。',
    '把向量分和 BM25 分直接相加：一个在 0~1 之间、一个是十几的无上界分数，量纲不可比，结果全被 BM25 主导。用 RRF 按名次融合。',
    '上下文里没有答案时不给模型"说不知道"的许可，它就会编。提示词里明确"只根据资料回答"，并给出引用编号要求。',
  ],
  exercises: [
    {
      id: 'ch09-ex1',
      title: '带 metadata 的切片函数',
      prompt:
        '给定一份带标题的文档列表 docs = [{"title": "并发", "content": "第一句。第二句。第三句。"}, ...]，写一个函数切成 chunk 列表，每个 chunk 是 {"id": "并发#1", "title": ..., "text": ...}，并打印结果。',
      hint: '先用 content.split("。") 拆句子（过滤空串），补回句号，再按 size 句一块拼接；id 用 f"{title}#{序号}"。',
      solution: `DOCS = [
    {"title": "并发", "content": "asyncio 用事件循环。await 会交出控制权。阻塞调用要用 to_thread。"},
    {"title": "检索", "content": "向量抓语义。BM25 抓关键词。两路用 RRF 融合。"},
]


def split_chunks(docs: list[dict], size: int = 2) -> list[dict]:
    out: list[dict] = []
    for doc in docs:
        sents = [s + "。" for s in doc["content"].split("。") if s]
        for i in range(0, len(sents), size):
            text = "".join(sents[i:i + size])
            out.append({"id": f"{doc['title']}#{i // size + 1}", "title": doc["title"], "text": text})
    return out


for chunk in split_chunks(DOCS):
    print(chunk["id"], "|", chunk["title"], "|", chunk["text"])
`,
      explanation:
        '每个 chunk 带 id 和标题，检索命中后能直接溯源，也方便在提示词里拼 [1][2] 引用；标题还能在重排时当权重特征。',
    },
    {
      id: 'ch09-ex2',
      title: '自己实现 RRF 融合',
      prompt:
        '写 rrf_fuse(rankings, k=60) 接受若干路排序结果（每个是 doc_id 列表，可能重叠），返回按 RRF 分降序的 doc_id 列表；用两组排序验证一下融合后的顺序。',
      hint: '用一个 dict 累加 1 / (k + 名次)，名次从 1 开始；最后按分数降序排序，分数相同再按 doc_id 保证输出稳定。',
      solution: `def rrf_fuse(rankings: list[list[str]], k: int = 60) -> list[str]:
    scores: dict[str, float] = {}
    for ranking in rankings:
        for pos, doc_id in enumerate(ranking, 1):
            scores[doc_id] = scores.get(doc_id, 0.0) + 1 / (k + pos)
    return [d for d, _ in sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))]


vec = ["d2", "d0", "d3"]
bm = ["d0", "d2", "d4"]
print(rrf_fuse([vec, bm]))
print(rrf_fuse([vec, bm], k=1))
`,
      explanation:
        'RRF 只看名次：两路都排前面的文档自然得分最高，而且不需要把不同量纲的原始分做归一化，实现简单又稳定。',
    },
  ],
};
