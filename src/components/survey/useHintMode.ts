import React from 'react';
import { AI_MODE_STORAGE_KEY, getHintMode, type HintMode } from '../../services/hintProvider';

/** AI 模式即時讀取：另一分頁在設定頁切換 AI 開/關時，本分頁抽屜/面板
 * 標籤同步更新，不停在 render 當下的舊值誤導學生（實驗分組尤其重要）。 */
export function useHintMode(): HintMode {
  const [mode, setMode] = React.useState<HintMode>(() => getHintMode());
  React.useEffect(() => {
    const refresh = () => setMode(getHintMode());
    const onStorage = (e: StorageEvent) => {
      if (e.key === AI_MODE_STORAGE_KEY || e.key === null) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return mode;
}
