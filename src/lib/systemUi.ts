import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export type VolumeKeyDirection = 'up' | 'down';

interface ReaderUiPlugin {
  setStatusBar(options: { color: string; darkIcons?: boolean }): Promise<void>;
  setVolumePaging(options: { enabled: boolean }): Promise<void>;
  addListener(
    eventName: 'volumeKey',
    listenerFunc: (event: { direction: VolumeKeyDirection }) => void,
  ): Promise<PluginListenerHandle>;
}

const ReaderUi = registerPlugin<ReaderUiPlugin>('ReaderUi');

function available() {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('ReaderUi');
}

/** 把安卓状态栏背景染成当前页面底色（在线版/旧安装包自动跳过） */
export async function applyStatusBar(color: string, darkIcons = true) {
  if (!available()) return;
  try {
    await ReaderUi.setStatusBar({ color, darkIcons });
  } catch {
    /* 原生不支持就算了 */
  }
}

/** 只有全屏阅读（工具栏隐藏且没开弹层）时开启音量键翻页 */
export async function setVolumePaging(enabled: boolean) {
  if (!available()) return;
  try {
    await ReaderUi.setVolumePaging({ enabled });
  } catch {
    /* 旧安装包没有这个原生插件 */
  }
}

export async function onVolumeKey(
  listener: (event: { direction: VolumeKeyDirection }) => void,
): Promise<PluginListenerHandle | null> {
  if (!available()) return null;
  try {
    return await ReaderUi.addListener('volumeKey', listener);
  } catch {
    return null;
  }
}