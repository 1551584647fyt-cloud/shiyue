import { Check, Cloud, Copy, Loader2, RefreshCw, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import Sheet from '@/components/Sheet';
import {
  CLOUD_SETUP_SQL,
  DEFAULT_CLOUD_CONFIG,
  clearSyncedIds,
  formatSyncTime,
  loadCloudConfig,
  normalizeCloudUrl,
  saveCloudConfig,
} from '@/lib/cloud';
import { useLibrary } from '@/lib/store';

type Props = {
  open: boolean;
  onClose: () => void;
};

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
};

export default function CloudSyncSheet({ open, onClose }: Props) {
  const { syncCloud, cloudSyncing, showToast } = useLibrary();
  const [config, setConfig] = useState(() => loadCloudConfig());
  const [editing, setEditing] = useState(false);
  const [draftUrl, setDraftUrl] = useState('');
  const [draftKey, setDraftKey] = useState('');
  const [draftCode, setDraftCode] = useState('');
  const [status, setStatus] = useState('');
  const [showSql, setShowSql] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const refresh = () => setConfig(loadCloudConfig());
    window.addEventListener('read:cloud', refresh);
    return () => window.removeEventListener('read:cloud', refresh);
  }, []);

  useEffect(() => {
    if (!open) return;
    const current = loadCloudConfig();
    setConfig(current);
    setEditing(!current);
    setDraftUrl(current?.url ?? DEFAULT_CLOUD_CONFIG.url);
    setDraftKey(current?.key ?? DEFAULT_CLOUD_CONFIG.key);
    setDraftCode(current?.code ?? DEFAULT_CLOUD_CONFIG.code);
    setStatus('');
    setShowSql(false);
  }, [open]);

  const copySql = async () => {
    const ok = await copyText(CLOUD_SETUP_SQL);
    setStatus(
      ok
        ? '建表语句复制好了：去 Supabase → SQL Editor 新建查询，贴进去跑一次就行'
        : '复制没成功，点开下面这段 SQL 手动全选复制',
    );
    setShowSql(true);
  };

  const saveAndSync = async () => {
    const url = normalizeCloudUrl(draftUrl);
    const key = draftKey.trim();
    const code = draftCode.trim().toLowerCase();
    if (!url || !key) {
      setStatus('项目地址和 anon key 都要填');
      return;
    }
    if (code.length < 4) {
      setStatus('同步码至少 4 位，两台设备填一样的');
      return;
    }
    const prev = loadCloudConfig();
    const sameTarget = prev && prev.url === url && prev.code === code;
    saveCloudConfig({
      url,
      key,
      code,
      lastSyncAt: sameTarget ? prev.lastSyncAt : 0,
    });
    if (!sameTarget) clearSyncedIds();
    setEditing(false);
    setStatus('正在连云端…');
    setBusy(true);
    try {
      const result = await syncCloud({ silent: true });
      const latest = loadCloudConfig();
      setConfig(latest);
      if (latest?.lastError) {
        setStatus(latest.lastError);
      } else if (result) {
        setStatus('连上了，书和阅读进度已经同步');
        showToast('云端同步已开启');
      }
    } finally {
      setBusy(false);
    }
  };

  const syncNow = async () => {
    setStatus('正在同步…');
    setBusy(true);
    try {
      const result = await syncCloud({ silent: true });
      const latest = loadCloudConfig();
      setConfig(latest);
      if (latest?.lastError) {
        setStatus(latest.lastError);
      } else if (result) {
        const parts: string[] = [];
        if (result.uploadedBooks) parts.push(`上传 ${result.uploadedBooks} 本`);
        if (result.downloadedBooks) parts.push(`下载 ${result.downloadedBooks} 本`);
        if (result.pushedProgress || result.pulledProgress) parts.push('进度已同步');
        if (result.deletedBooks) parts.push(`删除 ${result.deletedBooks} 本`);
        setStatus(parts.length ? `同步完成：${parts.join('、')}` : '同步完成，已经是最新的');
      } else {
        setStatus(latest?.lastError || '同步失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const disconnect = () => {
    saveCloudConfig(null);
    clearSyncedIds();
    setConfig(null);
    setEditing(true);
    setDraftUrl(DEFAULT_CLOUD_CONFIG.url);
    setDraftKey(DEFAULT_CLOUD_CONFIG.key);
    setDraftCode(DEFAULT_CLOUD_CONFIG.code);
    setStatus('已经断开云端，本机的书和进度都还在');
  };

  const working = busy || cloudSyncing;

  return (
    <Sheet open={open} onClose={onClose} title="云端同步" maxHeight="88vh">
      <div className="px-5 pb-7">
        {!config || editing ? (
          <>
            <p className="text-[12px] leading-[1.9] text-muted">
              填一个 Supabase 项目的地址和 anon public key，导入的书和阅读进度会自动同步到云端；
              换设备时填同一个同步码，就能把书和进度拉回来。
            </p>

            <div className="mt-4 space-y-3">
              <label className="block text-[11.5px] text-ink-2">
                项目地址
                <input
                  value={draftUrl}
                  onChange={(e) => setDraftUrl(e.target.value)}
                  placeholder="https://xxxx.supabase.co"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="mt-1.5 w-full rounded-xl bg-paper px-3.5 py-2.5 text-[12.5px] outline-none ring-1 ring-line focus:ring-accent/40"
                />
              </label>
              <label className="block text-[11.5px] text-ink-2">
                anon public key
                <textarea
                  value={draftKey}
                  onChange={(e) => setDraftKey(e.target.value)}
                  placeholder="eyJhbGciOi…"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  rows={3}
                  className="mt-1.5 w-full resize-none rounded-xl bg-paper px-3.5 py-2.5 text-[11.5px] leading-relaxed break-all outline-none ring-1 ring-line focus:ring-accent/40"
                />
              </label>
              <label className="block text-[11.5px] text-ink-2">
                同步码
                <input
                  value={draftCode}
                  onChange={(e) => setDraftCode(e.target.value)}
                  placeholder="至少 4 位，比如 yuting-read"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="mt-1.5 w-full rounded-xl bg-paper px-3.5 py-2.5 text-[12.5px] outline-none ring-1 ring-line focus:ring-accent/40"
                />
              </label>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                onClick={() => void copySql()}
                className="flex items-center gap-1.5 rounded-xl bg-paper px-3.5 py-2.5 text-[12px] text-ink-2 ring-1 ring-line active:bg-line/50"
              >
                <Copy size={14} />
                复制建表语句
              </button>
              <button
                disabled={working}
                onClick={() => void saveAndSync()}
                className="ml-auto flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-[12.5px] font-medium text-white disabled:opacity-60"
              >
                {working ? <Loader2 size={14} className="animate-spin" /> : <Cloud size={14} />}
                {working ? '正在同步…' : '保存并同步'}
              </button>
            </div>

            <button
              onClick={() => setShowSql((v) => !v)}
              className="mt-3 text-[11.5px] text-muted underline decoration-dotted"
            >
              {showSql ? '收起建表 SQL' : '查看建表 SQL（第一次用要跑一次）'}
            </button>
            {showSql ? (
              <pre className="thin-scroll mt-2 max-h-52 overflow-auto rounded-xl border border-line bg-paper p-3 font-mono text-[10px] leading-4 text-ink-2">
                {CLOUD_SETUP_SQL}
              </pre>
            ) : null}
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
              第一次用：把上面的 SQL 在 Supabase 后台的 SQL Editor 里跑一遍，再点「保存并同步」。
            </p>
            {config && editing ? (
              <button
                onClick={() => setEditing(false)}
                className="mt-3 text-[11.5px] text-muted underline decoration-dotted"
              >
                先不改了
              </button>
            ) : null}
          </>
        ) : (
          <>
            <div className="rounded-2xl bg-paper p-4">
              <div className="flex items-center gap-2">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    config.lastError
                      ? 'bg-[#f7e6e3] text-[#b3493f]'
                      : 'bg-[#e7f0ea] text-[#486b59]'
                  }`}
                >
                  {config.lastError ? (
                    <Cloud size={16} />
                  ) : (
                    <Check size={16} strokeWidth={2.6} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium">
                    {config.lastError ? '云端同步出错' : config.lastSyncAt ? '已连接云端' : '等待首次同步'}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-muted">
                    同步码 {config.code} · 上次同步 {formatSyncTime(config.lastSyncAt)}
                  </div>
                </div>
              </div>
              {config.lastError ? (
                <p className="mt-2.5 rounded-lg bg-[#fbf1ef] px-3 py-2 text-[11px] leading-relaxed text-[#a6463c]">
                  {config.lastError}
                </p>
              ) : (
                <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
                  导入的书和阅读进度会自动同步到云端；书架封面上带小勾的书就是已经同步好的。
                </p>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                disabled={working}
                onClick={() => void syncNow()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent py-3 text-[12.5px] font-medium text-white disabled:opacity-60"
              >
                {working ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <RefreshCw size={15} />
                )}
                {working ? '同步中…' : '立即同步'}
              </button>
              <button
                disabled={working}
                onClick={() => {
                  setDraftUrl(config.url);
                  setDraftKey(config.key);
                  setDraftCode(config.code);
                  setStatus('');
                  setEditing(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-paper px-4 py-3 text-[12.5px] font-medium text-ink-2 ring-1 ring-line disabled:opacity-60"
              >
                <Settings2 size={15} />
                设置
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px]">
              <button
                onClick={() => void copySql()}
                className="flex items-center gap-1 text-muted underline decoration-dotted"
              >
                <Copy size={12} />
                复制建表语句
              </button>
              <button
                onClick={disconnect}
                className="text-[#b3493f] underline decoration-dotted"
              >
                断开云端
              </button>
            </div>
            {showSql ? (
              <pre className="thin-scroll mt-2 max-h-52 overflow-auto rounded-xl border border-line bg-paper p-3 font-mono text-[10px] leading-4 text-ink-2">
                {CLOUD_SETUP_SQL}
              </pre>
            ) : null}
          </>
        )}

        {status ? (
          <p className="mt-3 rounded-xl bg-paper px-3.5 py-2.5 text-[11px] leading-relaxed text-ink-2">
            {status}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}