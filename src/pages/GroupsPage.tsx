import { ChevronLeft, Folder, FolderPlus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BookCover from '@/components/BookCover';
import BookTile from '@/components/BookTile';
import GroupActionMenu, { type GroupMenuAnchor } from '@/components/GroupActionMenu';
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

/** 和书架封面保持同一尺寸与 3:4 比例，切 tab 时视觉高度一致 */
const COVER_W = 106;
const FLUID_COVER = { width: '100%', height: 'auto', aspectRatio: '3 / 4' } as const;

/** 微信读书式叠页封面：最多三本错落叠放，没有书时显示一个浅色分类占位图标 */
function CoverStack({
  books,
  tint,
}: {
  books: BookMeta[];
  tint?: { bg: string; fg: string };
}) {
  const covers = books.slice(0, 3);
  if (!covers.length) {
    return (
      <div className="relative aspect-[3/4] w-full">
        <div
          className="absolute inset-0 flex items-center justify-center rounded-[8px] border border-dashed border-black/10"
          style={{ background: tint?.bg ?? '#f1f2f4', color: tint?.fg ?? '#7c8492' }}
        >
          <Folder size={30} strokeWidth={1.5} />
        </div>
      </div>
    );
  }

  const layout =
    covers.length === 1
      ? [{ transform: 'none', z: 3, dim: false }]
      : covers.length === 2
        ? [
            { transform: 'translate3d(4px, -3px, 0) rotate(2deg)', z: 1, dim: true },
            { transform: 'translate3d(0, 0, 0)', z: 3, dim: false },
          ]
        : [
            { transform: 'translate3d(-4px, 3px, 0) rotate(-2.4deg)', z: 1, dim: true },
            { transform: 'translate3d(0, 0, 0)', z: 3, dim: false },
            { transform: 'translate3d(5px, 3px, 0) rotate(2.4deg)', z: 2, dim: true },
          ];

  return (
    <div className="relative aspect-[3/4] w-full">
      {covers.map((b, i) => (
        <div
          key={b.id}
          className="absolute inset-0"
          style={{
            zIndex: layout[i].z,
            transform: layout[i].transform,
            filter: layout[i].dim ? 'brightness(0.965)' : undefined,
          }}
        >
          <BookCover
            title={b.title}
            author={b.author}
            hue={b.hue}
            width={COVER_W}
            className="w-full"
            style={FLUID_COVER}
          />
        </div>
      ))}
    </div>
  );
}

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
  const [groupMenu, setGroupMenu] = useState<GroupMenuAnchor | null>(null);
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<BookGroup | null>(null);

  const groupPressRef = useRef({ timer: 0, longFired: false, x: 0, y: 0 });

  useEffect(() => {
    if (selectedId && selectedId !== 'none' && !groups.some((g) => g.id === selectedId)) {
      setSelectedId(null);
    }
  }, [groups, selectedId]);

  useEffect(
    () => () => {
      if (groupPressRef.current.timer) window.clearTimeout(groupPressRef.current.timer);
    },
    [],
  );

  const clearGroupPress = () => {
    if (groupPressRef.current.timer) {
      window.clearTimeout(groupPressRef.current.timer);
      groupPressRef.current.timer = 0;
    }
  };

  const startGroupPress = (e: React.PointerEvent, group: BookGroup | null) => {
    if (!group) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearGroupPress();
    groupPressRef.current.longFired = false;
    groupPressRef.current.x = e.clientX;
    groupPressRef.current.y = e.clientY;
    groupPressRef.current.timer = window.setTimeout(() => {
      groupPressRef.current.timer = 0;
      groupPressRef.current.longFired = true;
      try {
        navigator.vibrate?.(8);
      } catch {
        /* 不支持震动就算了 */
      }
      setGroupMenu({ group, x: groupPressRef.current.x, y: groupPressRef.current.y });
    }, 480);
  };

  const moveGroupPress = (e: React.PointerEvent) => {
    if (!groupPressRef.current.timer) return;
    if (
      Math.abs(e.clientX - groupPressRef.current.x) > 10 ||
      Math.abs(e.clientY - groupPressRef.current.y) > 10
    ) {
      clearGroupPress();
    }
  };

  const endGroupPress = () => clearGroupPress();

  const openGroup = (id: string | 'none') => {
    if (groupPressRef.current.longFired) {
      groupPressRef.current.longFired = false;
      return;
    }
    setSelectedId(id);
  };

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
    /* 参考微信读书「书架 → 分类」：三列、无白卡、叠页封面 + 大号分类名 + 灰色本数；长按分类修改 */
    return (
      <div key={group.id} className="relative">
        <button
          type="button"
          className="tap-scale block w-full touch-manipulation text-left select-none"
          onClick={() => openGroup(group.id)}
          onPointerDown={(e) => startGroupPress(e, group)}
          onPointerMove={moveGroupPress}
          onPointerUp={endGroupPress}
          onPointerCancel={endGroupPress}
          onPointerLeave={endGroupPress}
          onContextMenu={(e) => e.preventDefault()}
        >
          <CoverStack books={list} tint={tint} />
          <div className="mt-2 truncate text-[14px] leading-tight font-semibold text-ink">
            {group.name}
          </div>
          <div className="mt-0.5 text-[11px] leading-tight text-muted">{list.length} 本书</div>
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
                再在书架长按一本书 → 添加类别
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-3 gap-x-4 gap-y-6 px-5">
            {groups.map((g, i) => renderCard(g, i))}
            {books.length > 0 ? (
              <div className="relative">
                <button
                  type="button"
                  className="tap-scale block w-full touch-manipulation text-left select-none"
                  onClick={() => openGroup('none')}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <CoverStack books={uncategorized} />
                  <div className="mt-2 truncate text-[14px] leading-tight font-semibold text-ink">
                    未分类
                  </div>
                  <div className="mt-0.5 text-[11px] leading-tight text-muted">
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
            <div
              className="min-w-0 flex-1 touch-manipulation select-none"
              onPointerDown={(e) => startGroupPress(e, selectedGroup ?? null)}
              onPointerMove={moveGroupPress}
              onPointerUp={endGroupPress}
              onPointerCancel={endGroupPress}
              onPointerLeave={endGroupPress}
              onContextMenu={(e) => e.preventDefault()}
            >
              <h1 className="truncate font-serif text-[21px] leading-tight font-semibold">
                {selectedNone ? '未分类' : (selectedGroup?.name ?? '分类')}
              </h1>
              <p className="mt-1 text-[10.5px] text-muted">{detailBooks.length} 本书</p>
            </div>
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
                去书架长按一本书 → 添加类别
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

      <GroupActionMenu
        anchor={groupMenu}
        onClose={() => setGroupMenu(null)}
        onRename={(g) => {
          setGroupMenu(null);
          setPrompt({ mode: 'rename', group: g });
        }}
        onDelete={(g) => {
          setGroupMenu(null);
          setDeleteGroupTarget(g);
        }}
      />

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