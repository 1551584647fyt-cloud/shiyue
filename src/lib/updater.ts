import { Capacitor } from '@capacitor/core';

/** 内置包版本（gradle versionName），热更包版本在此基础上递增 */
export const NATIVE_VERSION = '1.1.0';

/**
 * 更新清单的多个取法，按顺序试，第一个拿到就用。
 * 实测：本机网络下 github.com / raw.githubusercontent / jsdelivr 不通，
 * 只有 api.github.com 稳定可达，所以清单放 GitHub 仓库、用 contents API 读。
 */
const REPO = '1551584647fyt-cloud/shiyue';
const API_SOURCES = [
  `https://api.github.com/repos/${REPO}/contents/updates/latest.json`,
  `https://raw.githubusercontent.com/${REPO}/main/updates/latest.json`,
  `https://cdn.jsdelivr.net/gh/${REPO}@main/updates/latest.json`,
];

export type Manifest = { version: string; url: string; sha256?: string; notes?: string };

/* ── 更新进度：后台静默更新和「检查更新」弹层共用这一份 ── */

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'installing'
  | 'ready'
  | 'completed';

export interface UpdateProgress {
  phase: UpdatePhase;
  /** 0–100，下载时跟着插件事件走，下载完成后固定 100 */
  percent: number;
  version?: string;
  manual: boolean;
  updatedAt: number;
}

export type UpdateStep = 'manifest' | 'download' | 'next';

export type UpdateCheckResult =
  | { status: 'web' }
  | { status: 'latest'; current: string; latestVersion: string }
  | { status: 'ready'; version: string }
  | { status: 'failed'; step: UpdateStep; detail: string };

export type SilentUpdateResult = { kind: 'downloaded' | 'completed'; version: string };

const IDLE_PROGRESS: UpdateProgress = { phase: 'idle', percent: 0, manual: false, updatedAt: 0 };

let progress: UpdateProgress = IDLE_PROGRESS;
const progressListeners = new Set<() => void>();

export function getUpdateProgress(): UpdateProgress {
  return progress;
}

export function subscribeUpdateProgress(listener: () => void): () => void {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}

function setProgress(
  next: Omit<UpdateProgress, 'updatedAt'> & { updatedAt?: number },
): void {
  progress = { ...next, updatedAt: next.updatedAt ?? Date.now() };
  progressListeners.forEach((listener) => listener());
}

export function dismissUpdateProgress(): void {
  if (progress.phase === 'idle') return;
  setProgress({ phase: 'idle', percent: 0, manual: false });
}

/** 把失败步骤带出来，界面好显示到底卡在哪一步 */
class UpdateStepError extends Error {
  step: UpdateStep;
  constructor(step: UpdateStep, cause: unknown) {
    super(errorText(cause));
    this.step = step;
  }
}

function errorText(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  if (typeof e === 'string') return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

const isNative = () => Capacitor.isNativePlatform();

/**
 * 原生插件按需加载：网页/开发环境根本不下载它，
 * 免得 vite 在浏览器里解析不了这个只有原生实现的包。
 */
type UpdaterPlugin = import('@capgo/capacitor-updater').CapacitorUpdaterPlugin;
let pluginPromise: Promise<UpdaterPlugin | null> | null = null;

function plugin(): Promise<UpdaterPlugin | null> {
  if (!isNative()) return Promise.resolve(null);
  if (!pluginPromise) {
    pluginPromise = import('@capgo/capacitor-updater')
      .then((m) => m.CapacitorUpdater)
      .catch(() => null);
  }
  return pluginPromise;
}

/** 比较 1.0.10 与 1.0.9 这类版本号，返回 >0 表示 a 更新 */
export function compareVersion(a: string, b: string): number {
  const pa = a.split(/[.\-+]/).map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(/[.\-+]/).map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** base64 → 文本（中文按 UTF-8 解） */
function b64ToText(b64: string): string {
  const clean = b64.replace(/[\r\n]/g, '');
  const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function fetchText(url: string, timeout = 8000): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, {
      cache: 'no-store',
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const text = await res.text();
    // contents API 返回 { content: "base64" }，raw/jsdelivr 直接是 JSON
    if (text.trimStart().startsWith('{')) {
      try {
        const j = JSON.parse(text) as { content?: string };
        if (typeof j.content === 'string') return b64ToText(j.content);
      } catch {
        /* 不是 JSON 容器就原样返回 */
      }
    }
    return text;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchManifest(): Promise<Manifest | null> {
  for (const url of API_SOURCES) {
    const text = await fetchText(url);
    if (!text) continue;
    try {
      const data = JSON.parse(text) as Manifest;
      if (data?.version && data?.url) return data;
    } catch {
      /* 换下一个源 */
    }
  }
  return null;
}

/** 必须在 JS 起来后立刻调用，告诉原生「这个包能跑」，否则会被判定坏包并回滚 */
export async function notifyReady(): Promise<void> {
  const u = await plugin();
  if (!u) return;
  try {
    await u.notifyAppReady();
  } catch {
    /* 忽略 */
  }
}

/** 当前生效的包版本：内置包取原生版本号，热更后取更新包版本 */
export async function currentVersion(): Promise<string> {
  const u = await plugin();
  if (!u) return NATIVE_VERSION;
  try {
    const res = await u.current();
    const bundleVersion = res.bundle?.version;
    if (bundleVersion && bundleVersion !== 'builtin') return bundleVersion;
    return res.native || NATIVE_VERSION;
  } catch {
    return NATIVE_VERSION;
  }
}

/* ── 下载进度：插件报上来的百分比同步到 progress ────────── */

let bindingPromise: Promise<void> | null = null;

function bindUpdaterListeners(): Promise<void> {
  if (!isNative()) return Promise.resolve();
  if (bindingPromise) return bindingPromise;
  bindingPromise = (async () => {
    try {
      const u = await plugin();
      if (!u) return;
      await u.addListener('download', (state) => {
        if (progress.phase !== 'downloading' && progress.phase !== 'installing') return;
        setProgress({
          ...progress,
          phase: 'downloading',
          percent: clampPercent(state.percent),
          version: progress.version ?? state.bundle?.version,
        });
      });
      await u.addListener('downloadComplete', (state) => {
        if (progress.phase !== 'downloading' && progress.phase !== 'installing') return;
        setProgress({
          ...progress,
          phase: 'installing',
          percent: 100,
          version: progress.version ?? state.bundle?.version,
        });
      });
    } catch {
      bindingPromise = null;
    }
  })();
  return bindingPromise;
}

/* 下载好并挂成「下次生效」后记一笔；下次启动发现版本已经对上，就显示「安装完成」 */
const PENDING_KEY = 'shiyue:update-pending';

function markPending(version: string): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ version, at: Date.now() }));
  } catch {
    /* 标记存不下也不耽误下次启动生效 */
  }
}

/** 新包第一次跑起来：把「已下载好、待重启」翻成「安装完成」 */
async function detectJustInstalled(): Promise<string | null> {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const pending = JSON.parse(raw) as { version?: string };
    if (typeof pending?.version !== 'string') return null;
    const current = await currentVersion();
    if (compareVersion(current, pending.version) < 0) return null;
    localStorage.removeItem(PENDING_KEY);
    setProgress({ phase: 'completed', percent: 100, version: pending.version, manual: false });
    return pending.version;
  } catch {
    return null;
  }
}

async function applyIfNewer(latest: Manifest, manual: boolean): Promise<'latest' | 'downloaded'> {
  const current = await currentVersion();
  if (compareVersion(latest.version, current) <= 0) return 'latest';

  const u = await plugin();
  if (!u) throw new UpdateStepError('download', '当前环境不支持热更');

  let readyId: string | null = null;
  try {
    const { bundles } = await u.list();
    const ready = bundles.find(
      (b) =>
        b.version === latest.version &&
        b.status !== 'error' &&
        b.status !== 'deleted' &&
        b.status !== 'deleting',
    );
    if (ready) readyId = ready.id;
  } catch (e) {
    throw new UpdateStepError('download', e);
  }

  if (readyId) {
    /* 之前已经下好了，不用重下，直接确认排到下次启动 */
    setProgress({ phase: 'installing', percent: 100, version: latest.version, manual });
    try {
      await u.next({ id: readyId });
    } catch (e) {
      setProgress({ phase: 'idle', percent: 0, manual });
      throw new UpdateStepError('next', e);
    }
    markPending(latest.version);
    setProgress({ phase: 'ready', percent: 100, version: latest.version, manual });
    return 'downloaded';
  }

  setProgress({ phase: 'downloading', percent: 0, version: latest.version, manual });
  await bindUpdaterListeners();

  let bundle: { id: string };
  try {
    /* 插件下载时强制要求 checksum（zip 的 SHA-256），清单里的 sha256 就是它 */
    bundle = await u.download({
      url: latest.url,
      version: latest.version,
      checksum: latest.sha256,
    });
  } catch (e) {
    setProgress({ phase: 'idle', percent: 0, manual });
    throw new UpdateStepError('download', e);
  }

  /* 压缩包下完并校验通过：进度条先停在 100%，告诉用户正在准备安装 */
  setProgress({ phase: 'installing', percent: 100, version: latest.version, manual });

  /* 不打断正在看的书：挂成「下次重开生效」的新包 */
  try {
    await u.next({ id: bundle.id });
  } catch (e) {
    setProgress({ phase: 'idle', percent: 0, manual });
    throw new UpdateStepError('next', e);
  }
  markPending(latest.version);
  setProgress({ phase: 'ready', percent: 100, version: latest.version, manual });
  return 'downloaded';
}

/** 点「立即重启安装」：把排好的新包立刻切过去，页面会重新载入 */
export async function applyUpdateNow(): Promise<{ ok: boolean; detail?: string }> {
  if (!isNative()) return { ok: false, detail: '网页版不需要安装更新' };
  const u = await plugin();
  if (!u) return { ok: false, detail: '当前环境不支持热更' };
  try {
    await u.reload();
    return { ok: true };
  } catch (e) {
    return { ok: false, detail: errorText(e) };
  }
}

/** 「检查更新」：拉清单、比版本、下载、挂成下次启动生效；进度实时同步给界面 */
export async function checkForUpdateNow(): Promise<UpdateCheckResult> {
  if (!isNative()) return { status: 'web' };

  await bindUpdaterListeners();
  setProgress({ phase: 'checking', percent: 0, manual: true });

  const latest = await fetchManifest();
  if (!latest) {
    setProgress({ phase: 'idle', percent: 0, manual: true });
    return {
      status: 'failed',
      step: 'manifest',
      detail: '连不上更新源，检查一下网络后再试',
    };
  }

  const current = await currentVersion();
  try {
    const result = await applyIfNewer(latest, true);
    if (result === 'latest') {
      setProgress({ phase: 'idle', percent: 0, manual: true });
      return { status: 'latest', current, latestVersion: latest.version };
    }
    return { status: 'ready', version: latest.version };
  } catch (e) {
    setProgress({ phase: 'idle', percent: 0, manual: true });
    const step = e instanceof UpdateStepError ? e.step : 'download';
    return { status: 'failed', step, detail: errorText(e) };
  }
}

/** 启动时静默检查一遍：有新版就下载好，下次打开自动生效 */
export async function silentUpdate(): Promise<SilentUpdateResult | null> {
  if (!isNative()) return null;
  const justInstalled = await detectJustInstalled();
  if (justInstalled) return { kind: 'completed', version: justInstalled };
  try {
    const latest = await fetchManifest();
    if (!latest) return null;
    const result = await applyIfNewer(latest, false);
    return result === 'downloaded' ? { kind: 'downloaded', version: latest.version } : null;
  } catch {
    if (progress.phase !== 'completed' && !progress.manual) {
      setProgress({ phase: 'idle', percent: 0, manual: false });
    }
    return null;
  }
}