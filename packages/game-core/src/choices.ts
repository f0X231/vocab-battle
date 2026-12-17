import { CHOICES_COUNT } from './constants';
import { shuffle } from './rng';
import type { ChoiceSet, Rng, VocabCandidate } from './types';

export class InsufficientDistractorsError extends Error {
  constructor(answerId: string, needed: number, found: number) {
    super(`Not enough distractors for ${answerId}: needed ${needed}, found ${found}`);
    this.name = 'InsufficientDistractorsError';
  }
}

/**
 * เลือกตัวเลือกหลอก — GAME_DESIGN.md §4
 * 1) partOfSpeech เดียวกัน + difficultyLevel เดียวกัน
 * 2) ถ้าไม่พอ ขยายเป็น partOfSpeech เดียวกัน ±1 level
 * ห้ามมี meaningTh ซ้ำกัน (รวมถึงซ้ำกับเฉลย)
 * @throws InsufficientDistractorsError ถ้าคลังไม่พอ
 */
export function pickDistractors(
  answer: VocabCandidate,
  pool: readonly VocabCandidate[],
  rng: Rng,
  count: number = CHOICES_COUNT - 1,
): VocabCandidate[] {
  const samePos = pool.filter((v) => v.id !== answer.id && v.partOfSpeech === answer.partOfSpeech);
  const tiers = [
    samePos.filter((v) => v.difficultyLevel === answer.difficultyLevel),
    samePos.filter((v) => Math.abs(v.difficultyLevel - answer.difficultyLevel) === 1),
  ];

  const usedMeanings = new Set([answer.meaningTh]);
  const picked: VocabCandidate[] = [];
  for (const tier of tiers) {
    for (const candidate of shuffle(tier, rng)) {
      if (picked.length === count) return picked;
      if (usedMeanings.has(candidate.meaningTh)) continue;
      usedMeanings.add(candidate.meaningTh);
      picked.push(candidate);
    }
  }
  if (picked.length < count) throw new InsufficientDistractorsError(answer.id, count, picked.length);
  return picked;
}

/** รวมเฉลย + ตัวเลือกหลอก แล้วสลับตำแหน่งด้วย RNG ภายนอก */
export function buildChoices(answerMeaningTh: string, distractorMeanings: readonly string[], rng: Rng): ChoiceSet {
  const choices = shuffle([answerMeaningTh, ...distractorMeanings], rng);
  return { choices, correctIndex: choices.indexOf(answerMeaningTh) };
}
