import { PencilLine, Trash2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { BookGroup } from '@/lib/types';

export type GroupMenuAnchor = { group: BookGroup; x: number; y: number };

type Props = {
  anchor: GroupMenuAnchor | null;
  onClose: () => void;
  onRename: (group: BookGroup) => void;
  onDelete: (group: BookGroup) => void;
};

const MENU_W = 188;
const MENU_H = 86;

/** 长按分类卡片的菜单：和长按书本一样是白底圆角浮层，重命名 / 删除（红色） */
export default function GroupActionMenu({ anchor, onClose, onRename, onDelete }: Props) {
  if (!anchor) return null;
  const { group, x, y } = anchor;
  const vw = typeof window === 'undefined' ? 390 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 844 : window.innerHeight;
  const left = Math.min(Math.max(12, x - 42), Math.max(12, vw - MENU_W - 12));
  let top = y - 24;
  if (top + MENU_H > vh - 20) top = y - MENU_H + 32;
  top = Math.min(Math.max(20, top), Math.max(20, vh - MENU_H - 16));
  const originX = x < left + MENU_W / 2 ? '30%' : '70%';
  const originY = y < top + MENU_H / 2 ? '20%' : '80%';

  const run = (fn: (g: BookGroup) => void) => {
    onClose();
    fn(group);
  };

  return createPortal(
    <div className="fixed inset-0 z-[60]" onContextMenu={(e) => e.preventDefault()}>
      <div className="fade-in absolute inset-0 bg-black/[0.05]" onClick={onClose} />
      <div
        role="menu"
        aria-label={`分类「${group.name}」操作`}
        className="context-menu fixed overflow-hidden rounded-[18px] bg-white/90 shadow-[0_22px_56px_-14px_rgba(15,18,24,0.42),0_3px_12px_rgba(15,18,24,0.10)] ring-1 ring-black/[0.06] backdrop-blur-2xl"
        style={{
          left,
          top,
          width: MENU_W,
          transformOrigin: `${originX} ${originY}`,
        }}
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => run(onRename)}
          className="flex w-full items-center gap-3 px-4 py-[11px] text-left text-[14px] text-ink active:bg-black/[0.05]"
        >
          <PencilLine size={18} strokeWidth={1.8} className="text-ink-2" />
          <span className="leading-tight font-normal">重命名</span>
        </button>
        <div className="mx-4 h-px bg-black/[0.07]" />
        <button
          type="button"
          role="menuitem"
          onClick={() => run(onDelete)}
          className="flex w-full items-center gap-3 px-4 py-[11px] text-left text-[14px] text-[#e0483e] active:bg-black/[0.05]"
        >
          <Trash2 size={18} strokeWidth={1.8} />
          <span className="leading-tight font-normal">删除</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}