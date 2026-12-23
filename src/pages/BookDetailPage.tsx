import { ChevronLeft, ChevronRight, List, Play, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import BookCover, { morandiPair } from '@/components/BookCover';
import { formatWords, useLibrary } from '@/lib/store';
import type { Book } from '@/lib/types';

export default function BookDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { getBook, books, progress, removeBook, syncedIds } = useLibrary();
  const [book, setBook] = useState<Book | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [showAllChapters, setShowAllChapters] = useState(false);

  const meta = books.find((b) => b.id === id);
  const prog = progress[id];

  useEffect(() => {
    let alive = true;
    void getBook(id).then((b) => alive && setBook(b ?? null));
    return () => {
      alive = false;
    };
  }, [getBook, id]);

  const chapters = book?.chapterList ?? [];
  const shownChapters = useMemo(
    () => (showAllChapters ? chapters : chapters.slice(0, 12)),
    [chapters, showAllChapters],
  );

  const start = (chapter?: number) => {
    const target = chapter ?? prog?.chapter ?? 0;
    navigate(`/read/${id}${chapter !== undefined ? `?c=${target}` : ''}`);
  };

  if (!book || !meta) {
    return (
      <div className="safe-top flex min-h-full items-center justify-center text-[13px] text-muted">
        这本书不见了
      </div>
    );
  }

  const pct = Math.round((prog?.percent ?? 0) * 100);
  const pair = morandiPair(book.hue);

  return (
    <div className="min-h-full pb-24">
      <div
        className="safe-top px-5 pt-2 pb-14"
        style={{
          background: `linear-gradient(170deg, ${pair.top} 0%, ${pair.bottom} 100%)`,
        }}
      >
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate(-1)}
            className="tap-scale -ml-1 rounded-full p-1.5 text-white/85"
            aria-label="返回"
          >
            <ChevronLeft size={23} />
          </button>
          <button
            onClick={() => {
              if (
                window.confirm(
                  `把《${book.title}》从书架删除？本地和云端的这本书都会删掉，阅读进度也会删；阅读时长统计会保留。`,
                )
              ) {
                void removeBook(book.id).then(() => navigate('/', { replace: true }));
              }
            }}
            className="tap-scale rounded-full p-1.5 text-white/70"
            aria-label="移除"
          >
            <Trash2 size={18} />
          </button>
        </div>

        <div className="mt-4 flex gap-4">
          <BookCover
            title={book.title}
            author={book.author}
            hue={book.hue}
            width={96}
            synced={Boolean(syncedIds[book.id])}
          />
          <div className="min-w-0 flex-1 pt-0.5 text-white">
            <h1 className="font-serif text-[20px] leading-snug font-semibold">{book.title}</h1>
            <p className="mt-1 text-[12px] text-white/70">{book.author}</p>
            <p className="mt-3 text-[11px] text-white/55">
              {formatWords(book.words)} · {book.chapters} 章
            </p>
            <p className="mt-1 text-[11px] text-white/55">
              {pct > 0 ? `已读 ${pct}%` : '还没开始读'}
            </p>
          </div>
        </div>
      </div>

      <div className="relative z-10 -mt-8 px-5">
        <div className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(20,24,33,0.05),0_16px_32px_-24px_rgba(20,24,33,0.5)]">
          <p className={`text-[12.5px] leading-[1.85] text-ink-2 ${expanded ? '' : 'line-clamp-3'}`}>
            {book.intro || '这本书没有简介。'}
          </p>
          {book.intro.length > 60 ? (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="mt-1.5 text-[11.5px] text-accent"
            >
              {expanded ? '收起' : '展开全部'}
            </button>
          ) : null}
        </div>

        <button
          onClick={() => start()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3.5 text-[14px] font-medium text-white active:opacity-90"
        >
          <Play size={16} fill="currentColor" strokeWidth={0} />
          {pct > 0 ? '继续阅读' : '开始阅读'}
        </button>

        <div className="mt-7">
          <div className="flex items-center justify-between px-1 pb-2">
            <div className="flex items-center gap-1.5 text-[13px] font-medium">
              <List size={15} strokeWidth={2} /> 目录
            </div>
            <span className="text-[11px] text-muted">共 {book.chapters} 章</span>
          </div>
          <div className="overflow-hidden rounded-2xl bg-white">
            {shownChapters.map((c, i) => {
              const active = prog?.chapter === i;
              return (
                <button
                  key={i}
                  onClick={() => start(i)}
                  className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 active:bg-paper"
                >
                  <span
                    className={`w-7 shrink-0 text-[11px] tabular-nums ${
                      active ? 'text-accent' : 'text-muted'
                    }`}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate text-[13px] ${active ? 'text-accent' : 'text-ink'}`}
                  >
                    {c.title}
                  </span>
                  <ChevronRight size={14} className="shrink-0 text-muted/60" />
                </button>
              );
            })}
          </div>
          {chapters.length > 12 ? (
            <button
              onClick={() => setShowAllChapters((v) => !v)}
              className="mt-3 w-full rounded-xl bg-white py-2.5 text-[12px] text-ink-2"
            >
              {showAllChapters ? '收起目录' : `展开全部 ${chapters.length} 章`}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}