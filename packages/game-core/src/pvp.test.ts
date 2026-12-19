import { describe, expect, it } from 'vitest';
import { BLOCK_WINDOW_MS, MATCH_DURATION_SEC, MAX_HP, WRONG_LOCKOUT_MS } from './constants';
import { parseMatchRef, parseQueueJoin, parseRoundAnswer, toPublicPvpQuestion, toPublicPvpState } from './pvpProtocol';
import {
  DEFAULT_PVP_CONFIG,
  advancePvpRoom,
  createPvpRoom,
  disconnectPvpPlayer,
  issuePvpQuestion,
  leavePvpRoom,
  markPvpReady,
  nextPvpDeadline,
  pvpQuestionsDue,
  reconnectPvpPlayer,
  submitPvpAnswer,
  type PvpActiveQuestion,
  type PvpRoomState,
} from './pvpRoom';
import type { PlayerSide } from './types';

const T0 = 1_000_000;
const { readyTimeoutMs, countdownMs, disconnectGraceMs } = DEFAULT_PVP_CONFIG;
const START = T0 + countdownMs;
const END = START + MATCH_DURATION_SEC * 1000;

const players = {
  p1: { userId: 'u1', nickname: 'Alice', characterId: 'char-07' },
  p2: { userId: 'u2', nickname: 'Bob', characterId: 'char-10' },
};
const newRoom = () => createPvpRoom('m1', players, T0);
const types = (s: { events: { type: string }[] }) => s.events.map((e) => e.type);

const question = (questionId: string, atMs: number, level = 1): PvpActiveQuestion => ({
  questionId,
  vocabId: `v-${questionId}`,
  wordEn: 'water',
  partOfSpeech: 'NOUN',
  level,
  choices: ['ก', 'ข', 'ค', 'ง'],
  correctIndex: 2,
  issuedAtMs: atMs,
});

function issueDue(room: PvpRoomState, nowMs: number): PvpRoomState {
  return pvpQuestionsDue(room, nowMs).reduce(
    (r, side) => issuePvpQuestion(r, side, question(`${side}-${nowMs}`, nowMs, r.match![side].currentLevel)),
    room,
  );
}
function countdown(): PvpRoomState {
  return markPvpReady(markPvpReady(newRoom(), 'p1', T0).room, 'p2', T0).room;
}
/** ห้องที่เริ่มแล้วและทั้งสองฝั่งมีคำถามข้อแรก */
const playing = () => issueDue(advancePvpRoom(countdown(), START).room, START);
const answer = (room: PvpRoomState, side: PlayerSide, correct: boolean, nowMs: number) =>
  submitPvpAnswer(room, side, { questionId: room.questions[side]?.questionId ?? 'none', choiceIndex: correct ? 2 : 0 }, nowMs);

describe('ready / countdown', () => {
  it('refuses to pair a user with themselves', () => {
    expect(() => createPvpRoom('m', { p1: players.p1, p2: players.p1 }, T0)).toThrow(RangeError);
  });

  it('starts the countdown only when both sides are ready; repeated ready is a no-op', () => {
    const one = markPvpReady(newRoom(), 'p1', T0);
    const again = markPvpReady(one.room, 'p1', T0 + 1);
    expect(again.room.phase).toBe('READY');
    expect(again.events).toEqual([]);
    const both = markPvpReady(again.room, 'p2', T0 + 2);
    expect(both.room.phase).toBe('COUNTDOWN');
    expect(both.events).toEqual([
      { type: 'COUNTDOWN', startsAtMs: T0 + 2 + countdownMs, endsAtMs: T0 + 2 + countdownMs + MATCH_DURATION_SEC * 1000 },
    ]);
  });

  it('cancels at the ready deadline, not before', () => {
    const room = markPvpReady(newRoom(), 'p1', T0).room;
    expect(nextPvpDeadline(room)).toBe(T0 + readyTimeoutMs);
    expect(advancePvpRoom(room, T0 + readyTimeoutMs - 1).room.phase).toBe('READY');
    const late = markPvpReady(room, 'p2', T0 + readyTimeoutMs);
    expect(late.room.phase).toBe('CANCELLED');
    expect(late.events).toMatchObject([{ type: 'CANCELLED', reason: 'READY_TIMEOUT' }]);
    expect(nextPvpDeadline(late.room)).toBeNull();
  });

  it.each([disconnectPvpPlayer, leavePvpRoom])('leaving or dropping before both are ready cancels without a loser', (fn) => {
    const s = fn(newRoom(), 'p1', T0 + 5);
    expect(s.room).toMatchObject({ phase: 'CANCELLED', result: null });
    expect(s.events).toMatchObject([{ type: 'CANCELLED', reason: 'PLAYER_LEFT' }]);
  });

  it('issues questions to both sides exactly at the start time', () => {
    const room = countdown();
    expect(nextPvpDeadline(room)).toBe(START);
    expect(pvpQuestionsDue(advancePvpRoom(room, START - 1).room, START - 1)).toEqual([]);
    const started = advancePvpRoom(room, START);
    expect(types(started)).toEqual(['STARTED']);
    expect(pvpQuestionsDue(started.room, START)).toEqual(['p1', 'p2']);
  });

  it('rejects answers before the match starts', () => {
    expect(answer(countdown(), 'p1', true, START - 1).answer).toMatchObject({ accepted: false, reason: 'NOT_STARTED' });
  });
});

describe('answers', () => {
  it('correct → pending → HIT, then only the attacker gets a new question', () => {
    const t = START + 1000;
    const a = answer(playing(), 'p1', true, t);
    expect(a.answer).toEqual({ accepted: true, questionId: `p1-${START}`, correct: true, correctIndex: 2, lockoutUntilMs: null });
    expect(types(a)).toEqual(['ATTACK_PENDING']);
    expect(a.room.match?.p2.hp).toBe(MAX_HP);
    expect(pvpQuestionsDue(a.room, t)).toEqual([]);
    expect(nextPvpDeadline(a.room)).toBe(t + BLOCK_WINDOW_MS);

    const hit = advancePvpRoom(a.room, t + BLOCK_WINDOW_MS);
    expect(hit.events).toMatchObject([{ type: 'HIT', attacker: 'p1', damage: 160 }]);
    expect(hit.room.match?.p2.hp).toBe(MAX_HP - 160);
    expect(pvpQuestionsDue(hit.room, t + BLOCK_WINDOW_MS)).toEqual(['p1']);
    expect(hit.room.questions.p2).not.toBeNull();
  });

  it('a correct answer exactly at the window edge still BLOCKs; both get new questions', () => {
    const t = START + 1000;
    const b = answer(answer(playing(), 'p1', true, t).room, 'p2', true, t + BLOCK_WINDOW_MS);
    expect(types(b)).toEqual(['BLOCK']);
    expect(pvpQuestionsDue(b.room, t + BLOCK_WINDOW_MS)).toEqual(['p1', 'p2']);
  });

  it('wrong → lockout, next question only after it ends', () => {
    const t = START + 500;
    const w = answer(playing(), 'p1', false, t);
    expect(w.answer).toMatchObject({ accepted: true, correct: false, correctIndex: 2, lockoutUntilMs: t + WRONG_LOCKOUT_MS });
    expect(answer(w.room, 'p1', true, t + 1).answer).toMatchObject({ reason: 'LOCKED_OUT' });
    expect(nextPvpDeadline(w.room)).toBe(t + WRONG_LOCKOUT_MS);
    expect(pvpQuestionsDue(w.room, t + WRONG_LOCKOUT_MS - 1)).toEqual([]);
    expect(pvpQuestionsDue(w.room, t + WRONG_LOCKOUT_MS)).toEqual(['p1']);
  });

  it('a question can be answered once; stale and foreign ids are rejected without changing state', () => {
    const room = playing();
    const a = answer(room, 'p1', true, START + 10);
    const twice = submitPvpAnswer(a.room, 'p1', { questionId: `p1-${START}`, choiceIndex: 2 }, START + 20);
    expect(twice.answer).toMatchObject({ accepted: false, reason: 'ATTACK_IN_PROGRESS' });
    const foreign = submitPvpAnswer(room, 'p1', { questionId: `p2-${START}`, choiceIndex: 2 }, START + 20);
    expect(foreign.answer).toMatchObject({ accepted: false, reason: 'STALE_QUESTION' });
    expect(foreign.room).toEqual(room);
  });

  it('refuses to issue a question that is not due', () => {
    expect(() => issuePvpQuestion(playing(), 'p1', question('x', START))).toThrow(RangeError);
  });

  it('unanswered hits escalate combo and end in KO', () => {
    let room = playing();
    let now = START;
    const damage: number[] = [];
    while (room.phase === 'PLAYING') {
      const a = answer(room, 'p1', true, (now += 100));
      const hit = advancePvpRoom(a.room, (now += BLOCK_WINDOW_MS));
      for (const e of hit.events) if (e.type === 'HIT') damage.push(e.damage);
      room = issueDue(hit.room, now);
    }
    expect(damage).toEqual([160, 220, 300, 360, 440]); // ตาราง GAME_DESIGN §3.1
    expect(room.result).toMatchObject({ outcome: 'WIN', winner: 'p1', reason: 'KO' });
    expect(room.questions).toEqual({ p1: null, p2: null });
    expect(answer(room, 'p2', true, now + 1).answer).toMatchObject({ reason: 'MATCH_ENDED' });
  });

  it('ends at endsAtMs, and an answer at that instant is rejected', () => {
    const late = answer(playing(), 'p1', true, END);
    expect(late.answer).toMatchObject({ accepted: false, reason: 'MATCH_ENDED' });
    expect(late.room.result).toEqual({ outcome: 'DRAW', reason: 'TIME_UP' });
    expect(types(late)).toEqual(['ENDED']);
  });
});

describe('disconnect / leave', () => {
  it('reconnecting within the grace period keeps the question and the clock', () => {
    const room = playing();
    const d = disconnectPvpPlayer(room, 'p2', START + 100);
    expect(d.events).toEqual([{ type: 'DISCONNECTED', side: 'p2', graceEndsAtMs: START + 100 + disconnectGraceMs }]);
    expect(toPublicPvpState(d.room).p2.connected).toBe(false);
    const r = reconnectPvpPlayer(d.room, 'p2', START + 5000);
    expect(types(r)).toEqual(['RECONNECTED']);
    expect(r.room).toEqual(room);
  });

  it('the opponent can keep attacking during the grace period', () => {
    const d = disconnectPvpPlayer(playing(), 'p2', START + 100);
    const hit = advancePvpRoom(answer(d.room, 'p1', true, START + 200).room, START + 200 + BLOCK_WINDOW_MS);
    expect(types(hit)).toEqual(['HIT']);
  });

  it('grace expiry gives the connected side the win, exactly at the deadline', () => {
    const d = disconnectPvpPlayer(playing(), 'p1', START + 100).room;
    const deadline = START + 100 + disconnectGraceMs;
    expect(advancePvpRoom(d, deadline - 1).room.phase).toBe('PLAYING');
    expect(advancePvpRoom(d, deadline).room.result).toEqual({ outcome: 'WIN', winner: 'p2', reason: 'DISCONNECT' });
    expect(reconnectPvpPlayer(d, 'p1', deadline).room.phase).toBe('ENDED');
  });

  it('both gone → ABANDONED draw', () => {
    const d = disconnectPvpPlayer(disconnectPvpPlayer(playing(), 'p1', START + 1).room, 'p2', START + 2).room;
    expect(advancePvpRoom(d, END).room.result).toEqual({ outcome: 'DRAW', reason: 'ABANDONED' });
  });

  it('TIME_UP at the same instant as grace expiry wins', () => {
    const d = disconnectPvpPlayer(playing(), 'p1', END - disconnectGraceMs).room;
    expect(advancePvpRoom(d, END).room.result).toEqual({ outcome: 'DRAW', reason: 'TIME_UP' });
  });

  it('a late tick replays transitions in time order: KO before the grace deadline stands', () => {
    const base = playing();
    const weak = { ...base, match: { ...base.match!, p1: { ...base.match!.p1, hp: 100 } } };
    const d = disconnectPvpPlayer(weak, 'p2', START + 100).room;
    const a = answer(d, 'p2', true, START + 100 + disconnectGraceMs - BLOCK_WINDOW_MS).room;
    expect(advancePvpRoom(a, END).room.result).toMatchObject({ winner: 'p2', reason: 'KO' });
  });

  it('leaving forfeits immediately, also during the countdown', () => {
    for (const room of [countdown(), playing()]) {
      const s = leavePvpRoom(room, 'p1', START - 1);
      expect(s.room.result).toEqual({ outcome: 'WIN', winner: 'p2', reason: 'FORFEIT' });
      expect(leavePvpRoom(s.room, 'p2', START).events).toEqual([]);
    }
  });
});

describe('protocol', () => {
  it('public state carries characters of both sides but no user ids, questions or answers', () => {
    const room = playing();
    const pub = toPublicPvpState(room);
    expect(pub.p1).toMatchObject({ nickname: 'Alice', characterId: 'char-07', hp: MAX_HP });
    expect(pub.p2).toMatchObject({ nickname: 'Bob', characterId: 'char-10', hp: MAX_HP });
    expect(JSON.stringify(pub)).not.toMatch(/userId|correctIndex|question/);
    const q = toPublicPvpQuestion(room.questions.p1!);
    expect(q).not.toHaveProperty('correctIndex');
    expect(q).not.toHaveProperty('vocabId');
    expect(toPublicPvpState(newRoom())).toMatchObject({ phase: 'READY', startsAtMs: null, p1: { hp: MAX_HP } });
  });

  it('accepts valid payloads and drops unknown fields', () => {
    expect(parseQueueJoin({ characterId: 'char-01', hp: 9999 })).toEqual({ characterId: 'char-01' });
    expect(parseMatchRef({ matchId: 'm1' })).toEqual({ matchId: 'm1' });
    expect(parseRoundAnswer({ matchId: 'm1', questionId: 'q1', choiceIndex: 3, correct: true })).toEqual({
      matchId: 'm1',
      questionId: 'q1',
      choiceIndex: 3,
    });
  });

  it.each([undefined, null, 'x', [], {}, { characterId: 1 }, { characterId: 'char-1' }, { characterId: '../char-01' }])(
    'rejects queue:join %j',
    (v) => expect(parseQueueJoin(v)).toBeNull(),
  );

  it.each([
    null,
    { matchId: 'm', questionId: 'q' },
    { matchId: '', questionId: 'q', choiceIndex: 0 },
    { matchId: 'm', questionId: 'q'.repeat(65), choiceIndex: 0 },
    ...[-1, 4, 1.5, '1', Number.NaN].map((choiceIndex) => ({ matchId: 'm', questionId: 'q', choiceIndex })),
  ])('rejects round:answer %j', (v) => expect(parseRoundAnswer(v)).toBeNull());
});
