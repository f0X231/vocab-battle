import { describe, expect, it } from 'vitest';
import {
  applyDamageTaken,
  applyWrongAnswer,
  createPlayerState,
  isLockedOut,
  resolveBlock,
  resolveHit,
} from './battle';
import { MAX_HP, WRONG_LOCKOUT_MS } from './constants';

describe('resolveHit — reproduces GAME_DESIGN §3.1 table', () => {
  it('9 consecutive hits from level 1', () => {
    let attacker = createPlayerState();
    let defender = createPlayerState({ hp: 99_999 });
    const rows: Array<[number, number, string, number, number]> = [];
    for (let i = 0; i < 9; i++) {
      const questionLevel = attacker.currentLevel;
      const r = resolveHit(attacker, defender, questionLevel);
      rows.push([r.attacker.comboCount, questionLevel, r.label, r.damage, r.attacker.currentLevel]);
      attacker = r.attacker;
      defender = r.defender;
    }
    expect(rows.slice(0, 5)).toEqual([
      [1, 1, '1 HIT', 160, 1],
      [2, 1, '2 HIT', 220, 2],
      [3, 2, '3 HIT', 300, 2],
      [4, 2, '4 HIT', 360, 3],
      [5, 3, '5 HIT', 440, 3],
    ]);
    expect(rows[8]).toEqual([9, 5, '9 HIT', 480, 5]);
    expect(attacker.maxCombo).toBe(9);
    expect(attacker.correctCount).toBe(9);
  });

  it('5 straight hits KO a fresh opponent (160+220+300+360+440 > MAX_HP)', () => {
    let attacker = createPlayerState();
    let defender = createPlayerState();
    for (let i = 0; i < 5; i++) {
      ({ attacker, defender } = resolveHit(attacker, defender, attacker.currentLevel));
    }
    expect(defender.hp).toBe(0);
  });

  it('breaks the defender combo but keeps its level', () => {
    const defender = createPlayerState({ comboCount: 3, currentLevel: 4 });
    const r = resolveHit(createPlayerState(), defender, 1);
    expect(r.defender.comboCount).toBe(0);
    expect(r.defender.currentLevel).toBe(4);
    expect(r.defender.hp).toBe(MAX_HP - 160);
  });

  it('does not mutate inputs', () => {
    const attacker = createPlayerState();
    const defender = createPlayerState();
    resolveHit(attacker, defender, 1);
    expect(attacker).toEqual(createPlayerState());
    expect(defender).toEqual(createPlayerState());
  });
});

describe('applyDamageTaken', () => {
  it('never goes below 0 HP', () => {
    expect(applyDamageTaken(createPlayerState({ hp: 100 }), 480).hp).toBe(0);
  });
});

describe('applyWrongAnswer (§3.2)', () => {
  it('resets combo, drops level, keeps HP, sets lockout', () => {
    const p = createPlayerState({ hp: 700, comboCount: 4, currentLevel: 3, maxCombo: 4 });
    const r = applyWrongAnswer(p, 10_000);
    expect(r).toMatchObject({ hp: 700, comboCount: 0, currentLevel: 2, maxCombo: 4 });
    expect(r.lockoutUntil).toBe(10_000 + WRONG_LOCKOUT_MS);
    expect(isLockedOut(r, 10_000 + WRONG_LOCKOUT_MS - 1)).toBe(true);
    expect(isLockedOut(r, 10_000 + WRONG_LOCKOUT_MS)).toBe(false);
  });
});

describe('resolveBlock (§3.3)', () => {
  it('default multiplier: no damage, combo and level unchanged', () => {
    const a = createPlayerState({ comboCount: 2, currentLevel: 2 });
    const b = createPlayerState({ comboCount: 0, currentLevel: 1 });
    const r = resolveBlock(a, 2, b, 1);
    expect(r.label).toBe('BLOCK');
    expect(r.damageToA).toBe(0);
    expect(r.damageToB).toBe(0);
    expect(r.a).toMatchObject({ hp: MAX_HP, comboCount: 2, currentLevel: 2, correctCount: 1 });
    expect(r.b).toMatchObject({ hp: MAX_HP, comboCount: 0, currentLevel: 1, correctCount: 1 });
  });

  it('chip damage uses each side’s would-be raw damage', () => {
    const a = createPlayerState({ comboCount: 2 }); // raw = calculateDamage(3, 2) = 300
    const b = createPlayerState({ comboCount: 0 }); // raw = calculateDamage(1, 1) = 160
    const r = resolveBlock(a, 2, b, 1, 0.25);
    expect(r.damageToB).toBe(75);
    expect(r.damageToA).toBe(40);
    expect(r.a.comboCount).toBe(2);
  });
});
