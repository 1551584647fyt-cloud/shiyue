import { FileUp, Loader2, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BookActionMenu, { type BookMenuAnchor } from '@/components/BookActionMenu';
import BookTile from '@/components/BookTile';
import CategoryPickerSheet from '@/components/CategoryPickerSheet';
import PromptSheet from '@/components/PromptSheet';
import Sheet from '@/components/Sheet';
import TabBar from '@/components/TabBar';
import { useBookImport } from '@/lib/import';
import { useLibrary } from '@/lib/store';
import type { BookMeta } from '@/lib/types';

export default function ShelfPage() {
  const {
    books,
    groups,
    progress,
    syncedIds,
    removeBook,
    updateBookMeta,
    addGroup,
    showToast,
  } = useLibrary();
  const { busy, importFiles } = useBookImport();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [searching, setSearching] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [menu, setMenu] = useState<BookMenuAnchor | null>(null);
  const [categoryBook, setCategoryBook] = useState<BookMeta | null>(null);
  const [newGroupBook, setNewGroupBook] = useState<BookMeta | null>(null);
  const [renameBook, setRenameBook] = useState<BookMeta | null>(null);
  const [authorBook, setAuthorBook] = useState<BookMeta | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BookMeta | null>(null);

  const pressRef = useRef({ timer: 0, longFired: false, x: 0, y: 0 });

  /* 等搜索框展开动画结束再聚焦，键盘不跟动画抢位置 */
  useEffect(() => {
    if (!searching) return;
    const timer = window.setTimeout(() => searchRef.current?.focus(), 300);
    return () => window.clearTimeout(timer);
  }, [searching]);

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
      setMenu({ book, x: pressRef.current.x, y: pressRef.current.y });
    }, 480);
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
    navigate(`/read/${id}`);
  };

  const toggleSearch = () => {
    if (searching) {
      setKeyword('');
      setSearching(false);
    } else {
      setSearching(true);
    }
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    /* 本地立即移除，云端在后台删；顶部只留一个小悬浮提示，不挡着继续看书/点别的 */
    void removeBook(id);
  };

  const saveRename = (value: string) => {
    const target = renameBook;
    setRenameBook(null);
    if (!target) return;
    if (value.trim() && value.trim() !== target.title) {
      updateBookMeta(target.id, { title: value.trim() });
      showToast('书名已更新');
    }
  };

  const saveAuthor = (value: string) => {
    const target = authorBook;
    setAuthorBook(null);
    if (!target) return;
    const author = value.trim() || '佚名';
    if (author !== target.author) {
      updateBookMeta(target.id, { author });
      showToast('作者信息已更新');
    }
  };

  const chooseGroup = (groupId: string | null) => {
    const target = categoryBook;
    setCategoryBook(null);
    if (!target) return;
    if ((target.groupId ?? null) === groupId) return;
    updateBookMeta(target.id, { groupId });
    showToast(groupId ? '已加入分类' : '已设为未分类');
  };

  const createGroupForBook = (name: string) => {
    const target = newGroupBook;
    setNewGroupBook(null);
    if (!target) return;
    const id = addGroup(name);
    if (!id) return;
    updateBookMeta(target.id, { groupId: id });
    showToast('已加入新分类');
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

  const groupNames = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);

  return (
    <div className="safe-top min-h-full pb-[86px]">
      <header className="flex items-end justify-between px-5 pt-1 pb-3">
        <div>
          <h1 className="font-serif text-[26px] leading-none font-semibold tracking-[0.02em]">书架</h1>
          <p className="mt-2 text-[11px] text-muted">
            {books.length ? `共 ${books.length} 本` : '一本书都还没有'}
          </p>
        </div>
        <div className="flex items-center gap-1 pb-0.5">
          <button
            className={`tap-scale rounded-full p-2 ${searching ? 'text-accent' : 'text-ink-2'}`}
            aria-label="搜索"
            onClick={toggleSearch}
          >
            <Search size={20} strokeWidth={1.9} />
          </button>
        </div>
      </header>

      <input
        ref={fileRef}
        type="file"
        accept=".txt,.epub,.md,.markdown,.html,.htm,.fb2,.docx,text/plain,text/markdown,text/html,application/epub+zip,application/x-fictionbook+xml,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void importFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* 本地导入卡片：上下收窄一点，别占太多地方；搜索时平滑收起 */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          searching ? 'pointer-events-none grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
        }`}
      >
        <div className="overflow-hidden">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="tap-scale mx-5 mb-3.5 flex w-[calc(100%-40px)] items-center gap-3 rounded-xl bg-gradient-to-br from-[#eef2ff] to-[#f7f8fb] px-3.5 py-2.5 text-left ring-1 ring-[#e2e8ff]"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white text-accent shadow-sm">
              {busy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <FileUp size={16} strokeWidth={1.9} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] leading-tight font-medium">从本地导入</div>
              <div className="mt-0.5 truncate text-[10.5px] leading-tight text-muted">
                支持 txt / epub / md / html / fb2 / docx
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* 搜索框：展开/收起用网格行高做过渡，书是跟着滑上去的，不会突然一跳 */}
      <div
        aria-hidden={!searching}
        style={{ pointerEvents: searching ? 'auto' : 'none' }}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          searching ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-5 pt-1 pb-4">
            <div className="relative">
              <Search
                size={15}
                strokeWidth={1.9}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
              />
              <input
                ref={searchRef}
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                tabIndex={searching ? 0 : -1}
                placeholder="搜书名、作者"
                className="search-input w-full rounded-xl border border-line bg-white py-2.5 pr-8 pl-8 text-[13px] outline-none placeholder:text-muted/60"
              />
              {keyword ? (
                <button
                  type="button"
                  aria-label="清空搜索"
                  onClick={() => setKeyword('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-muted"
                >
                  <X size={13} strokeWidth={2} />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {shown.length ? (
        <div className="grid grid-cols-3 gap-x-4 gap-y-6 px-5">
          {shown.map((book) => {
            const pct = Math.round((progress[book.id]?.percent ?? 0) * 100);
            return (
              <BookTile
                key={book.id}
                book={book}
                synced={Boolean(syncedIds[book.id])}
                badge={book.groupId ? groupNames.get(book.groupId) : undefined}
                subtitle={book.source === 'builtin' ? '样书' : pct > 0 ? `读至 ${pct}%` : '未读'}
                onClick={() => openBook(book.id)}
                onPointerDown={(e) => onPressStart(e, book)}
                onPointerMove={onPressMove}
                onPointerUp={onPressEnd}
                onPointerCancel={onPressEnd}
                onPointerLeave={onPressEnd}
              />
            );
          })}
        </div>
      ) : books.length === 0 ? (
        <div className="px-5">
          <div className="rounded-2xl border border-dashed border-line bg-white/60 px-6 py-12 text-center">
            <div className="font-serif text-[17px]">书架还空着</div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              点上面的「从本地导入」，
              <br />
              把手机里的小说文件放进来。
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

      {/* 长按菜单：分类 / 改名 / 作者 / 删除 */}
      <BookActionMenu
        anchor={menu}
        onClose={() => setMenu(null)}
        onCategory={(book) => setCategoryBook(book)}
        onRename={(book) => setRenameBook(book)}
        onAuthor={(book) => setAuthorBook(book)}
        onDelete={(book) => setDeleteTarget(book)}
      />

      <CategoryPickerSheet
        open={categoryBook !== null}
        book={categoryBook}
        groups={groups}
        onClose={() => setCategoryBook(null)}
        onSelect={chooseGroup}
        onNew={() => {
          const target = categoryBook;
          setCategoryBook(null);
          if (target) setNewGroupBook(target);
        }}
      />

      <PromptSheet
        open={newGroupBook !== null}
        title="新建分类"
        hint="创建后会直接把这本书放进去"
        placeholder="输入分类名称，如：言情 / 悬疑"
        initialValue=""
        maxLength={24}
        confirmText="创建"
        onClose={() => setNewGroupBook(null)}
        onConfirm={createGroupForBook}
      />

      <PromptSheet
        open={renameBook !== null}
        title="修改书名"
        placeholder="输入书名"
        initialValue={renameBook?.title ?? ''}
        maxLength={40}
        confirmText="保存"
        onClose={() => setRenameBook(null)}
        onConfirm={saveRename}
      />

      <PromptSheet
        open={authorBook !== null}
        title="作者信息"
        hint="添加或修改这本书的作者，留空会显示为佚名"
        placeholder="输入作者名字"
        initialValue={authorBook && authorBook.author !== '佚名' ? authorBook.author : ''}
        maxLength={24}
        required={false}
        confirmText="保存"
        onClose={() => setAuthorBook(null)}
        onConfirm={saveAuthor}
      />

      <Sheet
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="删除这本书？"
        maxHeight="56vh"
      >
        <div className="px-5 pb-7">
          <p className="text-[12.5px] leading-relaxed text-ink-2">
            将《{deleteTarget?.title}》从书架、本地和云端一起删除，阅读进度也会删掉；阅读时长统计会保留。
          </p>
          <div className="mt-5 flex gap-2.5">
            <button
              onClick={() => setDeleteTarget(null)}
              className="flex-1 rounded-xl bg-paper py-3 text-[13px] font-medium text-ink-2"
            >
              取消
            </button>
            <button
              onClick={confirmDelete}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#e0483e] py-3 text-[13px] font-medium text-white"
            >
              <Trash2 size={15} />
              删除
            </button>
          </div>
        </div>
      </Sheet>

      <TabBar />
    </div>
  );
}