import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './app';
import { LibraryProvider } from './lib/store';
import { notifyReady } from './lib/updater';
import './index.css';

// 热更包必须第一时间报到，晚于 10 秒会被原生判定为坏包并回滚
void notifyReady();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LibraryProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </LibraryProvider>
  </StrictMode>,
);
