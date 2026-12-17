import { describe, expect, it } from 'vitest';
import { createPlayerState } from './battle';
import { determineMatchResult } from './match';

describe('determineMatchResult (GAME_DESIGN §3.4)', () => {
  it('returns null while running', () => {
    expect(determineMatchResult(createPlayerState(), createPlayerState(), false)).toBeNull();
  });

  it('KO wins immediately, even before time up', () => {
    expect(determineMatchResult(createPlayerState(), createPlayerState({ hp: 0 }), false)).toEqual({
      outcome: 'WIN', winner: 'p1', reason: 'KO', decidedBy: 'KO',
    });
    expect(determineMatchResult(createPlayerState({ hp: 0 }), createPlayerState(), true)).toMatchObject({
      winner: 'p2', reason: 'KO',
    });
  });

  it('double KO is a draw', () => {
    expect(determineMatchResult(createPlayerState({ hp: 0 }), createPlayerState({ hp: 0 }), false)).toEqual({
      outcome: 'DRAW', reason: 'DOUBLE_KO',
    });
  });

  it('TIME_UP tiebreakers: hp -> maxCombo -> correctCount -> draw', () => {
    const base = { hp: 500, maxCombo: 3, correctCount: 7 };
    const r = (p1: object, p2: object) =>
      determineMatchResult(createPlayerState({ ...base, ...p1 }), createPlayerState({ ...base, ...p2 }), true);

    expect(r({ hp: 600 }, {})).toMatchObject({ winner: 'p1', decidedBy: 'HP' });
    expect(r({}, { maxCombo: 4 })).toMatchObject({ winner: 'p2', decidedBy: 'MAX_COMBO' });
    expect(r({ correctCount: 8 }, {})).toMatchObject({ winner: 'p1', decidedBy: 'CORRECT_COUNT' });
    expect(r({}, {})).toEqual({ outcome: 'DRAW', reason: 'TIME_UP' });
  });
});
