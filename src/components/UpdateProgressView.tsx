import { useEffect, useState } from 'react';
import { applyUpdateNow, type UpdateProgress } from '@/lib/updater';

function versionLabel(progress: UpdateProgress): string {
  if (progress.appVersion) return `v${progress.appVersion}`;
  return '新版本';
}

function statusCopy(progress: UpdateProgress): {
  title: string;
  subtitle: string;
  right: string;
} {
  const ver = versionLabel(progress);
  switch (progress.phase) {
    case 'checking':
      return {
        title: '正在检查更新…',
        subtitle: '看看线上有没有新版本。',
        right: '检查中',
      };
    case 'downloading':
      return {
        title: `正在下载新版本 ${ver}`,
        subtitle: '进度到 100% 就是下载好了，之后会接着准备安装。',
        right: `${Math.max(0, Math.min(100, Math.round(progress.percent)))}%`,
      };
    case 'installing':
      return {
        title: `${ver} 已下载好`,
        subtitle: '正在准备安装，马上就好…',
        right: '100%',
      };
    case 'ready':
      return {
        title: `${ver} 已下载好`,
        subtitle: '重启 Read 后完成安装，书和阅读进度都会保留。',
        right: '100%',
      };
    case 'completed':
      return {
        title: `${ver} 安装完成`,
        subtitle: '已是最新版本',
        right: '完成',
      };
    default:
      return { title: '', subtitle: '', right: '' };
  }
}

/**
 * 更新进度条：检查、下载百分比、下载完成等待安装、安装完成都在这里说清楚。
 * 我的页更新弹层和全局浮条共用同一个组件（和手帳同一套）。
 */
export default function UpdateProgressView({
  progress,
  className = '',
}: {
  progress: UpdateProgress;
  className?: string;
}) {
  const [restarting, setRestarting] = useState(false);
  const [restartError, setRestartError] = useState<string | null>(null);
  const phase = progress.phase;
  const copy = statusCopy(progress);
  const percent = Math.max(0, Math.min(100, Math.round(progress.percent)));
  const checking = phase === 'checking';
  const completed = phase === 'completed';

  useEffect(() => {
    if (phase !== 'ready') {
      setRestarting(false);
      setRestartError(null);
    }
  }, [phase]);

  if (phase === 'idle') return null;

  const restart = async () => {
    if (restarting) return;
    setRestarting(true);
    setRestartError(null);
    const result = await applyUpdateNow();
    if (!result.ok) {
      setRestarting(false);
      setRestartError(result.detail ?? '重启没成功');
    }
  };

  return (
    <div
      data-update-progress={phase}
      className={`space-y-2 ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="min-w-0 truncate text-[13.5px] leading-5 font-medium text-ink">
          {copy.title}
        </p>
        <span
          className={`shrink-0 text-[11.5px] tabular-nums ${
            completed ? 'text-[#3f9d6b]' : 'text-muted'
          }`}
        >
          {copy.right}
        </span>
      </div>

      <div
        data-update-bar
        className="relative h-1.5 w-full overflow-hidden rounded-full bg-[#e4e9f4]"
        role="progressbar"
        aria-label="更新进度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={checking ? undefined : percent}
      >
        {checking ? (
          <div className="update-bar-indeterminate absolute inset-y-0 w-1/3 rounded-full bg-accent/70" />
        ) : (
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-out ${
              completed ? 'bg-[#4f9a71]' : 'bg-accent'
            } ${phase === 'installing' ? 'animate-pulse' : ''}`}
            style={{ width: `${percent}%` }}
          />
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-muted">{copy.subtitle}</p>

      {phase === 'ready' ? (
        <button
          type="button"
          data-update-restart
          disabled={restarting}
          onClick={() => void restart()}
          className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-[13px] font-medium text-white active:opacity-90 disabled:opacity-60"
        >
          {restarting ? '正在重启…' : '立即重启安装'}
        </button>
      ) : null}

      {restartError ? (
        <p className="text-[10.5px] leading-relaxed text-[#c0392b]">
          {restartError}；直接重开 Read 也可以安装。
        </p>
      ) : null}
    </div>
  );
}