import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fangyuting.shiyue',
  appName: 'Read',
  webDir: 'dist',
  backgroundColor: '#f7f4ec',
  android: {
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    CapacitorUpdater: {
      // 关掉官方自动更新，只走 self-host 的 GitHub 清单（见 src/lib/updater.ts）
      autoUpdate: false,
      // 不往 capgo 服务器上报任何数据
      statsUrl: '',
      channelUrl: '',
      updateUrl: '',
      // JS 起来后 10 秒内没 notifyAppReady 就回滚到内置包
      appReadyTimeout: 10000,
      autoDeletePrevious: true,
      // 新包起不来时自动退回上一版，不会变砖
      resetWhenUpdate: true,
      keepUrlPathAfterReload: true,
      // 关掉插件自带的摇一摇调试菜单，免得看书时晃一下就弹窗
      shakeMenu: false,
    },
  },
};

export default config;