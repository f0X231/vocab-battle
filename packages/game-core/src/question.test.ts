import { describe, expect, it } from 'vitest';
import { CHOICES_COUNT } from './constants';
import { createQuestionChoices } from './question';
import { createSeededRng } from './rng';
import type { VocabCandidate } from './types';

const v = (id: string, meaningTh: string, difficultyLevel: number, partOfSpeech = 'ADJECTIVE'): VocabCandidate => ({
  id, meaningTh, partOfSpeech, difficultyLevel,
});

const answer = v('nervous', 'ประหม่า', 3);
const sameGroup = [answer, v('honest', 'ซื่อสัตย์', 3), v('curious', 'อยากรู้อยากเห็น', 3), v('polite', 'สุภาพ', 3)];

describe('createQuestionChoices (GAME_DESIGN §4)', () => {
  it('returns 4 unique choices that include the real answer at correctIndex', () => {
    const q = createQuestionChoices(answer, sameGroup, createSeededRng(11));
    expect(q.choices).toHaveLength(CHOICES_COUNT);
    expect(new Set(q.choices).size).toBe(CHOICES_COUNT);
    expect(q.choices[q.correctIndex]).toBe('ประหม่า');
    expect(q.distractorIds.sort()).toEqual(['curious', 'honest', 'polite']);
  });

  it('uses same POS + same level only, even when other POS/levels exist', () => {
    const pool = [...sameGroup, v('n1', 'คำนาม', 3, 'NOUN'), v('l4', 'เลเวลสี่', 4), v('l2', 'เลเวลสอง', 2)];
    for (let seed = 0; seed < 20; seed++) {
      const q = createQuestionChoices(answer, pool, createSeededRng(seed));
      expect(q.distractorIds.sort()).toEqual(['curious', 'honest', 'polite']);
    }
  });

  it('falls back to ±1 level of the same POS when the level is short', () => {
    const pool = [answer, v('honest', 'ซื่อสัตย์', 3), v('l4', 'เลเวลสี่', 4), v('l2', 'เลเวลสอง', 2), v('n1', 'คำนาม', 3, 'NOUN')];
    const q = createQuestionChoices(answer, pool, createSeededRng(5));
    expect(q.distractorIds).toContain('honest');
    expect(q.distractorIds.sort()).toEqual(['honest', 'l2', 'l4']);
    expect(q.choices[q.correctIndex]).toBe('ประหม่า');
  });

  it('is deterministic for the same seed', () => {
    const a = createQuestionChoices(answer, sameGroup, createSeededRng(99));
    const b = createQuestionChoices(answer, sameGroup, createSeededRng(99));
    expect(a).toEqual(b);
  });
});
