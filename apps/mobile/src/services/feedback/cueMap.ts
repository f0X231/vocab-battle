import type { FeedbackCue } from '../../store/soloBattle';

/** ไฟล์เสียงใน src/assets/sfx/<name>.wav (สร้างด้วย `pnpm --filter @vocab-battle/mobile sfx:generate`) */
export const SFX_NAMES = ['attack', 'hit', 'block', 'wrong', 'ko', 'win', 'lose', 'draw'] as const;
export type SfxName = (typeof SFX_NAMES)[number];

/** ระดับการสั่น — แปลงเป็นชนิดของ react-native-haptic-feedback ใน haptics.ts */
export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error';

/** event → เสียง: ATTACK_PENDING = เสียงง้างหมัด, HIT = เสียงกระแทก */
export const SFX_FOR_CUE: Record<FeedbackCue, SfxName | null> = {
  charge: 'attack',
  hit: 'hit',
  block: 'block',
  wrong: 'wrong',
  ko: 'ko',
  victory: 'win',
  defeat: 'lose',
  draw: 'draw',
};

/** event → การสั่น: HIT/BLOCK สั่นเบา, WRONG เตือน, KO แรง; ง้างหมัดไม่สั่น (ถี่เกินไป) */
export const HAPTIC_FOR_CUE: Record<FeedbackCue, HapticKind | null> = {
  charge: null,
  hit: 'light',
  block: 'medium',
  wrong: 'warning',
  ko: 'heavy',
  victory: 'success',
  defeat: 'error',
  draw: null,
};
