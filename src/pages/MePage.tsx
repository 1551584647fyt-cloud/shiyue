import { ChevronRight, Clock3, Info, RefreshCw, Trash2, User } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import TabBar from '@/components/TabBar';
import { bookDb } from '@/lib/db';
import { formatDuration, todayKey, useLibrary } from '@/lib/store';
import { applyUpdate, checkForUpdate, currentVersion } from '@/lib/updater';

export default function MePage() {
  const { books, progress, daily, settings, showToast } = useLibrary();
  const [version, setVersion] = useState('1.0.0');
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    void currentVersion().then(setVersion);
  }, []);

  const checkUpdate = async () => {
    if (checking) return;
    setChecking(true);
    showToast('正在检查更新…');
    const { current, latest } = await checkForUpdate();
    setVersion(current);
    setChecking(false);
    if (!latest) {
      showToast(`已是最新版本 ${current}`);
      return;
    }
    const ok = window.confirm(
      `发现新版本 ${latest.version}${latest.notes ? `\n\n${latest.notes}` : ''}\n\n现在更新？界面会重启一下，书和阅读进度都不受影响。`,
    );
    if (!ok) return;
    showToast('正在下载更新…');
    const r = await applyUpdate(latest, false);
    if (r.kind === 'failed') showToast(`更新失败：${r.reason}`);
  };

  const stats = useMemo(() => {
    const today = daily[todayKey()] ?? 0;
    let week = 0;
    const now = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      week += daily[todayKey(d)] ?? 0;
    }
    const total = Object.values(daily).reduce((a, b) => a + b, 0);
    const reading = books.filter((b) => (progress[b.id]?.percent ?? 0) > 0.001).length;
    const done = books.filter((b) => (progress[b.id]?.percent ?? 0) >= 0.999).length;
    return { today, week, total, reading, done };
  }, [daily, books, progress]);

  const clearAll = async () => {
    if (!window.confirm('清空书架和全部阅读进度？这个操作没法撤销。')) return;
    await bookDb.clear();
    ['shiyue:library', 'shiyue:progress', 'shiyue:daily', 'shiyue:seeded'].forEach((k) =>
      localStorage.removeItem(k),
    );
    location.reload();
  };

  return (
    <div className="safe-top min-h-full pb-[86px]">
      <header className="px-5 pt-1 pb-4">
        <h1 className="font-serif text-[26px] leading-none font-semibold tracking-[0.02em]">我的</h1>
      </header>

      <div className="mx-5 flex items-center gap-3.5 rounded-2xl bg-white p-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#41639e] to-[#22314d] text-white">
          <User size={22} strokeWidth={1.8} />
        </div>
        <div className="min-w-0">
          <div className="text-[15px] font-medium">本地读者</div>
          <div className="mt-0.5 text-[11px] text-muted">书和进度都只存在这台设备上</div>
        </div>
      </div>

      <div className="mx-5 mt-4 rounded-2xl bg-white p-4">
        <div className="flex items-center gap-1.5 text-[11px] text-muted">
          <Clock3 size={13} strokeWidth={1.9} /> 阅读时长
        </div>
        <div className="mt-3 grid grid-cols-3 divide-x divide-line">
          <Stat label="今天" value={formatDuration(stats.today)} />
          <Stat label="最近七天" value={formatDuration(stats.week)} />
          <Stat label="累计" value={formatDuration(stats.total)} />
        </div>
        <div className="mt-3.5 flex gap-4 border-t border-line pt-3 text-[11.5px] text-ink-2">
          <span>
            在读 <b className="font-semibold">{stats.reading}</b> 本
          </span>
          <span>
            读完 <b className="font-semibold">{stats.done}</b> 本
          </span>
          <span>
            书架 <b className="font-semibold">{books.length}</b> 本
          </span>
        </div>
      </div>

      <div className="mx-5 mt-4 overflow-hidden rounded-2xl bg-white">
        <Row
          icon={<Info size={16} strokeWidth={1.9} />}
          label="阅读偏好"
          value={`${settings.fontSize}px · ${
            { paper: '米黄', white: '白纸', green: '护眼', night: '夜间' }[settings.theme]
          }`}
          onClick={() =>
            window.alert('字号、行距、背景和字体都在阅读器里：点页面中间唤出工具栏，点「Aa」。')
          }
        />
        <Row
          icon={<RefreshCw size={16} strokeWidth={1.9} />}
          label="检查更新"
          value={`v${version}`}
          onClick={() => void checkUpdate()}
        />
        <Row
          icon={<Trash2 size={16} strokeWidth={1.9} />}
          label="清空书架与进度"
          danger
          onClick={() => void clearAll()}
        />
      </div>

      <p className="px-8 py-8 text-center text-[10.5px] leading-relaxed text-muted">
        拾页 v{version}
        <br />
        支持 txt / epub 导入 · 分页阅读 · 字号字体背景可调
      </p>

      <TabBar />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-3 first:pl-0 last:pr-0">
      <div className="font-serif text-[15px] leading-tight font-semibold">{value}</div>
      <div className="mt-1 text-[10.5px] text-muted">{label}</div>
    </div>
  );
}

function Row({
  icon,
  label,
  value,
  danger,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left last:border-b-0 active:bg-paper"
    >
      <span className={danger ? 'text-[#c0392b]' : 'text-ink-2'}>{icon}</span>
      <span className={`flex-1 text-[13.5px] ${danger ? 'text-[#c0392b]' : ''}`}>{label}</span>
      {value ? <span className="text-[11.5px] text-muted">{value}</span> : null}
      <ChevronRight size={15} className="text-muted/70" />
    </button>
  );
}
