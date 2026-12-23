import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

type IncomingPayload = {
  name?: string;
  mime?: string;
  data?: string;
  error?: string;
};

interface IncomingFilePlugin {
  consume(): Promise<IncomingPayload>;
  addListener(
    eventName: 'fileOpened',
    listenerFunc: () => void,
  ): Promise<PluginListenerHandle>;
}

const IncomingFile = registerPlugin<IncomingFilePlugin>('IncomingFile');

function base64ToBuffer(base64: string): ArrayBuffer {
  const bin = atob(base64);
  const buffer = new ArrayBuffer(bin.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return buffer;
}

/** 从原生取一次外部打开的文件；没有就返回 null */
export async function consumeIncomingFile(): Promise<File | null> {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('IncomingFile')) return null;
  const payload = await IncomingFile.consume();
  if (payload?.error) throw new Error(payload.error);
  if (!payload?.data) return null;
  const buffer = base64ToBuffer(payload.data);
  return new File([buffer], payload.name || '导入的书.txt', {
    type: payload.mime || '',
  });
}

export function onIncomingFile(listener: () => void): Promise<PluginListenerHandle> {
  return IncomingFile.addListener('fileOpened', listener);
}