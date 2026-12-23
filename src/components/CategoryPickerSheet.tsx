import { Check, Folder, Plus } from 'lucide-react';
import Sheet from '@/components/Sheet';
import type { BookGroup, BookMeta } from '@/lib/types';

type Props = {
  open: boolean;
  book: BookMeta | null;
  groups: BookGroup[];
  onClose: () => void;
  onSelect: (groupId: string | null) => void;
  onNew: () => void;
};

/** 给书选分类：可选已有分类、未分类，也可以去新建一个（新建输入框在上半屏，不会被键盘挡住） */
export default function CategoryPickerSheet({
  open,
  book,
  groups,
  onClose,
  onSelect,
  onNew,
}: Props) {
  const current = book?.groupId ?? null;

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
            <div className="px-4 py-3 text-[11.5px] text-muted">还没有分类，点下面新建一个吧</div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onNew}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#eef1fb] py-3 text-[12.5px] font-medium text-accent active:opacity-80"
        >
          <Plus size={14} strokeWidth={2.2} />
          新建分类
        </button>
      </div>
    </Sheet>
  );
}