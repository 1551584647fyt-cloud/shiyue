import { ChevronLeft, List, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import type { PluginListenerHandle } from '@capacitor/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Sheet from '@/components/Sheet';
import { chapterStarts, pageAtOffset, paginate, type Page, type Slice } from '@/lib/paginate';
import { useLibrary } from '@/lib/store';
import { applyStatusBar, onVolumeKey, setVolumePaging } from '@/lib/systemUi';
import type { Book, ReaderSettings } from '@/lib/types';

const FONTS: Record<ReaderSettings['font'], string> = {
  serif: "'Read Serif', 'Noto Serif SC', 'Songti SC', 'STSong', 'SimSun', serif",
  sans: "var(--font-sans)",
  xiaolai: "'Read Xiaolai', 'Read WenKai', 'Songti SC', serif",
  wenkai: "'Read WenKai', 'Read Serif', 'Songti SC', serif",
  fangsong: "'Read FangSong', 'Read Serif', 'FangSong', 'STFangsong', serif",
  harmony: "'Read Harmony', 'PingFang SC', 'Noto Sans CJK SC', sans-serif",
  zhisong: "'Read ZhiSong', 'Read Serif', 'Songti SC', serif",
  xihei: "'Read XiHei', 'Read WenKai', 'PingFang SC', 'Noto Sans CJK SC', sans-serif",
};

const FONT_FAMILY_NAMES: Record<string, string> = {
  serif: 'Read Serif',
  sans: '',
  xiaolai: 'Read Xiaolai',
  wenkai: 'Read WenKai',
  fangsong: 'Read FangSong',
  harmony: 'Read Harmony',
  zhisong: 'Read ZhiSong',
  xihei: 'Read XiHei',
};

const FONT_OPTIONS: [ReaderSettings['font'], string][] = [
  ['serif', '宋体'],
  ['sans', '黑体'],
  ['xiaolai', '小赖字体'],
  ['wenkai', '霞鹜文楷'],
  ['fangsong', '朱雀仿宋'],
  ['harmony', '鸿蒙黑体'],
  ['zhisong', '新致宋'],
  ['xihei', '新晰黑'],
];

const PAGE_TURN_OPTIONS: [ReaderSettings['pageTurn'], string][] = [
  ['slide', '滑动'],
  ['fade', '淡入'],
  ['sim', '仿真'],
  ['none', '无动画'],
];

/** 翻页动画时长：滑动比原来轻快一点 */
const PAGE_TURN_MS = 150;
/** 仿真翻页像纸页从书脊掀起、带透视滑走，慢一点更自然 */
const SIM_TURN_MS = 460;

type TurnAnim = {
  dir: 1 | -1;
  mode: 'slide' | 'fade' | 'sim';
  /** 仿真翻页时垫在上面的旧页内容；翻走前旧页是不透明的，不会和新页叠字 */
  oldSlices?: Slice[];
  key: number;
};

const THEMES = {
  paper: { bg: '#f6efdf', text: '#2f2a22', sub: '#9a907d', line: 'rgba(47,42,34,0.12)', accent: '#a07c59' },
  white: { bg: '#ffffff', text: '#1b1e23', sub: '#9aa0a8', line: 'rgba(27,30,35,0.1)', accent: '#8f7358' },
  green: { bg: '#e7efe3', text: '#26302a', sub: '#7d8a7c', line: 'rgba(38,48,42,0.12)', accent: '#6f8c75' },
  mist: { bg: '#e7edf1', text: '#25313a', sub: '#7e8d97', line: 'rgba(37,49,58,0.12)', accent: '#6d8899' },
  rose: { bg: '#efe4e2', text: '#352a2a', sub: '#9b8886', line: 'rgba(53,42,42,0.12)', accent: '#a27772' },
  lavender: { bg: '#ebe6f0', text: '#2e2833', sub: '#8f8399', line: 'rgba(46,40,51,0.12)', accent: '#88779b' },
  night: { bg: '#17181b', text: '#8d9298', sub: '#5b6067', line: 'rgba(255,255,255,0.08)', accent: '#8b929b' },
} as const;

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** 长按多久算「选中文字」：比系统长按菜单(~500ms)稍早一点，避免又弹系统菜单 */
const LONG_PRESS_MS = 430;

function hexToRgba(hex: string, alpha: number) {
  const raw = hex.replace('#', '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return `rgba(160, 124, 89, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** 长按点是不是落在正文文字上（空白处不触发选字） */
function isTextPoint(x: number, y: number) {
  const el = document.elementFromPoint(x, y);
  const p = el?.closest?.('p');
  if (!p) return false;
  const page = p.closest('.reader-page');
  return Boolean(page && !p.closest('.page-flip-face'));
}

/** 把长按位置变成一句完整的话（句号/问号/感叹号之间），方便直接复制 */
function createSentenceRange(x: number, y: number): Range | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (px: number, py: number) => Range | null;
    caretPositionFromPoint?: (px: number, py: number) => CaretPosition | null;
  };
  let container: Node | null = null;
  let offset = 0;

  if (typeof doc.caretRangeFromPoint === 'function') {
    const r = doc.caretRangeFromPoint(x, y);
    if (!r) return null;
    container = r.startContainer;
    offset = r.startOffset;
  } else if (typeof doc.caretPositionFromPoint === 'function') {
    const pos = doc.caretPositionFromPoint(x, y);
    if (!pos) return null;
    container = pos.offsetNode;
    offset = pos.offset;
  }
  if (!container) return null;

  const parentEl =
    container.nodeType === Node.TEXT_NODE
      ? container.parentElement
      : container.nodeType === Node.ELEMENT_NODE
        ? (container as Element).closest('p')
        : null;
  const p = parentEl?.closest('p');
  const page = p?.closest('.reader-page');
  if (!p || !page || p.closest('.page-flip-face')) return null;

  if (container.nodeType !== Node.TEXT_NODE) {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    const first = walker.nextNode();
    if (!first) return null;
    container = first;
    offset = 0;
  }

  const raw = container.textContent ?? '';
  if (!raw.trim()) return null;
  offset = Math.max(0, Math.min(offset, raw.length - 1));

  const isEnd = (ch: string) => '。！？!?'.includes(ch);
  let start = offset;
  while (start > 0 && !isEnd(raw[start - 1])) start--;
  let end = offset;
  if (end < raw.length && isEnd(raw[end])) {
    end += 1;
  } else {
    while (end < raw.length && !isEnd(raw[end])) end++;
    if (end < raw.length) end += 1;
  }
  while (end < raw.length && '”』」）)】》"\''.includes(raw[end])) end++;
  while (start < end && /\s/.test(raw[start])) start++;
  while (end > start && /\s/.test(raw[end - 1])) end--;
  if (end <= start) return null;

  const range = document.createRange();
  range.setStart(container, start);
  range.setEnd(container, end);
  return range;
}

/** WebView 里 navigator.clipboard 不可用时，用老办法选中隐藏文本框再复制 */
function copyWithTextarea(text: string) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  ta.style.top = '0';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export default function ReaderPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { getBook, progress, saveProgress, settings, updateSettings, addReadingTime, showToast } =
    useLibrary();

  const [book, setBook] = useState<Book | null>(null);
  const [chapter, setChapter] = useState(0);
  const [page, setPage] = useState(0);
  const [ui, setUi] = useState(false);
  const [sheet, setSheet] = useState<'toc' | 'settings' | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [fontTick, setFontTick] = useState(0);
  const [positionRestored, setPositionRestored] = useState(false);
  const [counts, setCounts] = useState<{
    key: string;
    counts: number[];
    cursor: number;
    done: boolean;
    est: number;
  } | null>(null);
  const [anim, setAnim] = useState<TurnAnim | null>(null);
  const animSeq = useRef(0);

  const pendingOffset = useRef<number | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const readingRef = useRef<HTMLDivElement>(null);
  const animTimer = useRef<number | null>(null);
  const gesture = useRef({ x: 0, y: 0, t: 0 });
  const loadedRef = useRef(false);
  const progressRef = useRef(progress);
  const goNextRef = useRef<() => void>(() => {});
  const goPrevRef = useRef<() => void>(() => {});
  const volumeReadyRef = useRef(false);
  const selectingRef = useRef(false);
  const selectedTextRef = useRef('');
  const longPressTimer = useRef<number | null>(null);
  const longPressFired = useRef(false);
  const activePointerId = useRef<number | null>(null);
  const pressPoint = useRef<{ x: number; y: number } | null>(null);
  const selectPoint = useRef<{ x: number; y: number } | null>(null);

  progressRef.current = progress;
  const theme = THEMES[settings.theme];
  const night = settings.theme === 'night';

  const cancelLongPressTimer = useCallback(() => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  const exitSelecting = useCallback(() => {
    cancelLongPressTimer();
    selectingRef.current = false;
    selectedTextRef.current = '';
    setSelecting(false);
    setSelectedText('');
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      /* 浏览器不支持就算了 */
    }
  }, [cancelLongPressTimer]);

  /* 长按触发后，等正文切到可选中样式再执行选区 */
  useEffect(() => {
    if (!selecting) return;
    const pt = selectPoint.current;
    selectPoint.current = null;
    if (!pt) return;
    const range = createSentenceRange(pt.x, pt.y);
    const sel = window.getSelection();
    if (!range || !sel) {
      exitSelecting();
      return;
    }
    sel.removeAllRanges();
    sel.addRange(range);
    const text = sel.toString();
    if (!text.trim()) {
      exitSelecting();
      return;
    }
    selectedTextRef.current = text;
    setSelectedText(text);
  }, [selecting, exitSelecting]);

  /* 拖动选区手柄 / 点空白处收起选区时同步复制按钮 */
  useEffect(() => {
    const onSelChange = () => {
      if (!selectingRef.current) return;
      const text = window.getSelection()?.toString() ?? '';
      if (text.trim()) {
        selectedTextRef.current = text;
        setSelectedText(text);
        return;
      }
      window.setTimeout(() => {
        if (!selectingRef.current) return;
        const cur = window.getSelection()?.toString() ?? '';
        if (!cur.trim()) exitSelecting();
      }, 90);
    };
    document.addEventListener('selectionchange', onSelChange);
    return () => document.removeEventListener('selectionchange', onSelChange);
  }, [exitSelecting]);

  /* 翻页 / 改字号等导致排版变化时，收起旧选区 */
  const styleKeyForSelect = `${settings.fontSize}|${settings.lineHeight}|${settings.font}|${fontTick}`;
  useEffect(() => {
    if (selectingRef.current) exitSelecting();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter, page, styleKeyForSelect]);

  /* ── 打开：接着上次的位置 ───────────────────────── */
  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    void getBook(id).then((b) => {
      if (!b) return;
      setBook(b);
      const c = Number(params.get('c'));
      const saved = progressRef.current[id];
      if (Number.isFinite(c) && params.get('c') !== null) {
        setChapter(clamp(c, 0, b.chapterList.length - 1));
        setPage(0);
        setPositionRestored(true);
      } else if (saved) {
        setChapter(clamp(saved.chapter, 0, b.chapterList.length - 1));
        setPage(0);
        pendingOffset.current = saved.offset;
      } else {
        setPositionRestored(true);
      }
    });
  }, [getBook, id, params]);

  /* ── 量一下能放字的区域 ─────────────────────────── */
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const sync = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [book]);

  const style = useMemo(
    () => ({
      width: size.w,
      height: size.h,
      fontSize: settings.fontSize,
      lineHeight: settings.lineHeight,
      fontFamily: FONTS[settings.font],
      gap: Math.round(settings.fontSize * 0.62),
      salt: fontTick,
    }),
    [size, settings.fontSize, settings.lineHeight, settings.font, fontTick],
  );

  const pagesOf = useCallback(
    (idx: number): Page[] => {
      const text = book?.chapterList[idx]?.text ?? '';
      return paginate(text, style);
    },
    [book, style],
  );

  const pages = useMemo<Page[]>(() => {
    if (!book || size.w < 80 || size.h < 80) return [];
    return paginate(book.chapterList[chapter]?.text ?? '', style);
  }, [book, chapter, size, style]);

  /* 记住当前页在章内的位置：换字号、转屏之后还停在同一句话 */
  const styleKey = `${settings.fontSize}|${settings.lineHeight}|${settings.font}|${fontTick}`;
  const styleKeyRef = useRef(styleKey);
  const pageStartRef = useRef(0);
  useEffect(() => {
    pageStartRef.current = pages[page]?.start ?? 0;
  }, [pages, page]);

  /* 刚进来要跳到上次那一页、跳章时落在首页、改排版后按原来的字位置找回 */
  useEffect(() => {
    if (!pages.length) return;
    if (pendingOffset.current !== null) {
      const target = pageAtOffset(pages, pendingOffset.current);
      pendingOffset.current = null;
      setPage(target);
      setPositionRestored(true);
      return;
    }
    if (styleKeyRef.current !== styleKey) {
      styleKeyRef.current = styleKey;
      setPage(pageAtOffset(pages, pageStartRef.current));
      return;
    }
    setPage((p) => clamp(p, 0, pages.length - 1));
  }, [pages, styleKey]);

  const starts = useMemo(
    () => chapterStarts(book?.chapterList.map((c) => c.text) ?? []),
    [book],
  );
  const totalChars = useMemo(
    () => (book ? book.chapterList.reduce((n, c) => n + c.text.length + 1, 0) : 0),
    [book],
  );
  const percent = useMemo(() => {
    if (!book || !pages.length || !totalChars) return 0;
    const abs = (starts[chapter] ?? 0) + (pages[page]?.start ?? 0);
    return clamp(abs / totalChars, 0, 1);
  }, [book, pages, page, chapter, starts, totalChars]);

  /* 全书总页数：按现在的字号/字体/屏幕分批把每一章排一遍，大书也不卡首屏 */
  const countKey = `${book?.id ?? ''}|${styleKey}|${Math.round(size.w)}x${Math.round(size.h)}`;
  useEffect(() => {
    if (!book || size.w < 80 || size.h < 80) return;
    let cancelled = false;
    const total = book.chapterList.length;
    const arr = new Array<number>(total).fill(0);
    let idx = 0;
    let doneChars = 0;
    let donePages = 0;
    let lastPublish = 0;
    const allChars = book.chapterList.reduce((n, c) => n + c.text.length, 0) || 1;
    const step = () => {
      if (cancelled) return;
      const started = performance.now();
      while (idx < total && (idx === 0 || performance.now() - started < 10)) {
        const text = book.chapterList[idx]?.text ?? '';
        const n = paginate(text, style).length;
        arr[idx] = n;
        doneChars += text.length;
        donePages += n;
        idx += 1;
      }
      if (cancelled) return;
      const now = performance.now();
      /* 大书后台算总页数时别每 10ms 就重渲染一次，隔一小段时间发布一次，翻页动画更稳 */
      if (idx >= total || now - lastPublish > 140) {
        lastPublish = now;
        const est = Math.round((donePages / Math.max(1, doneChars)) * allChars);
        setCounts({
          key: countKey,
          counts: arr.slice(),
          cursor: idx,
          done: idx >= total,
          est,
        });
      }
      if (idx < total) window.setTimeout(step, idx < 24 ? 4 : 16);
    };
    step();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, style, countKey]);

  const countsOk = counts?.key === countKey;
  const beforeReady = Boolean(countsOk && counts && counts.cursor > chapter);
  const beforePages = beforeReady
    ? counts!.counts.slice(0, chapter).reduce((a, b) => a + b, 0)
    : 0;
  const totalPages = countsOk && counts?.done
    ? counts.counts.reduce((a, b) => a + b, 0)
    : 0;
  const pageNow = beforeReady ? beforePages + page + 1 : page + 1;
  /* 大书算全书总页数要几秒，先用已排好的章节估一个数，算完再换成准数 */
  const estimate = countsOk && counts?.est ? Math.max(pageNow, counts.est) : 0;
  const pageText = `${pageNow}/${totalPages || estimate || '…'}`;

  /* ── 存进度 ─────────────────────────────────────── */
  useEffect(() => {
    if (!book || !pages.length || !positionRestored) return;
    saveProgress(book.id, {
      chapter,
      offset: pages[page]?.start ?? 0,
      percent,
      seconds: progressRef.current[book.id]?.seconds ?? 0,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id, chapter, page, percent, positionRestored]);

  /* ── 记阅读时长：在页面上每 15 秒记一次 ─────────── */
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') addReadingTime(15);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [addReadingTime]);

  const clearAnim = () => {
    if (animTimer.current) {
      window.clearTimeout(animTimer.current);
      animTimer.current = null;
    }
    setAnim(null);
  };

  const playAnim = (dir: 1 | -1) => {
    if (!pages.length) return;
    const mode = settings.pageTurn;
    if (mode === 'none') {
      clearAnim();
      return;
    }
    if (mode === 'sim') {
      /* 仿真翻页：旧页盖在最上面翻走，新页先在底下铺好，两层都不透明 */
      setAnim({
        dir,
        mode,
        oldSlices: pages[page]?.slices ?? [],
        key: ++animSeq.current,
      });
      if (animTimer.current) window.clearTimeout(animTimer.current);
      /* 正常由 animationend 收尾；这里只做兜底，留足余量避免动画还没播完就被拆掉 */
      animTimer.current = window.setTimeout(() => {
        animTimer.current = null;
        setAnim(null);
      }, SIM_TURN_MS + 240);
      return;
    }
    /* 新页从侧边滑入 / 淡入，旧页不留在下面，避免两层文字叠在一起 */
    setAnim({ dir, mode, key: ++animSeq.current });
    if (animTimer.current) window.clearTimeout(animTimer.current);
    animTimer.current = window.setTimeout(() => {
      animTimer.current = null;
      setAnim(null);
    }, PAGE_TURN_MS + 25);
  };

  const goNext = useCallback(() => {
    if (!book) return;
    if (page < pages.length - 1) {
      playAnim(1);
      setPage(page + 1);
    } else if (chapter < book.chapterList.length - 1) {
      playAnim(1);
      setChapter(chapter + 1);
      setPage(0);
    } else {
      showToast('已经是最后一页了');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, page, pages, chapter, showToast, settings.pageTurn]);

  const goPrev = useCallback(() => {
    if (!book) return;
    if (page > 0) {
      playAnim(-1);
      setPage(page - 1);
    } else if (chapter > 0) {
      playAnim(-1);
      setChapter(chapter - 1);
      setPage(Math.max(0, pagesOf(chapter - 1).length - 1));
    } else {
      showToast('已经是第一页了');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, page, chapter, pagesOf, showToast, settings.pageTurn]);

  goNextRef.current = goNext;
  goPrevRef.current = goPrev;

  /* 音量键翻页只在全屏阅读时生效：工具栏/目录/设置弹层出来时交还给系统调音量 */
  const volumeReady = Boolean(book) && !ui && sheet === null && !selecting;
  volumeReadyRef.current = volumeReady;

  useEffect(() => {
    void setVolumePaging(volumeReady);
  }, [volumeReady]);

  useEffect(() => {
    let disposed = false;
    let handle: PluginListenerHandle | null = null;
    void onVolumeKey((event) => {
      if (disposed || !volumeReadyRef.current) return;
      if (event.direction === 'down') goNextRef.current();
      else goPrevRef.current();
    }).then((h) => {
      if (disposed) void h?.remove();
      else handle = h;
    });
    return () => {
      disposed = true;
      void handle?.remove();
    };
  }, []);

  /* 状态栏背景和当前阅读背景保持同色，浅色底配深色图标、夜间配浅色图标 */
  useEffect(() => {
    void applyStatusBar(theme.bg, !night);
  }, [theme.bg, night]);

  /* 选中的内置字体要等文件加载完再排版，否则量出来的是回退字体的宽度 */
  useEffect(() => {
    const family = FONT_FAMILY_NAMES[settings.font];
    if (!family) return;
    let alive = true;
    const bump = () => {
      if (alive) setFontTick((n) => n + 1);
    };
    if (document.fonts?.load) {
      document.fonts.load(`20px "${family}"`, '天地玄黄').then(bump).catch(bump);
    } else {
      bump();
    }
    return () => {
      alive = false;
    };
  }, [settings.font]);

  /* 键盘：电脑上也能翻 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (selectingRef.current) {
        if (e.key === 'Escape') exitSelecting();
        return;
      }
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'Escape') {
        if (sheet) setSheet(null);
        else setUi(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, sheet, exitSelecting]);

  useEffect(() => () => {
    if (animTimer.current) window.clearTimeout(animTimer.current);
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    if (selectingRef.current) window.getSelection()?.removeAllRanges();
    void setVolumePaging(false);
    void applyStatusBar('#f6f7f9', true);
  }, []);

  const jumpTo = (idx: number) => {
    if (!book) return;
    clearAnim();
    setChapter(clamp(idx, 0, book.chapterList.length - 1));
    setPage(0);
    setSheet(null);
    setUi(false);
  };

  const seek = (pct: number) => {
    if (!book || !totalChars) return;
    const targetChar = pct * totalChars;
    let c = 0;
    while (c < starts.length - 1 && (starts[c + 1] ?? Infinity) <= targetChar) c++;
    const local = (targetChar - (starts[c] ?? 0)) / Math.max(1, book.chapterList[c].text.length);
    const pgs = c === chapter ? pages : pagesOf(c);
    clearAnim();
    setChapter(c);
    setPage(clamp(Math.round(clamp(local, 0, 1) * (pgs.length - 1)), 0, Math.max(0, pgs.length - 1)));
  };

  const onReaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    cancelLongPressTimer();
    longPressFired.current = false;
    if (selectingRef.current) return;

    const x = e.clientX;
    const y = e.clientY;
    gesture.current = { x, y, t: Date.now() };
    activePointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* 某些浏览器不支持就算了 */
    }

    /* 呼出工具栏 / 弹层时、或按在空白处不触发长按选字 */
    if (ui || sheet !== null || !isTextPoint(x, y)) return;
    pressPoint.current = { x, y };
    longPressTimer.current = window.setTimeout(() => {
      longPressTimer.current = null;
      const pt = pressPoint.current;
      if (!pt || selectingRef.current) return;
      longPressFired.current = true;
      const pid = activePointerId.current;
      if (pid !== null) {
        try {
          readingRef.current?.releasePointerCapture(pid);
        } catch {
          /* 已经松开也没关系 */
        }
        activePointerId.current = null;
      }
      selectPoint.current = pt;
      selectingRef.current = true;
      setSelecting(true);
    }, LONG_PRESS_MS);
  };

  const onReaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (selectingRef.current || longPressTimer.current === null) return;
    const pt = pressPoint.current;
    if (!pt) return;
    if (Math.hypot(e.clientX - pt.x, e.clientY - pt.y) > 10) cancelLongPressTimer();
  };

  const onReaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    cancelLongPressTimer();
    activePointerId.current = null;
    if (longPressFired.current) {
      longPressFired.current = false;
      return;
    }
    if (selectingRef.current) {
      /* 选区里点一下只用来收选区，不翻页 */
      exitSelecting();
      return;
    }

    const dx = e.clientX - gesture.current.x;
    const dy = e.clientY - gesture.current.y;
    const rect = e.currentTarget.getBoundingClientRect();
    const swipeMin = Math.max(36, rect.width * 0.1);

    /* 横向滑动翻页：先判断滑，再判断点，呼出菜单时也能直接滑 */
    if (Math.abs(dx) > swipeMin && Math.abs(dx) > Math.abs(dy) * 1.1) {
      if (ui) setUi(false);
      if (dx < 0) goNext();
      else goPrev();
      return;
    }

    if (Math.abs(dx) < 14 && Math.abs(dy) < 14) {
      if (ui) {
        setUi(false);
        return;
      }
      const rel = (e.clientX - rect.left) / rect.width;
      if (rel < 0.32) goPrev();
      else if (rel > 0.68) goNext();
      else setUi(true);
    }
  };

  const onReaderPointerCancel = () => {
    cancelLongPressTimer();
    activePointerId.current = null;
    longPressFired.current = false;
  };

  const copySelectedText = async () => {
    const text = (window.getSelection()?.toString() || selectedTextRef.current || '').trim();
    if (!text) {
      exitSelecting();
      return;
    }
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = copyWithTextarea(text);
    exitSelecting();
    showToast(ok ? '已复制' : '复制失败，请重试');
  };

  if (!book) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-paper text-[13px] text-muted">
        正在打开…
      </div>
    );
  }

  const current = pages[page];
  const simTurn = anim?.mode === 'sim' && anim.oldSlices ? anim : null;

  const renderSlices = (slices: Slice[]) =>
    slices.map((s, i) => (
      <p
        key={i}
        style={{
          textIndent: s.indent ? '2em' : 0,
          margin: `0 0 ${style.gap}px`,
          fontSize: settings.fontSize,
          lineHeight: settings.lineHeight,
          fontFamily: FONTS[settings.font],
        }}
      >
        {s.t}
      </p>
    ));

  const selectionBg = night
    ? 'rgba(108, 136, 178, 0.42)'
    : hexToRgba(theme.accent, 0.3);
  const selectedCount = selectedText.trim().length;

  return (
    <div
      className={`fixed inset-0 flex flex-col select-none${selecting ? ' reader-selecting' : ''}`}
      style={
        {
          background: theme.bg,
          color: theme.text,
          '--reader-sel': selectionBg,
        } as React.CSSProperties
      }
    >
      {/* 正文区：左右留白按屏宽算，字大时看着不那么挤 */}
      <div
        ref={readingRef}
        className="flex-1 overflow-hidden"
        style={{
          paddingLeft: 'max(22px, 6vw)',
          paddingRight: 'max(22px, 6vw)',
          paddingTop: 'calc(env(safe-area-inset-top) + 30px)',
          paddingBottom: 44,
          touchAction: selecting ? 'manipulation' : 'none',
        }}
        onPointerDown={onReaderPointerDown}
        onPointerMove={onReaderPointerMove}
        onPointerUp={onReaderPointerUp}
        onPointerCancel={onReaderPointerCancel}
        onContextMenu={(e) => {
          if ((e.target as Element).closest?.('.reader-page p')) e.preventDefault();
        }}
      >
        {/* ref 放在没有内边距的这一层：拿到的才是真正能排字的宽高 */}
        <div
          ref={areaRef}
          className="relative h-full w-full"
          style={{
            perspective: simTurn ? '1500px' : undefined,
            perspectiveOrigin: '50% 50%',
          }}
        >
          <div
            key={`${chapter}-${page}`}
            className="reader-page absolute inset-0 z-[1]"
            style={{
              background: theme.bg,
              animation:
                !anim || anim.mode === 'sim'
                  ? undefined
                  : anim.mode === 'fade'
                    ? `page-fade-in ${PAGE_TURN_MS}ms ease-out`
                    : `page-in-${anim.dir > 0 ? 'next' : 'prev'} ${PAGE_TURN_MS}ms cubic-bezier(0.22,0.61,0.36,1)`,
            }}
          >
            {current ? renderSlices(current.slices) : null}
          </div>
          {simTurn ? (
            <div
              key={`cast-${simTurn.key}`}
              className={`page-turn-cast ${
                simTurn.dir > 0 ? 'page-turn-cast-next' : 'page-turn-cast-prev'
              }`}
              aria-hidden
            />
          ) : null}
          {simTurn ? (
            <div
              key={`flip-${simTurn.key}`}
              className={`page-flip ${
                simTurn.dir > 0 ? 'page-flip-next' : 'page-flip-prev'
              }`}
              onAnimationEnd={(e) => {
                if (e.target !== e.currentTarget) return;
                if (animTimer.current) {
                  window.clearTimeout(animTimer.current);
                  animTimer.current = null;
                }
                setAnim((cur) =>
                  cur && cur.mode === 'sim' && cur.key === simTurn.key ? null : cur,
                );
              }}
            >
              <div
                className="reader-page page-flip-face"
                style={{ backgroundColor: theme.bg }}
              >
                {renderSlices(simTurn.oldSlices ?? [])}
                <div className="page-flip-shade" aria-hidden />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* 页脚：章节 · 全书页码/总页数 · 百分比 */}
      <div
        className="pointer-events-none flex items-center justify-between gap-3 px-[max(22px,6vw)] pb-[max(env(safe-area-inset-bottom),10px)] text-[10.5px]"
        style={{ color: theme.sub }}
      >
        <span className="min-w-0 flex-1 truncate">{book.chapterList[chapter]?.title}</span>
        <span className="shrink-0 tabular-nums">
          {pageText} · {Math.round(percent * 100)}%
        </span>
      </div>

      {/* 长按选中文字后的复制浮条 */}
      {selecting && selectedCount > 0 ? (
        <div
          className="fixed left-1/2 z-50 flex -translate-x-1/2 items-center rounded-full p-1 pl-3.5"
          style={{
            bottom: 'calc(max(env(safe-area-inset-bottom), 10px) + 38px)',
            background: night ? 'rgba(44, 46, 51, 0.97)' : 'rgba(255, 255, 255, 0.97)',
            color: night ? '#e8eaed' : '#1b1e23',
            border: `1px solid ${night ? 'rgba(255,255,255,0.1)' : 'rgba(20,24,33,0.08)'}`,
            boxShadow: night
              ? '0 10px 28px rgba(0,0,0,0.5)'
              : '0 10px 28px rgba(20,24,33,0.18)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            animation: 'context-pop 0.16s cubic-bezier(0.2,0.8,0.2,1) both',
          }}
        >
          <span className="whitespace-nowrap text-[11px] tabular-nums" style={{ opacity: 0.55 }}>
            已选 {selectedCount} 字
          </span>
          <button
            onClick={() => void copySelectedText()}
            className="tap-scale ml-2 h-8 rounded-full px-4 text-[13px] font-medium"
            style={{
              background: night ? '#e8eaed' : '#1b1e23',
              color: night ? '#1b1e23' : '#ffffff',
            }}
          >
            复制
          </button>
          <button
            onClick={exitSelecting}
            className="tap-scale ml-0.5 h-8 rounded-full px-3 text-[13px]"
            style={{ color: theme.sub }}
          >
            取消
          </button>
        </div>
      ) : null}

      {/* 顶栏 */}
      <div
        className="absolute inset-x-0 top-0 z-30 transition-all duration-200"
        style={{
          background: night ? 'rgba(23,24,27,0.96)' : `${theme.bg}f5`,
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          borderBottom: `1px solid ${theme.line}`,
          transform: ui ? 'translateY(0)' : 'translateY(-104%)',
          opacity: ui ? 1 : 0,
        }}
      >
        <div className="safe-top flex items-center gap-1 px-3 pb-2">
          <button
            onClick={() => navigate(-1)}
            className="tap-scale rounded-full p-2"
            aria-label="返回"
          >
            <ChevronLeft size={22} />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <div className="truncate text-[13px] font-medium">{book.title}</div>
            <div className="truncate text-[10px]" style={{ color: theme.sub }}>
              {book.chapterList[chapter]?.title}
            </div>
          </div>
          {/* 右侧留出和返回键同宽的空位，让中间书名保持居中；原来的 Aa 已删掉 */}
          <div className="w-[38px] shrink-0" aria-hidden />
        </div>
      </div>

      {/* 底栏 */}
      <div
        className="absolute inset-x-0 bottom-0 z-30 transition-all duration-200"
        style={{
          background: night ? 'rgba(23,24,27,0.97)' : `${theme.bg}f7`,
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          borderTop: `1px solid ${theme.line}`,
          transform: ui ? 'translateY(0)' : 'translateY(110%)',
          opacity: ui ? 1 : 0,
        }}
      >
        <div className="px-4 pt-3">
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(percent * 1000)}
            onChange={(e) => seek(Number(e.target.value) / 1000)}
            className="reader-progress h-1.5 w-full appearance-none rounded-full"
            style={{
              background: `linear-gradient(90deg, ${theme.accent} ${
                percent * 100
              }%, ${theme.line} ${percent * 100}%)`,
            }}
          />
          <div className="mt-1.5 flex justify-between text-[10px]" style={{ color: theme.sub }}>
            <span>
              第 {chapter + 1} / {book.chapterList.length} 章
            </span>
            <span className="tabular-nums">
              {pageText} 页 · {Math.round(percent * 100)}%
            </span>
          </div>
        </div>
        <div className="safe-bottom flex items-stretch justify-around px-2 pt-1.5">
          <ToolButton
            label="目录"
            onClick={() => setSheet('toc')}
            icon={<List size={19} strokeWidth={1.9} />}
          />
          <ToolButton
            label="设置"
            onClick={() => setSheet('settings')}
            icon={<SlidersHorizontal size={19} strokeWidth={1.9} />}
          />
          <ToolButton
            label={night ? '日间' : '夜间'}
            onClick={() => updateSettings({ theme: night ? 'paper' : 'night' })}
            icon={night ? <Sun size={19} strokeWidth={1.9} /> : <Moon size={19} strokeWidth={1.9} />}
          />
        </div>
      </div>

      {/* 目录：左侧抽屉 */}
      <Sheet
        open={sheet === 'toc'}
        onClose={() => setSheet(null)}
        title="目录"
        dark={night}
        placement="left"
      >
        <div>
          {book.chapterList.map((c, i) => (
            <button
              key={i}
              onClick={() => jumpTo(i)}
              className="flex w-full items-center gap-3 px-5 py-3 text-left"
              style={{
                borderBottom: `1px solid ${night ? 'rgba(255,255,255,0.06)' : '#f1f2f4'}`,
                color: i === chapter ? (night ? '#d8dce0' : '#2b5ce6') : undefined,
              }}
            >
              <span className="w-8 shrink-0 text-[11px] tabular-nums" style={{ color: theme.sub }}>
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px]">{c.title}</span>
              {i === chapter ? <span className="text-[10px]" style={{ color: theme.sub }}>在读</span> : null}
            </button>
          ))}
        </div>
      </Sheet>

      {/* 阅读设置 */}
      <Sheet
        open={sheet === 'settings'}
        onClose={() => setSheet(null)}
        title="阅读设置"
        dark={night}
        maxHeight="72vh"
      >
        <div className="px-5 pb-4">
          <Section label="字号">
            <div className="flex items-center gap-3">
              <StepBtn
                night={night}
                onClick={() => updateSettings({ fontSize: clamp(settings.fontSize - 1, 14, 30) })}
              >
                A-
              </StepBtn>
              <div className="flex flex-1 items-center gap-1">
                {[15, 17, 19, 21, 23, 26].map((s) => (
                  <button
                    key={s}
                    onClick={() => updateSettings({ fontSize: s })}
                    className="h-8 flex-1 rounded-md text-[11px]"
                    style={{
                      background:
                        settings.fontSize === s
                          ? night
                            ? 'rgba(255,255,255,0.14)'
                            : '#eef1fb'
                          : 'transparent',
                      color: settings.fontSize === s ? (night ? '#e6e8ea' : '#2b5ce6') : theme.sub,
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <StepBtn
                night={night}
                onClick={() => updateSettings({ fontSize: clamp(settings.fontSize + 1, 14, 30) })}
              >
                A+
              </StepBtn>
            </div>
          </Section>

          <Section label="行距">
            <div className="flex gap-2">
              {[
                { v: 1.55, gap: 3, label: '紧凑' },
                { v: 1.75, gap: 5, label: '适中' },
                { v: 2.0, gap: 8, label: '宽松' },
              ].map((o) => {
                const active = Math.abs(settings.lineHeight - o.v) < 0.01;
                return (
                  <button
                    key={o.v}
                    onClick={() => updateSettings({ lineHeight: o.v })}
                    aria-label={`行距${o.label}`}
                    className="flex h-9 flex-1 items-center justify-center rounded-lg"
                    style={{
                      background: active
                        ? night
                          ? 'rgba(255,255,255,0.14)'
                          : '#eef1fb'
                        : night
                          ? 'rgba(255,255,255,0.05)'
                          : '#f7f8fa',
                      color: active ? (night ? '#e6e8ea' : '#2b5ce6') : theme.sub,
                    }}
                  >
                    <span className="flex w-[22px] flex-col" style={{ gap: o.gap }}>
                      {[0, 1, 2, 3].map((i) => (
                        <span
                          key={i}
                          className="block h-[1.5px] w-full rounded-full"
                          style={{ background: 'currentColor' }}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section label="背景">
            <div className="flex gap-3">
              {(
                [
                  ['paper', '#f6efdf'],
                  ['white', '#ffffff'],
                  ['green', '#e7efe3'],
                  ['mist', '#e7edf1'],
                  ['rose', '#efe4e2'],
                  ['lavender', '#ebe6f0'],
                  ['night', '#17181b'],
                ] as const
              ).map(([key, color]) => (
                <button
                  key={key}
                  onClick={() => updateSettings({ theme: key })}
                  className="h-8 w-8 rounded-full"
                  style={{
                    background: color,
                    boxShadow:
                      settings.theme === key
                        ? '0 0 0 2px var(--color-accent)'
                        : 'inset 0 0 0 1px rgba(0,0,0,0.12)',
                  }}
                  aria-label={key}
                />
              ))}
            </div>
          </Section>

          <Section label="字体">
            <div className="grid grid-cols-4 gap-1.5">
              {FONT_OPTIONS.map(([key, label]) => {
                const active = settings.font === key;
                return (
                  <button
                    key={key}
                    onClick={() => updateSettings({ font: key })}
                    className="rounded-xl py-2 text-[11.5px] transition-colors"
                    style={{
                      background: active
                        ? night
                          ? 'rgba(255,255,255,0.14)'
                          : '#eef1fb'
                        : night
                          ? 'rgba(255,255,255,0.05)'
                          : '#f7f8fa',
                      color: active ? (night ? '#e6e8ea' : '#2b5ce6') : undefined,
                      boxShadow: active
                        ? `inset 0 0 0 1px ${night ? 'rgba(255,255,255,0.18)' : 'rgba(43,92,230,0.28)'}`
                        : undefined,
                      fontFamily: FONTS[key],
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </Section>

          <Section label="翻页方式">
            <div className="flex gap-2">
              {PAGE_TURN_OPTIONS.map(([key, label]) => {
                const active = settings.pageTurn === key;
                return (
                  <button
                    key={key}
                    onClick={() => updateSettings({ pageTurn: key })}
                    className="h-9 flex-1 rounded-lg text-[12px] transition-colors"
                    style={{
                      background: active
                        ? night
                          ? 'rgba(255,255,255,0.14)'
                          : '#eef1fb'
                        : night
                          ? 'rgba(255,255,255,0.05)'
                          : '#f7f8fa',
                      color: active ? (night ? '#e6e8ea' : '#2b5ce6') : theme.sub,
                      fontWeight: active ? 500 : 400,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </Section>
        </div>
      </Sheet>
    </div>
  );
}

function Section({
  label,
  sub,
  children,
}: {
  label: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="pt-3.5">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-[12px] font-medium opacity-80">{label}</span>
        {sub ? <span className="text-[10.5px] opacity-50">{sub}</span> : null}
      </div>
      {children}
    </div>
  );
}

function StepBtn({
  children,
  onClick,
  night,
}: {
  children: React.ReactNode;
  onClick: () => void;
  night: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className="h-7 w-9 shrink-0 rounded-lg text-[12px] font-medium"
      style={{ background: night ? 'rgba(255,255,255,0.08)' : '#f2f3f6' }}
    >
      {children}
    </button>
  );
}

function ToolButton({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="tap-scale flex flex-1 flex-col items-center gap-1 py-1.5 text-[10.5px] opacity-85"
    >
      {icon}
      {label}
    </button>
  );
}