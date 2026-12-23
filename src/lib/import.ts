import { useCallback, useState } from 'react';
import { parseBookFile } from './parse';
import { useLibrary } from './store';

const HUES = [214, 336, 158, 20, 246, 186, 280, 44];

/** 选文件 → 解析 → 进书架，书架页和书城页共用 */
export function useBookImport() {
  const { addBooks, showToast } = useLibrary();
  const [busy, setBusy] = useState(false);

  const importFiles = useCallback(
    async (files: FileList | File[]): Promise<string[]> => {
      const list = Array.from(files);
      if (!list.length) return [];
      setBusy(true);
      let ok = 0;
      const ids: string[] = [];
      const failed: string[] = [];
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        try {
          const parsed = await parseBookFile(file);
          const added = await addBooks([
            {
              title: parsed.title,
              author: parsed.author,
              chapters: parsed.chapters,
              hue: HUES[(i + Math.floor(Math.random() * HUES.length)) % HUES.length],
            },
          ]);
          if (added.length) {
            ok += 1;
            ids.push(...added);
          } else {
            failed.push(`${file.name}（没读到正文）`);
          }
        } catch (err) {
          failed.push(`${file.name}（${err instanceof Error ? err.message : '读不出来'}）`);
        }
      }
      setBusy(false);
      if (ok) showToast(`已导入 ${ok} 本`);
      if (failed.length) showToast(`没读成功：${failed.join('、')}`);
      return ids;
    },
    [addBooks, showToast],
  );

  return { busy, importFiles };
}