import { BookOpen, CheckCircle2, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';
import {
  applyUpdateNow,
  checkForUpdateNow,
  currentVersion,
  getUpdateProgress,
  type UpdateCheckResult,
  type UpdateProgress,
  type UpdateStep,
} from '@/lib/updater';
import { useUpdateProgress } from '@/lib/useUpdateProgress';

const STEP_TEXT: Record<UpdateStep, string> = {
  manifest: '拉取更新清单',
  download: '下载更新包',
  next: '切换到新版本',
};

type Props = { open: boolean; onClose: () => void };

/**
 * 「检查更新」弹层：点开就自动查，查到了直接开始下载并显示百分比，
 * 下完给一个「立即重启安装」，和手帳的更新流程一致。
 */
export default function UpdateSheet({ open, onClose }: Props) {
  const progress = useUpdateProgress();
  const [current, setCurrent] = useState('');
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [restartError, setRestartError] = useState<string | null>(null);

  const check = useCallback(async () => {
    setChecking(true);
    setResult(null);
    setRestartError(null);
    try {
      setResult(await checkForUpdateNow());
    } catch {
      setResult({ status: 'failed', step: 'manifest', detail: '未知错误' });
    } finally {
      setChecking(false);
      void currentVersion().then(setCurrent);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void currentVersion().then(setCurrent);
    setRestartError(null);
    const phase = getUpdateProgress().phase;
    /* 没在下载、也没有现成的新包等着重启，就自动查一次；
       刚安装完的先让「安装完成」停 1.8 秒，再静默复查一遍 */
    let timer: number | undefined;
    if (phase === 'idle') void check();
    else if (phase === 'completed') {
      timer = window.setTimeout(() => void check(), 1800);
    }
    return () => {
      if (timer) window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const restart = async () => {
    if (restarting) return;
    setRestarting(true);
    setRestartError(null);
    const r = await applyUpdateNow();
    if (!r.ok) {
      setRestarting(false);
      setRestartError(r.detail ?? '重启没成功');
    }
  };

  const phase = progress.phase;
  const showProgress =
    phase === 'checking' ||
    phase === 'downloading' ||
    phase === 'installing' ||
    phase === 'ready' ||
    phase === 'completed';

  return (
    <Sheet open={open} onClose={onClose} title="软件更新" maxHeight="76vh">
      <div className="px-5 pt-1 pb-7">
        {/* 当前版本 */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-paper px-4 py-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-gradient-to-br from-[#41639e] to-[#22314d] text-white">
            <BookOpen size={20} strokeWidth={1.8} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-serif text-[16px] leading-tight font-semibold">Read</div>
            <div className="mt-1 text-[11.5px] text-muted">当前版本 v{current || '…'}</div>
          </div>
          {phase === 'ready' ? (
            <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10.5px] text-accent">
              待重启
            </span>
          ) : null}
        </div>

        <div className="mt-4 rounded-2xl border border-[#dfe6f6] bg-[#f6f9ff] px-4 py-4">
          {showProgress ? (
            <ProgressBlock
              progress={progress}
              restarting={restarting}
              restartError={restartError}
              onRestart={() => void restart()}
            />
          ) : result?.status === 'latest' ? (
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={19} className="shrink-0 text-[#3f9d6b]" />
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium">已是最新版本</div>
                <p className="mt-0.5 text-[11px] text-muted">
                  当前 v{result.current}，线上也是这个版本。
                </p>
              </div>
            </div>
          ) : result?.status === 'failed' ? (
            <div>
              <div className="text-[13.5px] font-medium">检查更新没成功</div>
              <p className="mt-1.5 text-[11px] leading-relaxed break-all text-[#c0392b]">
                {STEP_TEXT[result.step]}：{result.detail}
              </p>
              <button
                type="button"
                onClick={() => void check()}
                disabled={checking}
                className="mt-3 flex w-full items-center justify-center rounded-xl bg-accent py-2.5 text-[13px] font-medium text-white active:opacity-90 disabled:opacity-60"
              >
                重试
              </button>
            </div>
          ) : result?.status === 'web' ? (
            <div>
              <div className="text-[13.5px] font-medium">网页版每次打开都是最新版本</div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                只有装在手机上的 Read 才会用到热更新。
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 text-[13px] text-muted">
              <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-accent/25 border-t-accent" />
              正在检查更新…
            </div>
          )}
        </div>

        <p className="mt-4 px-1 text-[10.5px] leading-relaxed text-muted">
          更新只替换界面代码，不动你导入的书、阅读进度和阅读设置。
        </p>
      </div>
    </Sheet>
  );
}

function ProgressBlock({
  progress,
  restarting,
  restartError,
  onRestart,
}: {
  progress: UpdateProgress;
  restarting: boolean;
  restartError: string | null;
  onRestart: () => void;
}) {
  const percent = Math.max(0, Math.min(100, Math.round(progress.percent)));
  const ver = progress.version ? `v${progress.version}` : '新版本';

  if (progress.phase === 'checking') {
    return (
      <>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-[13.5px] font-medium">正在检查更新…</div>
          <span className="text-[11px] text-muted">检查中</span>
        </div>
        <Bar indeterminate />
        <p className="mt-2.5 text-[11px] leading-relaxed text-muted">看看线上有没有新版本。</p>
      </>
    );
  }

  if (progress.phase === 'downloading') {
    return (
      <>
        <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0 truncate text-[13.5px] font-medium">正在下载新版本 {ver}</div>
          <span className="shrink-0 text-[11.5px] tabular-nums text-accent">{percent}%</span>
        </div>
        <Bar percent={percent} />
        <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
          下载完成后点一下重启就能用上新界面。
        </p>
      </>
    );
  }

  if (progress.phase === 'installing') {
    return (
      <>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-[13.5px] font-medium">{ver} 已下载好</div>
          <span className="text-[11.5px] tabular-nums text-muted">100%</span>
        </div>
        <Bar percent={100} pulse />
        <p className="mt-2.5 text-[11px] leading-relaxed text-muted">正在准备安装，马上就好…</p>
      </>
    );
  }

  /* ready / completed */
  const done = progress.phase === 'completed';
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[13.5px] font-medium">
          {done ? `${ver} 安装完成` : `${ver} 已下载好`}
        </div>
        <span
          className={`shrink-0 text-[11.5px] tabular-nums ${
            done ? 'text-[#3f9d6b]' : 'text-muted'
          }`}
        >
          {done ? '完成' : '100%'}
        </span>
      </div>
      <Bar percent={100} tone={done ? 'ok' : 'accent'} pulse={!done} />
      <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
        {done ? '已经是最新版本。' : '重启 Read 后完成安装，书和阅读进度都会保留。'}
      </p>
      {!done ? (
        <button
          type="button"
          onClick={onRestart}
          disabled={restarting}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent py-3 text-[13.5px] font-medium text-white active:opacity-90 disabled:opacity-60"
        >
          <RotateCw size={15} strokeWidth={2.1} className={restarting ? 'animate-spin' : ''} />
          {restarting ? '正在重启…' : '立即重启安装'}
        </button>
      ) : null}
      {restartError ? (
        <p className="mt-2 text-[11px] leading-relaxed text-[#c0392b]">
          {restartError}；直接重开 Read 也可以安装。
        </p>
      ) : null}
    </>
  );
}

function Bar({
  percent = 0,
  indeterminate,
  pulse,
  tone = 'accent',
}: {
  percent?: number;
  indeterminate?: boolean;
  pulse?: boolean;
  tone?: 'accent' | 'ok';
}) {
  return (
    <div
      className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#e4e9f4]"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : percent}
    >
      {indeterminate ? (
        <div className="update-bar-indeterminate absolute inset-y-0 w-1/3 rounded-full bg-accent/70" />
      ) : (
        <div
          className={`h-full rounded-full transition-[width] duration-300 ease-out ${
            tone === 'ok' ? 'bg-[#4f9a71]' : 'bg-accent'
          } ${pulse ? 'animate-pulse' : ''}`}
          style={{ width: `${percent}%` }}
        />
      )}
    </div>
  );
}