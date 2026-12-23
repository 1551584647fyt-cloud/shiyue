import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './app';
import { LibraryProvider } from './lib/store';
import { startHotUpdate } from './lib/updater';
import './index.css';

// 手机端：先向热更新插件报到（不报会回滚），过 3 秒再悄悄看线上有没有新版
startHotUpdate();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LibraryProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </LibraryProvider>
  </StrictMode>,
);