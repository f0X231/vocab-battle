import type { HitLabel, PlayerAnswer } from './types';

/**
 * คำนวณ combo ถัดไป
 * - ตอบถูก => combo + 1
 * - ตอบผิด => รีเซ็ตเป็น 0
 */
export function nextCombo(currentCombo: number, correct: boolean): number {
  // TODO(phase-1): implement + unit test
  void currentCombo;
  void correct;
  throw new Error('TODO: nextCombo not implemented');
}

/**
 * ดาเมจจาก combo ปัจจุบัน (combo >= 1)
 * ตัวอย่างเป้าหมาย: combo 1 => 160, combo 2 => 220 (ดู BASE_DAMAGE, COMBO_DAMAGE_STEP)
 */
export function calculateDamage(combo: number): number {
  // TODO(phase-1): BASE_DAMAGE + (min(combo, MAX_COMBO_FOR_DAMAGE) - 1) * COMBO_DAMAGE_STEP
  void combo;
  throw new Error('TODO: calculateDamage not implemented');
}

/** แปลง combo เป็นป้ายที่แสดงบน UI เช่น 2 => "2 HIT" */
export function toHitLabel(combo: number): HitLabel {
  // TODO(phase-1): combo <= 0 => 'MISS'
  void combo;
  throw new Error('TODO: toHitLabel not implemented');
}

/**
 * true เมื่อทั้งสองฝั่งตอบถูก และเวลาห่างกันไม่เกิน windowMs (=> BLOCK)
 */
export function isBlock(a: PlayerAnswer, b: PlayerAnswer, windowMs: number): boolean {
  // TODO(phase-1): a.correct && b.correct && |a.answeredAtMs - b.answeredAtMs| <= windowMs
  void a;
  void b;
  void windowMs;
  throw new Error('TODO: isBlock not implemented');
}
