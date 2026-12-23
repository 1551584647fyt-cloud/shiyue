import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

/* 热更新清单和压缩包都放在线上站点（妙搭）的 updates/ 下，由 tools/hot-update.mjs 生成、
   随 lark-cli apps +deploy 一起上线 —— 和手帳同一套模式 */
const UPDATE_BASE = 'https://4mpf78ag5fs5w.doubao.link/app/app_17mhnf30bjs/updates';

interface IHotUpdateManifest {
  version: string;
  url: string;
  appVersion?: string;
  /* 压缩包的 SHA-256（小写十六进制），热更新插件下载完要靠它校验，缺了会直接拒收 */
  checksum?: string;
}

export type UpdateStep = 'manifest' | 'download' | 'next';

export type UpdateCheckResult =
  | { status: 'web' }
  | { status: 'latest'; latestVersion: string }
  | { status: 'ready'; version: string; appVersion?: string }
  | { status: 'failed'; step: UpdateStep; detail: string };

export interface UpdateDiag {
  at: number;
  ok: boolean;
  text: string;
}

/* 更新进度：我的页更新弹层和全局浮条都看这一份 */
export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'installing'
  | 'ready'
  | 'completed';

export interface UpdateProgress {
  phase: UpdatePhase;
  /* 0–100，下载时跟着插件事件走，下载完成后固定 100 */
  percent: number;
  /* 12 位构建戳（热更新比对用）和给人看的版本号，例如 1.2.0 */
  version?: string;
  appVersion?: string;
  manual: boolean;
  updatedAt: number;
}

const IDLE_PROGRESS: UpdateProgress = {
  phase: 'idle',
  percent: 0,
  manual: false,
  updatedAt: 0,
};

let progress: UpdateProgress = IDLE_PROGRESS;
const progressListeners = new Set<() => void>();
let completedTimer: number | null = null;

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
  if (completedTimer !== null) {
    window.clearTimeout(completedTimer);
    completedTimer = null;
  }
  /* 「安装完成」停 3 秒让用户看清，再自己收起 */
  if (progress.phase === 'completed') {
    completedTimer = window.setTimeout(() => {
      completedTimer = null;
      if (progress.phase === 'completed') {
        setProgress({ phase: 'idle', percent: 0, manual: false });
      }
    }, 3000);
  }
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

let booted = false;
let bindingPromise: Promise<void> | null = null;

/* 最近一次检查的结果（自动/手动都记），存一份在 localStorage，重开 App 也能看 */
const DIAG_KEY = 'shiyue:update-diag';
/* 下载好并挂成「下次生效」后记一笔；下次启动发现版本已经对上，就显示「安装完成」 */
const PENDING_KEY = 'shiyue:update-pending';
let lastDiag: UpdateDiag | null = null;

function saveDiag(ok: boolean, text: string): void {
  lastDiag = { at: Date.now(), ok, text };
  try {
    localStorage.setItem(DIAG_KEY, JSON.stringify(lastDiag));
  } catch {
    /* 存不下就算了，界面上这一次的检查结果照常显示 */
  }
}

export function getLastDiag(): UpdateDiag | null {
  if (lastDiag) return lastDiag;
  try {
    const raw = localStorage.getItem(DIAG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UpdateDiag>;
    if (typeof parsed.at !== 'number' || typeof parsed.text !== 'string') return null;
    lastDiag = { at: parsed.at, ok: !!parsed.ok, text: parsed.text };
    return lastDiag;
  } catch {
    return null;
  }
}

interface IPendingUpdate {
  version: string;
  appVersion?: string;
  at: number;
}

function markPending(latest: IHotUpdateManifest): void {
  try {
    const pending: IPendingUpdate = {
      version: latest.version,
      appVersion: latest.appVersion,
      at: Date.now(),
    };
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    /* 标记存不下也不耽误下次启动生效 */
  }
}

function currentBuildStamp(): string {
  return typeof __BUILD_VERSION__ !== 'undefined' ? __BUILD_VERSION__ : '';
}

/* 当前跑着的包是不是已经是那个待安装版本 */
function stampReached(current: string, target: string): boolean {
  if (current === target) return true;
  if (/^\d{12}$/.test(current) && /^\d{12}$/.test(target)) {
    return current >= target;
  }
  return false;
}

/* 新包第一次跑起来：把「已下载好、待重启」翻成「安装完成」 */
function detectJustInstalled(): void {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return;
    const pending = JSON.parse(raw) as Partial<IPendingUpdate>;
    if (typeof pending.version !== 'string') return;
    if (!stampReached(currentBuildStamp(), pending.version)) return;
    localStorage.removeItem(PENDING_KEY);
    setProgress({
      phase: 'completed',
      percent: 100,
      version: pending.version,
      appVersion: pending.appVersion,
      manual: false,
    });
  } catch {
    /* 标记坏了就当没有 */
  }
}

/* 下载进度由热更新插件报上来：0–100 的百分比，下载完再告诉界面「准备安装」 */
function bindUpdaterListeners(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve();
  if (bindingPromise) return bindingPromise;
  bindingPromise = (async () => {
    try {
      await CapacitorUpdater.addListener('download', (state) => {
        if (progress.phase !== 'downloading' && progress.phase !== 'installing') {
          return;
        }
        setProgress({
          ...progress,
          phase: 'downloading',
          percent: clampPercent(state.percent),
          version: progress.version ?? state.bundle?.version,
        });
      });
      await CapacitorUpdater.addListener('downloadComplete', (state) => {
        if (progress.phase !== 'downloading' && progress.phase !== 'installing') {
          return;
        }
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

/** 是不是装在手机上的 App（网页版没有热更新） */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * 手机端启动第一件事：告诉热更新插件「这一版能跑」。
 * 不报的话插件过了超时（默认 10 秒）会以为新包坏了，自动退回上一版。
 * 之后等首页画稳了再问线上有没有新版，别和启动抢网。
 */
export function startHotUpdate(): void {
  if (booted || !Capacitor.isNativePlatform()) return;
  booted = true;
  void bindUpdaterListeners();
  detectJustInstalled();
  void CapacitorUpdater.notifyAppReady().catch(() => {});
  window.setTimeout(() => {
    void checkForUpdate();
  }, 3000);
}

async function fetchLatest(): Promise<IHotUpdateManifest> {
  /* 线上静态域名是跨域的（还会 302 跳到 CDN，跳转那一下没带 CORS 头），WebView 里 fetch 会被拦；
     用 Capacitor 的原生 HTTP 走系统网络栈拿，不吃 CORS，还能顺着 302 自己跳完 */
  const res = await CapacitorHttp.get({
    url: `${UPDATE_BASE}/latest.json?t=${Date.now()}`,
    responseType: 'json',
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    connectTimeout: 15000,
    readTimeout: 20000,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`清单返回 HTTP ${res.status}`);
  }
  let data: unknown = res.data;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      throw new Error('清单不是有效的 JSON');
    }
  }
  if (!data || typeof data !== 'object') throw new Error('清单是空的');
  const latest = data as Partial<IHotUpdateManifest>;
  if (!latest.version || !latest.url) throw new Error('清单缺少版本号或下载地址');
  if (!latest.checksum) throw new Error('清单缺少 checksum 校验码');
  return {
    version: latest.version,
    url: latest.url,
    appVersion: latest.appVersion,
    checksum: latest.checksum,
  };
}

/** 线上比手里这份新就下载并挂成「下次重开生效」；返回是否拿到了新包 */
async function applyIfNewer(
  latest: IHotUpdateManifest,
  manual: boolean,
): Promise<'latest' | 'downloaded'> {
  /* 比手里这份新才下：拿安装包自带的构建戳一起比，装上新 APK 后不会被旧包倒灌 */
  if (latest.version <= currentBuildStamp()) return 'latest';

  let readyId: string | null = null;
  try {
    const { bundles } = await CapacitorUpdater.list();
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
    setProgress({
      phase: 'installing',
      percent: 100,
      version: latest.version,
      appVersion: latest.appVersion,
      manual,
    });
    try {
      await CapacitorUpdater.next({ id: readyId });
    } catch (e) {
      setProgress({ phase: 'idle', percent: 0, manual });
      throw new UpdateStepError('next', e);
    }
    markPending(latest);
    setProgress({
      phase: 'ready',
      percent: 100,
      version: latest.version,
      appVersion: latest.appVersion,
      manual,
    });
    return 'downloaded';
  }

  setProgress({
    phase: 'downloading',
    percent: 0,
    version: latest.version,
    appVersion: latest.appVersion,
    manual,
  });
  await bindUpdaterListeners();

  let bundle: { id: string };
  try {
    /* capgo 新版插件下载时强制要求 checksum（zip 的 SHA-256），不传会报 "Checksum required" */
    bundle = await CapacitorUpdater.download({
      url: latest.url,
      version: latest.version,
      checksum: latest.checksum,
    });
  } catch (e) {
    setProgress({ phase: 'idle', percent: 0, manual });
    throw new UpdateStepError('download', e);
  }

  /* 压缩包下完并校验通过：进度条先停在 100%，告诉用户正在准备安装 */
  setProgress({
    phase: 'installing',
    percent: 100,
    version: latest.version,
    appVersion: latest.appVersion,
    manual,
  });

  /* 不打断正在看的书：挂成「下次重开生效」的新包 */
  try {
    await CapacitorUpdater.next({ id: bundle.id });
  } catch (e) {
    setProgress({ phase: 'idle', percent: 0, manual });
    throw new UpdateStepError('next', e);
  }
  markPending(latest);
  setProgress({
    phase: 'ready',
    percent: 100,
    version: latest.version,
    appVersion: latest.appVersion,
    manual,
  });
  return 'downloaded';
}

/** 点「立即重启安装」：把排好的新包立刻切过去，页面会重新载入 */
export async function applyUpdateNow(): Promise<{ ok: boolean; detail?: string }> {
  if (!Capacitor.isNativePlatform()) {
    return { ok: false, detail: '网页版不需要安装更新' };
  }
  try {
    await CapacitorUpdater.reload();
    return { ok: true };
  } catch (e) {
    return { ok: false, detail: errorText(e) };
  }
}

function stepLabel(step: UpdateStep): string {
  switch (step) {
    case 'manifest':
      return '拉取更新清单失败';
    case 'download':
      return '下载更新包失败';
    case 'next':
      return '切换到新版本失败';
  }
}

function diagPrefix(manual: boolean): string {
  return manual ? '手动检查' : '自动检查';
}

async function checkForUpdate(): Promise<void> {
  try {
    const latest = await fetchLatest();
    const result = await applyIfNewer(latest, false);
    saveDiag(
      true,
      result === 'latest'
        ? `${diagPrefix(false)}：已是最新（线上 ${latest.appVersion ? `v${latest.appVersion} ` : ''}${latest.version}）`
        : `${diagPrefix(false)}：已下载 ${latest.appVersion ? `v${latest.appVersion} ` : ''}${latest.version}，重开后生效`,
    );
  } catch (e) {
    if (progress.phase !== 'completed' && !progress.manual) {
      setProgress({ phase: 'idle', percent: 0, manual: false });
    }
    const step = e instanceof UpdateStepError ? e.step : 'manifest';
    saveDiag(false, `${diagPrefix(false)} · ${stepLabel(step)}：${errorText(e)}`);
  }
}

/** 「我的 → 检查更新」：结果直接回给界面显示，进度同步到全局浮条 */
export async function checkForUpdateNow(): Promise<UpdateCheckResult> {
  if (!Capacitor.isNativePlatform()) return { status: 'web' };

  await bindUpdaterListeners();
  setProgress({ phase: 'checking', percent: 0, manual: true });

  let latest: IHotUpdateManifest;
  try {
    latest = await fetchLatest();
  } catch (e) {
    setProgress({ phase: 'idle', percent: 0, manual: true });
    const detail = errorText(e);
    saveDiag(false, `${diagPrefix(true)} · ${stepLabel('manifest')}：${detail}`);
    return { status: 'failed', step: 'manifest', detail };
  }

  try {
    const result = await applyIfNewer(latest, true);
    if (result === 'latest') {
      setProgress({ phase: 'idle', percent: 0, manual: true });
      saveDiag(true, `${diagPrefix(true)}：已是最新（线上 ${latest.version}）`);
      return { status: 'latest', latestVersion: latest.version };
    }
    saveDiag(
      true,
      `${diagPrefix(true)}：已下载 ${latest.appVersion ? `v${latest.appVersion} ` : ''}${latest.version}，重开后生效`,
    );
    return { status: 'ready', version: latest.version, appVersion: latest.appVersion };
  } catch (e) {
    setProgress({ phase: 'idle', percent: 0, manual: true });
    const step = e instanceof UpdateStepError ? e.step : 'download';
    const detail = errorText(e);
    saveDiag(false, `${diagPrefix(true)} · ${stepLabel(step)}：${detail}`);
    return { status: 'failed', step, detail };
  }
}