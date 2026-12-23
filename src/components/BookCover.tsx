import type { CSSProperties } from 'react';

type Props = {
  title: string;
  author: string;
  hue: number;
  width: number;
  className?: string;
  style?: CSSProperties;
};

/** 没有封面图，就按书生成一张排过版的字封面：同一本书每次颜色都一样 */
export default function BookCover({ title, author, hue, width, className = '', style }: Props) {
  const h = Number.isFinite(hue) ? hue : 210;
  const titleSize = Math.max(10, Math.min(24, width * 0.145));
  return (
    <div
      className={`cover shrink-0 ${className}`}
      style={{
        width,
        height: Math.round((width * 4) / 3),
        background: `linear-gradient(158deg, hsl(${h} 34% 44%) 0%, hsl(${h + 12} 38% 30%) 62%, hsl(${h + 24} 36% 22%) 100%)`,
        ...style,
      }}
    >
      <div
        className="relative z-[3] flex h-full flex-col justify-between"
        style={{
          paddingLeft: Math.round(width * 0.17),
          paddingRight: Math.round(width * 0.11),
          paddingTop: Math.round(width * 0.12),
          paddingBottom: Math.round(width * 0.11),
        }}
      >
        <div
          className="text-white/55"
          style={{ fontSize: Math.max(6, width * 0.052), letterSpacing: '0.28em' }}
        >
          Read
        </div>
        <div
          className="font-serif text-white"
          style={{
            fontSize: titleSize,
            lineHeight: 1.35,
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            textShadow: '0 1px 2px rgba(0,0,0,0.25)',
          }}
        >
          {title}
        </div>
        <div
          className="text-white/62 truncate"
          style={{ fontSize: Math.max(6, width * 0.062) }}
        >
          {author}
        </div>
      </div>
    </div>
  );
}