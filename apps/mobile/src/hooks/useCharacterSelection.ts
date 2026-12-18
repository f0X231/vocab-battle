import { useCallback, useState } from 'react';
import {
  getCharacterById,
  loadSelectedCharacterId,
  saveSelectedCharacterId,
  type CharacterId,
} from '../services/characters';
import type { KeyValueStore } from '../services/storage/keyValueStore';

/** ตัวละครฝั่งผู้เล่น (P1) — จำใน storage (MMKV) ข้ามการเปิดแอป */
export function useCharacterSelection(store: KeyValueStore) {
  const [characterId, setCharacterId] = useState<CharacterId>(() => loadSelectedCharacterId(store));
  const select = useCallback(
    (id: CharacterId) => {
      if (saveSelectedCharacterId(store, id)) setCharacterId(id);
    },
    [store],
  );
  return { characterId, character: getCharacterById(characterId), select };
}

export type CharacterSelection = ReturnType<typeof useCharacterSelection>;
