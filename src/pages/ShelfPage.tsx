import { ChevronRight, FileUp, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BookCover from '@/components/BookCover';
import Sheet from '@/components/Sheet';
import TabBar from '@/components/TabBar';
import { useBookImport } from '@/lib/import';
import { useLibrary } from '@/lib/store';
import type { BookMeta } from '@/lib/types';

export default function ShelfPage() {
  const { books, progress, syncedIds, removeBook } = useLibrary();
  const { busy, importFiles } = useBookImport();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [searching, setSearching] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<BookMeta | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pressRef = useRef({ timer: 0, longFired: false, x: 0, y: 0 });

  const clearPressTimer = () => {
    if (pressRef.current.timer) {
      window.clearTimeout(pressRef.current.timer);
      pressRef.current.timer = 0;
    }
  };

  const onPressStart = (e: React.PointerEvent, book: BookMeta) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearPressTimer();
    pressRef.current.longFired = false;
    pressRef.current.x = e.clientX;
    pressRef.current.y = e.clientY;
    pressRef.current.timer = window.setTimeout(() => {
      pressRef.current.timer = 0;
      pressRef.current.longFired = true;
      try {
        navigator.vibrate?.(8);
      } catch {
        /* 不支持震动就算了 */
      }
      setDeleteTarget(book);
    }, 520);
  };

  const onPressMove = (e: React.PointerEvent) => {
    if (!pressRef.current.timer) return;
    if (
      Math.abs(e.clientX - pressRef.current.x) > 10 ||
      Math.abs(e.clientY - pressRef.current.y) > 10
    ) {
      clearPressTimer();
    }
  };

  const onPressEnd = () => clearPressTimer();

  const openBook = (id: string) => {
    if (pressRef.current.longFired) {
      pressRef.current.longFired = false;
      return;
    }
    navigate(`/book/${id}`);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await removeBook(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const sorted = useMemo(() => {
    const score = (id: string) => progress[id]?.updatedAt ?? 0;
    return [...books].sort((a, b) => score(b.id) - score(a.id) || b.addedAt - a.addedAt);
  }, [books, progress]);

  const shown = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    if (!k) return sorted;
    return sorted.filter(
      (b) => b.title.toLowerCase().includes(k) || b.author.toLowerCase().includes(k),
    );
  }, [sorted, keyword]);

  /* 最近在读的一本，给首页一张“继续阅读” */
  const current = useMemo(() => {
    const reading = sorted.filter((b) => (progress[b.id]?.percent ?? 0) > 0.001);
    return reading[0] ?? sorted[0];
  }, [sorted, progress]);

  const currentProgress = current ? progress[current.id] : undefined;

  return (
    <div className="safe-top min-h-full pb-[86px]">
      <header className="flex items-end justify-between px-5 pt-1 pb-3">
        <div>
          <h1 className="font-serif text-[26px] leading-none font-semibold tracking-[0.02em]">书架</h1>
          <p className="mt-2 text-[11px] text-muted">
            {books.length ? `共 ${books.length} 本 · 长按可删除` : '一本书都还没有'}
          </p>
        </div>
        <div className="flex items-center gap-1 pb-0.5">
          <button
            className="tap-scale rounded-full p-2 text-ink-2"
            aria-label="搜索"
            onClick={() => {
              setSearching((v) => !v);
              setKeyword('');
            }}
          >
            <Search size={20} strokeWidth={1.9} />
          </button>
          <button
            className="tap-scale rounded-full p-2 text-ink-2"
            aria-label="导入"
            onClick={() => fileRef.current?.click()}
          >
            <Plus size={22} strokeWidth={1.9} />
          </button>
        </div>
      </header>

      <input
        ref={fileRef}
        type="file"
        accept=".txt,.epub,text/plain,application/epub+zip"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void importFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {!searching ? (
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="tap-scale mx-5 mb-5 flex w-[calc(100%-40px)] items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#eef2ff] to-[#f7f8fb] p-4 text-left ring-1 ring-[#e2e8ff]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-accent shadow-sm">
            {busy ? <Loader2 size={19} className="animate-spin" /> : <FileUp size={19} strokeWidth={1.9} />}
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-medium">从手机导入小说</div>
            <div className="mt-0.5 text-[11px] text-muted">支持 txt / epub，GBK 编码也能认</div>
          </div>
        </button>
      ) : null}

      {searching ? (
        <div className="px-5 pb-4">
          <input
            autoFocus
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜书名、作者"
            className="w-full rounded-xl bg-white px-3.5 py-2.5 text-[13px] outline-none ring-1 ring-line focus:ring-accent/40"
          />
        </div>
      ) : null}

      {current && !searching ? (
        <button
          onClick={() => navigate(`/book/${current.id}`)}
          className="tap-scale mx-5 mb-6 flex w-[calc(100%-40px)] items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left shadow-[0_1px_2px_rgba(20,24,33,0.04),0_10px_26px_-16px_rgba(20,24,33,0.35)]"
        >
          <BookCover title={current.title} author={current.author} hue={current.hue} width={48} />
          <div className="min-w-0 flex-1">
            <div className="text-[10px] tracking-[0.16em] text-accent">继续阅读</div>
            <div className="mt-1 truncate font-serif text-[15px] font-medium">{current.title}</div>
            <div className="mt-0.5 truncate text-[11px] text-muted">
              {currentProgress
                ? `已读 ${Math.max(1, Math.round(currentProgress.percent * 100))}% · ${current.chapters} 章`
                : `还没开始 · 共 ${current.chapters} 章`}
            </div>
          </div>
          <ChevronRight size={17} className="shrink-0 text-muted" />
        </button>
      ) : null}

      {shown.length ? (
        <div className="grid grid-cols-3 gap-x-4 gap-y-6 px-5">
          {shown.map((book) => {
            const pct = Math.round((progress[book.id]?.percent ?? 0) * 100);
            return (
              <button
                key={book.id}
                className="tap-scale flex touch-manipulation flex-col items-start select-none"
                onClick={() => openBook(book.id)}
                onPointerDown={(e) => onPressStart(e, book)}
                onPointerMove={onPressMove}
                onPointerUp={onPressEnd}
                onPointerCancel={onPressEnd}
                onPointerLeave={onPressEnd}
                onContextMenu={(e) => e.preventDefault()}
              >
                <BookCover
                  title={book.title}
                  author={book.author}
                  hue={book.hue}
                  width={90}
                  synced={Boolean(syncedIds[book.id])}
                  className="w-full"
                  style={{ width: '100%', height: 'auto', aspectRatio: '3 / 4' }}
                />
                <div className="mt-2 line-clamp-1 w-full text-left text-[12.5px] leading-tight font-medium">
                  {book.title}
                </div>
                <div className="mt-0.5 text-[10.5px] text-muted">
                  {book.source === 'builtin' ? '样书' : pct > 0 ? `读至 ${pct}%` : '未读'}
                </div>
              </button>
            );
          })}
        </div>
      ) : books.length === 0 ? (
        <div className="px-5">
          <div className="rounded-2xl border border-dashed border-line bg-white/60 px-6 py-12 text-center">
            <div className="font-serif text-[17px]">书架还空着</div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              点上面的「从手机导入小说」，
              <br />
              把手机里的 txt 或 epub 放进来。
            </p>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="mt-5 rounded-full bg-accent px-5 py-2.5 text-[13px] font-medium text-white disabled:opacity-60"
            >
              {busy ? '正在导入…' : '选择文件'}
            </button>
          </div>
        </div>
      ) : (
        <div className="px-5 py-16 text-center text-[12.5px] text-muted">没有匹配的书</div>
      )}

      <Sheet
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="删除这本书？"
        maxHeight="56vh"
      >
        <div className="px-5 pb-7">
          <p className="text-[12.5px] leading-relaxed text-ink-2">
            将《{deleteTarget?.title}》从书架、本地和云端一起删除，阅读进度也会删掉；阅读时长统计会保留。
          </p>
          <div className="mt-5 flex gap-2.5">
            <button
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="flex-1 rounded-xl bg-paper py-3 text-[13px] font-medium text-ink-2 disabled:opacity-50"
            >
              取消
            </button>
            <button
              disabled={deleting}
              onClick={() => void confirmDelete()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#c4534a] py-3 text-[13px] font-medium text-white disabled:opacity-50"
            >
              {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
              {deleting ? '删除中…' : '删除'}
            </button>
          </div>
        </div>
      </Sheet>

      <TabBar />
    </div>
  );
}