import { describe, expect, it } from 'vitest';
import { buildChoices, InsufficientDistractorsError, pickDistractors } from './choices';
import { createSeededRng, shuffle } from './rng';
import type { VocabCandidate } from './types';

const v = (id: string, meaningTh: string, difficultyLevel: number, partOfSpeech = 'VERB'): VocabCandidate => ({
  id, meaningTh, partOfSpeech, difficultyLevel,
});

const answer = v('improve', 'ปรับปรุง', 3);

describe('pickDistractors (GAME_DESIGN §4)', () => {
  it('prefers same POS + same level', () => {
    const pool = [answer, v('a', 'ก', 3), v('b', 'ข', 3), v('c', 'ค', 3), v('d', 'ง', 3), v('x', 'X', 2)];
    const picked = pickDistractors(answer, pool, createSeededRng(1));
    expect(picked).toHaveLength(3);
    expect(picked.every((p) => p.difficultyLevel === 3 && p.id !== answer.id)).toBe(true);
  });

  it('falls back to ±1 level but never other POS or ±2', () => {
    const pool = [
      v('a', 'ก', 3), v('b', 'ข', 2), v('c', 'ค', 4),
      v('n', 'นาม', 3, 'NOUN'), v('far', 'ไกล', 5),
    ];
    const ids = pickDistractors(answer, pool, createSeededRng(2)).map((p) => p.id).sort();
    expect(ids).toEqual(['a', 'b', 'c']);
  });

  it('skips duplicate meanings, including the answer meaning', () => {
    const pool = [v('a', 'ปรับปรุง', 3), v('b', 'ข', 3), v('c', 'ข', 3), v('d', 'ค', 3), v('e', 'ง', 3)];
    const meanings = pickDistractors(answer, pool, createSeededRng(3)).map((p) => p.meaningTh);
    expect(new Set(meanings).size).toBe(3);
    expect(meanings).not.toContain('ปรับปรุง');
  });

  it('throws when the pool is too small', () => {
    expect(() => pickDistractors(answer, [v('a', 'ก', 3)], createSeededRng(4))).toThrow(InsufficientDistractorsError);
  });

  it('is deterministic for the same seed', () => {
    const pool = 'abcdefgh'.split('').map((c) => v(c, c, 3));
    const run = () => pickDistractors(answer, pool, createSeededRng(42)).map((p) => p.id);
    expect(run()).toEqual(run());
  });
});

describe('buildChoices', () => {
  it('returns 4 choices with the correct index pointing at the answer', () => {
    const set = buildChoices('ปรับปรุง', ['ก', 'ข', 'ค'], createSeededRng(7));
    expect(set.choices).toHaveLength(4);
    expect(set.choices[set.correctIndex]).toBe('ปรับปรุง');
  });

  it('places the answer in every slot across seeds', () => {
    const slots = new Set<number>();
    for (let seed = 0; seed < 50; seed++) slots.add(buildChoices('A', ['b', 'c', 'd'], createSeededRng(seed)).correctIndex);
    expect([...slots].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('shuffle', () => {
  it('does not mutate input and keeps all items', () => {
    const input = [1, 2, 3, 4, 5];
    const out = shuffle(input, createSeededRng(9));
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect([...out].sort()).toEqual(input);
  });
  it('works with an rng that returns values close to 1', () => {
    expect(shuffle([1, 2, 3], () => 0.9999999999).sort()).toEqual([1, 2, 3]);
  });
});
