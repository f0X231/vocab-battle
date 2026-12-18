import type { KeyValueStore } from '../storage/keyValueStore';
import { DEFAULT_CHARACTER_ID, isCharacterId, type CharacterId } from './catalog';

export const SELECTED_CHARACTER_KEY = 'character.selectedId';

/** ตัวละครที่ผู้เล่นเลือกไว้ — ค่าไม่มี/ไม่รู้จัก (เช่นตัวที่ถูกถอดออก) → char-01 */
export function loadSelectedCharacterId(store: KeyValueStore): CharacterId {
  const raw = store.getString(SELECTED_CHARACTER_KEY);
  return isCharacterId(raw) ? raw : DEFAULT_CHARACTER_ID;
}

/** บันทึกเฉพาะ id ที่มีอยู่จริง — คืน false ถ้าไม่ถูกต้อง (ไม่เขียน) */
export function saveSelectedCharacterId(store: KeyValueStore, id: string): boolean {
  if (!isCharacterId(id)) return false;
  store.set(SELECTED_CHARACTER_KEY, id);
  return true;
}
