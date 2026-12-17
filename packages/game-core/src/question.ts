import { buildChoices, pickDistractors } from './choices';
import { CHOICES_COUNT } from './constants';
import type { ChoiceSet, Rng, VocabCandidate } from './types';

export interface QuestionChoices extends ChoiceSet {
  /** id ของคำที่ใช้เป็นตัวเลือกหลอก (เรียงตามลำดับที่ถูกเลือก ไม่ใช่ตำแหน่งบนจอ) */
  distractorIds: string[];
}

/**
 * สร้างตัวเลือก 4 ช่อง (Grid 2×2) สำหรับคำหนึ่งคำ — GAME_DESIGN.md §4
 * deterministic เมื่อใช้ rng ที่ seed เดียวกัน
 * @throws InsufficientDistractorsError ถ้าคลังไม่พอ
 */
export function createQuestionChoices(
  answer: VocabCandidate,
  pool: readonly VocabCandidate[],
  rng: Rng,
  choicesCount: number = CHOICES_COUNT,
): QuestionChoices {
  const distractors = pickDistractors(answer, pool, rng, choicesCount - 1);
  const set = buildChoices(
    answer.meaningTh,
    distractors.map((d) => d.meaningTh),
    rng,
  );
  return { ...set, distractorIds: distractors.map((d) => d.id) };
}
