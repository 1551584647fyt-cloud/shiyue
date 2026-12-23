import { Check, Folder, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';
import type { BookGroup, BookMeta } from '@/lib/types';

type Props = {
  open: boolean;
  book: BookMeta | null;
  groups: BookGroup[];
  onClose: () => void;
  onSelect: (groupId: string | null) => void;
  onCreate: (name: string) => string;
};

/** 给书选分类：可选已有分类、未分类，也可以直接新建一个并放进去 */
export default function CategoryPickerSheet({
  open,
  book,
  groups,
  onClose,
  onSelect,
  onCreate,
}: Props) {
  const [name, setName] = useState('');
  const current = book?.groupId ?? null;

  useEffect(() => {
    if (open) setName('');
  }, [open]);

  const create = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const id = onCreate(trimmed);
    if (!id) return;
    setName('');
    onSelect(id);
  };

  return (
    <Sheet open={open} onClose={onClose} title="给书籍分类" maxHeight="64vh">
      <div className="px-5 pb-5">
        <div className="truncate text-[12px] text-muted">《{book?.title ?? ''}》</div>
        <div className="mt-3 overflow-hidden rounded-2xl bg-paper/80">
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left text-[13.5px] active:bg-white/60"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-muted ring-1 ring-line">
              <Folder size={15} strokeWidth={1.8} />
            </span>
            <span className="flex-1">未分类</span>
            {current === null ? <Check size={17} className="text-accent" strokeWidth={2.4} /> : null}
          </button>
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onSelect(g.id)}
              className="flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left text-[13.5px] last:border-b-0 active:bg-white/60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eef1fb] text-accent">
                <Folder size={15} strokeWidth={1.8} />
              </span>
              <span className="min-w-0 flex-1 truncate">{g.name}</span>
              {current === g.id ? (
                <Check size={17} className="text-accent" strokeWidth={2.4} />
              ) : null}
            </button>
          ))}
          {!groups.length ? (
            <div className="px-4 py-3 text-[11.5px] text-muted">还没有分类，在下面新建一个吧</div>
          ) : null}
        </div>

        <div className="mt-4 flex gap-2">
          <input
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') create();
            }}
            placeholder="新建分类，如：言情 / 悬疑"
            className="min-w-0 flex-1 rounded-xl bg-paper px-3.5 py-2.5 text-[13px] outline-none ring-1 ring-line placeholder:text-muted/60 focus:ring-accent/40"
          />
          <button
            type="button"
            disabled={!name.trim()}
            onClick={create}
            className="flex shrink-0 items-center gap-1 rounded-xl bg-accent px-4 text-[12.5px] font-medium text-white disabled:opacity-40"
          >
            <Plus size={14} strokeWidth={2.2} />
            新建
          </button>
        </div>
      </div>
    </Sheet>
  );
}