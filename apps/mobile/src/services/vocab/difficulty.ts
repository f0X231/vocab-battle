import type { VocabItem } from './types';

export type VocabDifficulty = 'VERY_EASY' | 'EASY' | 'NORMAL' | 'HARD' | 'VERY_HARD';

/**
 * ช่วงระดับคำศัพท์ (CEFR 1–5 = A1–C1) ของ 5 ระดับความยากแบบไม่ซ้อนทับ (disjoint 1:1):
 * - VERY_EASY: A1 (level 1) — คำพื้นฐานคุ้นเคยสูง
 * - EASY:      A2 (level 2) — คำที่ใช้ในชีวิตประจำวัน
 * - NORMAL:    B1 (level 3) — คำระดับกลาง/บทความ/การทำงาน
 * - HARD:      B2 (level 4) — คำกึ่งทางการ/วิเคราะห์
 * - VERY_HARD: C1 (level 5) — คำขั้นสูง/nuance ละเอียด/วิชาการ
 */
export const DIFFICULTY_LEVEL_RANGES: Record<VocabDifficulty, readonly [min: number, max: number]> = {
  VERY_EASY: [1, 1],
  EASY: [2, 2],
  NORMAL: [3, 3],
  HARD: [4, 4],
  VERY_HARD: [5, 5],
};

export const DIFFICULTY_START_LEVEL: Record<VocabDifficulty, number> = {
  VERY_EASY: 1,
  EASY: 2,
  NORMAL: 3,
  HARD: 4,
  VERY_HARD: 5,
};

export const DIFFICULTY_META: Record<
  VocabDifficulty,
  { shortLabel: string; tierLabel: string; shortDesc: string; longDesc: string }
> = {
  VERY_EASY: { shortLabel: 'V.EASY', tierLabel: 'A1', shortDesc: 'พื้นฐานมาก', longDesc: 'A1 · คำพื้นฐานคุ้นเคยสูงในชีวิตประจำวัน' },
  EASY: { shortLabel: 'EASY', tierLabel: 'A2', shortDesc: 'ง่าย', longDesc: 'A2 · คำทั่วไป โรงเรียน การเดินทาง และกิจวัตร' },
  NORMAL: { shortLabel: 'NORMAL', tierLabel: 'B1', shortDesc: 'ปานกลาง', longDesc: 'B1 · คำระดับกลาง บทความ และการทำงาน' },
  HARD: { shortLabel: 'HARD', tierLabel: 'B2', shortDesc: 'ยาก', longDesc: 'B2 · คำกึ่งทางการ การวิเคราะห์ และเหตุผล' },
  VERY_HARD: { shortLabel: 'V.HARD', tierLabel: 'C1', shortDesc: 'ยากมาก', longDesc: 'C1 · คำขั้นสูง nuance ละเอียด และวิชาการ' },
};

export function startLevelForDifficulty(difficulty: VocabDifficulty): number {
  return DIFFICULTY_START_LEVEL[difficulty];
}

export function clampLevelToDifficulty(level: number, difficulty: VocabDifficulty): number {
  const [min, max] = DIFFICULTY_LEVEL_RANGES[difficulty];
  return Math.max(min, Math.min(max, level));
}

/**
 * กรองคลังคำตามระดับความยากที่เลือก
 * หากคลังคำเล็ก/cache จาก server มีคำในช่วงนั้นไม่พอจะ fallback กลับไปใช้คลังทั้งหมดแทน
 */
export function filterVocabByDifficulty(
  items: readonly VocabItem[],
  difficulty: VocabDifficulty,
  minItems: number = 8,
): readonly VocabItem[] {
  const [min, max] = DIFFICULTY_LEVEL_RANGES[difficulty];
  const filtered = items.filter((v) => v.difficultyLevel >= min && v.difficultyLevel <= max);
  return filtered.length >= minItems ? filtered : items;
}
