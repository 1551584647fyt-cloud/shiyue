import JSZip from 'jszip';
import type { Chapter } from './types';

/* ── 纯文本 ─────────────────────────────────────────── */

/** 中文 txt 十有八九是 GBK，先按 UTF-8 严解，崩了再退回 GBK */
export function decodeText(buf: ArrayBuffer): string {
  let text = '';
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    try {
      text = new TextDecoder('gbk').decode(buf);
    } catch {
      text = new TextDecoder('utf-8').decode(buf);
    }
  }
  return text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u3000/g, ' ');
}

const HEADING =
  /^\s*(?:第\s*[0-9零一二三四五六七八九十百千万两]{1,10}\s*[章节回卷集部篇]|序章|序言|楔子|引子|尾声|终章|后记|番外)[^\n]{0,36}$/;

/** 有章节标记就按标记切，没有就按段落长度硬切 */
export function splitChapters(raw: string): Chapter[] {
  const text = raw.replace(/\n{3,}/g, '\n\n').trim();
  const lines = text.split('\n');
  const marks: { line: number; title: string }[] = [];

  lines.forEach((line, i) => {
    const t = line.trim();
    if (!t || t.length > 40) return;
    if (HEADING.test(t)) marks.push({ line: i, title: t });
  });

  if (marks.length >= 2) {
    const chapters: Chapter[] = [];
    const head = {
      title: marks[0].title,
      text: lines.slice(0, marks[0].line).join('\n').trim(),
    };
    /* 开头那段当成序（太短就不要，多半只是书名作者） */
    if (head.text.length > 300) chapters.push({ title: '序', text: head.text });

    marks.forEach((m, idx) => {
      const end = idx + 1 < marks.length ? marks[idx + 1].line : lines.length;
      const body = lines.slice(m.line + 1, end).join('\n').trim();
      if (body) chapters.push({ title: m.title, text: body });
    });
    if (chapters.length >= 2) return chapters;
  }

  /* 没章节标记：每 2600 字左右在段落边界切一节 */
  const paras = text.split('\n').filter((p) => p.trim());
  const chunks: Chapter[] = [];
  let buf: string[] = [];
  let size = 0;
  const flush = () => {
    if (!buf.length) return;
    chunks.push({ title: `第${chunks.length + 1}节`, text: buf.join('\n') });
    buf = [];
    size = 0;
  };
  for (const p of paras) {
    buf.push(p);
    size += p.length;
    if (size >= 2600) flush();
  }
  flush();
  return chunks.length ? chunks : [{ title: '正文', text: text || '（这本书里没有字）' }];
}

export function countWords(text: string): number {
  return text.replace(/\s/g, '').length;
}

/* ── epub ───────────────────────────────────────────── */

function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,svg').forEach((n) => n.remove());
  const out: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out.push(node.textContent ?? '');
      return;
    }
    if (!(node instanceof Element)) return;
    if (node.tagName === 'BR') {
      out.push('\n');
      return;
    }
    const block = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|SECTION|ARTICLE|TR|TABLE|FIGURE|PRE|HR)$/.test(node.tagName);
    if (block) out.push('\n');
    node.childNodes.forEach(walk);
    if (block) out.push('\n');
  };
  walk(doc.body);
  return out
    .join('')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n[ ]*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const decodeXml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

function resolvePath(base: string, rel: string): string {
  const stack = base.split('/');
  stack.pop();
  for (const part of decodeURIComponent(rel).split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return stack.join('/');
}

export type ParsedBook = { title: string; author: string; chapters: Chapter[] };

export async function parseEpub(buf: ArrayBuffer): Promise<ParsedBook> {
  const zip = await JSZip.loadAsync(buf);

  const container = await zip.file('META-INF/container.xml')?.async('string');
  if (!container) throw new Error('这不是一本正常的 epub');
  const opfPath = /full-path="([^"]+)"/.exec(container)?.[1];
  if (!opfPath) throw new Error('epub 里找不到 opf');

  const opfFile = zip.file(decodeURIComponent(opfPath));
  if (!opfFile) throw new Error('epub 的 opf 读不出来');
  const opf = await opfFile.async('string');
  const doc = new DOMParser().parseFromString(opf, 'text/xml');

  const metaText = (tag: string) => {
    const el = doc.getElementsByTagName(`dc:${tag}`)[0] ?? doc.getElementsByTagName(tag)[0];
    return el?.textContent?.trim() ?? '';
  };

  const title = decodeXml(metaText('title')) || '未命名';
  const author = decodeXml(metaText('creator')) || '佚名';

  const manifest = new Map<string, string>();
  for (const item of Array.from(doc.getElementsByTagName('item'))) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (id && href) manifest.set(id, resolvePath(opfPath, href));
  }

  const spine: string[] = [];
  for (const ref of Array.from(doc.getElementsByTagName('itemref'))) {
    const id = ref.getAttribute('idref');
    const href = id ? manifest.get(id) : undefined;
    if (href && /\.x?html?$|\.htm$/i.test(href)) spine.push(href);
  }

  const chapters: Chapter[] = [];
  for (const path of spine.slice(0, 3000)) {
    const file = zip.file(path);
    if (!file) continue;
    const html = await file.async('string');
    const body = htmlToText(html);
    if (body.length < 2) continue;
    const heading =
      /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(html)?.[1]?.replace(/<[^>]+>/g, '').trim() ??
      /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim();
    const fallback = `第${chapters.length + 1}章`;
    chapters.push({
      title: decodeXml(heading || fallback).slice(0, 40) || fallback,
      text: body,
    });
  }

  if (!chapters.length) throw new Error('epub 里没读到正文');
  return { title, author, chapters };
}

function stripMarkupTitle(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseHtmlBook(html: string, fallbackName: string): ParsedBook {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,svg,nav,header,footer').forEach((n) => n.remove());
  const title =
    stripMarkupTitle(doc.title || '').slice(0, 60) ||
    stripMarkupTitle(doc.querySelector('h1')?.innerHTML || '').slice(0, 60) ||
    fallbackName;
  const text = htmlToText(html);
  if (!text.trim()) throw new Error('这个网页里没读到正文');
  return { title, author: '本地导入', chapters: splitChapters(text) };
}

function parseFb2Book(xml: string, fallbackName: string): ParsedBook {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('fb2 文件解析失败');
  const pick = (tag: string) =>
    Array.from(doc.getElementsByTagName(tag))
      .map((el) => el.textContent?.replace(/\s+/g, ' ').trim() ?? '')
      .filter(Boolean);
  const title = pick('book-title')[0] || fallbackName;
  const author =
    [pick('first-name')[0], pick('middle-name')[0], pick('last-name')[0]]
      .filter(Boolean)
      .join(' ')
      .trim() ||
    pick('nickname')[0] ||
    '本地导入';

  const bodies = Array.from(doc.getElementsByTagName('body'));
  const chapters: Chapter[] = [];
  const sectionText = (section: Element) => {
    const parts: string[] = [];
    const walk = (el: Element) => {
      for (const child of Array.from(el.children)) {
        const tag = child.tagName.toLowerCase();
        if (tag === 'title') continue;
        if (tag === 'section') {
          const sub = Array.from(child.children).find((c) => c.tagName.toLowerCase() === 'title');
          const subText = sub?.textContent?.replace(/\s+/g, ' ').trim();
          if (subText) parts.push(subText);
          walk(child);
        } else if (tag === 'p' || tag === 'subtitle' || tag === 'v') {
          const t = child.textContent?.replace(/\s+/g, ' ').trim();
          if (t) parts.push(t);
        } else if (tag === 'empty-line') {
          parts.push('');
        } else {
          walk(child);
        }
      }
    };
    walk(section);
    return parts.join('\n').trim();
  };
  for (const body of bodies) {
    const sections = Array.from(body.children).filter((el) => el.tagName.toLowerCase() === 'section');
    if (!sections.length) {
      const text = body.textContent?.trim();
      if (text) chapters.push({ title: '正文', text });
      continue;
    }
    for (const section of sections) {
      const titleEl = Array.from(section.children).find((c) => c.tagName.toLowerCase() === 'title');
      const title = titleEl?.textContent?.replace(/\s+/g, ' ').trim() || `第${chapters.length + 1}章`;
      const text = sectionText(section);
      if (text) chapters.push({ title: title.slice(0, 40), text });
    }
  }
  if (!chapters.length) {
    const text = doc.documentElement?.textContent?.trim() ?? '';
    if (!text) throw new Error('fb2 里没读到正文');
    return { title, author, chapters: splitChapters(text) };
  }
  return { title, author, chapters };
}

async function parseDocxBook(buf: ArrayBuffer, fallbackName: string): Promise<ParsedBook> {
  const zip = await JSZip.loadAsync(buf);
  const file = zip.file('word/document.xml');
  if (!file) throw new Error('不是正常的 docx 文档');
  const xml = await file.async('string');
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('docx 内容读不出来');

  const paras = Array.from(doc.getElementsByTagName('w:p'))
    .map((p) => {
      const text = Array.from(p.getElementsByTagName('w:t'))
        .map((t) => t.textContent ?? '')
        .join('')
        .trim();
      const styleEl = p.getElementsByTagName('w:pStyle')[0];
      const style = styleEl?.getAttribute('w:val') ?? styleEl?.getAttribute('val') ?? '';
      return { text, heading: /heading|title/i.test(style) };
    })
    .filter((p) => p.text);

  if (!paras.length) throw new Error('docx 里没读到正文');

  const headingMarks = paras.filter((p) => p.heading);
  if (headingMarks.length >= 2) {
    const chapters: Chapter[] = [];
    let currentTitle = '';
    let currentBody: string[] = [];
    const flush = () => {
      const text = currentBody.join('\n').trim();
      if (currentTitle && text) {
        chapters.push({ title: currentTitle.slice(0, 40), text });
      } else if (text) {
        chapters.push({ title: `第${chapters.length + 1}章`, text });
      }
      currentBody = [];
    };
    for (const p of paras) {
      if (p.heading) {
        if (currentTitle || currentBody.length) flush();
        currentTitle = p.text;
      } else {
        currentBody.push(p.text);
      }
    }
    flush();
    if (chapters.length) return { title: fallbackName, author: '本地导入', chapters };
  }

  return {
    title: fallbackName,
    author: '本地导入',
    chapters: splitChapters(paras.map((p) => p.text).join('\n')),
  };
}

function parseMarkdownBook(raw: string, fallbackName: string): ParsedBook {
  const lines = raw.split('\n');
  const marks: { line: number; title: string }[] = [];
  lines.forEach((line, i) => {
    const m = /^\s{0,3}#{1,3}\s+(.+?)\s*#*\s*$/.exec(line);
    if (m?.[1]) marks.push({ line: i, title: m[1].trim() });
  });
  if (marks.length >= 2) {
    const chapters: Chapter[] = [];
    const head = lines.slice(0, marks[0].line).join('\n').trim();
    if (head.length > 300) chapters.push({ title: '序', text: head });
    marks.forEach((m, idx) => {
      const end = idx + 1 < marks.length ? marks[idx + 1].line : lines.length;
      const body = lines
        .slice(m.line + 1, end)
        .join('\n')
        .trim();
      if (body) chapters.push({ title: m.title.slice(0, 40), text: body });
    });
    if (chapters.length >= 2) return { title: fallbackName, author: '本地导入', chapters };
  }
  return { title: fallbackName, author: '本地导入', chapters: splitChapters(raw) };
}

/** txt / epub / md / html / fb2 / docx 统一入口 */
export async function parseBookFile(file: File): Promise<ParsedBook> {
  const buf = await file.arrayBuffer();
  const name = file.name.replace(/\.[^.]+$/, '');
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  const mime = (file.type || '').toLowerCase();
  const isEpub = ext === 'epub' || mime === 'application/epub+zip';
  const isDocx =
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isHtml = ext === 'html' || ext === 'htm' || mime === 'text/html' || mime === 'application/xhtml+xml';
  const isFb2 = ext === 'fb2' || mime.includes('fictionbook') || mime === 'application/xml';
  const isMd = ext === 'md' || ext === 'markdown' || mime === 'text/markdown';

  if (isEpub) {
    const parsed = await parseEpub(buf);
    return { ...parsed, title: parsed.title === '未命名' ? name : parsed.title };
  }
  if (isDocx) {
    try {
      const parsed = await parseDocxBook(buf, name);
      return { ...parsed, title: parsed.title === '未命名' ? name : parsed.title };
    } catch (err) {
      // 有些文件扩展名是 docx，实际却不是 zip（比如被改了后缀的普通文本）；不是 zip 就按 txt 再试一次
      const first = new Uint8Array(buf.slice(0, 4));
      const isZip = first[0] === 0x50 && first[1] === 0x4b;
      if (!isZip) {
        const text = decodeText(buf);
        return { title: name, author: '本地导入', chapters: splitChapters(text) };
      }
      throw err;
    }
  }
  if (isHtml) {
    const html = decodeText(buf);
    return parseHtmlBook(html, name);
  }
  if (isFb2) {
    const xml = decodeText(buf);
    return parseFb2Book(xml, name);
  }
  if (isMd) {
    return parseMarkdownBook(decodeText(buf), name);
  }
  const text = decodeText(buf);
  const chapters = splitChapters(text);
  return { title: name, author: '本地导入', chapters };
}