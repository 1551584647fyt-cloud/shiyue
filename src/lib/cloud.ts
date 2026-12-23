// EXPORTS: CloudConfig, CloudRow, CloudSyncResult, loadCloudConfig, saveCloudConfig,
//   loadSyncedIds, markSynced, unmarkSynced, clearSyncedIds, loadPendingDeletes,
//   addPendingDelete, removePendingDelete, cloudFetchAll, cloudUpsert, cloudDeleteBook,
//   cloudWriteTombstone, CLOUD_SETUP_SQL, normalizeCloudUrl, formatSyncTime

import type { Book, Progress } from './types';

const CONFIG_KEY = 'shiyue:cloud';
const SYNCED_KEY = 'shiyue:cloud-synced';
const PENDING_DELETE_KEY = 'shiyue:cloud-pending-delete';
export const CLOUD_SQL = `create table if not exists public.read_sync (
  code text not null,
  kind text not null,       -- book | progress | deleted
  item_id text not null,    -- 书的 id
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (code, kind, item_id)
);

alter table public.read_sync enable row level security;

drop policy if exists "read_sync_all" on public.read_sync;
drop policy if exists "read_sync_code" on public.read_sync;
create policy "read_sync_code" on public.read_sync
  for all
  using (code = current_setting('request.headers', true)::json->>'x-sync-code')
  with check (code = current_setting('request.headers', true)::json->>'x-sync-code');

grant select, insert, update, delete on table public.read_sync to anon, authenticated;`;
export const CLOUD_SETUP_SQL = CLOUD_SQL;

export type CloudConfig = {
  url: string;
  key: string;
  code: string;
  lastSyncAt: number;
  lastError?: string;
};

/* Read 专用 Supabase 项目的默认连接：打开 App 就自动连上云端。
   anon key 是客户端公开 key，表按请求头里的同步码做 RLS，只有带同一个同步码才读得到数据。 */
export const DEFAULT_CLOUD_CONFIG = {
  url: 'https://fbobbegriesacuqdorek.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZib2JiZWdyaWVzYWN1cWRvcmVrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwMDU5ODAsImV4cCI6MjExMzU4MTk4MH0.Vuw0H-yhpxuSB6UBydSo-bRhJjXYgMuStDRp1rpacK4',
  code: 'read-yuting-7q3m9x',
} as const;

export type CloudRow = {
  kind: 'book' | 'progress' | 'deleted';
  item_id: string;
  payload: Book | Progress | { deletedAt?: number } | Record<string, unknown>;
  updated_at: string;
};

export type CloudSyncResult = {
  uploadedBooks: number;
  downloadedBooks: number;
  pushedProgress: number;
  pulledProgress: number;
  deletedBooks: number;
};

export const normalizeCloudUrl = (raw: string) => {
  const url = raw.trim().replace(/\/+$/, '');
  if (!url) return '';
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
};

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 存不下就算了 */
  }
};

const emit = (name: string) => {
  try {
    window.dispatchEvent(new CustomEvent(name));
  } catch {
    /* ignore */
  }
};

export const loadCloudConfig = (): CloudConfig | null => {
  const raw = readJson<(CloudConfig & { disabled?: boolean }) | null>(CONFIG_KEY, null);
  if (raw?.disabled) return null;
  if (!raw || !raw.url || !raw.key || !raw.code) {
    return { ...DEFAULT_CLOUD_CONFIG, lastSyncAt: 0 };
  }
  return {
    url: normalizeCloudUrl(raw.url),
    key: raw.key.trim(),
    code: raw.code.trim().toLowerCase(),
    lastSyncAt: Number(raw.lastSyncAt) || 0,
    lastError: raw.lastError,
  };
};

export const saveCloudConfig = (config: CloudConfig | null) => {
  if (config) {
    writeJson(CONFIG_KEY, {
      ...config,
      url: normalizeCloudUrl(config.url),
      code: config.code.trim().toLowerCase(),
    });
  } else {
    /* 记一个「已主动断开」标记，不然 loadCloudConfig 会又回到默认云端 */
    writeJson(CONFIG_KEY, { disabled: true });
  }
  emit('read:cloud');
};

/* ── 哪些书已经在云端（封面右下角小勾用） ───────────────── */
export const loadSyncedIds = (): Record<string, number> =>
  readJson<Record<string, number>>(SYNCED_KEY, {});

const saveSyncedIds = (ids: Record<string, number>) => {
  writeJson(SYNCED_KEY, ids);
  emit('read:cloud-synced');
};

export const markSynced = (id: string, at = Date.now()) => {
  const ids = loadSyncedIds();
  ids[id] = at;
  saveSyncedIds(ids);
};

export const unmarkSynced = (id: string) => {
  const ids = loadSyncedIds();
  if (!(id in ids)) return;
  delete ids[id];
  saveSyncedIds(ids);
};

export const clearSyncedIds = () => saveSyncedIds({});

/** 同步完成后一次性写回整份已同步书目，少触发几次刷新 */
export const replaceSyncedIds = (ids: Record<string, number>) => saveSyncedIds(ids);

/* ── 云端删除失败时先记在本机，下次同步补删，免得又同步回来 ── */
export const loadPendingDeletes = (): Record<string, number> =>
  readJson<Record<string, number>>(PENDING_DELETE_KEY, {});

export const addPendingDelete = (id: string, at = Date.now()) => {
  const map = loadPendingDeletes();
  map[id] = at;
  writeJson(PENDING_DELETE_KEY, map);
};

export const removePendingDelete = (id: string) => {
  const map = loadPendingDeletes();
  if (!(id in map)) return;
  delete map[id];
  writeJson(PENDING_DELETE_KEY, map);
};

/* ── Supabase REST ─────────────────────────────────────── */
const TABLE = 'read_sync';

const headers = (config: CloudConfig) => ({
  apikey: config.key,
  Authorization: `Bearer ${config.key}`,
  'x-sync-code': config.code,
  'Content-Type': 'application/json',
});

const readError = async (response: Response) => {
  const text = await response.text().catch(() => '');
  if (response.status === 401 || response.status === 403) {
    return 'key 不对，或者表的权限没放开（建表语句再跑一遍）';
  }
  if (response.status === 404 || /does not exist|42P01/i.test(text)) {
    return '云端还没有 read_sync 表，先把建表语句在 Supabase 的 SQL Editor 里跑一遍';
  }
  return text.slice(0, 160) || `云端返回 ${response.status}`;
};

const cleanBase = (config: CloudConfig) => normalizeCloudUrl(config.url);

export async function cloudFetchAll(config: CloudConfig): Promise<CloudRow[]> {
  const url = `${cleanBase(config)}/rest/v1/${TABLE}?code=eq.${encodeURIComponent(
    config.code,
  )}&select=kind,item_id,payload,updated_at`;
  let response: Response;
  try {
    response = await fetch(url, { headers: headers(config) });
  } catch {
    throw new Error('连不上云端，检查网络和项目地址');
  }
  if (!response.ok) throw new Error(await readError(response));
  const rows = (await response.json()) as CloudRow[];
  return Array.isArray(rows) ? rows : [];
}

export async function cloudUpsert(
  config: CloudConfig,
  rows: { kind: CloudRow['kind']; item_id: string; payload: unknown; updated_at?: string }[],
) {
  if (!rows.length) return;
  const body = rows.map((row) => ({
    code: config.code,
    kind: row.kind,
    item_id: row.item_id,
    payload: row.payload,
    updated_at: row.updated_at ?? new Date().toISOString(),
  }));
  let response: Response;
  try {
    response = await fetch(`${cleanBase(config)}/rest/v1/${TABLE}`, {
      method: 'POST',
      headers: {
        ...headers(config),
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('连不上云端，检查网络和项目地址');
  }
  if (!response.ok) throw new Error(await readError(response));
}

export async function cloudDeleteBook(config: CloudConfig, bookId: string) {
  const url = `${cleanBase(config)}/rest/v1/${TABLE}?code=eq.${encodeURIComponent(
    config.code,
  )}&item_id=eq.${encodeURIComponent(bookId)}&kind=in.(book,progress)`;
  let response: Response;
  try {
    response = await fetch(url, { method: 'DELETE', headers: headers(config) });
  } catch {
    throw new Error('连不上云端，检查网络和项目地址');
  }
  if (!response.ok) throw new Error(await readError(response));
}

export async function cloudDeleteTombstone(config: CloudConfig, bookId: string) {
  const url = `${cleanBase(config)}/rest/v1/${TABLE}?code=eq.${encodeURIComponent(
    config.code,
  )}&item_id=eq.${encodeURIComponent(bookId)}&kind=eq.deleted`;
  let response: Response;
  try {
    response = await fetch(url, { method: 'DELETE', headers: headers(config) });
  } catch {
    throw new Error('连不上云端，检查网络和项目地址');
  }
  if (!response.ok) throw new Error(await readError(response));
}

export async function cloudWriteTombstone(
  config: CloudConfig,
  bookId: string,
  deletedAt: number,
) {
  await cloudUpsert(config, [
    {
      kind: 'deleted',
      item_id: bookId,
      payload: { deletedAt },
      updated_at: new Date(deletedAt).toISOString(),
    },
  ]);
}

export function formatSyncTime(ts: number): string {
  if (!ts) return '还没同步过';
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}