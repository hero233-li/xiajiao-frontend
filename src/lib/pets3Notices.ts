/**
 * PETS-3 官网公告抓取：经同源 Nginx 代理（/pets-neea-notices）读取中国教育考试网
 * PETS 公告列表页，检测是否已发布最新一月 / 上半年报名通知。
 * 页面结构变化或代理不可用时抛错，由调用方优雅降级。
 */

/** 官网公告列表页（2027 上半年报名通知会先出现在这里）。 */
export const PETS3_NOTICE_INDEX_URL = 'https://pets.neea.edu.cn/html1/category/1507/1570-1.htm';
/** 同源代理路径，见 nginx.conf / nginx.apk.conf 的 /pets-neea-notices。 */
export const PETS3_NOTICES_PROXY_PATH = '/pets-neea-notices';
const PETS3_ORIGIN = 'https://pets.neea.edu.cn';

/** 该日期之前发布的公告不算「最新」一月 / 上半年报名通知。 */
export const LATEST_JAN_SIGNUP_MIN_DATE = '2026-12-01';
/** 判定为「一月 / 上半年报名通知」的标题关键词。 */
const LATEST_JAN_SIGNUP_KEYWORDS = ['报名', '上半年', '1月', '一月'] as const;

export interface Pets3Notice {
  title: string;
  url: string;
  /** YYYY-MM-DD；官网未标注日期时为空串。 */
  date: string;
}

export interface Pets3NoticesResult {
  notices: Pets3Notice[];
  latestJanSignup: Pets3Notice | null;
  /** 本次检测时间（ISO 字符串）。 */
  checkedAt: string;
}

function normalizeDate(raw: string): string {
  const match = raw.match(/(\d{4})\s*[-/年.]\s*(\d{1,2})\s*[-/月.]\s*(\d{1,2})/);
  if (!match) return '';
  const [, year, month, day] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function toAbsoluteUrl(href: string): string {
  if (!href) return PETS3_NOTICE_INDEX_URL;
  try {
    return new URL(href, PETS3_ORIGIN).toString();
  } catch {
    return PETS3_NOTICE_INDEX_URL;
  }
}

function cleanText(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim();
}

/** 从公告列表 HTML 解析公告条目（标题 / 链接 / 发布日期）。 */
export function parsePets3NoticesHtml(html: string): Pets3Notice[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const nameEls = Array.from(doc.querySelectorAll('[id="ReportIDname"]'));
  const dateEls = Array.from(doc.querySelectorAll('[id="ReportIDIssueTime"]'));
  const notices: Pets3Notice[] = [];
  const seen = new Set<string>();

  nameEls.forEach((nameEl, index) => {
    const anchor = nameEl.querySelector('a') ?? nameEl.closest('a');
    const title = cleanText(
      anchor?.getAttribute('title') ?? anchor?.textContent ?? nameEl.textContent,
    );
    if (!title) return;
    const href = anchor?.getAttribute('href') ?? '';
    const scope = nameEl.closest('li, tr, dl, p, article') ?? nameEl.parentElement;
    const dateEl = scope?.querySelector('[id="ReportIDIssueTime"]') ?? dateEls[index] ?? null;
    const date = normalizeDate(cleanText(dateEl?.textContent));
    const url = toAbsoluteUrl(href.trim());
    const dedupeKey = `${url}|${title}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    notices.push({ title, url, date });
  });

  return notices;
}

/** 是否为「最新一月 / 上半年报名通知」。 */
export function isLatestJanSignupNotice(notice: Pets3Notice): boolean {
  if (!notice.date || notice.date < LATEST_JAN_SIGNUP_MIN_DATE) return false;
  return LATEST_JAN_SIGNUP_KEYWORDS.some((keyword) => notice.title.includes(keyword));
}

/**
 * 抓取官网公告并检测最新一月 / 上半年报名通知。
 * HTTP 非 2xx 或网络失败时抛错，由页面降级提示。
 */
export async function fetchPets3Notices(): Promise<Pets3NoticesResult> {
  const response = await fetch(PETS3_NOTICES_PROXY_PATH, {
    cache: 'no-cache',
    headers: { Accept: 'text/html,application/xhtml+xml' },
  });
  if (!response.ok) {
    throw new Error(`官网公告抓取失败（HTTP ${response.status}）`);
  }
  const html = await response.text();
  const notices = parsePets3NoticesHtml(html).sort((a, b) => {
    if (a.date === b.date) return 0;
    return a.date < b.date ? 1 : -1;
  });
  return {
    notices,
    latestJanSignup: notices.find(isLatestJanSignupNotice) ?? null,
    checkedAt: new Date().toISOString(),
  };
}
