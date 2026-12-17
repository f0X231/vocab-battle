import { describe, expect, it } from 'vitest';
import { createPlayerState } from './battle';
import { BLOCK_WINDOW_MS, MATCH_DURATION_SEC, MAX_HP, WRONG_LOCKOUT_MS } from './constants';
import { createMatchState, determineMatchResult, submitAnswer, tick } from './match';
import type { MatchState, MatchStep } from './types';

const T0 = 1_000_000;
const END = T0 + MATCH_DURATION_SEC * 1000;
const ok = (questionLevel = 1) => ({ correct: true, questionLevel });
const wrong = (questionLevel = 1) => ({ correct: false, questionLevel });
const types = (step: MatchStep) => step.events.map((e) => e.type);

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

describe('Pending Hit Window (GAME_DESIGN §3.5)', () => {
  it('correct answer opens a pendingHit without reducing HP', () => {
    const step = submitAnswer(createMatchState(T0), 'p1', ok(), T0 + 1000);
    expect(types(step)).toEqual(['ATTACK_PENDING']);
    expect(step.state.pendingHit).toEqual({
      attacker: 'p1', questionLevel: 1, startedAtMs: T0 + 1000, resolvesAtMs: T0 + 1000 + BLOCK_WINDOW_MS,
    });
    expect(step.state.p2.hp).toBe(MAX_HP);
    expect(step.state.p1.comboCount).toBe(0);
    expect(step.state.p1.correctCount).toBe(0);
  });

  it('tick before the window ends does not resolve', () => {
    const s = submitAnswer(createMatchState(T0), 'p1', ok(), T0 + 1000).state;
    const step = tick(s, T0 + 1000 + BLOCK_WINDOW_MS - 1);
    expect(step.events).toEqual([]);
    expect(step.state).toBe(s);
  });

  it.each([0, 250])('tick at window end + %ims resolves HIT and reduces HP', (late) => {
    const s = submitAnswer(createMatchState(T0), 'p1', ok(), T0 + 1000).state;
    const step = tick(s, T0 + 1000 + BLOCK_WINDOW_MS + late);
    expect(step.events).toEqual([
      {
        type: 'HIT', attacker: 'p1', defender: 'p2', damage: 160, label: '1 HIT', comboCount: 1,
        defenderHp: MAX_HP - 160, atMs: T0 + 1000 + BLOCK_WINDOW_MS, buzzer: false,
      },
    ]);
    expect(step.state.pendingHit).toBeNull();
    expect(step.state.p2.hp).toBe(MAX_HP - 160);
    expect(step.state.p1).toMatchObject({ comboCount: 1, maxCombo: 1, correctCount: 1 });
    expect(step.state.result).toBeNull();
  });

  it('a resolved HIT that empties HP ends the match by KO', () => {
    let s = createMatchState(T0);
    s = { ...s, p2: { ...s.p2, hp: 100 } };
    s = submitAnswer(s, 'p1', ok(), T0 + 1000).state;
    const step = tick(s, T0 + 5000);
    expect(types(step)).toEqual(['HIT', 'MATCH_END']);
    expect(step.state.result).toEqual({ outcome: 'WIN', winner: 'p1', reason: 'KO', decidedBy: 'KO' });
    expect(step.state.endedAtMs).toBe(T0 + 1000 + BLOCK_WINDOW_MS);
    expect(types(submitAnswer(step.state, 'p2', ok(), T0 + 5001))).toEqual(['ANSWER_REJECTED']);
  });

  it('opponent correct within the window => BLOCK, clears pending, keeps combo/level, +correctCount both', () => {
    let s = createMatchState(T0);
    s = { ...s, p1: { ...s.p1, comboCount: 3, currentLevel: 2, correctCount: 3 }, p2: { ...s.p2, comboCount: 1, currentLevel: 4 } };
    s = submitAnswer(s, 'p1', ok(2), T0 + 1000).state;
    const step = submitAnswer(s, 'p2', ok(4), T0 + 1400);
    expect(types(step)).toEqual(['BLOCK']);
    expect(step.events[0]).toMatchObject({ attacker: 'p1', blocker: 'p2', damage: { p1: 0, p2: 0 } });
    expect(step.state.pendingHit).toBeNull();
    expect(step.state.p1).toMatchObject({ hp: MAX_HP, comboCount: 3, currentLevel: 2, correctCount: 4 });
    expect(step.state.p2).toMatchObject({ hp: MAX_HP, comboCount: 1, currentLevel: 4, correctCount: 1 });
    // ไม่มี HIT ตามมาภายหลัง
    expect(tick(step.state, T0 + 3000).events).toEqual([]);
  });

  it.each([
    [599, ['BLOCK']],
    [600, ['BLOCK']],
    [601, ['HIT', 'ATTACK_PENDING']],
  ])('opponent correct %ims after the attack => %j', (gap, expected) => {
    const s = submitAnswer(createMatchState(T0), 'p1', ok(), T0 + 1000).state;
    const step = submitAnswer(s, 'p2', ok(), T0 + 1000 + gap);
    expect(types(step)).toEqual(expected);
    if (gap <= BLOCK_WINDOW_MS) {
      expect(step.state.p1.hp).toBe(MAX_HP);
      expect(step.state.p2.hp).toBe(MAX_HP);
    }
  });

  it('opponent answer exactly at the window edge still BLOCKs (§3.3 inclusive)', () => {
    const s = submitAnswer(createMatchState(T0), 'p1', ok(), T0 + 1000).state;
    expect(types(submitAnswer(s, 'p2', ok(), T0 + 1000 + BLOCK_WINDOW_MS))).toEqual(['BLOCK']);
  });

  it('opponent correct after the window => first HIT resolves, then a new pendingHit opens', () => {
    const s = submitAnswer(createMatchState(T0), 'p1', ok(), T0 + 1000).state;
    const step = submitAnswer(s, 'p2', ok(), T0 + 1000 + BLOCK_WINDOW_MS + 1);
    expect(types(step)).toEqual(['HIT', 'ATTACK_PENDING']);
    expect(step.state.p2.hp).toBe(MAX_HP - 160);
    expect(step.state.pendingHit).toMatchObject({ attacker: 'p2', startedAtMs: T0 + 1000 + BLOCK_WINDOW_MS + 1 });
  });

  it('chip damage BLOCK that empties both HP => DRAW (DOUBLE_KO)', () => {
    let s = createMatchState(T0, { blockDamageMultiplier: 0.25 });
    s = { ...s, p1: { ...s.p1, hp: 10 }, p2: { ...s.p2, hp: 10 } };
    s = submitAnswer(s, 'p1', ok(), T0 + 1000).state;
    const step = submitAnswer(s, 'p2', ok(), T0 + 1100);
    expect(types(step)).toEqual(['BLOCK', 'MATCH_END']);
    expect(step.state.result).toEqual({ outcome: 'DRAW', reason: 'DOUBLE_KO' });
  });
});

describe('answers & rejections (§3.5)', () => {
  it('attacker cannot answer while its own hit is pending', () => {
    const s = submitAnswer(createMatchState(T0), 'p1', ok(), T0 + 1000).state;
    const step = submitAnswer(s, 'p1', ok(), T0 + 1200);
    expect(step.events).toEqual([{ type: 'ANSWER_REJECTED', side: 'p1', reason: 'ATTACK_IN_PROGRESS', atMs: T0 + 1200 }]);
    expect(step.state.pendingHit?.attacker).toBe('p1');
  });

  it('wrong answer: no HP loss, combo reset, level down, lockout; pending hit of the other side survives', () => {
    let s = createMatchState(T0);
    s = { ...s, p2: { ...s.p2, comboCount: 2, currentLevel: 3 } };
    s = submitAnswer(s, 'p1', ok(), T0 + 1000).state;
    const step = submitAnswer(s, 'p2', wrong(3), T0 + 1100);
    expect(step.events).toEqual([
      { type: 'WRONG', side: 'p2', lockoutUntil: T0 + 1100 + WRONG_LOCKOUT_MS, newLevel: 2, atMs: T0 + 1100 },
    ]);
    expect(step.state.p2).toMatchObject({ hp: MAX_HP, comboCount: 0, currentLevel: 2 });
    expect(step.state.pendingHit?.attacker).toBe('p1');
  });

  it('defender WRONG inside the window does not cancel the pending hit; tick at +600ms resolves HIT', () => {
    let s = createMatchState(T0);
    s = { ...s, p2: { ...s.p2, comboCount: 3, currentLevel: 2 } };
    s = submitAnswer(s, 'p1', ok(), T0 + 1000).state;
    const pendingBefore = s.pendingHit;

    const afterWrong = submitAnswer(s, 'p2', wrong(2), T0 + 1000 + BLOCK_WINDOW_MS - 1);
    expect(types(afterWrong)).toEqual(['WRONG']);
    expect(afterWrong.state.p2).toMatchObject({
      hp: MAX_HP,
      comboCount: 0,
      lockoutUntil: T0 + 1000 + BLOCK_WINDOW_MS - 1 + WRONG_LOCKOUT_MS,
    });
    expect(afterWrong.state.pendingHit).toEqual(pendingBefore);

    const resolved = tick(afterWrong.state, T0 + 1000 + BLOCK_WINDOW_MS);
    expect(types(resolved)).toEqual(['HIT']);
    expect(resolved.state.pendingHit).toBeNull();
    expect(resolved.state.p2.hp).toBe(MAX_HP - 160);
    expect(resolved.state.p1.comboCount).toBe(1);
  });

  it('locked-out player is rejected until lockoutUntil', () => {
    const s = submitAnswer(createMatchState(T0), 'p1', wrong(), T0 + 1000).state;
    expect(submitAnswer(s, 'p1', ok(), T0 + 1000 + WRONG_LOCKOUT_MS - 1).events[0]).toMatchObject({
      type: 'ANSWER_REJECTED', reason: 'LOCKED_OUT',
    });
    expect(types(submitAnswer(s, 'p1', ok(), T0 + 1000 + WRONG_LOCKOUT_MS))).toEqual(['ATTACK_PENDING']);
  });

  it('throws if the clock goes backwards past the pending window', () => {
    const s = submitAnswer(createMatchState(T0), 'p1', ok(), T0 + 5000).state;
    expect(() => submitAnswer(s, 'p2', ok(), T0 + 5000 - BLOCK_WINDOW_MS - 1)).toThrow(RangeError);
  });

  it('does not mutate the input state', () => {
    const s = createMatchState(T0);
    const snapshot = JSON.parse(JSON.stringify(s)) as MatchState;
    const a = submitAnswer(s, 'p1', ok(), T0 + 1000).state;
    tick(a, T0 + 2000);
    submitAnswer(a, 'p2', ok(), T0 + 1100);
    expect(s).toEqual(snapshot);
    expect(a.pendingHit?.attacker).toBe('p1');
  });

  it('reproduces the §3.1 damage table across a real timeline', () => {
    let s: MatchState = createMatchState(T0);
    const damages: number[] = [];
    let t = T0;
    while (!s.result) {
      t += 1000;
      s = submitAnswer(s, 'p1', ok(s.p1.currentLevel), t).state;
      const step = tick(s, t + BLOCK_WINDOW_MS);
      for (const e of step.events) if (e.type === 'HIT') damages.push(e.damage);
      s = step.state;
    }
    expect(damages).toEqual([160, 220, 300, 360, 440]);
    expect(s.result).toMatchObject({ winner: 'p1', reason: 'KO' });
  });
});

describe('TIME_UP (§3.4, §3.5)', () => {
  it('tick at endsAtMs ends the match and decides by HP', () => {
    let s = submitAnswer(createMatchState(T0), 'p1', ok(), T0 + 1000).state;
    s = tick(s, T0 + 2000).state;
    const step = tick(s, END);
    expect(types(step)).toEqual(['MATCH_END']);
    expect(step.state.result).toEqual({ outcome: 'WIN', winner: 'p1', reason: 'TIME_UP', decidedBy: 'HP' });
    expect(step.state.endedAtMs).toBe(END);
  });

  it('no activity => DRAW', () => {
    expect(tick(createMatchState(T0), END + 5000).state.result).toEqual({ outcome: 'DRAW', reason: 'TIME_UP' });
  });

  it('pendingHit still charging at time up lands as a buzzer HIT before judging', () => {
    const s = submitAnswer(createMatchState(T0), 'p2', ok(), END - 100).state;
    const step = tick(s, END);
    expect(types(step)).toEqual(['HIT', 'MATCH_END']);
    expect(step.events[0]).toMatchObject({ attacker: 'p2', buzzer: true, atMs: END });
    expect(step.state.result).toMatchObject({ winner: 'p2', reason: 'TIME_UP', decidedBy: 'HP' });
  });

  it('buzzer HIT that empties HP is reported as KO', () => {
    let s = createMatchState(T0);
    s = { ...s, p1: { ...s.p1, hp: 50 } };
    s = submitAnswer(s, 'p2', ok(), END - 100).state;
    expect(tick(s, END).state.result).toMatchObject({ winner: 'p2', reason: 'KO' });
  });

  it('pending hit that resolved before time up lands normally (not buzzer)', () => {
    const s = submitAnswer(createMatchState(T0), 'p1', ok(), END - BLOCK_WINDOW_MS - 50).state;
    const step = tick(s, END + 10);
    expect(step.events[0]).toMatchObject({ type: 'HIT', buzzer: false, atMs: END - 50 });
    expect(types(step)).toEqual(['HIT', 'MATCH_END']);
  });

  it('answers at or after endsAtMs are rejected (match is [start, end))', () => {
    const step = submitAnswer(createMatchState(T0), 'p1', ok(), END);
    expect(types(step)).toEqual(['MATCH_END', 'ANSWER_REJECTED']);
  });

  it('opponent can still BLOCK a buzzer-window hit before endsAtMs', () => {
    const s = submitAnswer(createMatchState(T0), 'p1', ok(), END - 100).state;
    const step = submitAnswer(s, 'p2', ok(), END - 1);
    expect(types(step)).toEqual(['BLOCK']);
    expect(tick(step.state, END).state.result).toEqual({ outcome: 'DRAW', reason: 'TIME_UP' });
  });
});
