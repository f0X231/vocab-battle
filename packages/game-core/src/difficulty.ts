import { MAX_DIFFICULTY, MIN_DIFFICULTY } from './constants';
import type { DifficultyLevel } from './types';

/** บังคับค่าให้อยู่ในช่วง MIN_DIFFICULTY..MAX_DIFFICULTY */
export function clampDifficulty(level: number): DifficultyLevel {
  return Math.min(MAX_DIFFICULTY, Math.max(MIN_DIFFICULTY, Math.round(level)));
}

/**
 * Dynamic difficulty
 * - ตอบถูก => เพิ่มความยาก
 * - ตอบผิด => ผ่อนความยากลง
 */
export function nextDifficulty(current: DifficultyLevel, correct: boolean): DifficultyLevel {
  // TODO(phase-1): ตัดสินใจ step (+1/-1 หรือขึ้นกับ combo) แล้ว clampDifficulty + unit test
  void current;
  void correct;
  throw new Error('TODO: nextDifficulty not implemented');
}
