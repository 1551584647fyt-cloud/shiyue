import { FolderInput, PencilLine, Trash2, UserPen } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { BookMeta } from '@/lib/types';

export type BookMenuAnchor = { book: BookMeta; x: number; y: number };

type Props = {
  anchor: BookMenuAnchor | null;
  onClose: () => void;
  onCategory: (book: BookMeta) => void;
  onRename: (book: BookMeta) => void;
  onAuthor: (book: BookMeta) => void;
  onDelete: (book: BookMeta) => void;
};

const MENU_W = 216;
const MENU_H = 218;

/** 长按书籍弹出来的菜单：白底圆角，像 iPad 系统菜单一样竖排图标 + 文字，删除是红色 */
export default function BookActionMenu({
  anchor,
  onClose,
  onCategory,
  onRename,
  onAuthor,
  onDelete,
}: Props) {
  if (!anchor) return null;
  const { book, x, y } = anchor;
  const vw = typeof window === 'undefined' ? 390 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 844 : window.innerHeight;
  const left = Math.min(Math.max(12, x - 38), Math.max(12, vw - MENU_W - 12));
  let top = y - 20;
  if (top + MENU_H > vh - 20) top = y - MENU_H + 32;
  top = Math.min(Math.max(20, top), Math.max(20, vh - MENU_H - 16));
  const originX = x < left + MENU_W / 2 ? '28%' : '72%';
  const originY = y < top + MENU_H / 2 ? '18%' : '82%';

  const run = (fn: (b: BookMeta) => void) => {
    onClose();
    fn(book);
  };

  return createPortal(
    <div className="fixed inset-0 z-[60]" onContextMenu={(e) => e.preventDefault()}>
      <div className="fade-in absolute inset-0 bg-black/[0.05]" onClick={onClose} />
      <div
        role="menu"
        aria-label={`《${book.title}》操作`}
        className="context-menu fixed overflow-hidden rounded-[18px] bg-white/90 shadow-[0_22px_56px_-14px_rgba(15,18,24,0.42),0_3px_12px_rgba(15,18,24,0.10)] ring-1 ring-black/[0.06] backdrop-blur-2xl"
        style={{
          left,
          top,
          width: MENU_W,
          transformOrigin: `${originX} ${originY}`,
        }}
      >
        <MenuItem
          icon={<FolderInput size={18} strokeWidth={1.8} />}
          label="给书籍分类"
          onClick={() => run(onCategory)}
        />
        <MenuItem
          icon={<PencilLine size={18} strokeWidth={1.8} />}
          label="改名"
          onClick={() => run(onRename)}
        />
        <MenuItem
          icon={<UserPen size={18} strokeWidth={1.8} />}
          label="添加作者信息"
          onClick={() => run(onAuthor)}
        />
        <div className="mx-4 h-px bg-black/[0.07]" />
        <MenuItem
          danger
          icon={<Trash2 size={18} strokeWidth={1.8} />}
          label="删除"
          onClick={() => run(onDelete)}
        />
      </div>
    </div>,
    document.body,
  );
}

function MenuItem({
  icon,
  label,
  danger,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-3 px-4 py-[11px] text-left text-[14px] active:bg-black/[0.05] ${
        danger ? 'text-[#e0483e]' : 'text-ink'
      }`}
    >
      <span className={danger ? 'text-[#e0483e]' : 'text-ink-2'}>{icon}</span>
      <span className="leading-tight font-normal">{label}</span>
    </button>
  );
}