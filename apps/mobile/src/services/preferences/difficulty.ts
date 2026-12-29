import type { BotDifficulty } from '../../store/soloBattle';
import type { KeyValueStore } from '../storage/keyValueStore';

export const DIFFICULTY_KEY = 'battle.difficulty';
export const DEFAULT_DIFFICULTY: BotDifficulty = 'NORMAL';
export const DIFFICULTIES: readonly BotDifficulty[] = ['VERY_EASY', 'EASY', 'NORMAL', 'HARD', 'VERY_HARD'];

export function isBotDifficulty(v: unknown): v is BotDifficulty {
  return v === 'VERY_EASY' || v === 'EASY' || v === 'NORMAL' || v === 'HARD' || v === 'VERY_HARD';
}

/**
 * ระดับความยากที่ผู้เล่นเลือกไว้ — ค่าเก่าใน MMKV (EASY/NORMAL/HARD) ยังใช้ได้ต่อ
 * ค่าไม่มี/ไม่รู้จัก → NORMAL
 */
export function loadDifficulty(store: KeyValueStore): BotDifficulty {
  const raw = store.getString(DIFFICULTY_KEY);
  return isBotDifficulty(raw) ? raw : DEFAULT_DIFFICULTY;
}

/** บันทึกเฉพาะระดับที่ถูกต้อง — คืน false ถ้าไม่ถูกต้อง */
export function saveDifficulty(store: KeyValueStore, value: string): boolean {
  if (!isBotDifficulty(value)) return false;
  store.set(DIFFICULTY_KEY, value);
  return true;
}
