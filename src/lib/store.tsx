import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { bookDb } from './db';
import { countWords } from './parse';
import type { Book, BookMeta, Progress, ReaderSettings } from './types';
import { SAMPLE_BOOKS } from '@/data/samples';

const LIB_KEY = 'shiyue:library';
const PROG_KEY = 'shiyue:progress';
const SET_KEY = 'shiyue:settings';
const DAILY_KEY = 'shiyue:daily';
const SEED_KEY = 'shiyue:seeded';

export const DEFAULT_SETTINGS: ReaderSettings = {
  fontSize: 19,
  lineHeight: 1.75,
  font: 'serif',
  theme: 'paper',
  dim: 0,
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 存不下就算了，别把页面搞崩 */
  }
}

export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

type Ctx = {
  books: BookMeta[];
  ready: boolean;
  progress: Record<string, Progress>;
  settings: ReaderSettings;
  daily: Record<string, number>;
  toast: string | null;
  showToast: (msg: string) => void;
  addBooks: (input: AddBookInput[]) => Promise<string[]>;
  removeBook: (id: string) => Promise<void>;
  getBook: (id: string) => Promise<Book | undefined>;
  saveProgress: (id: string, next: Omit<Progress, 'updatedAt'>) => void;
  addReadingTime: (seconds: number) => void;
  updateSettings: (patch: Partial<ReaderSettings>) => void;
};

export type AddBookInput = {
  id?: string;
  title: string;
  author: string;
  intro?: string;
  hue?: number;
  chapters: Book['chapterList'];
  source?: BookMeta['source'];
};

const LibraryContext = createContext<Ctx | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [books, setBooks] = useState<BookMeta[]>(() => {
    const list = read<BookMeta[]>(LIB_KEY, []);
    /* 1.1.0 改名 Read：老书架里内置样书的作者还存着旧名字，顺手换掉 */
    let renamed = false;
    const fixed = list.map((b) => {
      if (b.source === 'builtin' && b.author === '拾页原创') {
        renamed = true;
        return { ...b, author: 'Read 原创' };
      }
      return b;
    });
    if (renamed) write(LIB_KEY, fixed);
    return fixed;
  });
  const [progress, setProgress] = useState<Record<string, Progress>>(() =>
    read<Record<string, Progress>>(PROG_KEY, {}),
  );
  const [settings, setSettings] = useState<ReaderSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...read<Partial<ReaderSettings>>(SET_KEY, {}),
  }));
  const [daily, setDaily] = useState<Record<string, number>>(() =>
    read<Record<string, number>>(DAILY_KEY, {}),
  );
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const cache = useRef(new Map<string, Book>());
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

  const addBooks = useCallback(async (input: AddBookInput[]) => {
    const added: BookMeta[] = [];
    for (const item of input) {
      const chapters = item.chapters.filter((c) => c.text.trim());
      if (!chapters.length) continue;
      const id =
        item.id ?? `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const book: Book = {
        id,
        title: item.title.trim() || '未命名',
        author: item.author.trim() || '佚名',
        intro: item.intro ?? '',
        hue: item.hue ?? Math.floor(Math.random() * 360),
        chapters: chapters.length,
        words: chapters.reduce((n, c) => n + countWords(c.text), 0),
        source: item.source ?? 'import',
        addedAt: Date.now(),
        chapterList: chapters,
      };
      await bookDb.put(book);
      cache.current.set(id, book);
      const { chapterList: _omit, ...meta } = book;
      void _omit;
      added.push(meta);
    }
    if (added.length) {
      setBooks((prev) => {
        const seen = new Set<string>();
        /* 新加的排前面；同一本重复加入只留最新的一份 */
        const next = [...added.slice().reverse(), ...prev].filter((b) =>
          seen.has(b.id) ? false : (seen.add(b.id), true),
        );
        write(LIB_KEY, next);
        return next;
      });
    }
    return added.map((b) => b.id);
  }, []);

  const removeBook = useCallback(async (id: string) => {
    await bookDb.remove(id);
    cache.current.delete(id);
    setBooks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      write(LIB_KEY, next);
      return next;
    });
    setProgress((prev) => {
      const next = { ...prev };
      delete next[id];
      write(PROG_KEY, next);
      return next;
    });
  }, []);

  const getBook = useCallback(async (id: string) => {
    const hit = cache.current.get(id);
    if (hit) return hit;
    const fromDb = await bookDb.get(id);
    if (fromDb) cache.current.set(id, fromDb);
    return fromDb;
  }, []);

  const saveProgress = useCallback((id: string, next: Omit<Progress, 'updatedAt'>) => {
    setProgress((prev) => {
      const merged = { ...prev, [id]: { ...next, updatedAt: Date.now() } };
      write(PROG_KEY, merged);
      return merged;
    });
  }, []);

  const addReadingTime = useCallback((seconds: number) => {
    if (seconds < 1) return;
    setDaily((prev) => {
      const key = todayKey();
      const next = { ...prev, [key]: (prev[key] ?? 0) + seconds };
      write(DAILY_KEY, next);
      return next;
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      write(SET_KEY, next);
      return next;
    });
  }, []);

  /* 首次打开：书架空着就先放一本原创短篇，别让新装的人对着一张空书架 */
  useEffect(() => {
    const boot = async () => {
      const seeded = localStorage.getItem(SEED_KEY);
      const list = read<BookMeta[]>(LIB_KEY, []);
      if (!seeded && list.length === 0 && SAMPLE_BOOKS[0]) {
        const s = SAMPLE_BOOKS[0];
        await addBooks([
          {
            id: s.id,
            title: s.title,
            author: s.author,
            intro: s.intro,
            hue: s.hue,
            chapters: s.chapters,
            source: 'builtin',
          },
        ]);
        localStorage.setItem(SEED_KEY, '1');
      }
      setReady(true);
    };
    void boot();
  }, [addBooks]);

  const value = useMemo<Ctx>(
    () => ({
      books,
      ready,
      progress,
      settings,
      daily,
      toast,
      showToast,
      addBooks,
      removeBook,
      getBook,
      saveProgress,
      addReadingTime,
      updateSettings,
    }),
    [
      books,
      ready,
      progress,
      settings,
      daily,
      toast,
      showToast,
      addBooks,
      removeBook,
      getBook,
      saveProgress,
      addReadingTime,
      updateSettings,
    ],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): Ctx {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary 必须在 LibraryProvider 里用');
  return ctx;
}

export function formatDuration(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 1) return seconds > 0 ? '不到 1 分钟' : '0 分钟';
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} 小时 ${rest} 分` : `${h} 小时`;
}

export function formatWords(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)} 万字`;
  return `${n} 字`;
}