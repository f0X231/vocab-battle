import { BLOCK_DAMAGE_MULTIPLIER, MAX_HP, MIN_DIFFICULTY, WRONG_LOCKOUT_MS } from './constants';
import { calculateBlockDamage, calculateDamage, toHitLabel } from './combo';
import { levelAfterCorrect, levelAfterWrong } from './difficulty';
import type { BlockResult, HitResult, PlayerState } from './types';

/** สถานะเริ่มต้นของผู้เล่น */
export function createPlayerState(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    hp: MAX_HP,
    comboCount: 0,
    currentLevel: MIN_DIFFICULTY,
    maxCombo: 0,
    correctCount: 0,
    lockoutUntil: 0,
    ...overrides,
  };
}

/** ผู้เล่นยังติดล็อกจากการตอบผิดอยู่หรือไม่ */
export function isLockedOut(player: PlayerState, nowMs: number): boolean {
  return nowMs < player.lockoutUntil;
}

/**
 * ผู้โจมตีตอบถูกและไม่ติด block — GAME_DESIGN.md §3.1, §3.2
 * @param questionLevel ระดับของคำที่ผู้โจมตีเพิ่งตอบถูก
 */
export function resolveHit(attacker: PlayerState, defender: PlayerState, questionLevel: number): HitResult {
  const comboCount = attacker.comboCount + 1;
  const damage = calculateDamage(comboCount, questionLevel);
  return {
    attacker: {
      ...attacker,
      comboCount,
      maxCombo: Math.max(attacker.maxCombo, comboCount),
      correctCount: attacker.correctCount + 1,
      currentLevel: levelAfterCorrect(attacker.currentLevel, comboCount),
    },
    defender: applyDamageTaken(defender, damage),
    damage,
    label: toHitLabel(comboCount),
  };
}

/** โดนโจมตีแบบ unblocked: ลด HP, combo แตก, ไม่ลด level */
export function applyDamageTaken(defender: PlayerState, damage: number): PlayerState {
  return { ...defender, hp: Math.max(0, defender.hp - damage), comboCount: 0 };
}

/** ตอบผิด: ไม่เสียเลือด, combo = 0, level - 1, ติด lockout */
export function applyWrongAnswer(
  player: PlayerState,
  nowMs: number,
  lockoutMs: number = WRONG_LOCKOUT_MS,
): PlayerState {
  return {
    ...player,
    comboCount: 0,
    currentLevel: levelAfterWrong(player.currentLevel),
    lockoutUntil: nowMs + lockoutMs,
  };
}

/**
 * ทั้งสองฝั่งตอบถูกภายใน BLOCK_WINDOW_MS — GAME_DESIGN.md §3.3
 * combo และ level คงเดิม; rawDamage ของแต่ละฝั่ง = ดาเมจที่จะทำได้ถ้าไม่ติด block
 * correctCount ของทั้งสองฝั่ง +1 (นับว่าตอบถูก)
 */
export function resolveBlock(
  a: PlayerState,
  aQuestionLevel: number,
  b: PlayerState,
  bQuestionLevel: number,
  multiplier: number = BLOCK_DAMAGE_MULTIPLIER,
): BlockResult {
  const damageToB = calculateBlockDamage(calculateDamage(a.comboCount + 1, aQuestionLevel), multiplier);
  const damageToA = calculateBlockDamage(calculateDamage(b.comboCount + 1, bQuestionLevel), multiplier);
  return {
    a: { ...a, hp: Math.max(0, a.hp - damageToA), correctCount: a.correctCount + 1 },
    b: { ...b, hp: Math.max(0, b.hp - damageToB), correctCount: b.correctCount + 1 },
    damageToA,
    damageToB,
    label: 'BLOCK',
  };
}
