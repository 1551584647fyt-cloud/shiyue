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
import {
  addPendingDelete,
  cloudDeleteBook,
  cloudDeleteTombstone,
  cloudFetchAll,
  cloudUpsert,
  cloudWriteTombstone,
  loadCloudConfig,
  loadPendingDeletes,
  loadSyncedIds,
  removePendingDelete,
  replaceSyncedIds,
  saveCloudConfig,
  type CloudSyncResult,
} from './cloud';
import { countWords } from './parse';
import type { Book, BookGroup, BookMeta, Progress, ReaderSettings } from './types';
import { SAMPLE_BOOKS } from '@/data/samples';

const LIB_KEY = 'shiyue:library';
const PROG_KEY = 'shiyue:progress';
const SET_KEY = 'shiyue:settings';
const DAILY_KEY = 'shiyue:daily';
const SEED_KEY = 'shiyue:seeded';
const GROUPS_KEY = 'shiyue:groups';
const GROUP_DEL_KEY = 'shiyue:group-deletes';

export const DEFAULT_SETTINGS: ReaderSettings = {
  fontSize: 19,
  lineHeight: 1.75,
  font: 'serif',
  theme: 'paper',
  pageTurn: 'slide',
};

type MetaRowPayload = {
  title?: string;
  author?: string;
  groupId?: string | null;
  updatedAt?: number;
};

const cleanName = (raw: string, max = 24) => raw.trim().replace(/\s+/g, ' ').slice(0, max);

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
  groups: BookGroup[];
  syncedIds: Record<string, number>;
  cloudSyncing: boolean;
  /** 正在后台从云端删除的书（悬浮小窗展示，不阻塞操作） */
  deleteJobs: { id: string; title: string }[];
  toast: { id: number; text: string } | null;
  showToast: (msg: string) => void;
  addBooks: (input: AddBookInput[]) => Promise<string[]>;
  removeBook: (id: string) => Promise<void>;
  updateBookMeta: (
    id: string,
    patch: { title?: string; author?: string; groupId?: string | null },
  ) => void;
  addGroup: (name: string) => string;
  renameGroup: (id: string, name: string) => void;
  deleteGroup: (id: string) => void;
  getBook: (id: string) => Promise<Book | undefined>;
  saveProgress: (id: string, next: Omit<Progress, 'updatedAt'>) => void;
  addReadingTime: (seconds: number) => void;
  updateSettings: (patch: Partial<ReaderSettings>) => void;
  syncCloud: (opts?: { silent?: boolean }) => Promise<CloudSyncResult | null>;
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
  const [settings, setSettings] = useState<ReaderSettings>(() => {
    const raw = read<Record<string, unknown>>(SET_KEY, {});
    /* 1.3.0 换掉了楷体和汇文明朝：旧设置里存着这两款的自动回退到宋体 */
    const legacyFont = raw.font === 'kai' || raw.font === 'mincho';
    const font = (
      legacyFont ? DEFAULT_SETTINGS.font : (raw.font as string) || DEFAULT_SETTINGS.font
    ) as ReaderSettings['font'];
    const themes: ReaderSettings['theme'][] = [
      'paper',
      'white',
      'green',
      'mist',
      'rose',
      'lavender',
      'night',
    ];
    const theme = themes.includes(raw.theme as ReaderSettings['theme'])
      ? (raw.theme as ReaderSettings['theme'])
      : DEFAULT_SETTINGS.theme;
    const pageTurn: ReaderSettings['pageTurn'] =
      raw.pageTurn === 'fade' || raw.pageTurn === 'none' || raw.pageTurn === 'sim'
        ? raw.pageTurn
        : 'slide';
    const next: ReaderSettings = {
      fontSize: typeof raw.fontSize === 'number' ? raw.fontSize : DEFAULT_SETTINGS.fontSize,
      lineHeight:
        typeof raw.lineHeight === 'number' ? raw.lineHeight : DEFAULT_SETTINGS.lineHeight,
      font,
      theme,
      pageTurn,
    };
    /* 1.3.4 起去掉了亮度压暗（不再单独调亮度），旧数据里的 dim 顺手清掉 */
    if (legacyFont || 'dim' in raw) write(SET_KEY, next);
    return next;
  });
  const [groups, setGroups] = useState<BookGroup[]>(() =>
    read<BookGroup[]>(GROUPS_KEY, [])
      .filter((g) => g && g.id && !g.deletedAt)
      .sort((a, b) => a.createdAt - b.createdAt),
  );
  const [daily, setDaily] = useState<Record<string, number>>(() =>
    read<Record<string, number>>(DAILY_KEY, {}),
  );
  const [syncedIds, setSyncedIds] = useState<Record<string, number>>(() => loadSyncedIds());
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [deleteJobs, setDeleteJobs] = useState<{ id: string; title: string }[]>([]);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const cache = useRef(new Map<string, Book>());
  const toastTimer = useRef<number | null>(null);
  const toastSeq = useRef(0);
  const booksRef = useRef(books);
  const progressRef = useRef(progress);
  const groupsRef = useRef(groups);
  booksRef.current = books;
  progressRef.current = progress;
  groupsRef.current = groups;

  const syncingRef = useRef(false);
  const syncTimer = useRef<number | null>(null);
  const syncCloudRef = useRef<(opts?: { silent?: boolean }) => Promise<CloudSyncResult | null>>(
    null as never,
  );

  const showToast = useCallback((msg: string) => {
    setToast({ id: ++toastSeq.current, text: msg });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2000);
  }, []);

  /* 封面小勾跟着 localStorage 里的已同步书目走 */
  useEffect(() => {
    const refresh = () => setSyncedIds(loadSyncedIds());
    window.addEventListener('read:cloud-synced', refresh);
    return () => window.removeEventListener('read:cloud-synced', refresh);
  }, []);

  const scheduleAutoSync = useCallback((delay = 4000) => {
    if (!loadCloudConfig()) return;
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      syncTimer.current = null;
      void syncCloudRef.current?.({ silent: true });
    }, delay);
  }, []);

  /* ── 云同步：书籍全文 + 阅读进度，按云端、本机各自最新的来 ── */
  const syncCloud = useCallback(
    async (opts?: { silent?: boolean }): Promise<CloudSyncResult | null> => {
      const config = loadCloudConfig();
      if (!config) return null;
      if (syncingRef.current) return null;
      syncingRef.current = true;
      setCloudSyncing(true);
      try {
        const rows = await cloudFetchAll(config);
        const cloudBooks = new Map<string, Book>();
        const cloudBookAt = new Map<string, number>();
        const cloudProgress = new Map<string, Progress>();
        const tombstones = new Map<string, number>();
        const cloudGroups = new Map<string, BookGroup>();
        const cloudMeta = new Map<string, MetaRowPayload>();

        for (const row of rows) {
          const updatedAt = Date.parse(row.updated_at) || 0;
          if (row.kind === 'book') {
            const book = row.payload as Book;
            if (book && book.id && Array.isArray(book.chapterList)) {
              cloudBooks.set(row.item_id, book);
              cloudBookAt.set(row.item_id, updatedAt);
            }
          } else if (row.kind === 'progress') {
            const prog = row.payload as Progress;
            if (prog && typeof prog === 'object') cloudProgress.set(row.item_id, prog);
          } else if (row.kind === 'deleted') {
            const stamp = (row.payload as { deletedAt?: number })?.deletedAt;
            tombstones.set(row.item_id, typeof stamp === 'number' ? stamp : updatedAt);
          } else if (row.kind === 'group') {
            const group = row.payload as BookGroup;
            if (group && typeof group === 'object') {
              if (group.deletedAt) {
                cloudGroups.set(row.item_id, {
                  id: row.item_id,
                  name: '',
                  createdAt: 0,
                  updatedAt: group.deletedAt,
                  deletedAt: group.deletedAt,
                });
              } else if (typeof group.name === 'string' && group.name.trim()) {
                cloudGroups.set(row.item_id, {
                  id: row.item_id,
                  name: group.name,
                  createdAt: Number(group.createdAt) || updatedAt,
                  updatedAt: Number(group.updatedAt) || updatedAt,
                });
              }
            }
          } else if (row.kind === 'meta') {
            const meta = row.payload as MetaRowPayload;
            if (meta && typeof meta === 'object') cloudMeta.set(row.item_id, meta);
          }
        }

        let localBooks = read<BookMeta[]>(LIB_KEY, []);
        const localProgress = read<Record<string, Progress>>(PROG_KEY, {});
        const localGroups = read<BookGroup[]>(GROUPS_KEY, []).filter(
          (g) => g && g.id && !g.deletedAt,
        );
        const groupDeletes = read<Record<string, number>>(GROUP_DEL_KEY, {});
        const syncedMap = loadSyncedIds();
        const result: CloudSyncResult = {
          uploadedBooks: 0,
          downloadedBooks: 0,
          pushedProgress: 0,
          pulledProgress: 0,
          deletedBooks: 0,
        };

        /* 上次云端没删成功的，这次先补删 */
        const pendingBefore = loadPendingDeletes();
        for (const [id, at] of Object.entries(pendingBefore)) {
          try {
            await cloudDeleteBook(config, id);
            await cloudWriteTombstone(config, id, at);
            removePendingDelete(id);
            /* 这次拉取的旧列表里可能还有它，别又当新书下载回来 */
            tombstones.set(id, at);
            cloudBooks.delete(id);
            cloudProgress.delete(id);
          } catch {
            /* 下次再试 */
          }
        }
        const pending = loadPendingDeletes();

        /* 1.3.7：云端有删除墓碑，却还留着删除前留下的旧正文/进度/meta（之前删除请求偶尔没删干净，
           或跟同步交错写回）→ 这里按墓碑补清一次；墓碑比旧正文新才清，避免误删删后重新传上来的书 */
        for (const [id, deletedAt] of tombstones) {
          if (pending[id]) continue;
          if (!cloudBooks.has(id) && !cloudProgress.has(id) && !cloudMeta.has(id)) continue;
          if ((cloudBookAt.get(id) ?? 0) > deletedAt) continue;
          try {
            await cloudDeleteBook(config, id);
            cloudBooks.delete(id);
            cloudBookAt.delete(id);
            cloudProgress.delete(id);
            cloudMeta.delete(id);
          } catch {
            /* 下次同步再清，不影响书架正常使用 */
          }
        }

        /* 分类：本地和云端按 updatedAt 合并，删除用墓碑（deletedAt）防止另一台设备又传回来 */
        const localGroupMap = new Map(localGroups.map((g) => [g.id, g]));
        let groupLocalDirty = false;
        for (const [id, cg] of cloudGroups) {
          const lg = localGroupMap.get(id);
          if (cg.deletedAt) {
            const localAt = Math.max(lg?.updatedAt ?? 0, groupDeletes[id] ?? 0);
            if (cg.deletedAt >= localAt) {
              if (lg) localGroupMap.delete(id);
              if ((groupDeletes[id] ?? 0) !== cg.deletedAt) {
                groupDeletes[id] = cg.deletedAt;
                groupLocalDirty = true;
              }
            }
          } else {
            const localDel = groupDeletes[id] ?? 0;
            const shouldTake =
              (cg.updatedAt ?? 0) > localDel &&
              (!lg || (cg.updatedAt ?? 0) > (lg.updatedAt ?? 0));
            if (shouldTake) {
              localGroupMap.set(id, cg);
              delete groupDeletes[id];
              groupLocalDirty = true;
            }
          }
        }

        /* 1. 云端墓碑：别的设备删掉的书，本机也删（但阅读时长 daily 不动） */
        const removed = new Set<string>();
        for (const [id, deletedAt] of tombstones) {
          const meta = localBooks.find((b) => b.id === id);
          if (!meta) continue;
          const localTouched = Math.max(localProgress[id]?.updatedAt ?? 0, meta.addedAt ?? 0);
          if (deletedAt >= localTouched) removed.add(id);
        }
        if (removed.size) {
          for (const id of removed) {
            await bookDb.remove(id);
            cache.current.delete(id);
            delete localProgress[id];
            delete syncedMap[id];
            result.deletedBooks += 1;
          }
          localBooks = localBooks.filter((b) => !removed.has(b.id));
          write(LIB_KEY, localBooks);
          write(PROG_KEY, localProgress);
        }

        /* 2. 云端有、本机没有的书 → 拉下来进书架 */
        for (const [id, book] of cloudBooks) {
          if (pending[id] || removed.has(id)) continue;
          const deletedAt = tombstones.get(id);
          if (deletedAt !== undefined) {
            const localMeta = localBooks.find((b) => b.id === id);
            if (!localMeta || deletedAt >= (localMeta.addedAt ?? 0)) continue;
          }
          if (localBooks.some((b) => b.id === id)) {
            syncedMap[id] = Date.now();
            continue;
          }
          await bookDb.put(book);
          cache.current.set(id, book);
          const { chapterList: _omit, ...meta } = book;
          void _omit;
          localBooks.push({ ...meta, id });
          result.downloadedBooks += 1;
          syncedMap[id] = Date.now();
        }
        if (result.downloadedBooks) {
          const seen = new Set<string>();
          localBooks = localBooks.filter((b) =>
            seen.has(b.id) ? false : (seen.add(b.id), true),
          );
          write(LIB_KEY, localBooks);
        }
        if (removed.size || result.downloadedBooks) setBooks(localBooks);

        /* 3. 本机有、云端没有的书 → 把全文传上去 */
        for (const meta of localBooks) {
          if (pending[meta.id] || removed.has(meta.id)) continue;
          const deletedAt = tombstones.get(meta.id);
          if (deletedAt !== undefined) {
            if (deletedAt >= (meta.addedAt ?? 0)) continue;
            /* 删掉之后又重新加回来的书（比如重新装的样书），把旧墓碑清掉 */
            try {
              await cloudDeleteTombstone(config, meta.id);
              tombstones.delete(meta.id);
            } catch {
              continue;
            }
          }
          if (cloudBooks.has(meta.id)) {
            if (!syncedMap[meta.id]) syncedMap[meta.id] = Date.now();
            continue;
          }
          const full = cache.current.get(meta.id) ?? (await bookDb.get(meta.id));
          if (!full) continue;
          await cloudUpsert(config, [{ kind: 'book', item_id: meta.id, payload: full }]);
          result.uploadedBooks += 1;
          syncedMap[meta.id] = Date.now();
        }

        /* 3.5 书名 / 作者 / 所属分类：按 metaUpdatedAt 合并，轻量同步，不重传整本书 */
        const metaChanged = new Set<string>();
        for (const meta of localBooks) {
          const cloudM = cloudMeta.get(meta.id);
          const cloudAt = Number(cloudM?.updatedAt) || 0;
          const localAt = meta.metaUpdatedAt ?? 0;
          if (cloudM && cloudAt > localAt) {
            if (typeof cloudM.title === 'string' && cloudM.title.trim()) meta.title = cloudM.title;
            if (typeof cloudM.author === 'string') meta.author = cloudM.author;
            if ('groupId' in cloudM) meta.groupId = cloudM.groupId ?? null;
            meta.metaUpdatedAt = cloudAt;
            metaChanged.add(meta.id);
          }
        }
        /* 分类在别的设备上被删了：还挂在它名下的书放回「未分类」 */
        const orphanAt = Date.now();
        for (const meta of localBooks) {
          if (meta.groupId && !localGroupMap.has(meta.groupId)) {
            meta.groupId = null;
            meta.metaUpdatedAt = Math.max(meta.metaUpdatedAt ?? 0, orphanAt);
            metaChanged.add(meta.id);
          }
        }
        const upMeta: {
          kind: 'meta';
          item_id: string;
          payload: { title: string; author: string; groupId: string | null; updatedAt: number };
        }[] = [];
        for (const meta of localBooks) {
          if (pending[meta.id] || removed.has(meta.id)) continue;
          const cloudAt = Number(cloudMeta.get(meta.id)?.updatedAt) || 0;
          const localAt = meta.metaUpdatedAt ?? 0;
          if (localAt > cloudAt) {
            upMeta.push({
              kind: 'meta',
              item_id: meta.id,
              payload: {
                title: meta.title,
                author: meta.author,
                groupId: meta.groupId ?? null,
                updatedAt: localAt,
              },
            });
          }
        }
        if (metaChanged.size) {
          for (const id of metaChanged) {
            const meta = localBooks.find((b) => b.id === id);
            if (!meta) continue;
            const full = cache.current.get(id) ?? (await bookDb.get(id));
            if (!full) continue;
            const next: Book = {
              ...full,
              title: meta.title,
              author: meta.author,
              groupId: meta.groupId ?? null,
              metaUpdatedAt: meta.metaUpdatedAt,
            };
            await bookDb.put(next);
            cache.current.set(id, next);
          }
          write(LIB_KEY, localBooks);
          booksRef.current = localBooks;
          setBooks(localBooks);
        }

        /* 分类的增删改也同步到云端（kind=group；删除写 deletedAt 墓碑） */
        const upGroups: { kind: 'group'; item_id: string; payload: BookGroup }[] = [];
        for (const g of localGroupMap.values()) {
          const cg = cloudGroups.get(g.id);
          if (!cg || cg.deletedAt || (g.updatedAt ?? 0) > (cg.updatedAt ?? 0)) {
            upGroups.push({ kind: 'group', item_id: g.id, payload: g });
          }
        }
        for (const [id, at] of Object.entries(groupDeletes)) {
          const cg = cloudGroups.get(id);
          if (!cg || !cg.deletedAt || at > cg.deletedAt) {
            upGroups.push({
              kind: 'group',
              item_id: id,
              payload: { id, name: '', createdAt: 0, updatedAt: at, deletedAt: at },
            });
          }
        }
        if (upMeta.length || upGroups.length) {
          await cloudUpsert(config, [...upMeta, ...upGroups]);
        }
        if (groupLocalDirty) {
          const nextGroups = [...localGroupMap.values()].sort((a, b) => a.createdAt - b.createdAt);
          groupsRef.current = nextGroups;
          setGroups(nextGroups);
          write(GROUPS_KEY, nextGroups);
          write(GROUP_DEL_KEY, groupDeletes);
        }

        /* 4. 阅读进度各自取最新的；新的推上去，云端更新的拉下来 */
        const allIds = new Set<string>([
          ...localBooks.map((b) => b.id),
          ...cloudProgress.keys(),
        ]);
        const upProgress: { kind: 'progress'; item_id: string; payload: Progress }[] = [];
        let progressChanged = false;
        for (const id of allIds) {
          if (removed.has(id) || tombstones.has(id) || pending[id]) continue;
          const local = localProgress[id];
          const cloud = cloudProgress.get(id);
          const localAt = Number(local?.updatedAt) || 0;
          const cloudAt = Number(cloud?.updatedAt) || 0;
          if (cloud && (!local || cloudAt > localAt)) {
            localProgress[id] = { ...cloud, updatedAt: cloudAt || Date.now() };
            progressChanged = true;
            result.pulledProgress += 1;
          } else if (local && (!cloud || localAt > cloudAt)) {
            upProgress.push({ kind: 'progress', item_id: id, payload: local });
          }
        }
        if (upProgress.length) {
          await cloudUpsert(config, upProgress);
          result.pushedProgress = upProgress.length;
        }
        if (progressChanged) {
          write(PROG_KEY, localProgress);
          setProgress(localProgress);
        }

        /* 已从本机消失的书，封面勾也去掉 */
        const alive = new Set(localBooks.map((b) => b.id));
        for (const id of Object.keys(syncedMap)) {
          if (!alive.has(id)) delete syncedMap[id];
        }
        replaceSyncedIds(syncedMap);
        saveCloudConfig({ ...config, lastSyncAt: Date.now(), lastError: undefined });

        if (!opts?.silent) {
          const parts: string[] = [];
          if (result.uploadedBooks) parts.push(`上传 ${result.uploadedBooks} 本`);
          if (result.downloadedBooks) parts.push(`下载 ${result.downloadedBooks} 本`);
          if (result.pushedProgress || result.pulledProgress) parts.push('进度已同步');
          if (result.deletedBooks) parts.push(`删除 ${result.deletedBooks} 本`);
          showToast(parts.length ? `同步完成：${parts.join('、')}` : '同步完成，已是最新');
        }
        return result;
      } catch (error) {
        const msg = error instanceof Error ? error.message : '同步失败';
        const now = loadCloudConfig();
        if (now) saveCloudConfig({ ...now, lastError: msg });
        if (!opts?.silent) showToast(msg);
        return null;
      } finally {
        syncingRef.current = false;
        setCloudSyncing(false);
      }
    },
    [showToast],
  );
  syncCloudRef.current = syncCloud;

  const addBooks = useCallback(
    async (input: AddBookInput[]) => {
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
        scheduleAutoSync(1500);
      }
      return added.map((b) => b.id);
    },
    [scheduleAutoSync],
  );

  const removeBook = useCallback(
    async (id: string) => {
      const title = booksRef.current.find((b) => b.id === id)?.title;
      /* 本地先删干净，书架立刻更新；云端删除放到后台，用顶部小悬浮窗提示进度，不挡着做别的事 */
      await bookDb.remove(id);
      cache.current.delete(id);
      setBooks((prev) => {
        const next = prev.filter((b) => b.id !== id);
        write(LIB_KEY, next);
        return next;
      });
      /* 进度跟着书删；每天的阅读时长统计在 shiyue:daily 里，不动 */
      setProgress((prev) => {
        const next = { ...prev };
        delete next[id];
        write(PROG_KEY, next);
        return next;
      });
      const syncedMap = loadSyncedIds();
      if (id in syncedMap) {
        delete syncedMap[id];
        replaceSyncedIds(syncedMap);
      }

      const config = loadCloudConfig();
      if (!config) {
        showToast(title ? `已删除《${title}》` : '已删除');
        return;
      }

      const deletedAt = Date.now();
      /* 先记下待删标记：就算云端这次没删成功，或者 App 被关掉，下次同步也会补删，不会又同步回来 */
      addPendingDelete(id, deletedAt);
      setDeleteJobs((prev) =>
        prev.some((job) => job.id === id) ? prev : [...prev, { id, title: title ?? '未命名' }],
      );

      void (async () => {
        try {
          await Promise.all([
            cloudDeleteBook(config, id),
            cloudWriteTombstone(config, id, deletedAt),
          ]);
          removePendingDelete(id);
          showToast(title ? `已删除《${title}》` : '已删除');
        } catch (error) {
          const msg = error instanceof Error ? error.message : '云端删除失败';
          const current = loadCloudConfig();
          if (current) saveCloudConfig({ ...current, lastError: `删除云端副本失败：${msg}` });
          showToast('已从本地删除，云端稍后自动补删');
          scheduleAutoSync(8000);
        } finally {
          setDeleteJobs((prev) => prev.filter((job) => job.id !== id));
        }
      })();
    },
    [scheduleAutoSync, showToast],
  );

  const persistBookMeta = useCallback(
    (
      id: string,
      patch: { title?: string; author?: string; groupId?: string | null },
      at = Date.now(),
    ) => {
      const current = booksRef.current.find((b) => b.id === id);
      if (!current) return;
      const nextMeta: BookMeta = { ...current, ...patch, metaUpdatedAt: at };
      const nextList = booksRef.current.map((b) => (b.id === id ? nextMeta : b));
      booksRef.current = nextList;
      setBooks(nextList);
      write(LIB_KEY, nextList);
      void (async () => {
        const full = cache.current.get(id) ?? (await bookDb.get(id));
        if (!full) return;
        const next: Book = { ...full, ...patch, metaUpdatedAt: at };
        await bookDb.put(next);
        cache.current.set(id, next);
      })();
    },
    [],
  );

  const updateBookMeta = useCallback(
    (id: string, patch: { title?: string; author?: string; groupId?: string | null }) => {
      const clean: { title?: string; author?: string; groupId?: string | null } = {};
      if (patch.title !== undefined) clean.title = cleanName(patch.title, 40) || '未命名';
      if (patch.author !== undefined) clean.author = cleanName(patch.author, 24) || '佚名';
      if (patch.groupId !== undefined) clean.groupId = patch.groupId;
      if (!Object.keys(clean).length) return;
      persistBookMeta(id, clean, Date.now());
      scheduleAutoSync(1200);
    },
    [persistBookMeta, scheduleAutoSync],
  );

  const addGroup = useCallback(
    (rawName: string) => {
      const name = cleanName(rawName);
      if (!name) return '';
      const existing = groupsRef.current.find((g) => g.name === name);
      if (existing) return existing.id;
      const now = Date.now();
      const group: BookGroup = {
        id: `g_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        createdAt: now,
        updatedAt: now,
      };
      const next = [...groupsRef.current, group];
      groupsRef.current = next;
      setGroups(next);
      write(GROUPS_KEY, next);
      scheduleAutoSync(1200);
      return group.id;
    },
    [scheduleAutoSync],
  );

  const renameGroup = useCallback(
    (id: string, rawName: string) => {
      const name = cleanName(rawName);
      if (!name) return;
      const cur = groupsRef.current.find((g) => g.id === id);
      if (!cur || cur.name === name) return;
      const next = groupsRef.current.map((g) =>
        g.id === id ? { ...g, name, updatedAt: Date.now() } : g,
      );
      groupsRef.current = next;
      setGroups(next);
      write(GROUPS_KEY, next);
      scheduleAutoSync(1200);
    },
    [scheduleAutoSync],
  );

  const deleteGroup = useCallback(
    (id: string) => {
      const cur = groupsRef.current.find((g) => g.id === id);
      if (!cur) return;
      const at = Date.now();
      const next = groupsRef.current.filter((g) => g.id !== id);
      groupsRef.current = next;
      setGroups(next);
      write(GROUPS_KEY, next);
      const tombstones = read<Record<string, number>>(GROUP_DEL_KEY, {});
      tombstones[id] = at;
      write(GROUP_DEL_KEY, tombstones);
      /* 分类删掉后，里面的书回到未分类，书本身不删 */
      const affected = booksRef.current.filter((b) => b.groupId === id);
      for (const book of affected) persistBookMeta(book.id, { groupId: null }, at);
      scheduleAutoSync(1200);
    },
    [persistBookMeta, scheduleAutoSync],
  );

  const getBook = useCallback(async (id: string) => {
    const hit = cache.current.get(id);
    if (hit) return hit;
    const fromDb = await bookDb.get(id);
    if (fromDb) cache.current.set(id, fromDb);
    return fromDb;
  }, []);

  const saveProgress = useCallback(
    (id: string, next: Omit<Progress, 'updatedAt'>) => {
      const prev = progressRef.current[id];
      /* 位置没变就不写：打开书时自动恢复的页码不算「阅读进度有变化」，别因此触发同步 */
      if (prev) {
        if (
          prev.chapter === next.chapter &&
          Math.abs(prev.offset - next.offset) < 0.5 &&
          Math.abs(prev.percent - next.percent) < 0.0005
        ) {
          return;
        }
      } else if (next.chapter === 0 && next.offset < 0.5 && next.percent < 0.0005) {
        return;
      }
      setProgress((p) => {
        const cur = p[id];
        if (
          cur &&
          cur.chapter === next.chapter &&
          Math.abs(cur.offset - next.offset) < 0.5 &&
          Math.abs(cur.percent - next.percent) < 0.0005
        ) {
          return p;
        }
        const merged = { ...p, [id]: { ...next, updatedAt: Date.now() } };
        write(PROG_KEY, merged);
        return merged;
      });
      scheduleAutoSync(6000);
    },
    [scheduleAutoSync],
  );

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

  /* 启动 2.5 秒后悄悄同步一次；自动同步只在打开 App、导入新书、删书、阅读进度变化时触发，
     回到前台不再额外同步 */
  useEffect(() => {
    if (!ready) return;
    scheduleAutoSync(2500);
    return () => {
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
    };
  }, [ready, scheduleAutoSync]);

  const value = useMemo<Ctx>(
    () => ({
      books,
      ready,
      progress,
      settings,
      daily,
      groups,
      syncedIds,
      cloudSyncing,
      deleteJobs,
      toast,
      showToast,
      addBooks,
      removeBook,
      updateBookMeta,
      addGroup,
      renameGroup,
      deleteGroup,
      getBook,
      saveProgress,
      addReadingTime,
      updateSettings,
      syncCloud,
    }),
    [
      books,
      ready,
      progress,
      settings,
      daily,
      groups,
      syncedIds,
      cloudSyncing,
      deleteJobs,
      toast,
      showToast,
      addBooks,
      removeBook,
      updateBookMeta,
      addGroup,
      renameGroup,
      deleteGroup,
      getBook,
      saveProgress,
      addReadingTime,
      updateSettings,
      syncCloud,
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
  /* 向下取整：不到 1 分钟就是 0 分钟，1 分 50 秒显示 1 分钟 */
  const m = Math.floor(seconds / 60);
  if (m < 1) return '0 分钟';
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} 小时 ${rest} 分` : `${h} 小时`;
}

export function formatWords(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)} 万字`;
  return `${n} 字`;
}