import { describe, expect, it } from 'vitest';
import { MAX_DIFFICULTY, MIN_DIFFICULTY } from './constants';
import { clampDifficulty, levelAfterCorrect, levelAfterWrong } from './difficulty';

describe('difficulty (GAME_DESIGN §3.2)', () => {
  it('clamps to MIN..MAX', () => {
    expect(clampDifficulty(0)).toBe(MIN_DIFFICULTY);
    expect(clampDifficulty(9)).toBe(MAX_DIFFICULTY);
    expect(clampDifficulty(3)).toBe(3);
  });

  it('levels up only on every DIFFICULTY_STEP_CORRECT-th combo', () => {
    expect(levelAfterCorrect(1, 1)).toBe(1);
    expect(levelAfterCorrect(1, 2)).toBe(2);
    expect(levelAfterCorrect(2, 3)).toBe(2);
    expect(levelAfterCorrect(2, 4)).toBe(3);
  });

  it('never exceeds MAX_DIFFICULTY', () => {
    expect(levelAfterCorrect(MAX_DIFFICULTY, 10)).toBe(MAX_DIFFICULTY);
  });

  it('drops one level on wrong answer, never below MIN', () => {
    expect(levelAfterWrong(3)).toBe(2);
    expect(levelAfterWrong(MIN_DIFFICULTY)).toBe(MIN_DIFFICULTY);
  });
});
