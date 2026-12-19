import { createPvpSession, socketEndpoint, SERVER_DROP_RETRY_MS } from '../src/services/pvp';
import { FakeSocket, MATCH, SERVER_T0, head, question, roomState } from './support/fakePvp';

jest.useFakeTimers();

function setup() {
  const socket = new FakeSocket();
  const clock = { now: 100 };
  const refreshToken = jest.fn(async () => {});
  const session = createPvpSession({ socket: socket.asSocket(), now: () => clock.now, refreshToken });
  session.connect();
  return { socket, session, clock, refreshToken, state: session.getState };
}

function inBattle(side: 'p1' | 'p2' = 'p1') {
  const t = setup();
  t.socket.open();
  t.session.findMatch('char-07');
  t.socket.receive('match:found', { ...head(), side, readyDeadlineMs: SERVER_T0 + 10_000, state: roomState('READY') });
  t.session.ready();
  t.socket.receive('match:start', { ...head(), state: roomState('COUNTDOWN') });
  t.socket.receive('round:question', { ...head(SERVER_T0 + 3000), question: question(1) });
  return t;
}

describe('event flow', () => {
  it('queue → found → ready → start → question → answer → pending → HIT → end', () => {
    const { socket, session, state } = setup();
    expect(state()).toMatchObject({ stage: 'IDLE', connection: 'connecting' });
    socket.open();
    session.findMatch('char-07');
    expect(state().stage).toBe('QUEUED');
    expect(socket.last('queue:join').payload).toEqual({ characterId: 'char-07' });

    socket.receive('match:found', { ...head(), side: 'p1', readyDeadlineMs: SERVER_T0 + 10_000, state: roomState('READY') });
    expect(state().stage).toBe('READY');
    session.ready();
    session.ready(); // กดซ้ำ
    expect(socket.sentOf('room:ready').map((s) => s.payload)).toEqual([{ matchId: MATCH }]);

    socket.receive('match:start', { ...head(), state: roomState('COUNTDOWN') });
    expect(state().stage).toBe('BATTLE');
    socket.receive('round:question', { ...head(), question: question(1) });

    session.answer(2);
    session.answer(3); // ตอบข้อเดิมซ้ำไม่ได้
    expect(socket.sentOf('round:answer').map((s) => s.payload)).toEqual([
      { matchId: MATCH, questionId: 'q1', choiceIndex: 2 },
    ]);
    expect(state().question?.answer).toEqual({ choiceIndex: 2, correctIndex: null });
    const answer = { accepted: true, questionId: 'q1', correct: true, correctIndex: 2, lockoutUntilMs: null };
    socket.last('round:answer').ack({ ok: true, answer });
    expect(state().question?.answer).toEqual({ choiceIndex: 2, correctIndex: 2 });

    const pendingHit = { attacker: 'p1' as const, resolvesAtMs: SERVER_T0 + 4600 };
    socket.receive('round:pending', { ...head(), ...pendingHit, state: roomState('PLAYING', { pendingHit }) });
    expect(state().room?.p2.hp).toBe(1200); // ยังไม่ลดจนกว่า server จะบอก
    socket.receive('round:result', {
      ...head(),
      kind: 'HIT',
      attacker: 'p1',
      defender: 'p2',
      damage: 777, // ตัวเลขที่สูตรในเกมให้ไม่ได้ → พิสูจน์ว่าแสดงตาม server
      label: '1 HIT',
      comboCount: 1,
      buzzer: false,
      atMs: SERVER_T0 + 4600,
      state: roomState('PLAYING', { p2: { hp: 423 } }),
    });
    expect(state().room?.p2.hp).toBe(423);
    expect(state().log.at(-1)?.event).toMatchObject({ type: 'HIT', damage: 777, defenderHp: 423 });

    const result = { outcome: 'WIN', winner: 'p1', reason: 'KO', decidedBy: 'KO' } as const;
    socket.receive('match:end', { ...head(), result, state: roomState('ENDED', { p2: { hp: 0 } }) });
    expect(state()).toMatchObject({ stage: 'ENDED', result, question: null });
    expect(state().log.map((l) => l.event.type)).toEqual(['ATTACK_PENDING', 'HIT', 'MATCH_END']);
  });

  it('as server-side p2, everything is mirrored so the local player is always on the left', () => {
    const { socket, state } = inBattle('p2');
    expect(state().room?.p1.nickname).toBe('Bob');
    expect(state().room?.p2.nickname).toBe('Alice');
    const pendingHit = { attacker: 'p2' as const, resolvesAtMs: SERVER_T0 + 4600 };
    socket.receive('round:pending', { ...head(), ...pendingHit, state: roomState('PLAYING', { pendingHit }) });
    expect(state().room?.pendingHit?.attacker).toBe('p1');
    socket.receive('round:result', {
      ...head(),
      kind: 'BLOCK',
      attacker: 'p2',
      blocker: 'p1',
      damage: { p1: 10, p2: 20 },
      atMs: SERVER_T0 + 4000,
      state: roomState('PLAYING', { p1: { hp: 1190 }, p2: { hp: 1180 } }),
    });
    expect(state().room).toMatchObject({ p1: { hp: 1180 }, p2: { hp: 1190 }, pendingHit: null });
    expect(state().log.at(-1)?.event).toEqual({ type: 'BLOCK', attacker: 'p1', blocker: 'p2', damage: { p1: 20, p2: 10 } });
    const result = { outcome: 'WIN', winner: 'p1', reason: 'KO', decidedBy: 'KO' } as const;
    socket.receive('match:end', { ...head(), result, state: roomState('ENDED') });
    expect(state().result).toMatchObject({ winner: 'p2' });
  });

  it('estimates server time from the least-delayed message', () => {
    const { socket, clock, state } = inBattle();
    clock.now = 1100;
    socket.receive('opponent:reconnected', head(SERVER_T0 + 1000 + 3000)); // เทียบกับ found: เร็วกว่า 3000
    expect(state().clockOffsetMs).toBe(SERVER_T0 + 4000 - 1100);
    clock.now = 2000;
    socket.receive('opponent:reconnected', head(SERVER_T0 + 4000)); // มาช้า → ไม่ถอยหลัง
    expect(state().clockOffsetMs).toBe(SERVER_T0 + 4000 - 1100);
  });

  it('ignores messages of other matches', () => {
    const { socket, state } = inBattle();
    const before = state();
    socket.receive('round:question', { matchId: 'old', serverNowMs: SERVER_T0 + 9e6, question: question(9) });
    expect(state()).toBe(before);
  });
});

describe('WRONG', () => {
  const wrongResult = (side: 'p1' | 'p2') =>
    ({ ...head(), kind: 'WRONG', side, lockoutUntilMs: SERVER_T0 + 5200, atMs: SERVER_T0 + 4000, state: roomState('PLAYING') }) as const;

  it('reveals the answer only from the ack of my own answer', () => {
    const { socket, session, state } = inBattle();
    session.answer(0);
    socket.receive('round:result', wrongResult('p1'));
    expect(state().question?.answer?.correctIndex).toBeNull();
    const answer = { accepted: true, questionId: 'q1', correct: false, correctIndex: 3, lockoutUntilMs: SERVER_T0 + 5200 };
    socket.last('round:answer').ack({ ok: true, answer });
    expect(state().question?.answer).toEqual({ choiceIndex: 0, correctIndex: 3 });
    socket.receive('round:question', { ...head(), question: question(2) });
    expect(state().question).toEqual({ question: question(2), answer: null });
  });

  it("the opponent's mistake leaves my question untouched", () => {
    const { socket, state } = inBattle();
    const mine = state().question;
    socket.receive('round:result', wrongResult('p2'));
    expect(state().question).toBe(mine);
    expect(state().log.at(-1)?.event).toEqual({ type: 'WRONG', side: 'p2' });
  });

  it('a late ack does not touch the next question; a retryable rejection unlocks the same one', () => {
    const { socket, session, state } = inBattle();
    session.answer(0);
    const first = socket.last('round:answer');
    first.ack({ ok: true, answer: { accepted: false, questionId: 'q1', reason: 'NOT_STARTED' } });
    expect(state().question?.answer).toBeNull();
    session.answer(1);
    socket.receive('round:question', { ...head(), question: question(2) });
    socket.last('round:answer').ack({ ok: true, answer: { accepted: true, questionId: 'q1', correct: true, correctIndex: 1 } });
    expect(state().question).toEqual({ question: question(2), answer: null });
  });
});

describe('reconnect', () => {
  it('match:resume restores the same question and the latest HP, and drops stuck animations', () => {
    const { socket, session, state } = inBattle();
    session.answer(1); // ส่งแล้วแต่ ack หายไปกับการหลุด
    const logKey = state().logKey;
    socket.drop();
    expect(state()).toMatchObject({ stage: 'BATTLE', connection: 'retrying' }); // ยังอยู่หน้าเดิม
    session.answer(2); // ระหว่างหลุดไม่ส่งอะไร (FakeSocket จะ throw)

    socket.open();
    socket.receive('match:resume', {
      ...head(SERVER_T0 + 8000),
      side: 'p1',
      state: roomState('PLAYING', { p1: { hp: 800 } }),
      question: question(1),
    });
    socket.last('queue:leave').ack({ ok: true, removed: false });
    expect(state()).toMatchObject({
      stage: 'BATTLE',
      connection: 'online',
      room: { p1: { hp: 800 } },
      question: { question: question(1), answer: null },
      log: [],
    });
    expect(state().logKey).not.toBe(logKey);
    session.answer(2);
    expect(socket.last('round:answer').payload).toMatchObject({ questionId: 'q1', choiceIndex: 2 });
  });

  it('resuming into a pending attack shows the charge again', () => {
    const { socket, state } = inBattle('p2');
    socket.drop();
    socket.open();
    const pendingHit = { attacker: 'p1' as const, resolvesAtMs: SERVER_T0 + 9000 };
    socket.receive('match:resume', { ...head(), side: 'p2', state: roomState('PLAYING', { pendingHit }), question: null });
    expect(state().log.map((l) => l.event)).toEqual([{ type: 'ATTACK_PENDING', attacker: 'p2' }]);
  });

  it('goes back to the lobby when the match is already over', () => {
    const { socket, state } = inBattle();
    socket.drop();
    socket.open();
    expect(state().stage).toBe('BATTLE');
    socket.last('queue:leave').ack({ ok: true, removed: false });
    expect(state()).toMatchObject({ stage: 'IDLE', notice: 'MATCH_GONE' });
  });

  it('restores an unfinished match after the app was restarted, even if the player already pressed find', () => {
    const { socket, session, state } = setup();
    session.findMatch('char-01');
    socket.open();
    socket.receive('match:resume', { ...head(), side: 'p1', state: roomState('PLAYING'), question: question(4) });
    socket.last('queue:join').ack({ ok: false, error: { code: 'ALREADY_IN_MATCH', message: '' } });
    expect(state()).toMatchObject({ stage: 'BATTLE', notice: null });
  });

  it('re-joins the queue after a drop, and reconnects by itself when the server closed the socket', () => {
    const { socket, session, state } = setup();
    socket.open();
    session.findMatch('char-02');
    const calls = socket.connectCalls;
    socket.drop('io server disconnect');
    jest.advanceTimersByTime(SERVER_DROP_RETRY_MS);
    expect(socket.connectCalls).toBe(calls + 1);
    socket.open();
    expect(socket.sentOf('queue:join')).toHaveLength(2);
    expect(state().stage).toBe('QUEUED');
  });

  it('does not fight over the session when the account is opened elsewhere', () => {
    const { socket, session, state } = inBattle();
    const calls = socket.connectCalls;
    socket.receive('session:replaced');
    socket.drop('io server disconnect');
    jest.advanceTimersByTime(60_000);
    expect(socket.connectCalls).toBe(calls);
    expect(state()).toMatchObject({ stage: 'IDLE', notice: 'SESSION_REPLACED', connection: 'stopped' });
    session.connect();
    expect(socket.connectCalls).toBe(calls + 1);
  });

  it('refreshes a rejected token once, then asks the player', async () => {
    const { socket, refreshToken, state } = setup();
    socket.refuse('UNAUTHORIZED');
    await Promise.resolve();
    await Promise.resolve();
    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(socket.connectCalls).toBe(2);
    socket.refuse('UNAUTHORIZED');
    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(state()).toMatchObject({ connection: 'stopped', notice: 'UNAUTHORIZED' });
  });
});

describe('cancel / leave', () => {
  it('cancelling the queue; a match found in the same instant is left instead of shown', () => {
    const { socket, session, state } = setup();
    socket.open();
    session.findMatch('char-01');
    session.cancelQueue();
    expect(state().stage).toBe('IDLE');
    socket.receive('match:found', { ...head(), side: 'p1', readyDeadlineMs: SERVER_T0, state: roomState('READY') });
    expect(socket.last('match:leave').payload).toEqual({ matchId: MATCH });
    expect(state().stage).toBe('IDLE');

    socket.last('queue:leave').ack({ ok: true, removed: false });
    socket.last('match:leave').ack({ ok: true });
    session.findMatch('char-01');
    socket.receive('match:found', { ...head(), matchId: 'm2', side: 'p1', readyDeadlineMs: SERVER_T0, state: roomState('READY') });
    expect(state()).toMatchObject({ stage: 'READY', matchId: 'm2' });
  });

  it('leaving mid-match waits for the server to declare the loss', () => {
    const { socket, session, state } = inBattle();
    session.leaveMatch();
    expect(state().stage).toBe('BATTLE');
    const result = { outcome: 'WIN', winner: 'p2', reason: 'FORFEIT' } as const;
    socket.receive('match:end', { ...head(), result, state: roomState('ENDED') });
    expect(state()).toMatchObject({ stage: 'ENDED', result });
  });

  it('leaving while offline is honoured on reconnect, then the queue works again', () => {
    const { socket, session, state } = inBattle();
    socket.drop();
    session.leaveMatch();
    expect(state()).toMatchObject({ stage: 'IDLE', notice: 'LEFT_OFFLINE' });
    session.findMatch('char-01');
    socket.open();
    socket.receive('match:resume', { ...head(), side: 'p1', state: roomState('PLAYING'), question: question(1) });
    expect(state().stage).toBe('QUEUED');
    socket.last('queue:join').ack({ ok: false, error: { code: 'ALREADY_IN_MATCH', message: '' } });
    expect(state().stage).toBe('QUEUED');
    const joins = socket.sentOf('queue:join').length;
    socket.last('match:leave').ack({ ok: true });
    expect(socket.sentOf('queue:join')).toHaveLength(joins + 1);
  });

  it('a cancelled match and a refused queue return to the lobby with the reason', () => {
    const { socket, session, state } = setup();
    socket.open();
    session.findMatch('char-01');
    socket.receive('match:found', { ...head(), side: 'p1', readyDeadlineMs: SERVER_T0, state: roomState('READY') });
    socket.receive('match:cancelled', { ...head(), reason: 'READY_TIMEOUT' });
    expect(state()).toMatchObject({ stage: 'IDLE', notice: 'READY_TIMEOUT' });
    session.findMatch('char-01');
    expect(state().notice).toBeNull();
    socket.last('queue:join').ack({ ok: false, error: { code: 'VOCAB_UNAVAILABLE', message: '' } });
    expect(state()).toMatchObject({ stage: 'IDLE', notice: 'VOCAB_UNAVAILABLE' });
  });

  it('dispose closes the socket and stops timers and updates', () => {
    const { socket, session, state } = setup();
    const listener = jest.fn();
    session.subscribe(listener);
    socket.open();
    socket.drop('io server disconnect');
    listener.mockClear();
    const calls = socket.connectCalls;
    session.dispose();
    jest.advanceTimersByTime(60_000);
    expect(socket.disposed).toBe(true);
    expect(socket.connectCalls).toBe(calls);
    session.findMatch('char-01');
    expect(listener).not.toHaveBeenCalled();
    expect(state().stage).toBe('IDLE');
  });
});

it.each([
  ['http://192.168.1.20:4000', 'http://192.168.1.20:4000', '/socket.io'],
  ['https://example.com/game', 'https://example.com', '/game/socket.io'],
])('socket endpoint for %s', (url, origin, path) => {
  expect(socketEndpoint(url)).toEqual({ origin, path });
});
