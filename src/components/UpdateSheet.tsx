import { BookOpen, CheckCircle2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import Sheet from '@/components/Sheet';
import UpdateProgressView from '@/components/UpdateProgressView';
import {
  checkForUpdateNow,
  getLastDiag,
  getUpdateProgress,
  isNativeApp,
  type UpdateCheckResult,
  type UpdateDiag,
  type UpdateStep,
} from '@/lib/updater';
import { useUpdateProgress } from '@/lib/useUpdateProgress';
import { APP_VERSION, formatBuildStamp } from '@/lib/version';

const STEP_TEXT: Record<UpdateStep, string> = {
  manifest: '拉取更新清单',
  download: '下载更新包',
  next: '切换到新版本',
};

/* 诊断信息里的时间：12-23 14:30 */
function diagTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type Props = { open: boolean; onClose: () => void };

/**
 * 「检查更新」弹层：和手帳同一套热更新流程。
 * 点开就自动查（走线上站点清单，很快），查到了直接开始下载并显示百分比，
 * 下完给一个「立即重启安装」。
 */
export default function UpdateSheet({ open, onClose }: Props) {
  const progress = useUpdateProgress();
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [diag, setDiag] = useState<UpdateDiag | null>(() => (isNativeApp() ? getLastDiag() : null));
  const busyRef = useRef(false);

  const check = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setChecking(true);
    setResult(null);
    try {
      setResult(await checkForUpdateNow());
    } catch {
      setResult({ status: 'failed', step: 'manifest', detail: '未知错误' });
    } finally {
      busyRef.current = false;
      setChecking(false);
      setDiag(getLastDiag());
    }
  }, []);

  /* 打开时：没在下载、也没有现成的新包等着重启，就自动查一次 */
  useEffect(() => {
    if (!open) return;
    setDiag(getLastDiag());
    if (getUpdateProgress().phase === 'idle') void check();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /* 「安装完成」3 秒后自动收起回到 idle，弹层还开着就顺手复查一遍，变成「已是最新版本」 */
  useEffect(() => {
    if (!open) return;
    if (progress.phase === 'idle' && !checking && result === null && !busyRef.current) {
      void check();
    }
  }, [open, progress.phase, checking, result, check]);

  const phase = progress.phase;
  const showProgress = phase !== 'idle';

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
            <div className="mt-1 text-[11.5px] text-muted">
              当前版本 v{APP_VERSION}
              {formatBuildStamp() ? ` · 更新于 ${formatBuildStamp()}` : ''}
            </div>
          </div>
          {phase === 'ready' ? (
            <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10.5px] text-accent">
              待重启
            </span>
          ) : null}
        </div>

        <div className="mt-4 rounded-2xl border border-[#dfe6f6] bg-[#f6f9ff] px-4 py-4">
          {showProgress ? (
            <UpdateProgressView progress={progress} />
          ) : result?.status === 'latest' ? (
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={19} className="shrink-0 text-[#3f9d6b]" />
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium">已是最新版本</div>
                <p className="mt-0.5 text-[11px] text-muted">
                  当前 v{APP_VERSION}，线上也是这个版本。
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

        {!showProgress && !result && diag ? (
          <p className="mt-3 px-1 text-[10.5px] leading-relaxed break-all text-muted/80">
            上次检查（{diagTime(diag.at)}）：{diag.text}
          </p>
        ) : null}

        <p className="mt-4 px-1 text-[10.5px] leading-relaxed text-muted">
          更新只替换界面代码，不动你导入的书、阅读进度和阅读设置。
        </p>
      </div>
    </Sheet>
  );
}