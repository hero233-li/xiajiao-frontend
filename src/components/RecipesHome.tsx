import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  BookOpen,
  Check,
  Flame,
  Heart,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { recipesApi, type CatalogItem } from '../lib/recipesApi';

export type RecipesHomeTab = 'today' | 'mine' | 'catalog' | 'board';

interface Props {
  onOpenTab: (tab: RecipesHomeTab) => void;
  onOpenItem: (item: CatalogItem) => void | Promise<void>;
  onCheckin: (item: CatalogItem) => void;
  onFavoriteChanged?: () => void;
}

const CLOUD_SIZE = 56;
const CLOUD_FONT_SIZE = 15;
const CLOUD_FADE_RANGE = 24;
const CLOUD_SCALE_MIN = 0.8;
const CLOUD_SCALE_SPAN = 0.48;
const RESULT_PAGE_SIZE = 40;
const CLOUD_RADIUS_X = 0.4;
const CLOUD_RADIUS_Y = 0.44;
const ROTATE_K = 0.006;
const AUTO_ROTATE = 0.0014;

let namesCache: string[] | null = null;
let namesInflight: Promise<string[]> | null = null;

function loadAllNames(): Promise<string[]> {
  if (namesCache) return Promise.resolve(namesCache);
  if (!namesInflight) {
    namesInflight = recipesApi
      .listCatalogNames()
      .then((list) => {
        const unique = Array.from(
          new Set((list ?? []).map((name) => String(name ?? '').trim()).filter(Boolean)),
        );
        namesCache = unique;
        return unique;
      })
      .finally(() => {
        namesInflight = null;
      });
  }
  return namesInflight;
}

function pickRandom(list: string[], count: number): string[] {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

const WORD_COLORS = [
  'text-ink',
  'text-brand-ink',
  'text-accent-orange',
  'text-accent-green',
  'text-accent-blue',
  'text-danger-ink',
  'text-warn',
];

interface CloudWord {
  word: string;
  x: number;
  y: number;
  z: number;
  color: string;
}

function buildCloudWords(names: string[]): CloudWord[] {
  const picked = pickRandom(names, CLOUD_SIZE);
  const total = picked.length;
  return picked.map((word, index) => {
    const y = 1 - ((index + 0.5) / total) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = index * 2.399963229728653 + (Math.random() - 0.5) * 0.55;
    const shell = 0.7 + Math.random() * 0.32;
    return {
      word,
      x: Math.cos(theta) * ring * shell,
      y: y * shell,
      z: Math.sin(theta) * ring * shell,
      color: WORD_COLORS[Math.floor(Math.random() * WORD_COLORS.length)],
    };
  });
}

function formatHeat(value: number): string {
  if (value >= 10000) {
    const w = value / 10000;
    return `${w >= 10 ? Math.round(w) : w.toFixed(1).replace(/\.0$/, '')}万`;
  }
  return String(value ?? 0);
}

function messageOf(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * 食谱首页：今天想吃什么。
 * 全目录菜名一次读取后在模块内缓存；每次进入随机取 56 个，用 3D 球面投影绘制，
 * 支持鼠标 / 触摸拖动旋转与惯性自转，离屏时暂停 requestAnimationFrame。
 * 搜索框和四个入口是词云容器内的布局槽位，投影时会为它们留出避让区。
 */
export function RecipesHome({ onOpenTab, onOpenItem, onCheckin, onFavoriteChanged }: Props) {
  const [names, setNames] = useState<string[] | null>(namesCache);
  const [namesError, setNamesError] = useState<string | null>(null);
  const [namesReloadKey, setNamesReloadKey] = useState(0);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  const [results, setResults] = useState<CatalogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [favBusyId, setFavBusyId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeq = useRef(0);
  const searchActive = debounced.length > 0;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const rotationRef = useRef({ yaw: Math.random() * Math.PI * 2, pitch: -0.22 });
  const velocityRef = useRef({ yaw: 0, pitch: 0 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickUntilRef = useRef(0);

  useEffect(() => {
    if (namesCache) return;
    let cancelled = false;
    setNamesError(null);
    loadAllNames()
      .then((list) => {
        if (!cancelled) setNames(list);
      })
      .catch((err) => {
        if (!cancelled) setNamesError(messageOf(err, '菜名加载失败，请重试'));
      });
    return () => {
      cancelled = true;
    };
  }, [namesReloadKey]);

  const words = useMemo<CloudWord[]>(() => {
    if (!names || names.length === 0) return [];
    return buildCloudWords(names);
  }, [names]);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 240);
    return () => window.clearTimeout(timer);
  }, [query]);

  const runSearch = useCallback(async (term: string, offset: number, append: boolean) => {
    const seq = ++requestSeq.current;
    setSearching(true);
    setSearchError(null);
    try {
      const page = await recipesApi.listCatalog({ q: term, offset, limit: RESULT_PAGE_SIZE });
      if (seq !== requestSeq.current) return;
      setResults((prev) => {
        if (!append) return page.items;
        const known = new Set(prev.map((item) => item.id));
        return [...prev, ...page.items.filter((item) => !known.has(item.id))];
      });
      setTotal(page.total);
      setHasMore(page.hasMore);
    } catch (err) {
      if (seq === requestSeq.current) {
        setSearchError(messageOf(err, '搜索失败，请稍后重试'));
      }
    } finally {
      if (seq === requestSeq.current) setSearching(false);
    }
  }, []);

  useEffect(() => {
    requestSeq.current += 1;
    if (!debounced) {
      setResults([]);
      setTotal(0);
      setHasMore(false);
      setSearchError(null);
      setSearching(false);
      return;
    }
    void runSearch(debounced, 0, false);
  }, [debounced, runSearch]);

  /**
   * 3D 球面投影：每帧只做连续投影并直接写 transform / opacity，不触发 React 重渲染。
   * 搜索框、四入口和搜索结果区只作为固定的透明度淡出区（0–24px 线性渐变），
   * 不做逐帧避让推移或词条间重排，避免词转到避让区边缘时抖动。
   */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || words.length === 0) return;
    const nodes = Array.from(stage.querySelectorAll<HTMLElement>('[data-testid="home-word"]'));
    if (nodes.length === 0) return;

    let width = stage.clientWidth || 1;
    let height = stage.clientHeight || 1;
    let visible = true;
    let lastTime = performance.now();
    let raf = 0;
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sizes = nodes.map((node) => ({
      w: node.offsetWidth || 24,
      h: node.offsetHeight || 16,
    }));

    interface Zone {
      left: number;
      top: number;
      right: number;
      bottom: number;
    }
    let zones: Zone[] = [];

    const measureZones = () => {
      const stageRect = stage.getBoundingClientRect();
      zones = Array.from(stage.parentElement?.querySelectorAll<HTMLElement>('[data-cloud-ui]') ?? [])
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            left: r.left - stageRect.left,
            top: r.top - stageRect.top,
            right: r.right - stageRect.left,
            bottom: r.bottom - stageRect.top,
          };
        })
        .filter((zone) => zone.right > zone.left && zone.bottom > zone.top);
    };
    measureZones();

    // 只在初始化 / 尺寸变化时做一次性的静态排版：把交叠的词推开、避开输入区，
    // 之后旋转时每个词只带着固定的偏移量做连续投影，不再逐帧碰撞重排。
    interface CloudBox {
      cx: number;
      cy: number;
      halfW: number;
      halfH: number;
      rawCx: number;
      rawCy: number;
    }
    let offsets: Array<{ dx: number; dy: number }> = [];

    const separateFromZones = (item: CloudBox, staticZones: Zone[]) => {
      for (let pass = 0; pass < 4; pass += 1) {
        let moved = false;
        for (const zone of staticZones) {
          const overlapX =
            Math.min(item.cx + item.halfW, zone.right) - Math.max(item.cx - item.halfW, zone.left);
          const overlapY =
            Math.min(item.cy + item.halfH, zone.bottom) - Math.max(item.cy - item.halfH, zone.top);
          if (overlapX <= 0 || overlapY <= 0) continue;
          const pushLeft = item.cx + item.halfW - zone.left;
          const pushRight = zone.right - (item.cx - item.halfW);
          const pushUp = item.cy + item.halfH - zone.top;
          const pushDown = zone.bottom - (item.cy - item.halfH);
          const minPush = Math.min(pushLeft, pushRight, pushUp, pushDown);
          if (minPush === pushLeft) item.cx -= pushLeft + 1;
          else if (minPush === pushRight) item.cx += pushRight + 1;
          else if (minPush === pushUp) item.cy -= pushUp + 1;
          else item.cy += pushDown + 1;
          moved = true;
        }
        item.cx = Math.max(item.halfW + 4, Math.min(width - item.halfW - 4, item.cx));
        item.cy = Math.max(item.halfH + 4, Math.min(height - item.halfH - 4, item.cy));
        if (!moved) break;
      }
    };

    const computeOffsets = () => {
      const rotation = rotationRef.current;
      const cosYaw = Math.cos(rotation.yaw);
      const sinYaw = Math.sin(rotation.yaw);
      const cosPitch = Math.cos(rotation.pitch);
      const sinPitch = Math.sin(rotation.pitch);
      const radiusX = width * CLOUD_RADIUS_X;
      const radiusY = height * CLOUD_RADIUS_Y;
      const count = Math.min(nodes.length, words.length);
      const boxes: CloudBox[] = [];
      for (let index = 0; index < count; index += 1) {
        const word = words[index];
        const x1 = word.x * cosYaw + word.z * sinYaw;
        const z1 = -word.x * sinYaw + word.z * cosYaw;
        const y2 = word.y * cosPitch - z1 * sinPitch;
        const z2 = word.y * sinPitch + z1 * cosPitch;
        const depth = Math.max(0, Math.min(1, (z2 + 1) / 2));
        const scale = CLOUD_SCALE_MIN + CLOUD_SCALE_SPAN * depth;
        const rawCx = width / 2 + x1 * radiusX;
        const rawCy = height / 2 + y2 * radiusY;
        boxes.push({
          cx: Math.max((sizes[index].w * scale) / 2 + 4, Math.min(width - (sizes[index].w * scale) / 2 - 4, rawCx)),
          cy: Math.max((sizes[index].h * scale) / 2 + 4, Math.min(height - (sizes[index].h * scale) / 2 - 4, rawCy)),
          halfW: (sizes[index].w * scale) / 2,
          halfH: (sizes[index].h * scale) / 2,
          rawCx,
          rawCy,
        });
      }
      const staticZones = zones.map((zone) => ({
        left: zone.left - 4,
        top: zone.top - 4,
        right: zone.right + 4,
        bottom: zone.bottom + 4,
      }));
      for (const box of boxes) separateFromZones(box, staticZones);
      for (let pass = 0; pass < 120; pass += 1) {
        let collided = false;
        for (let i = 0; i < count; i += 1) {
          for (let j = i + 1; j < count; j += 1) {
            const a = boxes[i];
            const b = boxes[j];
            const overlapX =
              Math.min(a.cx + a.halfW, b.cx + b.halfW) - Math.max(a.cx - a.halfW, b.cx - b.halfW);
            const overlapY =
              Math.min(a.cy + a.halfH, b.cy + b.halfH) - Math.max(a.cy - a.halfH, b.cy - b.halfH);
            if (overlapX <= 0 || overlapY <= 0) continue;
            collided = true;
            if (overlapX < overlapY) {
              const dir = a.cx < b.cx ? -1 : a.cx > b.cx ? 1 : (i + j) % 2 === 0 ? -1 : 1;
              const shift = overlapX / 2 + 0.25;
              a.cx += dir * shift;
              b.cx -= dir * shift;
            } else {
              const dir = a.cy < b.cy ? -1 : a.cy > b.cy ? 1 : (i + j) % 2 === 0 ? -1 : 1;
              const shift = overlapY / 2 + 0.25;
              a.cy += dir * shift;
              b.cy -= dir * shift;
            }
          }
        }
        for (const box of boxes) separateFromZones(box, staticZones);
        if (!collided) break;
      }
      for (const box of boxes) separateFromZones(box, staticZones);
      offsets = boxes.map((box) => ({ dx: box.cx - box.rawCx, dy: box.cy - box.rawCy }));
    };
    computeOffsets();

    const resizeObserver = new ResizeObserver(() => {
      width = stage.clientWidth || 1;
      height = stage.clientHeight || 1;
      measureZones();
      computeOffsets();
    });
    resizeObserver.observe(stage);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        lastTime = performance.now();
      },
      { threshold: 0 },
    );
    intersectionObserver.observe(stage);

    const tick = (now: number) => {
      raf = window.requestAnimationFrame(tick);
      if (!visible) {
        lastTime = now;
        return;
      }
      const dt = Math.min(2, Math.max(0, (now - lastTime) / 16.6667));
      lastTime = now;
      const rotation = rotationRef.current;
      const velocity = velocityRef.current;
      const drag = dragRef.current;
      if (!drag) {
        rotation.yaw += velocity.yaw * dt;
        rotation.pitch += velocity.pitch * dt;
        if (!reduced) rotation.yaw += AUTO_ROTATE * dt;
        const damp = Math.pow(0.95, dt);
        velocity.yaw *= damp;
        velocity.pitch *= damp;
        rotation.pitch = Math.max(-1.08, Math.min(1.08, rotation.pitch));
      }

      const cosYaw = Math.cos(rotation.yaw);
      const sinYaw = Math.sin(rotation.yaw);
      const cosPitch = Math.cos(rotation.pitch);
      const sinPitch = Math.sin(rotation.pitch);
      const radiusX = width * CLOUD_RADIUS_X;
      const radiusY = height * CLOUD_RADIUS_Y;
      const count = Math.min(nodes.length, words.length);

      for (let index = 0; index < count; index += 1) {
        const word = words[index];
        const x1 = word.x * cosYaw + word.z * sinYaw;
        const z1 = -word.x * sinYaw + word.z * cosYaw;
        const y2 = word.y * cosPitch - z1 * sinPitch;
        const z2 = word.y * sinPitch + z1 * cosPitch;
        const depth = Math.max(0, Math.min(1, (z2 + 1) / 2));
        const scale = CLOUD_SCALE_MIN + CLOUD_SCALE_SPAN * depth;
        const halfW = (sizes[index].w * scale) / 2;
        const halfH = (sizes[index].h * scale) / 2;
        const offset = offsets[index] ?? { dx: 0, dy: 0 };
        const rawCx = width / 2 + x1 * radiusX + offset.dx;
        const rawCy = height / 2 + y2 * radiusY + offset.dy;
        const cx = Math.max(halfW + 4, Math.min(width - halfW - 4, rawCx));
        const cy = Math.max(halfH + 4, Math.min(height - halfH - 4, rawCy));

        let clearance = Infinity;
        for (const zone of zones) {
          const gapX = Math.max(zone.left - (cx + halfW), cx - halfW - zone.right, 0);
          const gapY = Math.max(zone.top - (cy + halfH), cy - halfH - zone.bottom, 0);
          clearance = Math.min(clearance, Math.hypot(gapX, gapY));
        }
        const fade = zones.length === 0 ? 1 : Math.max(0, Math.min(1, clearance / CLOUD_FADE_RANGE));
        const opacity = (0.22 + depth * 0.78) * fade;

        const node = nodes[index];
        node.style.transform = `translate3d(${(cx - width / 2).toFixed(2)}px, ${(cy - height / 2).toFixed(2)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        node.style.opacity = opacity.toFixed(3);
      }
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
    };
  }, [words, searchActive]);

  const clearSearch = () => {
    setQuery('');
    setDebounced('');
    setSearchOpen(false);
    setSearchError(null);
  };

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setDebounced(query.trim());
    inputRef.current?.blur();
  };

  const handleWord = (word: string) => {
    if (performance.now() < suppressClickUntilRef.current) return;
    setSearchOpen(true);
    setQuery(word);
    setDebounced(word);
  };

  const loadMore = () => {
    if (searching || !hasMore || !debounced) return;
    void runSearch(debounced, results.length, true);
  };

  const handleFavorite = async (item: CatalogItem) => {
    if (favBusyId) return;
    setFavBusyId(item.id);
    try {
      const updated = await recipesApi.setCatalogFavorite(item.id, !item.favorite);
      setResults((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      onFavoriteChanged?.();
    } catch (err) {
      setSearchError(messageOf(err, '更新收藏失败，请稍后重试'));
    } finally {
      setFavBusyId(null);
    }
  };

  const handleOpen = async (item: CatalogItem) => {
    if (openingId) return;
    setOpeningId(item.id);
    try {
      await onOpenItem(item);
    } finally {
      setOpeningId(null);
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (dragRef.current) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false,
    };
    velocityRef.current = { yaw: 0, pitch: 0 };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved) {
      const movedX = event.clientX - drag.startX;
      const movedY = event.clientY - drag.startY;
      if (Math.hypot(movedX, movedY) < 6) return;
      drag.moved = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* 不支持指针捕获时仍靠事件冒泡旋转 */
      }
    }
    const deltaX = event.clientX - drag.lastX;
    const deltaY = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    rotationRef.current.yaw += deltaX * ROTATE_K;
    rotationRef.current.pitch += deltaY * ROTATE_K;
    velocityRef.current.yaw = deltaX * ROTATE_K;
    velocityRef.current.pitch = deltaY * ROTATE_K;
  };

  const finishPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressClickUntilRef.current = performance.now() + 350;
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        /* ignore */
      }
    }
    dragRef.current = null;
  };

  const handleStageClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest('[data-testid="home-word"]') &&
      performance.now() < suppressClickUntilRef.current
    ) {
      event.preventDefault();
      event.stopPropagation();
      suppressClickUntilRef.current = 0;
    }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="recipes-home">
      <h1
        className="text-ink px-1 text-[22px] font-semibold tracking-tight"
        data-testid="recipes-home-title"
      >
        今天想吃什么
      </h1>

      <section
        data-testid="recipes-home-cloud"
        className="glass-panel relative h-[calc(100vh-9.7rem)] max-h-[780px] min-h-[460px] select-none overflow-hidden rounded-[28px]"
      >
        <div
          ref={stageRef}
          data-testid="home-cloud-stage"
          className="absolute inset-0 z-0"
          style={{ touchAction: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
          onClickCapture={handleStageClickCapture}
        >
          {namesError ? (
            <div className="absolute inset-x-4 top-[18%] flex flex-col items-center gap-2 text-center">
              <p className="text-danger-ink text-[13px]" data-testid="home-names-error">
                {namesError}
              </p>
              <button
                type="button"
                onClick={() => {
                  namesCache = null;
                  setNamesReloadKey((value) => value + 1);
                }}
                className="pill h-9 gap-1.5 px-3.5 text-[13px]"
              >
                <RefreshCw size={13} />
                重试
              </button>
            </div>
          ) : !names ? (
            <div
              className="absolute inset-x-0 top-[16%] flex justify-center"
              data-testid="home-names-loading"
            >
              <span className="text-secondary inline-flex items-center gap-2 text-[13px]">
                <Loader2 size={15} className="animate-spin" />
                菜名加载中…
              </span>
            </div>
          ) : words.length === 0 ? (
            <div className="text-secondary absolute inset-x-0 top-[16%] text-center text-[13px]">
              暂无菜名
            </div>
          ) : (
            words.map((word) => (
              <button
                key={word.word}
                type="button"
                data-testid="home-word"
                data-word={word.word}
                aria-label={`搜索 ${word.word}`}
                onClick={() => handleWord(word.word)}
                className={`absolute left-1/2 top-1/2 rounded-full px-1.5 font-semibold leading-none tracking-tight will-change-transform ${word.color}`}
                style={{ fontSize: `${CLOUD_FONT_SIZE}px`, opacity: 0 }}
              >
                {word.word}
              </button>
            ))
          )}
        </div>

        <div className="pointer-events-none relative z-10 flex h-full flex-col px-3 pb-3">
          <div className="h-[48%] shrink-0" aria-hidden="true" />

          <div
            data-cloud-ui="search"
            className="pointer-events-auto mx-auto w-full max-w-[320px]"
          >
            {!searchOpen ? (
              <button
                type="button"
                data-testid="home-search-toggle"
                onClick={() => setSearchOpen(true)}
                className="text-ink flex h-14 w-full items-center gap-2.5 rounded-full px-4 text-left"
                style={{
                  backgroundColor: 'var(--slate-1)',
                  border: '2px solid var(--iris-8)',
                  boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.9)',
                  outline: 'none',
                }}
              >
                <Search size={22} strokeWidth={2.4} className="text-brand shrink-0" />
                <span className="text-secondary text-[16px] font-medium">搜索菜名或食材</span>
                <span
                  className="ml-auto shrink-0 rounded-full px-4 py-1.5 text-[13px] font-semibold"
                  style={{ backgroundColor: 'var(--iris-9)', color: 'var(--slate-1)' }}
                >
                  搜索
                </span>
              </button>
            ) : (
              <form
                onSubmit={submitSearch}
                className="flex h-14 items-center gap-2.5 rounded-full px-4"
                style={{
                  backgroundColor: 'var(--slate-1)',
                  border: '2px solid var(--iris-8)',
                  boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.9)',
                  outline: 'none',
                }}
              >
                <Search size={22} strokeWidth={2.4} className="text-brand shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索菜名或食材"
                  aria-label="搜索菜名或食材"
                  data-testid="home-search-input"
                  className="text-ink placeholder:text-muted min-w-0 flex-1 bg-transparent py-1.5 text-[16px] outline-none"
                  style={{ outline: 'none', textIndent: '2em' }}
                />
                {query ? (
                  <button
                    type="button"
                    data-testid="home-search-clear"
                    aria-label="清空搜索"
                    onClick={clearSearch}
                    className="text-secondary hover:text-ink grid size-7 shrink-0 place-items-center rounded-full"
                  >
                    <X size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="home-search-cancel"
                    onClick={() => setSearchOpen(false)}
                    className="text-secondary hover:text-ink shrink-0 px-1 text-[13px]"
                  >
                    取消
                  </button>
                )}
              </form>
            )}
          </div>

          {searchActive ? (
            <section
              data-testid="home-search-results"
              data-cloud-ui="results"
              className="bg-surface pointer-events-auto mt-2 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-[20px] p-2.5"
              style={{ border: '1px solid var(--line)' }}
            >
              <div className="flex items-center justify-between px-1 text-[13px]">
                <span className="text-secondary" data-testid="home-search-total">
                  {searching && results.length === 0 ? '正在搜索…' : `找到 ${total} 道菜`}
                </span>
                <button
                  type="button"
                  onClick={clearSearch}
                  className="text-brand-ink text-[13px] font-medium"
                >
                  返回词条云
                </button>
              </div>

              {searchError ? (
                <div className="bg-danger-soft text-danger-ink flex items-center justify-between gap-2 rounded-[16px] px-4 py-2.5 text-[13px]">
                  <span>{searchError}</span>
                  <button
                    type="button"
                    onClick={() => void runSearch(debounced, 0, false)}
                    className="pill h-8 shrink-0 gap-1 px-2.5 text-[12px]"
                  >
                    <RefreshCw size={12} />
                    重试
                  </button>
                </div>
              ) : null}

              {searching && results.length === 0 ? (
                <div className="text-secondary flex items-center justify-center gap-2 py-10 text-[13px]">
                  <Loader2 size={16} className="animate-spin" />
                  正在搜索…
                </div>
              ) : null}

              {!searching && !searchError && results.length === 0 ? (
                <div className="text-secondary py-10 text-center text-[13px]">
                  没有找到「{debounced}」相关菜谱，换个关键词试试
                </div>
              ) : null}

              {results.length > 0 ? (
                <div className="divide-line/70 divide-y">
                  {results.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-2 px-1 py-2.5"
                      data-testid={`home-result-${item.id}`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpen(item)}
                        disabled={openingId === item.id}
                        data-testid={`home-result-open-${item.id}`}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="text-ink truncate text-[15px] font-medium">{item.name}</div>
                        <div className="text-muted mt-0.5 flex items-center gap-1.5 text-[12px]">
                          <span>{item.category}</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Flame size={11} className="text-amber-500" />
                            {formatHeat(item.heat)}
                          </span>
                          {item.source === 'xhs' ? (
                            <span className="text-brand-ink">热门</span>
                          ) : null}
                          {item.viewed ? <span>看过</span> : null}
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid={`home-result-favorite-${item.id}`}
                        disabled={favBusyId === item.id}
                        onClick={() => void handleFavorite(item)}
                        className={`pill h-8 shrink-0 gap-1 px-2.5 text-[12px] ${
                          item.favorite ? 'pill--solid' : ''
                        }`}
                      >
                        <Heart size={12} />
                        {item.favorite ? '已收藏' : '收藏'}
                      </button>
                      <button
                        type="button"
                        data-testid={`home-result-checkin-${item.id}`}
                        onClick={() => onCheckin(item)}
                        className="pill h-8 shrink-0 gap-1 px-2.5 text-[12px]"
                      >
                        <Check size={12} />
                        打卡
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}

              {hasMore ? (
                <button
                  type="button"
                  data-testid="home-search-more"
                  disabled={searching}
                  onClick={loadMore}
                  className="pill min-h-10 w-full justify-center text-[13px]"
                >
                  {searching ? '正在加载…' : '加载更多'}
                </button>
              ) : null}
            </section>
          ) : null}

          <div
            data-cloud-ui="entries"
            className={`pointer-events-auto grid grid-cols-4 gap-2 ${searchActive ? 'mt-2' : 'mt-3'}`}
            data-testid="home-entries"
          >
            {(
              [
                { id: 'today', label: '今日打卡', Icon: Check },
                { id: 'mine', label: '我的收藏', Icon: Heart },
                { id: 'catalog', label: '菜谱大全', Icon: BookOpen },
                { id: 'board', label: '热度排行', Icon: Flame },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                data-testid={`home-entry-${id}`}
                onClick={() => onOpenTab(id)}
                className="text-ink flex h-[58px] flex-col items-center justify-center gap-1 rounded-[18px] bg-transparent px-1 text-[13px] font-medium transition-transform active:scale-95"
                style={{ border: '0.5px solid var(--glass-hairline)' }}
              >
                <Icon size={18} strokeWidth={2} className="text-brand-ink" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            ))}
          </div>

          {!searchActive ? <div className="min-h-0 flex-1" aria-hidden="true" /> : null}
        </div>
      </section>
    </div>
  );
}
