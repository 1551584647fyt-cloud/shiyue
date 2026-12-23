import { ChevronRight, Clock3, Cloud, RefreshCw, Trash2, User } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import CloudSyncSheet from '@/components/CloudSyncSheet';
import TabBar from '@/components/TabBar';
import UpdateSheet from '@/components/UpdateSheet';
import { formatSyncTime, loadCloudConfig, type CloudConfig } from '@/lib/cloud';
import { bookDb } from '@/lib/db';
import { formatDuration, todayKey, useLibrary } from '@/lib/store';
import { useUpdateProgress } from '@/lib/useUpdateProgress';
import { APP_VERSION, BUILD_STAMP, formatBuildStamp } from '@/lib/version';

export default function MePage() {
  const { books, progress, daily, cloudSyncing } = useLibrary();
  const [updateOpen, setUpdateOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [cloud, setCloud] = useState<CloudConfig | null>(() => loadCloudConfig());
  const up = useUpdateProgress();
  const updateLabel =
    up.phase === 'ready'
      ? '待重启安装'
      : up.phase === 'downloading'
        ? `下载中 ${Math.round(up.percent)}%`
        : up.phase === 'checking'
          ? '检查中…'
          : up.phase === 'installing'
            ? '准备安装…'
            : `v${APP_VERSION}`;

  useEffect(() => {
    const refresh = () => setCloud(loadCloudConfig());
    window.addEventListener('read:cloud', refresh);
    return () => window.removeEventListener('read:cloud', refresh);
  }, []);

  const cloudLabel = cloud
    ? cloudSyncing
      ? '同步中…'
      : cloud.lastError
        ? '同步失败'
        : cloud.lastSyncAt
          ? `已同步 ${formatSyncTime(cloud.lastSyncAt)}`
          : '未同步'
    : '未开启';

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
    ['shiyue:library', 'shiyue:progress', 'shiyue:daily', 'shiyue:seeded', 'shiyue:cloud-synced'].forEach(
      (k) => localStorage.removeItem(k),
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
          <div className="mt-0.5 text-[11px] text-muted">
            {cloud ? '书和阅读进度已开启云端同步' : '书和进度都存在这台设备上'}
          </div>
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
          icon={<Cloud size={16} strokeWidth={1.9} />}
          label="云端同步"
          value={cloudLabel}
          onClick={() => setCloudOpen(true)}
        />
        <Row
          icon={<RefreshCw size={16} strokeWidth={1.9} />}
          label="检查更新"
          value={updateLabel}
          onClick={() => setUpdateOpen(true)}
        />
        <Row
          icon={<Trash2 size={16} strokeWidth={1.9} />}
          label="清空书架与进度"
          danger
          onClick={() => void clearAll()}
        />
      </div>

      <p className="px-8 py-8 text-center text-[10.5px] leading-relaxed text-muted">
        Read v{APP_VERSION}
        {BUILD_STAMP ? ` · 更新于 ${formatBuildStamp()}` : ''}
        <br />
        支持 txt / epub 导入 · 分页阅读 · 云端同步
      </p>

      <UpdateSheet open={updateOpen} onClose={() => setUpdateOpen(false)} />
      <CloudSyncSheet open={cloudOpen} onClose={() => setCloudOpen(false)} />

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