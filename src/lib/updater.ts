import { Capacitor } from '@capacitor/core';

/** 内置包版本（gradle versionName），热更包在此基础上递增 */
export const NATIVE_VERSION = '1.0.0';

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

export type Manifest = { version: string; url: string; notes?: string };
export type UpdateCheck = { current: string; latest: Manifest | null };
export type UpdateResult =
  | { kind: 'downloaded'; version: string }
  | { kind: 'failed'; reason: string };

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

/** 当前生效的包版本：内置包就是原生版本，热更后是更新包版本 */
export async function currentVersion(): Promise<string> {
  const u = await plugin();
  if (!u) return NATIVE_VERSION;
  try {
    const res = await u.current();
    return res.bundle?.version || NATIVE_VERSION;
  } catch {
    return NATIVE_VERSION;
  }
}

/** 拉清单，和当前版本比，返回比当前新的那个 */
export async function checkForUpdate(): Promise<UpdateCheck> {
  if (!isNative()) return { current: NATIVE_VERSION, latest: null };
  const current = await currentVersion();
  const manifest = await fetchManifest();
  if (!manifest) return { current, latest: null };
  return { current, latest: compareVersion(manifest.version, current) > 0 ? manifest : null };
}

/**
 * 应用更新。
 * soft=true：下载后挂为「下次启动生效」，不打断当前阅读；
 * soft=false：下载后立即切换（界面会重启）。
 */
export async function applyUpdate(latest: Manifest, soft: boolean): Promise<UpdateResult> {
  const u = await plugin();
  if (!u) return { kind: 'failed', reason: '当前环境不支持热更' };
  try {
    const bundle = await u.download({ url: latest.url, version: latest.version });
    if (soft) await u.next({ id: bundle.id });
    else await u.set({ id: bundle.id });
    return { kind: 'downloaded', version: latest.version };
  } catch (e) {
    return { kind: 'failed', reason: e instanceof Error ? e.message : String(e) };
  }
}

/** 启动时静默检查一遍：有新版就下载好，下次打开自动生效 */
export async function silentUpdate(): Promise<string | null> {
  if (!isNative()) return null;
  const { latest } = await checkForUpdate();
  if (!latest) return null;
  const r = await applyUpdate(latest, true);
  return r.kind === 'downloaded' ? r.version : null;
}
