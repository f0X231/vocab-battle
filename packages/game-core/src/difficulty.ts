import { DIFFICULTY_STEP_CORRECT, MAX_DIFFICULTY, MIN_DIFFICULTY } from './constants';
import type { DifficultyLevel } from './types';

/** บังคับค่าให้อยู่ในช่วง MIN_DIFFICULTY..MAX_DIFFICULTY */
export function clampDifficulty(level: number): DifficultyLevel {
  return Math.min(MAX_DIFFICULTY, Math.max(MIN_DIFFICULTY, Math.round(level)));
}

/**
 * ระดับถัดไปหลังตอบถูก (unblocked) — GAME_DESIGN.md §3.2
 * @param comboCountAfter comboCount หลังบวก +1 แล้ว
 */
export function levelAfterCorrect(currentLevel: DifficultyLevel, comboCountAfter: number): DifficultyLevel {
  return comboCountAfter > 0 && comboCountAfter % DIFFICULTY_STEP_CORRECT === 0
    ? clampDifficulty(currentLevel + 1)
    : clampDifficulty(currentLevel);
}

/** ระดับถัดไปหลังตอบผิด — ลด 1 ระดับ */
export function levelAfterWrong(currentLevel: DifficultyLevel): DifficultyLevel {
  return clampDifficulty(currentLevel - 1);
}
