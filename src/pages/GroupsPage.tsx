import {
  ChevronLeft,
  Folder,
  FolderPlus,
  MoreHorizontal,
  PencilLine,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BookCover from '@/components/BookCover';
import BookTile from '@/components/BookTile';
import PromptSheet from '@/components/PromptSheet';
import Sheet from '@/components/Sheet';
import TabBar from '@/components/TabBar';
import { useLibrary } from '@/lib/store';
import type { BookGroup, BookMeta } from '@/lib/types';

const TINTS = [
  { bg: '#eef1fb', fg: '#4a63b8' },
  { bg: '#edf4ef', fg: '#52725f' },
  { bg: '#f7efe8', fg: '#9b7454' },
  { bg: '#f3eef7', fg: '#7d6b93' },
  { bg: '#f8eeee', fg: '#a35b55' },
  { bg: '#edf4f6', fg: '#557b88' },
];

const tintOf = (idx: number) => TINTS[((idx % TINTS.length) + TINTS.length) % TINTS.length];

type PromptState = { mode: 'new' } | { mode: 'rename'; group: BookGroup };

export default function GroupsPage() {
  const {
    books,
    groups,
    progress,
    syncedIds,
    addGroup,
    renameGroup,
    deleteGroup,
    showToast,
  } = useLibrary();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | 'none' | null>(null);
  const [prompt, setPrompt] = useState<PromptState | null>(null);
  const [actionGroup, setActionGroup] = useState<BookGroup | null>(null);
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<BookGroup | null>(null);

  useEffect(() => {
    if (selectedId && selectedId !== 'none' && !groups.some((g) => g.id === selectedId)) {
      setSelectedId(null);
    }
  }, [groups, selectedId]);

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  const sorted = useMemo(() => {
    const score = (id: string) => progress[id]?.updatedAt ?? 0;
    return [...books].sort((a, b) => score(b.id) - score(a.id) || b.addedAt - a.addedAt);
  }, [books, progress]);

  const booksOf = (groupId: string | 'none'): BookMeta[] =>
    sorted.filter((b) =>
      groupId === 'none'
        ? !b.groupId || !groupMap.has(b.groupId)
        : b.groupId === groupId,
    );

  const uncategorized = booksOf('none');

  const submitPrompt = (value: string) => {
    if (!prompt) return;
    const name = value.trim().replace(/\s+/g, ' ');
    if (!name) return;
    const duplicate = groups.find(
      (g) => g.name === name && (prompt.mode === 'new' || g.id !== prompt.group.id),
    );
    if (duplicate) {
      setPrompt(null);
      showToast('已经有同名分类了');
      return;
    }
    if (prompt.mode === 'new') {
      addGroup(name);
      showToast('分类已创建');
    } else {
      renameGroup(prompt.group.id, name);
      showToast('分类已重命名');
    }
    setPrompt(null);
  };

  const confirmDeleteGroup = () => {
    const target = deleteGroupTarget;
    setDeleteGroupTarget(null);
    if (!target) return;
    deleteGroup(target.id);
    if (selectedId === target.id) setSelectedId(null);
    showToast(`已删除分类「${target.name}」，书已回到未分类`);
  };

  const renderCard = (group: BookGroup, idx: number) => {
    const list = booksOf(group.id);
    const tint = tintOf(idx);
    return (
      <div
        key={group.id}
        className="relative overflow-hidden rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(20,24,33,0.04),0_10px_26px_-20px_rgba(20,24,33,0.35)]"
      >
        <button
          type="button"
          className="block w-full text-left"
          onClick={() => setSelectedId(group.id)}
        >
          <div className="flex h-[52px] items-end">
            {list.length ? (
              <div className="flex items-end">
                {list.slice(0, 3).map((b, i) => (
                  <div
                    key={b.id}
                    className="relative"
                    style={{ marginLeft: i ? -12 : 0, zIndex: 3 - i }}
                  >
                    <BookCover title={b.title} author={b.author} hue={b.hue} width={34} />
                  </div>
                ))}
              </div>
            ) : (
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ background: tint.bg, color: tint.fg }}
              >
                <Folder size={20} strokeWidth={1.8} />
              </div>
            )}
          </div>
          <div className="mt-3 truncate pr-4 text-[13.5px] leading-tight font-medium">
            {group.name}
          </div>
          <div className="mt-1 text-[10.5px] text-muted">{list.length} 本书</div>
        </button>
        <button
          type="button"
          aria-label={`管理分类${group.name}`}
          onClick={() => setActionGroup(group)}
          className="absolute top-1.5 right-1.5 rounded-full p-2 text-muted active:bg-paper"
        >
          <MoreHorizontal size={17} strokeWidth={2} />
        </button>
      </div>
    );
  };

  const selectedGroup =
    selectedId && selectedId !== 'none' ? groups.find((g) => g.id === selectedId) : null;
  const selectedNone = selectedId === 'none';
  const detailBooks = selectedId
    ? booksOf(selectedNone ? 'none' : selectedId)
    : [];
  const detailIdx = selectedGroup ? groups.findIndex((g) => g.id === selectedGroup.id) : 0;
  const detailTint = tintOf(detailIdx);

  return (
    <div className="safe-top min-h-full pb-[86px]">
      {selectedId === null ? (
        <>
          <header className="flex items-end justify-between px-5 pt-1 pb-4">
            <div>
              <h1 className="font-serif text-[26px] leading-none font-semibold tracking-[0.02em]">
                分类
              </h1>
              <p className="mt-2 text-[11px] text-muted">
                共 {groups.length} 个分类 · {books.length} 本书
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPrompt({ mode: 'new' })}
              className="tap-scale mb-0.5 flex items-center gap-1 rounded-full bg-white px-3 py-2 text-[12px] font-medium text-accent shadow-[0_1px_2px_rgba(20,24,33,0.05)] ring-1 ring-line"
            >
              <Plus size={14} strokeWidth={2.2} />
              新建分类
            </button>
          </header>

          {groups.length === 0 ? (
            <div className="mx-5 mb-4 rounded-2xl border border-dashed border-line bg-white/60 px-6 py-7 text-center">
              <FolderPlus size={24} strokeWidth={1.6} className="mx-auto text-muted" />
              <div className="mt-2 font-serif text-[15px]">还没有分类</div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                点右上角「新建分类」，
                <br />
                再在书架长按一本书 → 给书籍分类
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 px-5">
            {groups.map((g, i) => renderCard(g, i))}
            {books.length > 0 ? (
              <div
                className={`relative overflow-hidden rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(20,24,33,0.04),0_10px_26px_-20px_rgba(20,24,33,0.35)] ${
                  groups.length === 0 ? 'col-span-2' : ''
                }`}
              >
                <button
                  type="button"
                  className="block w-full text-left"
                  onClick={() => setSelectedId('none')}
                >
                  <div className="flex h-[52px] items-end">
                    {uncategorized.length ? (
                      <div className="flex items-end">
                        {uncategorized.slice(0, 3).map((b, i) => (
                          <div
                            key={b.id}
                            className="relative"
                            style={{ marginLeft: i ? -12 : 0, zIndex: 3 - i }}
                          >
                            <BookCover title={b.title} author={b.author} hue={b.hue} width={34} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f1f2f4] text-muted">
                        <Folder size={20} strokeWidth={1.8} />
                      </div>
                    )}
                  </div>
                  <div className="mt-3 truncate pr-4 text-[13.5px] leading-tight font-medium">
                    未分类
                  </div>
                  <div className="mt-1 text-[10.5px] text-muted">
                    {uncategorized.length} 本书
                  </div>
                </button>
              </div>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <header className="flex items-center gap-2 px-4 pt-1 pb-4">
            <button
              type="button"
              aria-label="返回全部分类"
              onClick={() => setSelectedId(null)}
              className="tap-scale -ml-1 shrink-0 rounded-full p-2 text-ink-2"
            >
              <ChevronLeft size={22} strokeWidth={1.9} />
            </button>
            {selectedGroup ? (
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
                style={{ background: detailTint.bg, color: detailTint.fg }}
              >
                <Folder size={17} strokeWidth={1.8} />
              </span>
            ) : (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#f1f2f4] text-muted">
                <Folder size={17} strokeWidth={1.8} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-serif text-[21px] leading-tight font-semibold">
                {selectedNone ? '未分类' : (selectedGroup?.name ?? '分类')}
              </h1>
              <p className="mt-1 text-[10.5px] text-muted">{detailBooks.length} 本书</p>
            </div>
            {selectedGroup ? (
              <button
                type="button"
                aria-label="管理分类"
                onClick={() => setActionGroup(selectedGroup)}
                className="tap-scale shrink-0 rounded-full p-2 text-muted"
              >
                <MoreHorizontal size={19} strokeWidth={2} />
              </button>
            ) : null}
          </header>

          {detailBooks.length ? (
            <div className="grid grid-cols-3 gap-x-4 gap-y-6 px-5">
              {detailBooks.map((book) => {
                const pct = Math.round((progress[book.id]?.percent ?? 0) * 100);
                return (
                  <BookTile
                    key={book.id}
                    book={book}
                    synced={Boolean(syncedIds[book.id])}
                    subtitle={pct > 0 ? `读至 ${pct}%` : '未读'}
                    onClick={() => navigate(`/read/${book.id}`)}
                  />
                );
              })}
            </div>
          ) : (
            <div className="mx-5 rounded-2xl border border-dashed border-line bg-white/60 px-6 py-11 text-center">
              <div className="font-serif text-[15px]">这个分类里还没有书</div>
              <p className="mt-2 text-[12px] leading-relaxed text-muted">
                去书架长按一本书 → 给书籍分类
              </p>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="mt-4 rounded-full bg-accent px-5 py-2.5 text-[12.5px] font-medium text-white"
              >
                回书架挑书
              </button>
            </div>
          )}
        </>
      )}

      {/* 分类操作：重命名 / 删除 */}
      <Sheet
        open={actionGroup !== null}
        onClose={() => setActionGroup(null)}
        title={actionGroup?.name ?? '分类管理'}
        maxHeight="42vh"
      >
        <div className="px-5 pb-6">
          <div className="mb-3 text-[11.5px] text-muted">共 {actionGroup ? booksOf(actionGroup.id).length : 0} 本书</div>
          <div className="overflow-hidden rounded-2xl bg-paper/80">
            <button
              type="button"
              onClick={() => {
                const g = actionGroup;
                setActionGroup(null);
                if (g) setPrompt({ mode: 'rename', group: g });
              }}
              className="flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left text-[13.5px] active:bg-white/60"
            >
              <PencilLine size={17} strokeWidth={1.8} className="text-ink-2" />
              重命名分类
            </button>
            <button
              type="button"
              onClick={() => {
                const g = actionGroup;
                setActionGroup(null);
                if (g) setDeleteGroupTarget(g);
              }}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[13.5px] text-[#e0483e] active:bg-white/60"
            >
              <Trash2 size={17} strokeWidth={1.8} />
              删除分类
            </button>
          </div>
        </div>
      </Sheet>

      <Sheet
        open={deleteGroupTarget !== null}
        onClose={() => setDeleteGroupTarget(null)}
        title="删除这个分类？"
        maxHeight="46vh"
      >
        <div className="px-5 pb-7">
          <p className="text-[12.5px] leading-relaxed text-ink-2">
            删除分类「{deleteGroupTarget?.name}」后，里面的书会回到「未分类」，书和阅读进度都会保留。
          </p>
          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={() => setDeleteGroupTarget(null)}
              className="flex-1 rounded-xl bg-paper py-3 text-[13px] font-medium text-ink-2"
            >
              取消
            </button>
            <button
              type="button"
              onClick={confirmDeleteGroup}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#e0483e] py-3 text-[13px] font-medium text-white"
            >
              <Trash2 size={15} />
              删除分类
            </button>
          </div>
        </div>
      </Sheet>

      <PromptSheet
        open={prompt !== null}
        title={prompt?.mode === 'rename' ? '重命名分类' : '新建分类'}
        placeholder="输入分类名称，如：言情 / 悬疑"
        initialValue={prompt?.mode === 'rename' ? prompt.group.name : ''}
        maxLength={24}
        confirmText={prompt?.mode === 'rename' ? '保存' : '创建'}
        onClose={() => setPrompt(null)}
        onConfirm={submitPrompt}
      />

      <TabBar />
    </div>
  );
}