import { CheckCircle2, CloudDownload, Loader2, RefreshCw, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import UpdateProgressView from '@/components/UpdateProgressView';
import { dismissUpdateProgress } from '@/lib/updater';
import { useUpdateProgress } from '@/lib/useUpdateProgress';

/**
 * 全局更新浮条：自动下载、准备安装、等待重启、安装完成都看得见。
 * 我的页里有更新弹层，浮条就不重复出现（和手帳的 UpdateBanner 同一个做法）。
 */
export default function UpdateBanner() {
  const { pathname } = useLocation();
  const progress = useUpdateProgress();
  if (progress.phase === 'idle' || pathname === '/me') return null;

  const phase = progress.phase;
  const closable = phase === 'ready' || phase === 'completed';
  const Icon =
    phase === 'completed' || phase === 'ready'
      ? CheckCircle2
      : phase === 'checking'
        ? RefreshCw
        : phase === 'installing'
          ? Loader2
          : CloudDownload;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom)+10px)] z-[60] flex justify-center px-3">
      <div
        data-update-banner
        className="pointer-events-auto w-full max-w-[420px] rounded-2xl border border-[#dfe6f6] bg-white/96 px-3.5 py-3 shadow-[0_10px_30px_rgba(43,92,230,0.16)] backdrop-blur"
      >
        <div className="flex items-start gap-2.5">
          <span
            className={
              phase === 'completed'
                ? 'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e8f4ec] text-[#4f9a71]'
                : 'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent'
            }
          >
            <Icon
              className={`h-4 w-4 ${phase === 'checking' || phase === 'installing' ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
          </span>
          <div className="min-w-0 flex-1">
            <UpdateProgressView progress={progress} />
          </div>
          {closable ? (
            <button
              type="button"
              aria-label="收起更新提示"
              onClick={dismissUpdateProgress}
              className="-mt-0.5 -mr-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-muted/70 active:bg-paper"
            >
              <X className="h-3 w-3" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}