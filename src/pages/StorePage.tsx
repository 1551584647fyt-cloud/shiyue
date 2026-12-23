import { Check, FileUp, Loader2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BookCover from '@/components/BookCover';
import TabBar from '@/components/TabBar';
import { SAMPLE_BOOKS } from '@/data/samples';
import { useBookImport } from '@/lib/import';
import { formatWords, useLibrary } from '@/lib/store';

const TAGS = ['全部', '悬疑', '古典'];

export default function StorePage() {
  const { books, addBooks, showToast } = useLibrary();
  const { busy, importFiles } = useBookImport();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [tag, setTag] = useState('全部');
  const [adding, setAdding] = useState<string | null>(null);

  const inShelf = useMemo(() => new Set(books.map((b) => b.id)), [books]);
  const list = SAMPLE_BOOKS.filter((b) => tag === '全部' || b.tag === tag);

  const add = async (id: string) => {
    const sample = SAMPLE_BOOKS.find((s) => s.id === id);
    if (!sample || adding) return;
    setAdding(id);
    await addBooks([
      {
        id: sample.id,
        title: sample.title,
        author: sample.author,
        intro: sample.intro,
        hue: sample.hue,
        chapters: sample.chapters,
        source: 'builtin',
      },
    ]);
    setAdding(null);
    showToast('已加入书架');
    navigate(`/book/${sample.id}`);
  };

  return (
    <div className="safe-top min-h-full pb-[86px]">
      <header className="px-5 pt-1 pb-4">
        <h1 className="font-serif text-[26px] leading-none font-semibold tracking-[0.02em]">书城</h1>
        <p className="mt-2 text-[11px] text-muted">公版经典与原创样章，都能离线读</p>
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

      <button
        onClick={() => fileRef.current?.click()}
        disabled={busy}
        className="tap-scale mx-5 mb-6 flex w-[calc(100%-40px)] items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#eef2ff] to-[#f7f8fb] p-4 text-left ring-1 ring-[#e2e8ff]"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-accent shadow-sm">
          {busy ? <Loader2 size={19} className="animate-spin" /> : <FileUp size={19} strokeWidth={1.9} />}
        </div>
        <div className="min-w-0">
          <div className="text-[13.5px] font-medium">从手机导入小说</div>
          <div className="mt-0.5 text-[11px] text-muted">支持 txt / epub，GBK 编码也能认</div>
        </div>
      </button>

      <div className="mb-4 flex gap-2 px-5">
        {TAGS.map((t) => (
          <button
            key={t}
            onClick={() => setTag(t)}
            className={`rounded-full px-3.5 py-1.5 text-[12px] transition-colors ${
              tag === t ? 'bg-ink text-white' : 'bg-white text-ink-2 ring-1 ring-line'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="space-y-4 px-5">
        {list.map((book) => {
          const added = inShelf.has(book.id);
          return (
            <div key={book.id} className="flex gap-3.5 rounded-2xl bg-white p-3.5">
              <button
                className="tap-scale"
                onClick={() => (added ? navigate(`/book/${book.id}`) : void add(book.id))}
              >
                <BookCover title={book.title} author={book.author} hue={book.hue} width={62} />
              </button>
              <div className="flex min-w-0 flex-1 flex-col">
                <button
                  className="text-left"
                  onClick={() => (added ? navigate(`/book/${book.id}`) : void add(book.id))}
                >
                  <div className="truncate font-serif text-[15px] font-medium">{book.title}</div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    {book.author} ·{' '}
                    {formatWords(book.chapters.reduce((n, c) => n + c.text.length, 0))}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-ink-2/80">
                    {book.intro}
                  </p>
                </button>
                <div className="mt-auto flex items-center justify-between pt-2">
                  <span className="rounded bg-paper px-1.5 py-0.5 text-[10px] text-muted">
                    {book.tag}
                  </span>
                  <button
                    onClick={() => (added ? navigate(`/book/${book.id}`) : void add(book.id))}
                    className={`flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] ${
                      added ? 'bg-paper text-muted' : 'bg-accent text-white'
                    }`}
                  >
                    {added ? (
                      <>
                        <Check size={12} /> 已在书架
                      </>
                    ) : adding === book.id ? (
                      '加入中…'
                    ) : (
                      '加入书架'
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="px-8 py-10 text-center text-[10.5px] leading-relaxed text-muted">
        书城里的作品为公版古籍与拾页原创样章。
        <br />
        自己的书请从「导入」放进来，只存在这台设备上。
      </p>

      <TabBar />
    </div>
  );
}
