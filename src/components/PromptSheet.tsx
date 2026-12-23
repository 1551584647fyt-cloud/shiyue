import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { registerBackHandler } from '@/lib/back';

type Props = {
  open: boolean;
  title: string;
  hint?: string;
  placeholder?: string;
  initialValue?: string;
  confirmText?: string;
  maxLength?: number;
  required?: boolean;
  onClose: () => void;
  onConfirm: (value: string) => void;
};

/** 通用文字输入弹层：放在屏幕上方约四分之一处，弹出键盘也不会挡住输入框和保存按钮 */
export default function PromptSheet({
  open,
  title,
  hint,
  placeholder,
  initialValue = '',
  confirmText = '保存',
  maxLength = 40,
  required = true,
  onClose,
  onConfirm,
}: Props) {
  const [value, setValue] = useState(initialValue);
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setShown(false);
      const timer = window.setTimeout(() => setMounted(false), 220);
      return () => window.clearTimeout(timer);
    }
    setValue(initialValue);
    setMounted(true);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setShown(true));
    });
    /* 等入场动画走完再聚焦弹键盘，键盘和卡片不抢同一段过渡 */
    const focusTimer = window.setTimeout(() => {
      try {
        inputRef.current?.focus({ preventScroll: true });
      } catch {
        inputRef.current?.focus();
      }
    }, 320);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(focusTimer);
    };
  }, [open, initialValue]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    return registerBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

  if (!open && !mounted) return null;

  const canSubmit = !required || value.trim().length > 0;
  const submit = () => {
    if (!canSubmit) return;
    onConfirm(value.trim());
  };

  return (
    <div className="fixed inset-0 z-50">
      <div
        className={`prompt-backdrop absolute inset-0 bg-[rgba(18,20,26,0.38)] ${shown ? 'is-open' : ''}`}
        onClick={onClose}
      />
      <div
        className="absolute inset-x-0 top-0 px-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 72px)' }}
      >
        <div
          className={`prompt-card mx-auto w-full max-w-[420px] overflow-hidden rounded-[20px] bg-white shadow-[0_20px_55px_-14px_rgba(15,18,24,0.4),0_2px_8px_rgba(15,18,24,0.08)] ring-1 ring-black/[0.04] ${
            shown ? 'is-open' : ''
          }`}
        >
          <div className="flex items-center justify-between px-5 pt-4 pb-1">
            <div className="text-[15px] font-medium">{title}</div>
            <button type="button" className="tap-scale p-1" onClick={onClose} aria-label="关闭">
              <X size={18} className="text-muted" />
            </button>
          </div>
          <form
            className="px-5 pb-5"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {hint ? <p className="mt-1 mb-2.5 text-[12px] leading-relaxed text-muted">{hint}</p> : null}
            <input
              ref={inputRef}
              value={value}
              maxLength={maxLength}
              onChange={(e) => setValue(e.target.value)}
              placeholder={placeholder}
              className={`${hint ? '' : 'mt-2 '}w-full rounded-xl bg-paper px-3.5 py-3 text-[14px] outline-none ring-1 ring-line placeholder:text-muted/60 focus:ring-accent/40`}
            />
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl bg-paper py-2.5 text-[13px] font-medium text-ink-2"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="flex-1 rounded-xl bg-accent py-2.5 text-[13px] font-medium text-white disabled:opacity-40"
              >
                {confirmText}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}