import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { KeyRound, Mic, PhoneOff, RefreshCw, ShieldAlert, Sparkles, Volume2, WifiOff } from 'lucide-react';
import { MediaPickerSheet, type MediaChoice } from '../components/MediaPickerSheet';
import { DSH_IS_SAME_ORIGIN, DSH_WEB_URL } from '../lib/dsh';
import { fetchDshLaunchUrl, getCachedDshLaunchUrl } from '../lib/dshAuth';

type DshState = 'checking' | 'ready' | 'auth' | 'offline';

type NativeMediaBridge = {
  openAlbum?: () => void;
  openCamera?: () => void;
};

type NativePhoneBridge = {
  startVoiceListening?: () => void;
  stopVoiceMode?: () => void;
  speakReply?: (text: string) => void;
};

type PhoneNativeEvent = {
  type: string;
  text?: string;
  code?: number;
};

type PhonePhase = 'connecting' | 'listening' | 'processing' | 'thinking' | 'speaking' | 'error';

type MediaShellWindow = Window & {
  __xiajiaoMediaShell?: boolean;
  __xiajiaoMediaSheetOpen?: () => void;
  __xiajiaoMediaChoiceHandler?: (choice: MediaChoice) => void;
  __xiajiaoMediaBridgeAvailable?: (choice: MediaChoice) => boolean;
  __xiajiaoCallMediaBridge?: (choice: MediaChoice) => boolean;
  __xiajiaoApkPhoneToggle?: () => void;
  __xiajiaoPhoneBack?: () => void;
  __xiajiaoPhoneNativeEvent?: (event: PhoneNativeEvent) => void;
  XiaojiaoAndroid?: NativeMediaBridge & NativePhoneBridge;
  XiajiaoAndroid?: NativeMediaBridge & NativePhoneBridge;
};

const SIDEBAR_MORE_LABELS = ['插件', '插件市场', '自动化任务', '灵枢', '上下文洞察', 'Kit'];

const waitForPhone = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function speechTextFromMarkdown(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, ' 代码已省略。 ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/[*_~>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findVisibleOpenSidebarButton(doc: Document, win: Window) {
  return Array.from(doc.querySelectorAll<HTMLButtonElement>('button[aria-label="打开侧边栏"]'))
    .find((button) => {
      const rect = button.getBoundingClientRect();
      const style = win.getComputedStyle(button);
      return rect.width > 0
        && rect.height > 0
        && style.display !== 'none'
        && style.visibility !== 'hidden'
        && !button.disabled;
    }) ?? null;
}

function ensureNewChatButton(doc: Document) {
  if (!doc.body || doc.getElementById('xiajiao-apk-new-chat')) return;
  const button = doc.createElement('button');
  button.id = 'xiajiao-apk-new-chat';
  button.type = 'button';
  button.setAttribute('aria-label', '新建会话');
  button.title = '新建会话';
  button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  button.addEventListener('click', () => {
    const newSession = doc.querySelector<HTMLButtonElement>(
      '[data-shortcut-modal="sidebar"] button[aria-label="新建会话"]:not([disabled])',
    );
    if (newSession) {
      newSession.click();
      return;
    }
    doc.querySelector<HTMLButtonElement>(
      '[data-shortcut-modal="sidebar"] button[aria-label="新建会话"]',
    )?.click();
  });
  doc.body.appendChild(button);
}

function ensurePhoneButton(doc: Document, win: Window) {
  if (!doc.body || doc.getElementById('xiajiao-apk-phone')) return;
  const button = doc.createElement('button');
  button.id = 'xiajiao-apk-phone';
  button.type = 'button';
  button.setAttribute('aria-label', '电话模式');
  button.title = '电话模式';
  button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z"/></svg>';
  button.addEventListener('click', () => {
    const parentWindow = win.parent as Window & { __xiajiaoApkPhoneToggle?: () => void };
    parentWindow.__xiajiaoApkPhoneToggle?.();
  });
  doc.body.appendChild(button);
}

function syncDeleteDialogOverlay(doc: Document, win: Window) {
  const frame = win.frameElement as HTMLElement | null;
  const outerDoc = frame?.ownerDocument;
  const outerWin = outerDoc?.defaultView;
  if (!frame || !outerDoc || !outerWin) return;

  const open =
    !frame.closest('section[aria-hidden="true"]') &&
    Boolean(doc.querySelector('.dsham_sidebarCardRoot'));
  outerDoc.body?.classList.toggle('xiaojiao-apk-delete-open', open);
  if (!open) return;

  const rect = frame.getBoundingClientRect();
  // 确认弹窗虽然位于 DSH iframe 内，但要按 APK 的外层视口居中，
  // 并把 DSH 内的蒙层延展到外层底部导航区域。
  doc.documentElement.style.setProperty(
    '--xiajiao-delete-center-x',
    `${outerWin.innerWidth / 2 - rect.left}px`,
  );
  doc.documentElement.style.setProperty(
    '--xiajiao-delete-center-y',
    `${outerWin.innerHeight / 2 - rect.top}px`,
  );
}

function installDshMobileUi(doc: Document, win: Window) {
  if (doc.documentElement.dataset.xiajiaoApkUi === '1') return;
  doc.documentElement.dataset.xiajiaoApkUi = '1';

  const hiddenMenuLabels = ['复制会话为 Markdown', '下载 Session 日志'];
  const sidebarPanelButton = (label: string) =>
    Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-shortcut-modal="sidebar"] button[aria-label]'))
      .find((button) => button.getAttribute('aria-label') === label) ?? null;

  // 侧边栏的六个插件/功能入口收进「更多」菜单。
  const enhanceMoreMenu = () => {
    doc.querySelectorAll<HTMLElement>('[role="menu"]').forEach((menu) => {
      if (menu.dataset.xiajiaoMoreCombined === '1') return;
      if (!(menu.textContent ?? '').includes('浏览更多插件')) return;
      const templateButton = menu.querySelector<HTMLButtonElement>('button[role="menuitem"]');
      const templateWrap = templateButton?.parentElement;
      const templateLabel = templateButton
        ? Array.from(templateButton.querySelectorAll<HTMLElement>('span'))
          .find((span) => (span.textContent ?? '').trim() === '浏览更多插件')
        : null;
      const templateIcon = templateButton?.querySelector<SVGElement>('svg')?.parentElement;
      if (!templateWrap || !templateButton || !templateLabel || !templateIcon) return;

      const group = doc.createElement('div');
      group.dataset.xiajiaoMoreItems = '1';
      SIDEBAR_MORE_LABELS.forEach((label) => {
        const source = sidebarPanelButton(label);
        if (!source) return;
        const wrap = templateWrap.cloneNode(true) as HTMLElement;
        const button = wrap.querySelector<HTMLButtonElement>('button[role="menuitem"]');
        if (!button) return;
        const labelNode = Array.from(button.querySelectorAll<HTMLElement>('span'))
          .find((span) => (span.textContent ?? '').trim() === '浏览更多插件');
        const iconNode = button.querySelector<SVGElement>('svg')?.parentElement;
        if (!labelNode || !iconNode) return;
        const sourceIcon = source.querySelector<SVGElement>('svg');
        labelNode.textContent = label;
        button.setAttribute('aria-label', label);
        if (sourceIcon) iconNode.innerHTML = sourceIcon.outerHTML;
        button.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          const more = doc.querySelector<HTMLButtonElement>(
            '[data-shortcut-modal="sidebar"] button[aria-label="更多"]',
          );
          more?.click();
          win.setTimeout(() => {
            sidebarPanelButton(label)?.click();
          }, 0);
        });
        group.appendChild(wrap);
      });
      if (!group.children.length) return;
      templateWrap.parentElement?.insertBefore(group, templateWrap);
      menu.dataset.xiajiaoMoreCombined = '1';
    });
  };

  const decorateTurnElapsed = () => {
    doc.querySelectorAll<HTMLElement>('[data-turn-tail]').forEach((tail) => {
      const turn = tail.dataset.turnTail;
      if (!turn) return;
      const processText =
        doc.querySelector<HTMLElement>(
          `[data-chat-flow-kind="turn-process"][data-chat-turn="${turn}"] button[data-turn-process]`,
        )?.textContent ?? '';
      const elapsed = processText.match(/\d+\s*(?:小时|分|秒)/g)?.join('');
      if (!elapsed) return;
      const actions = tail.querySelector<HTMLElement>('[data-clock="end"]');
      const info = actions?.querySelector<HTMLElement>('[class*="endInfo"]') ?? actions;
      if (!info) return;
      let label = info.querySelector<HTMLElement>('[data-xiajiao-turn-elapsed]');
      if (!label) {
        label = doc.createElement('span');
        label.dataset.xiajiaoTurnElapsed = '1';
        label.style.fontSize = '12px';
        label.style.lineHeight = '1';
        label.style.whiteSpace = 'nowrap';
        label.style.fontVariantNumeric = 'tabular-nums';
        info.appendChild(label);
      }
      const text = `本次会话耗时：${elapsed}`;
      if (label.textContent !== text) label.textContent = text;
    });
  };

  // DSH 思考行默认是「鲸鱼图标 + 文字末尾三个点」。在 APK 里保留它的用时文案，
  // 改成不旋转的圆环进度，三个点不再闪烁。
  const decorateThinkingIndicator = () => {
    doc.querySelectorAll<HTMLElement>('[data-chat-running="true"]').forEach((running) => {
      const content = running.querySelector<HTMLElement>('[class*="_runningContent"]');
      if (!content) return;

      let indicator = running.querySelector<HTMLElement>('.xiaojiao-thinking-indicator');
      if (!indicator) {
        indicator = doc.createElement('span');
        indicator.className = 'xiaojiao-thinking-indicator';
        indicator.setAttribute('aria-hidden', 'true');
        indicator.innerHTML =
          '<svg class="xiaojiao-thinking-ring" viewBox="0 0 24 24" aria-hidden="true">' +
            '<circle class="xiaojiao-thinking-ring-track" cx="12" cy="12" r="9"></circle>' +
            '<circle class="xiaojiao-thinking-ring-arc" cx="12" cy="12" r="9" pathLength="100"></circle>' +
          '</svg>' +
          '<span class="xiaojiao-thinking-label"></span>';
        content.appendChild(indicator);
      }

      const source = running.querySelector<HTMLElement>('[class*="_runningText"]');
      const primaryText = source?.querySelector<HTMLElement>(
        '[class*="_content"] [class*="_text"]:not([data-shimmer-text])',
      );
      const rawText = (primaryText?.textContent ?? source?.textContent ?? '')
        .replace(/[\s.·…]+$/g, '');
      const label = indicator.querySelector<HTMLElement>('.xiaojiao-thinking-label');
      const text = rawText || '深度求索中';
      if (label && label.textContent !== text) label.textContent = text;
    });
  };

  // 图片上传时 DSH 只在底部画一条细进度条；改用缩略图正中的圆环进度。
  // 细进度条保留布局但不可见，以便继续读取它的实际宽度来刷新圆环。
  let uploadFrame = 0;
  const syncUploadProgress = () => {
    uploadFrame = 0;
    let active = false;
    doc
      .querySelectorAll<HTMLElement>('[class*="_imageItem"] button[class*="_thumbnail"][aria-busy="true"]')
      .forEach((thumbnail) => {
        active = true;
        const item = thumbnail.closest<HTMLElement>('[class*="_imageItem"]');
        const track = item?.querySelector<HTMLElement>('[class*="_progressTrack"]');
        const bar = item?.querySelector<HTMLElement>('[class*="_progressBar"]');
        const trackWidth = track?.getBoundingClientRect().width ?? 0;
        const barWidth = bar?.getBoundingClientRect().width ?? 0;
        const ratio = trackWidth > 0 ? barWidth / trackWidth : 0;
        const percent = Math.max(6, Math.min(100, Math.round(ratio * 100)));
        thumbnail.style.setProperty('--xiaojiao-upload-progress', `${percent}%`);
      });
    if (active) uploadFrame = win.requestAnimationFrame(syncUploadProgress);
  };
  const startUploadProgress = () => {
    if (!uploadFrame) uploadFrame = win.requestAnimationFrame(syncUploadProgress);
  };

  let scheduled = 0;
  const hideMenuItems = () => {
    scheduled = 0;
    syncDeleteDialogOverlay(doc, win);
    decorateThinkingIndicator();
    startUploadProgress();
    doc.querySelectorAll<HTMLElement>('[role="menuitem"]').forEach((item) => {
      const text = (item.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (hiddenMenuLabels.some((label) => text.includes(label))) {
        item.style.setProperty('display', 'none', 'important');
        return;
      }
      // 「更多会话视图」菜单里只保留插件入口，隐藏额外的上下文/编队视图。
      const menu = item.closest<HTMLElement>('[role="menu"]');
      if (menu?.textContent?.includes('浏览更多插件') && (text === '上下文' || text === '编队')) {
        item.style.setProperty('display', 'none', 'important');
      }
    });
    doc.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
      if ((button.textContent ?? '').includes('子智能体后台任务会话面板')) {
        button.style.setProperty('display', 'none', 'important');
      }
    });
    enhanceMoreMenu();
    decorateTurnElapsed();
  };
  const scheduleHide = () => {
    if (scheduled) return;
    scheduled = win.requestAnimationFrame(hideMenuItems);
  };
  const observer = new MutationObserver(scheduleHide);
  observer.observe(doc.body ?? doc.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-busy'],
  });
  hideMenuItems();

  let startX = 0;
  let startY = 0;
  let startAt = 0;
  let tracking = false;
  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length !== 1) {
      tracking = false;
      return;
    }
    const touch = event.touches[0];
    tracking = true;
    startX = touch.clientX;
    startY = touch.clientY;
    startAt = Date.now();
  };
  const onTouchMove = (event: TouchEvent) => {
    if (!tracking) return;
    if (event.touches.length !== 1) {
      tracking = false;
      return;
    }
    const touch = event.touches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    // 明显以纵向滚动为主时放弃手势；确认是向右横滑后阻止页面横向滚动。
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
      tracking = false;
      return;
    }
    if (dx > 12 && dx > Math.abs(dy) && event.cancelable) {
      event.preventDefault();
    }
  };
  const onTouchEnd = (event: TouchEvent) => {
    if (!tracking) return;
    tracking = false;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (dx < 64 || Math.abs(dy) > dx * 0.8 || Date.now() - startAt > 800) return;
    const button = findVisibleOpenSidebarButton(doc, win);
    if (!button) return;
    event.preventDefault();
    button.click();
  };
  const onTouchCancel = () => {
    tracking = false;
  };
  doc.addEventListener('touchstart', onTouchStart, { passive: true });
  doc.addEventListener('touchmove', onTouchMove, { passive: false });
  doc.addEventListener('touchend', onTouchEnd, { passive: false });
  doc.addEventListener('touchcancel', onTouchCancel, { passive: true });
}

export function AiPage({ active = true }: { active?: boolean }) {
  const cachedUrl = getCachedDshLaunchUrl();
  const [state, setState] = useState<DshState>(() =>
    !DSH_IS_SAME_ORIGIN || cachedUrl ? 'ready' : 'checking',
  );
  const [token, setToken] = useState('');
  const [authError, setAuthError] = useState('');
  const [launchUrl, setLaunchUrl] = useState<string | null>(cachedUrl);
  const [autoError, setAutoError] = useState('');
  const [mediaSheetOpen, setMediaSheetOpen] = useState(false);
  const isApkShell = import.meta.env.MODE === 'apk';
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phonePhase, setPhonePhase] = useState<PhonePhase>('connecting');
  const [phoneHint, setPhoneHint] = useState('');
  const [phoneHeard, setPhoneHeard] = useState('');
  const [phoneAnswer, setPhoneAnswer] = useState('');
  const phoneOpenRef = useRef(false);
  const phoneSessionRef = useRef(0);
  const openMediaSheet = useCallback(() => setMediaSheetOpen(true), []);
  const closeMediaSheet = useCallback(() => setMediaSheetOpen(false), []);

  // 直接从顶层 APK 页面注入样式，不依赖 DSH 插件缓存是否刷新。
  const applyDshFrameStyles = useCallback(() => {
    if (!isApkShell) return;
    try {
      const iframe = iframeRef.current;
      const doc = iframe?.contentDocument;
      const win = iframe?.contentWindow;
      if (!doc?.head || !win) return;
      if (!doc.getElementById('xiajiao-apk-hide-stats')) {
        const style = doc.createElement('style');
        style.id = 'xiajiao-apk-hide-stats';
        style.textContent = [
          '[data-dsh-boot]{display:none !important;}',
          '[data-step-process],[data-turn-process-member],[data-turn-process-inline],[data-chat-flow-kind="turn-process"]{display:none !important;}',
          'button[aria-label="好的回答"],button[aria-label="有问题的回答"],button[aria-label="取消标记"],button[aria-label="在上下文视图中查看此轮"]{display:none !important;}',
          '[data-composer-stat="usage"]{display:none !important;}',
          '[data-composer-dock] > span[style*="--dsh-context"]{display:none !important;}',
          '[data-composer-dock] > span:has(> button[aria-haspopup="dialog"][aria-label*="上下文已用"]){display:none !important;}',
          '[data-composer-placeholder] > span{display:none !important;}',
          '[data-composer-placeholder]::after{content:"发消息";display:block;}',
          '[data-conversation-tabs]{display:none !important;}',
          'div:has(> [data-conversation-tabs]){display:none !important;}',
          'button[aria-label="更多会话视图"]{display:none !important;}',
          'button[aria-label="打开右侧边栏"],button[aria-label="收起右侧边栏"]{display:none !important;}',
          '[data-rightbar-col]{display:none !important;}',
          'button[aria-label="更多操作"]{display:none !important;}',
          'header:has([data-conversation-tabs]){min-height:0 !important;padding-bottom:0 !important;}',
          '[data-shortcut-modal="sidebar"] button[aria-label="插件"],' +
            '[data-shortcut-modal="sidebar"] button[aria-label="插件市场"],' +
            '[data-shortcut-modal="sidebar"] button[aria-label="自动化任务"],' +
            '[data-shortcut-modal="sidebar"] button[aria-label="灵枢"],' +
            '[data-shortcut-modal="sidebar"] button[aria-label="上下文洞察"],' +
            '[data-shortcut-modal="sidebar"] button[aria-label="Kit"]{display:none !important;}',
          '[data-shortcut-modal="sidebar"] button[aria-label^="从侧边栏取消固定"]{display:none !important;}',
          '[data-shortcut-modal="sidebar"] > [data-window-drag="true"]{display:none !important;}',
          'div[class*="composerSeat"]{will-change:auto !important;}',
          'span[class*="crumb"]{display:none !important;}',
          'div:has(> button[aria-label^="选择模型"]){position:fixed !important;top:10px !important;left:48px !important;z-index:40 !important;}',
          'div:has(> button[aria-label^="选择模型"]) > button[aria-label^="选择模型"]{height:30px !important;border-radius:999px !important;}',
          '#xiajiao-apk-new-chat{position:fixed !important;top:11px !important;right:12px !important;z-index:40 !important;width:28px !important;height:28px !important;display:flex !important;align-items:center !important;justify-content:center !important;padding:0 !important;border:0 !important;border-radius:8px !important;background:transparent !important;color:var(--dsw-alias-label-secondary,currentColor) !important;cursor:pointer !important;-webkit-tap-highlight-color:transparent !important;}',
          '#xiajiao-apk-new-chat:active{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12)) !important;}',
          '#xiajiao-apk-new-chat svg{width:18px !important;height:18px !important;}',
          'html:has([data-shortcut-modal="sidebar"][aria-modal="true"]) #xiajiao-apk-new-chat{display:none !important;}',
          '#xiajiao-apk-phone{position:fixed !important;top:11px !important;right:72px !important;z-index:40 !important;width:28px !important;height:28px !important;display:flex !important;align-items:center !important;justify-content:center !important;padding:0 !important;border:0 !important;border-radius:8px !important;background:transparent !important;color:var(--dsw-alias-label-secondary,currentColor) !important;cursor:pointer !important;-webkit-tap-highlight-color:transparent !important;}',
          '#xiajiao-apk-phone:active{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12)) !important;}',
          '#xiajiao-apk-phone svg{width:18px !important;height:18px !important;}',
          'html:has([data-shortcut-modal="sidebar"][aria-modal="true"]) #xiajiao-apk-phone{display:none !important;}',
          'html:has([data-shortcut-modal="sidebar"][aria-modal="true"]) div:has(> button[aria-label^="选择模型"]){visibility:hidden !important;}',
          // 删除会话确认框：按 APK 外层视口居中，并使用豆包风格的确认卡片。
          '.dsham_sidebarCardRoot{z-index:1300 !important;pointer-events:auto !important;}',
          '.dsham_sidebarCardBackdrop{background:rgba(32,38,45,.42) !important;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);}',
          '.dsham_sidebarCard{left:var(--xiajiao-delete-center-x,50%) !important;top:var(--xiajiao-delete-center-y,50%) !important;transform:translate(-50%,-50%) !important;width:248px !important;min-width:0 !important;max-width:calc(100vw - 24px) !important;padding:22px 16px 0 !important;gap:10px !important;border-radius:18px !important;background:#fff !important;color:#1f2329 !important;box-shadow:0 0 0 .5px rgba(0,0,0,.08),0 18px 48px rgba(0,0,0,.22) !important;text-align:center !important;overflow:hidden !important;}',
          '.dsham_sidebarCardTitle{font-size:17px !important;line-height:24px !important;font-weight:700 !important;color:#1f2329 !important;text-align:center !important;margin:0 !important;}',
          '.dsham_sidebarCardDesc{font-size:13px !important;line-height:19px !important;color:#6b7280 !important;text-align:center !important;margin:0 !important;padding:0 2px !important;}',
          '.dsham_sidebarCardFooter{display:flex !important;width:auto !important;margin:8px -16px 0 !important;padding:0 !important;gap:0 !important;border-top:1px solid #eceff3 !important;align-items:stretch !important;justify-content:stretch !important;}',
          '.dsham_sidebarCardBtn{flex:1 1 0 !important;width:auto !important;height:48px !important;padding:0 !important;border:0 !important;border-radius:0 !important;background:transparent !important;font-size:15px !important;font-weight:500 !important;line-height:48px !important;color:#1f2329 !important;box-shadow:none !important;cursor:pointer !important;}',
          '.dsham_sidebarCardBtn+.dsham_sidebarCardBtn{border-left:1px solid #eceff3 !important;}',
          '.dsham_sidebarCardBtnDanger{color:#ff3b30 !important;}',
          '.dsham_sidebarCardBtn:active{background:rgba(0,0,0,.04) !important;}',
          '.pI_x6G_overlayLayer:has(.dsham_sidebarCardRoot){z-index:80 !important;}',
          // 消息图片上传：正中的圆环进度替换底部细进度条。
          '[class*="_imageItem"] [class*="_progressTrack"]{visibility:hidden !important;opacity:0 !important;pointer-events:none !important;}',
          '[class*="_imageItem"] button[class*="_thumbnail"][aria-busy="true"]{position:relative !important;isolation:isolate !important;}',
          '[class*="_imageItem"] button[class*="_thumbnail"][aria-busy="true"]::before{content:"";position:absolute;inset:0;z-index:1;border-radius:inherit;background:rgba(15,20,28,.34);pointer-events:none;}',
          '[class*="_imageItem"] button[class*="_thumbnail"][aria-busy="true"]::after{content:"";position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;z-index:2;border-radius:50%;pointer-events:none;background:conic-gradient(from -90deg,#fff 0 var(--xiaojiao-upload-progress,6%),rgba(255,255,255,.36) var(--xiaojiao-upload-progress,6%) 100%);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 3.2px),#000 calc(100% - 2.6px));mask:radial-gradient(farthest-side,transparent calc(100% - 3.2px),#000 calc(100% - 2.6px));}',
          // 思考状态：圆环进度（只填充，不旋转）替换鲸鱼图标和文字末尾三个点。
          '[data-chat-running="true"] [class*="_runningIcon"],[data-chat-running="true"] [class*="_runningText"]{display:none !important;}',
          '.xiaojiao-thinking-indicator{display:inline-flex !important;align-items:center !important;gap:7px !important;min-height:18px !important;color:#4e6ef2 !important;}',
          '.xiaojiao-thinking-ring{display:block !important;width:16px !important;height:16px !important;flex:none !important;overflow:visible !important;transform:rotate(-90deg) !important;}',
          '.xiaojiao-thinking-ring-track{fill:none;stroke:rgba(78,110,242,.22);stroke-width:2.4;}',
          '.xiaojiao-thinking-ring-arc{fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100;animation:xiaojiao-thinking-progress 2.4s cubic-bezier(.4,0,.2,1) infinite;}',
          '@keyframes xiaojiao-thinking-progress{0%{stroke-dashoffset:100;opacity:.45}12%{opacity:1}70%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:0;opacity:0}}',
          '.xiaojiao-thinking-label{display:inline-block !important;font:inherit !important;color:currentColor !important;white-space:nowrap !important;}',
        ].join('');
        doc.head.appendChild(style);
      }
      installDshMobileUi(doc, win);
      ensureNewChatButton(doc);
      ensurePhoneButton(doc, win);
    } catch {
      /* 仅在 APK 同源 iframe 中生效。 */
    }
  }, [isApkShell]);

  const closePhoneMode = useCallback(() => {
    phoneOpenRef.current = false;
    phoneSessionRef.current += 1;
    setPhoneOpen(false);
    setPhonePhase('connecting');
    setPhoneHint('');
    setPhoneHeard('');
    setPhoneAnswer('');
    try {
      (window as MediaShellWindow).XiajiaoAndroid?.stopVoiceMode?.();
    } catch {
      // 页面销毁或调试环境没有原生桥时忽略。
    }
  }, []);

  const requestPhoneListening = useCallback((hint = '') => {
    if (!phoneOpenRef.current) return;
    const bridge = (window as MediaShellWindow).XiajiaoAndroid;
    if (typeof bridge?.startVoiceListening !== 'function') {
      setPhonePhase('error');
      setPhoneHint('当前 APK 不支持语音输入，请更新到新版后重试。');
      return;
    }
    setPhonePhase('connecting');
    setPhoneHint(hint || '正在准备麦克风…');
    try {
      bridge.startVoiceListening();
    } catch {
      setPhonePhase('error');
      setPhoneHint('无法启动麦克风，请重试。');
    }
  }, []);

  const startPhoneMode = useCallback(() => {
    if (phoneOpenRef.current) return;
    const bridge = (window as MediaShellWindow).XiajiaoAndroid;
    phoneOpenRef.current = true;
    phoneSessionRef.current += 1;
    setPhoneOpen(true);
    setPhoneHeard('');
    setPhoneAnswer('');
    setPhoneHint('');
    if (
      typeof bridge?.startVoiceListening !== 'function'
      || typeof bridge?.speakReply !== 'function'
    ) {
      setPhonePhase('error');
      setPhoneHint('当前 APK 还不支持电话模式，请更新到新版后重试。');
      return;
    }
    const doc = iframeRef.current?.contentDocument;
    if (doc?.querySelector('[data-chat-running="true"]')) {
      setPhonePhase('error');
      setPhoneHint('AI 正在回复上一条消息，请稍后再试。');
      return;
    }
    requestPhoneListening();
  }, [requestPhoneListening]);

  const sendPhoneTextToDsh = useCallback(async (text: string, session: number) => {
    const isCurrent = () => phoneOpenRef.current && phoneSessionRef.current === session;
    const iframe = iframeRef.current;
    const doc = iframe?.contentDocument;
    const win = iframe?.contentWindow;
    if (!doc || !win) throw new Error('AI 页面尚未准备好，请稍后再试。');
    if (doc.querySelector('[data-chat-running="true"]')) {
      throw new Error('AI 正在回复上一条消息，请稍后再试。');
    }
    const editor = doc.querySelector<HTMLElement>('[contenteditable="true"][role="textbox"]');
    if (!editor) throw new Error('找不到输入框，请刷新页面后重试。');

    const assistantBefore = Array.from(
      doc.querySelectorAll<HTMLElement>('[data-chat-flow-kind="assistant-step"]'),
    );
    const keysBefore = new Set(
      assistantBefore
        .map((node) => node.getAttribute('data-chat-node-key'))
        .filter((key): key is string => Boolean(key)),
    );
    const countBefore = assistantBefore.length;

    try {
      editor.focus();
      const range = doc.createRange();
      range.selectNodeContents(editor);
      const selection = win.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      doc.execCommand('insertText', false, text);
    } catch {
      throw new Error('语音文字没有写入输入框，请重试。');
    }

    await waitForPhone(320);
    if (!isCurrent()) return;

    let sendButton: HTMLButtonElement | null = null;
    for (let attempt = 0; attempt < 15; attempt += 1) {
      if (!isCurrent()) return;
      sendButton = doc.querySelector<HTMLButtonElement>('button[aria-label="发送消息"]');
      if (sendButton && !sendButton.disabled) break;
      await waitForPhone(120);
    }
    if (!sendButton || sendButton.disabled) {
      editor.blur();
      throw new Error('消息没有进入输入框，请重试。');
    }
    sendButton.click();
    editor.blur();

    const startedAt = Date.now();
    let sawRunning = false;
    while (Date.now() - startedAt < 300_000) {
      await waitForPhone(350);
      if (!isCurrent()) return;
      if (doc.querySelector('[data-chat-running="true"]')) {
        sawRunning = true;
        continue;
      }
      if (!sawRunning && Date.now() - startedAt < 1800) continue;
      const assistants = Array.from(
        doc.querySelectorAll<HTMLElement>('[data-chat-flow-kind="assistant-step"]'),
      );
      const fresh = assistants.filter((node) => {
        const key = node.getAttribute('data-chat-node-key');
        return key ? !keysBefore.has(key) : assistants.length > countBefore;
      });
      const latest = fresh.length ? fresh[fresh.length - 1] : null;
      const raw = (latest?.innerText ?? latest?.textContent ?? '').trim();
      if (!raw) continue;

      setPhoneHeard(text);
      setPhoneAnswer(raw);
      setPhoneHint('');
      setPhonePhase('speaking');
      const bridge = (window as MediaShellWindow).XiajiaoAndroid;
      if (typeof bridge?.speakReply !== 'function') {
        throw new Error('当前 APK 不支持语音播报，请更新后重试。');
      }
      bridge.speakReply(speechTextFromMarkdown(raw));
      return;
    }
    throw new Error('等待 AI 回复超时，请点击重试。');
  }, []);

  const handlePhoneTranscript = useCallback(async (text: string) => {
    if (!phoneOpenRef.current) return;
    const session = phoneSessionRef.current;
    setPhonePhase('thinking');
    setPhoneHeard(text);
    setPhoneHint('');
    try {
      await sendPhoneTextToDsh(text, session);
    } catch (error) {
      if (!phoneOpenRef.current || phoneSessionRef.current !== session) return;
      setPhonePhase('error');
      setPhoneHint(error instanceof Error ? error.message : '电话模式失败，请重试。');
    }
  }, [sendPhoneTextToDsh]);

  useEffect(() => {
    if (!isApkShell) return;
    const holder = window as MediaShellWindow;
    const onNativeEvent = (event: PhoneNativeEvent) => {
      if (!phoneOpenRef.current) return;
      if (event.type === 'permission') {
        setPhonePhase('connecting');
        setPhoneHint('请在系统弹窗中允许麦克风权限');
        return;
      }
      if (event.type === 'listening') {
        setPhonePhase('listening');
        setPhoneHint((current) => (current.startsWith('正在准备麦克风') ? '' : current));
        return;
      }
      if (event.type === 'partial') {
        setPhoneHeard(event.text ?? '');
        setPhoneHint('');
        setPhonePhase('listening');
        return;
      }
      if (event.type === 'processing') {
        setPhonePhase('processing');
        return;
      }
      if (event.type === 'silent') {
        setPhonePhase('listening');
        setPhoneHint('没听清，请再说一遍…');
        return;
      }
      if (event.type === 'result') {
        const text = (event.text ?? '').trim();
        if (!text) {
          setPhonePhase('error');
          setPhoneHint('没有听清，请点击重试。');
          return;
        }
        void handlePhoneTranscript(text);
        return;
      }
      if (event.type === 'speaking') {
        setPhonePhase('speaking');
        return;
      }
      if (event.type === 'speak_done') {
        requestPhoneListening(event.code ? '语音播报不可用，已继续聆听。' : '');
        return;
      }
      if (event.type === 'stopped') {
        setPhonePhase('error');
        setPhoneHint('电话已暂停，点击重试继续。');
        return;
      }
      if (event.type === 'error') {
        setPhonePhase('error');
        setPhoneHint(event.text || '电话模式暂时不可用，请点击重试。');
      }
    };
    holder.__xiajiaoPhoneNativeEvent = onNativeEvent;
    holder.__xiajiaoApkPhoneToggle = startPhoneMode;
    holder.__xiajiaoPhoneBack = closePhoneMode;
    return () => {
      if (holder.__xiajiaoPhoneNativeEvent === onNativeEvent) delete holder.__xiajiaoPhoneNativeEvent;
      if (holder.__xiajiaoApkPhoneToggle === startPhoneMode) delete holder.__xiajiaoApkPhoneToggle;
      if (holder.__xiajiaoPhoneBack === closePhoneMode) delete holder.__xiajiaoPhoneBack;
    };
  }, [isApkShell, startPhoneMode, closePhoneMode, handlePhoneTranscript, requestPhoneListening]);

  const check = useCallback(async () => {
    if (!DSH_IS_SAME_ORIGIN) {
      setState('ready');
      return;
    }
    const existing = getCachedDshLaunchUrl();
    if (!existing) setState('checking');

    try {
      const url = await fetchDshLaunchUrl();
      setLaunchUrl(url);
      setAutoError('');
      setState('ready');
    } catch (error) {
      // 后端的 DSH 启动地址不可用时，若浏览器已有 DSH 会话 cookie，仍可直接进入。
      if (existing) return;
      try {
        const res = await fetch(DSH_WEB_URL, {
          method: 'HEAD',
          credentials: 'include',
          cache: 'no-store',
        });
        if (res.ok) {
          setState('ready');
          return;
        }
        if (res.status !== 401 && res.status !== 403) {
          setState('offline');
          return;
        }
      } catch {
        setState('offline');
        return;
      }
      setAutoError(error instanceof Error ? error.message : '');
      setState('auth');
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  // 在 iframe 文档刚建立时就把 DSH 自带的启动遮罩隐藏掉，避免进入 AI 页
  // 时看到一段 “Loading plugins…”。onLoad 再补一次，兼容同源页面跳转。
  useEffect(() => {
    if (state !== 'ready') return;
    applyDshFrameStyles();
    const timer = window.setInterval(applyDshFrameStyles, 50);
    const stop = window.setTimeout(() => window.clearInterval(timer), 15_000);
    const syncOverlay = () => {
      const frame = iframeRef.current;
      const doc = frame?.contentDocument;
      const win = frame?.contentWindow;
      if (doc && win) syncDeleteDialogOverlay(doc, win);
    };
    window.addEventListener('resize', syncOverlay);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(stop);
      window.removeEventListener('resize', syncOverlay);
      document.body.classList.remove('xiaojiao-apk-delete-open');
    };
  }, [state, launchUrl, applyDshFrameStyles]);

  // 登录后从新标签页回到这里时，自动重新检测一次。
  useEffect(() => {
    if (state !== 'auth') return;
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [state, check]);

  // 服务刚重启或网络短暂抖动时，稍后自动再试。
  useEffect(() => {
    if (state !== 'offline') return;
    const timer = window.setInterval(() => void check(), 15_000);
    return () => window.clearInterval(timer);
  }, [state, check]);

  useEffect(() => {
    if (!active) {
      setMediaSheetOpen(false);
      closePhoneMode();
      if (isApkShell) document.body.classList.remove('xiaojiao-apk-delete-open');
    }
  }, [active, closePhoneMode, isApkShell]);

  useEffect(() => () => {
    if (isApkShell) document.body.classList.remove('xiaojiao-apk-delete-open');
  }, [isApkShell]);

  // DSH 插件在 APK iframe 里点击「添加」时，通过同源顶层页面唤起本地弹层。
  useEffect(() => {
    if (!active || !isApkShell) return;
    const holder = window as MediaShellWindow;
    holder.__xiajiaoMediaShell = true;
    holder.__xiajiaoMediaSheetOpen = openMediaSheet;
    // The DSH iframe cannot reliably reach the native JavascriptInterface
    // directly on Android WebView. Keep the bridge lookup in the top frame,
    // where the interface is injected, and expose two small helpers to the
    // same-origin DSH iframe.
    holder.__xiajiaoMediaBridgeAvailable = (choice) => {
      const bridge = holder.XiajiaoAndroid ?? holder.XiaojiaoAndroid;
      return choice === 'camera'
        ? typeof bridge?.openCamera === 'function'
        : typeof bridge?.openAlbum === 'function';
    };
    holder.__xiajiaoCallMediaBridge = (choice) => {
      const bridge = holder.XiajiaoAndroid ?? holder.XiaojiaoAndroid;
      if (choice === 'camera') {
        if (typeof bridge?.openCamera !== 'function') return false;
        bridge.openCamera();
        return true;
      }
      if (typeof bridge?.openAlbum !== 'function') return false;
      bridge.openAlbum();
      return true;
    };
    return () => {
      if (holder.__xiajiaoMediaSheetOpen === openMediaSheet) {
        delete holder.__xiajiaoMediaSheetOpen;
        delete holder.__xiajiaoMediaChoiceHandler;
        delete holder.__xiajiaoMediaBridgeAvailable;
        delete holder.__xiajiaoCallMediaBridge;
        holder.__xiajiaoMediaShell = false;
      }
    };
  }, [active, isApkShell, openMediaSheet]);

  const chooseMedia = useCallback((choice: MediaChoice) => {
    setMediaSheetOpen(false);
    const holder = window as MediaShellWindow;
    const handler = holder.__xiajiaoMediaChoiceHandler;
    delete holder.__xiajiaoMediaChoiceHandler;
    if (typeof handler === 'function') {
      try {
        handler(choice);
      } catch {
        // DSH iframe 已销毁时忽略。
      }
    }
  }, []);

  function loginWithToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let value = token.trim();
    if (!value) {
      setAuthError('请先粘贴 DSH 访问令牌或完整访问地址。');
      return;
    }
    // 允许直接粘贴服务器打印的完整地址。
    const match = value.match(/[?&]token=([^&#\s]+)/);
    if (match) {
      try {
        value = decodeURIComponent(match[1]);
      } catch {
        value = match[1];
      }
    }
    const target = new URL(DSH_WEB_URL, window.location.origin);
    target.searchParams.set('token', value);
    setAuthError('');
    window.open(target.toString(), '_blank', 'noopener');
  }

  const isAuth = state === 'auth';
  const phoneStatus = phonePhase === 'error'
    ? '电话模式未连接'
    : {
        connecting: '正在准备麦克风…',
        listening: '正在聆听…',
        processing: '正在识别…',
        thinking: 'AI 正在思考…',
        speaking: 'AI 正在回复…',
        error: '',
      }[phonePhase];

  return (
    <>
      <section
        aria-hidden={!active}
        className="min-h-0 flex-1 flex-col"
        style={
          active
            ? { display: 'flex' }
            : {
                display: 'flex',
                position: 'fixed',
                inset: 0,
                zIndex: -1,
                opacity: 0,
                pointerEvents: 'none',
              }
        }
      >
        {state === 'ready' ? (
          <div
            className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-none border-0 shadow-none lg:rounded-[22px] lg:border lg:shadow-[var(--glass-shadow-soft)]"
            style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
          >
            <iframe
              ref={iframeRef}
              src={launchUrl ?? DSH_WEB_URL}
              title="AI 对话 · DeepSeekRuntime"
              className="min-h-0 w-full flex-1 border-0 bg-white"
              allow="clipboard-read; clipboard-write; microphone; autoplay"
              onLoad={applyDshFrameStyles}
            />
          </div>
        ) : state === 'checking' ? null : (
          <div className="flex min-h-0 flex-1 items-center justify-center px-4 py-8">
            <div className="glass w-full max-w-md p-6 text-center">
              <span
                className={`mx-auto grid size-12 place-items-center rounded-full ${
                  isAuth ? 'bg-warn-soft text-warn' : 'bg-danger-soft text-danger-ink'
                }`}
              >
                {isAuth ? <ShieldAlert size={21} strokeWidth={1.8} /> : <WifiOff size={21} strokeWidth={1.8} />}
              </span>

              <h1 className="text-ink mt-4 text-[17px] font-semibold">
                {isAuth ? '先登录 DSH Web' : 'AI 服务暂时不可用'}
              </h1>
              <p className="text-secondary mt-2 text-[13px] leading-relaxed">
                {isAuth
                  ? autoError
                    ? '自动进入 AI 对话没有成功，请确认主站登录态有效后重新检测；也可以手动粘贴服务器提供的 DSH 令牌。'
                    : 'AI 对话由站内 DSH Web 提供。请先确认主站已登录，再重新检测。'
                  : '暂时无法连接到 DSH Web。请稍后重试，或确认服务器上的 dsh web 服务正在运行。'}
              </p>
              {isAuth ? (
                <form onSubmit={loginWithToken} className="mt-4 flex flex-col gap-2 text-left">
                  <label htmlFor="dsh-token" className="text-muted text-[12px]">
                    粘贴服务器 dsh web 启动时打印的访问地址或令牌
                  </label>
                  <input
                    id="dsh-token"
                    type="password"
                    value={token}
                    onChange={(event) => {
                      setToken(event.target.value);
                      if (authError) setAuthError('');
                    }}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="token 或带 token= 的地址"
                    className="field-solid w-full text-[13px]"
                  />
                  {authError ? <p className="text-danger-ink text-[12px]">{authError}</p> : null}
                  <button type="submit" className="pill pill--solid min-h-11 w-full px-4 text-[13px]">
                    <KeyRound size={14} strokeWidth={1.8} /> 登录 DSH
                  </button>
                  <p className="text-muted text-[12px] leading-relaxed">
                    只需登录一次，登录态约 30 天有效；完成后回到这里会自动继续。
                  </p>
                </form>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button type="button" onClick={() => void check()} className="pill min-h-11 px-4 text-[13px]">
                  <RefreshCw size={14} strokeWidth={1.8} />
                  {isAuth ? '已登录，重新检测' : '重新检测'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
      {isApkShell && phoneOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="电话模式"
          className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-slate-950 text-white"
          style={{
            paddingTop: 'calc(env(safe-area-inset-top, 0px) + 20px)',
            paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 26px)',
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 37%, rgba(54,148,255,.32), transparent 43%), radial-gradient(circle at 50% 88%, rgba(32,201,151,.16), transparent 42%)',
            }}
          />

          <div className="relative z-10 flex items-center justify-between px-6 text-[12px] font-medium tracking-[0.18em] text-white/55">
            <span>电话模式</span>
            <span className="flex items-center gap-1.5">
              <span
                className={`size-1.5 rounded-full ${
                  phonePhase === 'error' ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
              APK 语音
            </span>
          </div>

          <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-7 pb-4 text-center">
            <div className="relative grid size-44 place-items-center">
              {phonePhase === 'listening' || phonePhase === 'speaking' ? (
                <span
                  className={`absolute size-40 animate-ping rounded-full ${
                    phonePhase === 'speaking' ? 'bg-violet-400/10' : 'bg-sky-400/10'
                  }`}
                />
              ) : null}
              <span className="absolute size-36 rounded-full border border-white/10 bg-white/[0.045] shadow-[0_0_80px_rgba(76,154,255,0.22)]" />
              <span className="relative grid size-24 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
                {phonePhase === 'speaking' ? (
                  <Volume2 size={36} strokeWidth={1.7} />
                ) : phonePhase === 'thinking' ? (
                  <Sparkles size={36} strokeWidth={1.7} />
                ) : (
                  <Mic size={36} strokeWidth={1.7} />
                )}
              </span>
            </div>
            <h2 className="mt-7 text-[26px] font-semibold tracking-wide">{phoneStatus}</h2>
            {phoneHint ? (
              <p className="mt-2 max-w-xs text-[13px] leading-relaxed text-white/60">{phoneHint}</p>
            ) : null}
            {phoneHeard ? (
              <p className="mt-8 max-w-full text-[14px] leading-relaxed text-white/40">
                你：{phoneHeard}
              </p>
            ) : null}
            {phoneAnswer ? (
              <p className="mt-2 max-h-24 max-w-full overflow-hidden whitespace-pre-wrap text-[15px] leading-relaxed text-white/80">
                {phoneAnswer}
              </p>
            ) : null}
          </div>

          <div className="relative z-10 flex flex-col items-center gap-4 px-6">
            {phonePhase === 'error' ? (
              <button
                type="button"
                onClick={() => requestPhoneListening()}
                className="rounded-full border border-white/15 bg-white/10 px-6 py-2.5 text-[14px] font-medium text-white active:bg-white/15"
              >
                重试
              </button>
            ) : null}
            <button
              type="button"
              aria-label="挂断"
              onClick={closePhoneMode}
              className="grid size-16 place-items-center rounded-full bg-red-500 text-white shadow-[0_10px_30px_rgba(239,68,68,0.35)] transition-transform active:scale-95"
            >
              <PhoneOff size={26} strokeWidth={1.8} />
            </button>
            <p className="text-[12px] text-white/40">点击挂断结束电话</p>
          </div>
        </div>
      ) : null}
      {isApkShell ? (
        <MediaPickerSheet open={mediaSheetOpen} onClose={closeMediaSheet} onPick={chooseMedia} />
      ) : null}
    </>
  );
}
