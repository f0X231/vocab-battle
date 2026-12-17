import {
  BASE_DAMAGE,
  BLOCK_DAMAGE_MULTIPLIER,
  BLOCK_WINDOW_MS,
  COMBO_DAMAGE_STEP,
  DIFFICULTY_DAMAGE_STEP,
  MAX_COMBO_BONUS_STACK,
  MIN_DIFFICULTY,
} from './constants';
import { clampDifficulty } from './difficulty';

/**
 * ดาเมจของการโจมตีที่ไม่ติด block — GAME_DESIGN.md §3.1
 * @param comboCount comboCount หลังบวก +1 แล้ว (>= 1)
 * @param questionLevel ระดับของคำที่เพิ่งตอบถูก
 */
export function calculateDamage(comboCount: number, questionLevel: number): number {
  if (!Number.isInteger(comboCount) || comboCount < 1) {
    throw new RangeError(`comboCount must be an integer >= 1, got ${comboCount}`);
  }
  const comboBonus = (Math.min(comboCount, MAX_COMBO_BONUS_STACK) - 1) * COMBO_DAMAGE_STEP;
  const levelBonus = (clampDifficulty(questionLevel) - MIN_DIFFICULTY) * DIFFICULTY_DAMAGE_STEP;
  return BASE_DAMAGE + comboBonus + levelBonus;
}

/** ดาเมจเมื่อเกิด BLOCK — GAME_DESIGN.md §3.3 */
export function calculateBlockDamage(rawDamage: number, multiplier: number = BLOCK_DAMAGE_MULTIPLIER): number {
  return Math.round(rawDamage * multiplier);
}

/** แปลง combo เป็นป้ายบน UI เช่น 2 => "2 HIT" */
export function toHitLabel(comboCount: number): `${number} HIT` {
  if (!Number.isInteger(comboCount) || comboCount < 1) {
    throw new RangeError(`comboCount must be an integer >= 1, got ${comboCount}`);
  }
  return `${comboCount} HIT`;
}

/** true เมื่อเวลาตอบถูกของสองฝั่งห่างกันไม่เกิน windowMs (รวมขอบ) */
export function isBlock(tA: number, tB: number, windowMs: number = BLOCK_WINDOW_MS): boolean {
  return Math.abs(tA - tB) <= windowMs;
}
