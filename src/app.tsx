import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import UpdateBanner from '@/components/UpdateBanner';
import BookDetailPage from '@/pages/BookDetailPage';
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

function Toast() {
  const { toast } = useLibrary();
  if (!toast) return null;
  return (
    <div className="toast fixed bottom-28 left-1/2 z-[70] -translate-x-1/2 rounded-full bg-black/78 px-4 py-2 text-[12px] whitespace-nowrap text-white">
      {toast}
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
        <Route path="/book/:id" element={<BookDetailPage />} />
        <Route path="/read/:id" element={<ReaderPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <UpdateBanner />
      <Toast />
    </>
  );
}