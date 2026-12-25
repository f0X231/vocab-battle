import { useCallback, useState } from 'react';
import { loadDifficulty, saveDifficulty } from '../services/preferences/difficulty';
import type { KeyValueStore } from '../services/storage/keyValueStore';
import type { BotDifficulty } from '../store/soloBattle';

/** ระดับความยาก Solo Bot — จำใน storage (MMKV) ข้ามการเปิดแอป */
export function useDifficultySelection(store: KeyValueStore) {
  const [difficulty, setDifficulty] = useState<BotDifficulty>(() => loadDifficulty(store));
  const select = useCallback(
    (next: BotDifficulty) => {
      if (saveDifficulty(store, next)) setDifficulty(next);
    },
    [store],
  );
  return { difficulty, select };
}

export type DifficultySelection = ReturnType<typeof useDifficultySelection>;
