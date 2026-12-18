import type { MatchResult, PlayerSide } from '@vocab-battle/game-core';
import type { FighterAnim } from '../../store/soloBattle';
import type { CharacterPose } from './catalog';

/** ผลแมตช์จากมุมของตัวละครตัวนั้น (null = ยังเล่นอยู่) */
export type FighterOutcome = 'win' | 'lose' | 'draw' | null;

/** ผลแมตช์ (game-core) → ผลจากมุมของฝั่ง `side` */
export function fighterOutcome(result: MatchResult | null, side: PlayerSide): FighterOutcome {
  if (!result) return null;
  if (result.outcome === 'DRAW') return 'draw';
  return result.winner === side ? 'win' : 'lose';
}

export interface ResolvePoseInput {
  animState: FighterAnim;
  /** การโจมตีครั้งนี้เป็นคอมโบ (comboCount ของ HIT event ≥ 2) */
  isComboAttack?: boolean;
  matchOutcome?: FighterOutcome;
}

/**
 * animState (สัญญาเดียวกับ Rive) → ภาพ sprite ที่จะแสดง
 * - จบแมตช์แล้ว: win → win, lose → lose, draw → idle (ไม่สน animState)
 * - ระหว่างเล่น: ko → lose, hit → hurt, attack → combo/attack, charging/block/idle → idle
 *   (charging/block ไม่มีภาพแยก — FighterAvatar เติมเอฟเฟกต์ Animated ให้)
 */
export function resolveCharacterPose({ animState, isComboAttack = false, matchOutcome = null }: ResolvePoseInput): CharacterPose {
  if (matchOutcome === 'win') return 'win';
  if (matchOutcome === 'lose') return 'lose';
  if (matchOutcome === 'draw') return 'idle';
  switch (animState) {
    case 'ko':
      return 'lose';
    case 'hit':
      return 'hurt';
    case 'attack':
      return isComboAttack ? 'combo' : 'attack';
    case 'charging':
    case 'block':
    case 'idle':
      return 'idle';
  }
}
