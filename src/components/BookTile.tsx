import BookCover from '@/components/BookCover';
import type { BookMeta } from '@/lib/types';

type Props = {
  book: BookMeta;
  subtitle: string;
  synced?: boolean;
  /** 封面左上角的分类小标 */
  badge?: string;
  onClick: () => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  onPointerMove?: (e: React.PointerEvent) => void;
  onPointerUp?: (e: React.PointerEvent) => void;
  onPointerCancel?: (e: React.PointerEvent) => void;
  onPointerLeave?: (e: React.PointerEvent) => void;
};

/** 书架 / 分类页共用的书封格子 */
export default function BookTile({
  book,
  subtitle,
  synced,
  badge,
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
}: Props) {
  return (
    <button
      type="button"
      className="tap-scale flex touch-manipulation flex-col items-start select-none"
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={onPointerLeave}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="relative w-full">
        <BookCover
          title={book.title}
          author={book.author}
          hue={book.hue}
          width={106}
          synced={synced}
          className="w-full"
          style={{ width: '100%', height: 'auto', aspectRatio: '3 / 4' }}
        />
        {badge ? (
          <span className="pointer-events-none absolute top-1.5 left-1.5 z-10 max-w-[72%] truncate rounded-full bg-black/30 px-1.5 py-[2px] text-[9px] leading-tight text-white backdrop-blur-sm">
            {badge}
          </span>
        ) : null}
      </div>
      <div className="mt-2 line-clamp-1 w-full text-left text-[12.5px] leading-tight font-medium">
        {book.title}
      </div>
      <div className="mt-0.5 w-full truncate text-left text-[10.5px] text-muted">{subtitle}</div>
    </button>
  );
}