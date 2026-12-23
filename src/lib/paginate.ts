export type Slice = { t: string; indent: boolean };
export type Page = { start: number; slices: Slice[] };

export type PageStyle = {
  width: number;
  height: number;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  /** 段间距（px） */
  gap: number;
  /** 字体文件加载完等情况下换一个缓存分区，强制重新排版 */
  salt?: number;
};

let measureEl: HTMLDivElement | null = null;

function measure(): HTMLDivElement {
  if (measureEl) return measureEl;
  const el = document.createElement('div');
  el.className = 'reader-measure';
  document.body.appendChild(el);
  measureEl = el;
  return el;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function toHtml(slices: Slice[], gap: number): string {
  return slices
    .map(
      (s) =>
        `<p style="text-indent:${s.indent ? '2em' : '0'};margin:0 0 ${gap}px">${escapeHtml(s.t)}</p>`,
    )
    .join('');
}

/** 别在句子中间断开：优先切在最近的句末标点 */
function cutAt(s: string, max: number): number {
  const floor = Math.floor(max * 0.72);
  for (let i = max - 1; i >= floor; i--) {
    if ('。！？；…”』'.includes(s[i]) && i + 1 <= max) return i + 1;
  }
  for (let i = max - 1; i >= floor; i--) {
    if ('，、：'.includes(s[i])) return i + 1;
  }
  return max;
}

const cache = new Map<string, Page[]>();

export function paginate(text: string, style: PageStyle): Page[] {
  const key = [
    Math.round(style.width),
    Math.round(style.height),
    style.fontSize,
    style.lineHeight,
    style.fontFamily,
    style.gap,
    style.salt ?? 0,
    text.length,
    text.slice(0, 24),
    text.slice(-24),
  ].join('|');

  const hit = cache.get(key);
  if (hit) return hit;

  const el = measure();
  el.style.width = `${style.width}px`;
  el.style.fontSize = `${style.fontSize}px`;
  el.style.lineHeight = String(style.lineHeight);
  el.style.fontFamily = style.fontFamily;
  el.style.boxSizing = 'border-box';

  const heightOf = (slices: Slice[]) => {
    el.innerHTML = toHtml(slices, style.gap);
    return el.scrollHeight;
  };
  const fits = (slices: Slice[]) => heightOf(slices) <= style.height;

  const paras = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const pages: Page[] = [];
  let cur: Slice[] = [];
  let curStart = 0;
  let pos = 0;

  for (const para of paras) {
    const paraStart = pos;
    pos += para.length + 1;
    let rest = para;

    while (rest.length) {
      const atStart = rest.length === para.length;
      const whole: Slice = { t: rest, indent: atStart };

      if (fits([...cur, whole])) {
        cur.push(whole);
        break;
      }

      let lo = 1;
      let hi = rest.length;
      let best = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (fits([...cur, { t: rest.slice(0, mid), indent: atStart }])) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      if (best === 0) {
        if (cur.length) {
          /* 这页已经满了，收页重来 */
          pages.push({ start: curStart, slices: cur });
          cur = [];
          curStart = paraStart + (para.length - rest.length);
          continue;
        }
        best = 1; /* 页面小到放不下一个字，硬塞一个免得死循环 */
      }

      const cut = best < rest.length ? cutAt(rest, best) : best;
      cur.push({ t: rest.slice(0, cut), indent: atStart });
      pages.push({ start: curStart, slices: cur });
      rest = rest.slice(cut);
      cur = [];
      curStart = paraStart + (para.length - rest.length);
    }
  }

  if (cur.length) pages.push({ start: curStart, slices: cur });
  if (!pages.length) pages.push({ start: 0, slices: [] });

  if (cache.size > 60) cache.clear();
  cache.set(key, pages);
  return pages;
}

/** 章内字符偏移 → 落在第几页 */
export function pageAtOffset(pages: Page[], offset: number): number {
  for (let i = 0; i < pages.length; i++) {
    const next = i + 1 < pages.length ? pages[i + 1].start : Number.MAX_SAFE_INTEGER;
    if (offset >= pages[i].start && offset < next) return i;
  }
  return pages.length - 1;
}

/** 这一章在全书中是第几个字开始（按原始字符数算，给进度条用） */
export function chapterStarts(texts: string[]): number[] {
  const out: number[] = [];
  let sum = 0;
  for (const t of texts) {
    out.push(sum);
    sum += t.length + 1;
  }
  return out;
}