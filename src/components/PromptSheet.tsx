import { useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';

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

/** 通用文字输入弹层：新建分类、改书名、改作者都用它 */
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

  useEffect(() => {
    if (open) setValue(initialValue);
  }, [open, initialValue]);

  const canSubmit = !required || value.trim().length > 0;
  const submit = () => {
    if (!canSubmit) return;
    onConfirm(value.trim());
  };

  return (
    <Sheet open={open} onClose={onClose} title={title} maxHeight="46vh">
      <form
        className="px-5 pb-7"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {hint ? <p className="-mt-1 mb-3 text-[12px] leading-relaxed text-muted">{hint}</p> : null}
        <input
          autoFocus
          value={value}
          maxLength={maxLength}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl bg-paper px-3.5 py-3 text-[14px] outline-none ring-1 ring-line placeholder:text-muted/60 focus:ring-accent/40"
        />
        <div className="mt-6 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-paper py-3 text-[13px] font-medium text-ink-2"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex-1 rounded-xl bg-accent py-3 text-[13px] font-medium text-white disabled:opacity-40"
          >
            {confirmText}
          </button>
        </div>
      </form>
    </Sheet>
  );
}