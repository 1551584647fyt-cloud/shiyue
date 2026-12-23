import type { Book } from './types';

/**
 * 正文放 IndexedDB：一本几十万字的小说塞不进 localStorage（5MB 上限）。
 * 只用到一个对象仓库，不需要额外依赖。
 */
const DB_NAME = 'shiyue';
const STORE = 'books';
const VERSION = 1;

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export const bookDb = {
  put: (book: Book) => tx('readwrite', (s) => s.put(book) as IDBRequest<IDBValidKey>),
  get: (id: string) => tx<Book | undefined>('readonly', (s) => s.get(id) as IDBRequest<Book | undefined>),
  all: () => tx<Book[]>('readonly', (s) => s.getAll() as IDBRequest<Book[]>),
  remove: (id: string) => tx('readwrite', (s) => s.delete(id) as IDBRequest<undefined>),
  clear: () => tx('readwrite', (s) => s.clear() as IDBRequest<undefined>),
};
