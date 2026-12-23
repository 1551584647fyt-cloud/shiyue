import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

type Props = {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  /** 用阅读器的纸色，别在夜里闪一块白 */
  dark?: boolean;
  maxHeight?: string;
};

export default function Sheet({ open, onClose, title, children, dark, maxHeight = '76vh' }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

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
          background: dark ? '#202226' : '#fff',
          color: dark ? '#c9ccd1' : undefined,
        }}
      >
        {title ? (
          <div
            className="flex items-center justify-between px-5 pt-4 pb-2"
            style={{ color: dark ? '#e6e8ea' : undefined }}
          >
            <div className="text-[15px] font-medium">{title}</div>
            <button className="tap-scale p-1" onClick={onClose} aria-label="关闭">
              <X size={19} className={dark ? 'text-white/60' : 'text-muted'} />
            </button>
          </div>
        ) : null}
        <div className="thin-scroll overflow-y-auto" style={{ maxHeight: `calc(${maxHeight} - 46px)` }}>
          {children}
        </div>
      </div>
    </div>
  );
}
