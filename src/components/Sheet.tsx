import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { registerBackHandler } from '@/lib/back';

type Props = {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  /** 用阅读器的纸色，别在夜里闪一块白 */
  dark?: boolean;
  maxHeight?: string;
  /** bottom：底部弹出（设置）；left：左侧抽屉（目录） */
  placement?: 'bottom' | 'left';
};

export default function Sheet({
  open,
  onClose,
  title,
  children,
  dark,
  maxHeight = '76vh',
  placement = 'bottom',
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  /* 弹层开着时，安卓侧边返回/返回键先关弹层，不要直接退回书架 */
  useEffect(() => {
    if (!open) return;
    return registerBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

  if (!open) return null;

  const panelBg = dark ? '#202226' : '#ffffff';
  const textColor = dark ? '#c9ccd1' : undefined;
  const header = title ? (
    <div
      className="flex items-center justify-between px-5 pb-2"
      style={{ color: dark ? '#e6e8ea' : undefined }}
    >
      <div className="text-[15px] font-medium">{title}</div>
      <button className="tap-scale p-1" onClick={onClose} aria-label="关闭">
        <X size={19} className={dark ? 'text-white/60' : 'text-muted'} />
      </button>
    </div>
  ) : null;

  if (placement === 'left') {
    return (
      <div className="fixed inset-0 z-50">
        <div
          className="fade-in absolute inset-0"
          style={{ background: dark ? 'rgba(0,0,0,0.45)' : 'rgba(18,20,26,0.22)' }}
          onClick={onClose}
        />
        <aside
          className="drawer-left absolute inset-y-0 left-0 flex w-[80vw] max-w-[320px] flex-col overflow-hidden rounded-r-[18px] shadow-[12px_0_36px_-12px_rgba(18,20,26,0.35)]"
          style={{ background: panelBg, color: textColor }}
        >
          {title ? (
            <div
              className="flex items-center justify-between px-5 pb-2"
              style={{
                color: dark ? '#e6e8ea' : undefined,
                paddingTop: 'max(env(safe-area-inset-top), 14px)',
              }}
            >
              <div className="text-[15px] font-medium">{title}</div>
              <button className="tap-scale p-1" onClick={onClose} aria-label="关闭">
                <X size={19} className={dark ? 'text-white/60' : 'text-muted'} />
              </button>
            </div>
          ) : null}
          <div className="thin-scroll flex-1 overflow-y-auto pb-[max(env(safe-area-inset-bottom),10px)]">
            {children}
          </div>
        </aside>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="fade-in absolute inset-0"
        style={{ background: dark ? 'rgba(0,0,0,0.55)' : 'rgba(18,20,26,0.38)' }}
        onClick={onClose}
      />
      <div
        className="sheet-up safe-bottom absolute inset-x-0 bottom-0 overflow-hidden rounded-t-[20px]"
        style={{
          maxHeight,
          background: panelBg,
          color: textColor,
        }}
      >
        {header ? <div className="pt-4">{header}</div> : null}
        <div className="thin-scroll overflow-y-auto" style={{ maxHeight: `calc(${maxHeight} - 46px)` }}>
          {children}
        </div>
      </div>
    </div>
  );
}