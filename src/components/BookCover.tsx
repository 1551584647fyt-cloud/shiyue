import { Check } from 'lucide-react';
import type { CSSProperties } from 'react';

type Props = {
  title: string;
  author: string;
  hue: number;
  width: number;
  className?: string;
  style?: CSSProperties;
  /** 云端已经同步过这本书：封面右下角显示一个圈里的勾 */
  synced?: boolean;
};

/** 莫兰迪色系：低饱和、灰调，每本书按 hue 固定落在其中一组 */
const MORANDI: { top: string; bottom: string }[] = [
  { top: '#9aa9b0', bottom: '#76898f' }, // 雾蓝
  { top: '#b3a48f', bottom: '#8f806b' }, // 燕麦
  { top: '#a3ae97', bottom: '#7f8c74' }, // 豆绿
  { top: '#b79ba3', bottom: '#937982' }, // 灰粉
  { top: '#a29bb3', bottom: '#7e7790' }, // 灰紫
  { top: '#b5a28f', bottom: '#917c68' }, // 奶咖
  { top: '#97a8a4', bottom: '#748984' }, // 青灰
  { top: '#b28f80', bottom: '#8f6d5f' }, // 陶土
];

/** 给书封和详情页头图共用的一组莫兰迪渐变 */
export function morandiPair(hue: number): { top: string; bottom: string } {
  const n = Number.isFinite(hue) ? hue : 210;
  const idx = Math.floor((((n % 360) + 360) % 360) / 45) % MORANDI.length;
  return MORANDI[idx];
}

/** 没有封面图，就按书生成一张莫兰迪字封面：同一本书每次颜色都一样 */
export default function BookCover({ title, author, hue, width, className = '', style, synced }: Props) {
  const pair = morandiPair(hue);
  /* 字号随封面宽度等比缩放：小图标/缩略封面上，书名、Read 和作者都跟着缩小，不溢出不裁切 */
  const titleSize = Math.max(4.2, Math.min(24, width * 0.145));
  const badge = Math.max(10, Math.round(width * 0.2));
  return (
    <div
      className={`cover shrink-0 ${className}`}
      style={{
        width,
        height: Math.round((width * 4) / 3),
        background: `linear-gradient(158deg, ${pair.top} 0%, ${pair.bottom} 100%)`,
        ...style,
      }}
    >
      {/* 右上角一团柔光，别让整块颜色太平 */}
      <div
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background: 'radial-gradient(115% 78% at 86% 2%, rgba(255,255,255,0.26), transparent 62%)',
        }}
      />
      <div
        className="pointer-events-none absolute z-[1] rounded-full"
        style={{
          width: width * 0.62,
          height: width * 0.62,
          right: -width * 0.2,
          bottom: width * 0.06,
          background: 'rgba(255,255,255,0.09)',
        }}
      />
      <div
        className="relative z-[3] flex h-full flex-col justify-between"
        style={{
          paddingLeft: Math.round(width * 0.15),
          paddingRight: Math.round(width * (synced && width < 64 ? 0.34 : 0.09)),
          paddingTop: Math.round(width * 0.12),
          paddingBottom: Math.round(width * 0.11),
        }}
      >
        <div
          style={{
            color: 'rgba(252,249,243,0.72)',
            fontSize: Math.min(6, Math.max(3, width * 0.062)),
            lineHeight: 1.1,
            letterSpacing: width < 60 ? '0.16em' : '0.28em',
          }}
        >
          Read
        </div>
        <div
          className="font-serif"
          style={{
            color: '#fbf8f2',
            fontSize: titleSize,
            lineHeight: 1.35,
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            textShadow: '0 1px 2px rgba(48,42,34,0.22)',
          }}
        >
          {title}
        </div>
        <div
          className="truncate"
          style={{ color: 'rgba(252,249,243,0.72)', fontSize: Math.min(6.5, Math.max(3, width * 0.07)) }}
        >
          {author}
        </div>
      </div>
      {synced ? (
        <span
          className="absolute z-[5] flex items-center justify-center rounded-full bg-[#fbfaf7]/95 text-[#486b59] shadow-[0_1px_3px_rgba(30,30,30,0.24)] ring-1 ring-black/5"
          style={{
            width: badge,
            height: badge,
            right: Math.max(4, Math.round(width * 0.055)),
            bottom: Math.max(4, Math.round(width * 0.055)),
          }}
          aria-label="已同步到云端"
        >
          <Check size={Math.max(6, Math.round(badge * 0.62))} strokeWidth={3} />
        </span>
      ) : null}
    </div>
  );
}