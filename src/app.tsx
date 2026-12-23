import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { Check, Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import UpdateBanner from '@/components/UpdateBanner';
import MePage from '@/pages/MePage';
import ReaderPage from '@/pages/ReaderPage';
import ShelfPage from '@/pages/ShelfPage';
import { useLibrary } from '@/lib/store';

/** 安卓物理返回键：先回上一页，已经在首页才退出 */
function BackHandler() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let dispose: (() => void) | undefined;
    void NativeApp.addListener('backButton', () => {
      if (pathname === '/') void NativeApp.exitApp();
      else navigate(-1);
    }).then((handle) => {
      dispose = () => void handle.remove();
    });
    return () => dispose?.();
  }, [navigate, pathname]);

  return null;
}

/** 旧的详情页地址直接进阅读器 */
function BookRedirect() {
  const { id = '' } = useParams();
  return <Navigate to={`/read/${id}`} replace />;
}

function Toast() {
  const { toast } = useLibrary();
  if (!toast) return null;
  const positive = /^(已删除|已导入|同步完成|云端同步已开启)/.test(toast.text);
  return (
    <div
      key={toast.id}
      className="toast pointer-events-none fixed bottom-28 left-1/2 z-[70] flex max-w-[84vw] -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-4 py-2.5 text-[12.5px] font-medium text-ink shadow-[0_12px_30px_-8px_rgba(20,24,33,0.32),0_2px_6px_rgba(20,24,33,0.08)] ring-1 ring-black/5 backdrop-blur-md"
    >
      {positive ? (
        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#486b59] text-white">
          <Check size={10} strokeWidth={3} />
        </span>
      ) : null}
      <span className="leading-snug">{toast.text}</span>
    </div>
  );
}

/** 删书时顶部的小悬浮窗：不拦截点击，用户可以继续干别的 */
function DeleteFloating() {
  const { deleteJobs } = useLibrary();
  if (!deleteJobs.length) return null;
  const single = deleteJobs.length === 1 ? deleteJobs[0] : null;
  return (
    <div className="pointer-events-none fixed top-[calc(env(safe-area-inset-top)+12px)] left-1/2 z-[80] flex max-w-[78vw] -translate-x-1/2 items-center gap-2.5 rounded-2xl bg-[#20242b]/90 px-3.5 py-2.5 text-white shadow-[0_14px_34px_-12px_rgba(0,0,0,0.5)] backdrop-blur-md">
      <Loader2 size={15} className="shrink-0 animate-spin text-white/85" />
      <div className="min-w-0">
        <div className="truncate text-[12px] leading-tight font-medium">
          {single ? `正在删除《${single.title}》` : `正在删除 ${deleteJobs.length} 本书…`}
        </div>
        <div className="mt-0.5 text-[10px] leading-tight text-white/55">
          本地已移除 · 云端后台删除中
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <>
      <BackHandler />
      <Routes>
        <Route path="/" element={<ShelfPage />} />
        <Route path="/me" element={<MePage />} />
        <Route path="/book/:id" element={<BookRedirect />} />
        <Route path="/read/:id" element={<ReaderPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <UpdateBanner />
      <DeleteFloating />
      <Toast />
    </>
  );
}