import overviewMd from './00-总览与学习路线图.md?raw';
import stage1Md from './01-阶段一-Java17单文件调接口与JSON入门.md?raw';
import stage2Md from './02-阶段二-SpringBoot3与RestClient优雅收发JSON.md?raw';
import stage3Md from './03-阶段三-RabbitMQ替代Celery实现异步任务队列.md?raw';
import stage4Md from './04-阶段四-可靠性保障-ACK重试与死信队列.md?raw';
import stage5Md from './05-阶段五-任务状态追踪-Redis幂等与MySQL落库.md?raw';
import stage6Md from './06-阶段六-并发编排-定时调度与Docker上线.md?raw';

/** Java 17 服务端编程实战教程的章节元数据。
 *  正文就是本目录下的 7 份 Markdown 原文，构建期由 Vite 的 ?raw 内联进产物。
 */
export interface JavaTutorialChapter {
  id: string;
  /** 0 表示总览，其余为阶段序号 1~6。 */
  number: number;
  /** 章节短标签，用于章节切换与目录。 */
  label: string;
  /** 章节标题。 */
  title: string;
  /** 一句话说明。 */
  subtitle: string;
  /** Markdown 原文。 */
  source: string;
}

export const JAVA_TUTORIAL_CHAPTERS: JavaTutorialChapter[] = [
  {
    id: 'overview',
    number: 0,
    label: '总览',
    title: '总览与学习路线图',
    subtitle: '能力对照表、环境清单与 6 阶段打卡路线',
    source: overviewMd,
  },
  {
    id: 'stage-1',
    number: 1,
    label: '阶段一',
    title: 'Java 17 单文件调接口与 JSON 入门',
    subtitle: '不建 Maven 项目，用 JDK 单文件跑通 GET 与 POST',
    source: stage1Md,
  },
  {
    id: 'stage-2',
    number: 2,
    label: '阶段二',
    title: 'Spring Boot 3 与 RestClient',
    subtitle: 'Maven 工程 + RestClient + Jackson 自动收发 JSON',
    source: stage2Md,
  },
  {
    id: 'stage-3',
    number: 3,
    label: '阶段三',
    title: 'RabbitMQ 替代 Celery 实现异步任务队列',
    subtitle: '提交即返回 taskId，@RabbitListener 并发消费',
    source: stage3Md,
  },
  {
    id: 'stage-4',
    number: 4,
    label: '阶段四',
    title: '可靠性保障：ACK、重试与死信队列',
    subtitle: '指数退避重试 3 次，耗尽后进死信队列',
    source: stage4Md,
  },
  {
    id: 'stage-5',
    number: 5,
    label: '阶段五',
    title: '任务状态追踪与 Redis 幂等',
    subtitle: 'task_record 落库、重复投递不重复执行、Token 缓存',
    source: stage5Md,
  },
  {
    id: 'stage-6',
    number: 6,
    label: '阶段六',
    title: '并发编排、定时调度与 Docker 上线',
    subtitle: 'CompletableFuture 并发、@Scheduled 替代 Beat、一键起全套',
    source: stage6Md,
  },
];

export type { JavaTutorialChapter as JavaChapter };
