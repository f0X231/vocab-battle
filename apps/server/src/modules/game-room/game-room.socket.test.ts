import type { AddressInfo } from 'node:net';
import type { PrismaClient } from '@prisma/client';
import {
  MAX_HP,
  type PublicPvpQuestion,
  type PvpAnswerResult,
  type PvpClientToServerEvents,
  type PvpConfig,
  type PvpServerToClientEvents,
} from '@vocab-battle/game-core';
import type { FastifyInstance } from 'fastify';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app';

// เทสผ่าน Socket.io จริงบน port สุ่ม — DB เป็น fake, เวลาเป็นเวลาจริงที่ย่อลง

const words = [1, 2, 3, 4, 5].flatMap((level) =>
  [0, 1, 2, 3].map((i) => ({
    id: `w${level}-${i}`,
    wordEn: `word${level}${i}`,
    meaningTh: `คำ${level}${i}`,
    partOfSpeech: 'NOUN',
    difficultyLevel: level,
    updatedAt: new Date(0),
  })),
);
const meaningOf = new Map(words.map((w) => [w.wordEn, w.meaningTh]));

const fakePrisma = (vocabulary: unknown[]) =>
  ({
    $connect: async () => {},
    $disconnect: async () => {},
    user: {
      findUnique: async ({ where: { id } }: { where: { id: string } }) =>
        id === 'ghost' ? null : { id, nickname: `nick-${id}`, createdAt: new Date(0), updatedAt: new Date(0) },
    },
    vocabulary: { findMany: async () => vocabulary },
  }) as unknown as PrismaClient;

const FAST: Partial<PvpConfig> = {
  readyTimeoutMs: 2000,
  countdownMs: 20,
  disconnectGraceMs: 2000,
  match: { blockWindowMs: 30, wrongLockoutMs: 60 },
};

let app: FastifyInstance;
let clients: TestClient[] = [];

async function start(config: Partial<PvpConfig> = FAST, vocabulary: unknown[] = words) {
  app = await buildApp({ prisma: fakePrisma(vocabulary), gameRoom: { config } });
  await app.listen({ port: 0, host: '127.0.0.1' });
}

afterEach(async () => {
  for (const c of clients) c.socket.disconnect();
  clients = [];
  await app.close();
});

type Received = { [E in keyof PvpServerToClientEvents]: { event: E; data: Parameters<PvpServerToClientEvents[E]>[0] } };
type AnyReceived = Received[keyof Received];
type DataOf<E extends keyof Received> = NonNullable<Received[E]['data']>;

class TestClient {
  readonly socket: Socket<PvpServerToClientEvents, PvpClientToServerEvents>;
  readonly log: AnyReceived[] = [];
  private cursor = 0;
  private readonly wakeups = new Set<() => void>();

  constructor(token: unknown) {
    const { port } = app.server.address() as AddressInfo;
    this.socket = connect(`http://127.0.0.1:${port}`, { auth: { token }, forceNew: true, reconnection: false });
    this.socket.onAny((event, data) => {
      this.log.push({ event, data } as AnyReceived);
      for (const wake of this.wakeups) wake();
    });
    clients.push(this);
  }

  /** event ถัดไปชนิดนี้ (ข้ามชนิดอื่น) ต่อจากตัวที่อ่านล่าสุด */
  async next<E extends keyof Received>(event: E): Promise<DataOf<E>> {
    const deadline = Date.now() + 3000;
    for (;;) {
      while (this.cursor < this.log.length) {
        const m = this.log[this.cursor++]!;
        if (m.event === event) return m.data as DataOf<E>;
      }
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`Timed out waiting for ${event}; got ${this.log.map((m) => m.event).join(', ')}`);
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          this.wakeups.delete(done);
          resolve();
        };
        const timer = setTimeout(done, left);
        this.wakeups.add(done);
      });
    }
  }

  all<E extends keyof Received>(event: E): DataOf<E>[] {
    return this.log.filter((m) => m.event === event).map((m) => m.data as DataOf<E>);
  }

  join = (characterId = 'char-01') => this.socket.emitWithAck('queue:join', { characterId });

  async answer(matchId: string, q: PublicPvpQuestion, correct: boolean): Promise<PvpAnswerResult> {
    const right = q.choices.indexOf(meaningOf.get(q.wordEn)!);
    const res = await this.socket.emitWithAck('round:answer', {
      matchId,
      questionId: q.questionId,
      choiceIndex: correct ? right : (right + 1) % 4,
    });
    if (!res.ok) throw new Error(res.error.code);
    return res.answer;
  }
}

async function login(userId: string): Promise<TestClient> {
  const c = new TestClient(app.jwt.sign({ sub: userId }));
  await new Promise<void>((resolve, reject) => {
    c.socket.once('connect', resolve);
    c.socket.once('connect_error', reject);
  });
  return c;
}

/** a = p1 (เข้าคิวก่อน), b = p2 */
async function pair() {
  const a = await login('a');
  const b = await login('b');
  await a.join('char-07');
  await b.join('char-10');
  const found = await a.next('match:found');
  await b.next('match:found');
  return { a, b, found, matchId: found.matchId };
}

async function play() {
  const p = await pair();
  await p.a.socket.emitWithAck('room:ready', { matchId: p.matchId });
  await p.b.socket.emitWithAck('room:ready', { matchId: p.matchId });
  const { question: qa } = await p.a.next('round:question');
  const { question: qb } = await p.b.next('round:question');
  return { ...p, qa, qb };
}

const settle = (ms = 50) => new Promise((r) => setTimeout(r, ms));

describe('authentication', () => {
  it('rejects missing, malformed, badly signed and deleted-user tokens', async () => {
    await start();
    for (const token of [undefined, 42, 'nope', app.jwt.sign({ sub: 'ghost' })]) {
      const c = new TestClient(token);
      const err = await new Promise<Error>((resolve) => c.socket.once('connect_error', resolve));
      expect(err.message).toBe('UNAUTHORIZED');
    }
  });
});

describe('matchmaking', () => {
  it('pairs two players and shows both characters to both sides, without user ids', async () => {
    await start();
    const { a, b, found } = await pair();
    const foundB = b.all('match:found')[0]!;
    expect([found.side, foundB.side]).toEqual(['p1', 'p2']);
    expect(foundB.matchId).toBe(found.matchId);
    for (const f of [found, foundB]) {
      expect(f.state).toMatchObject({
        phase: 'READY',
        p1: { nickname: 'nick-a', characterId: 'char-07', hp: MAX_HP },
        p2: { nickname: 'nick-b', characterId: 'char-10', hp: MAX_HP },
      });
      expect(JSON.stringify(f)).not.toContain('userId');
    }
    expect(await a.join()).toMatchObject({ ok: false, error: { code: 'ALREADY_IN_MATCH' } });
  });

  it('does not pair a user with themselves, even from a second connection', async () => {
    await start();
    const first = await login('a');
    await first.join();
    await first.join();
    const second = await login('a');
    await first.next('session:replaced');
    await second.join();
    await settle();
    expect(app.gameRooms.stats()).toEqual({ queued: 1, rooms: 0 });
    expect(second.all('match:found')).toEqual([]);
  });

  it('cancelling or disconnecting removes the player from the queue', async () => {
    await start();
    const a = await login('a');
    await a.join();
    expect(await a.socket.emitWithAck('queue:leave')).toEqual({ ok: true, removed: true });
    expect(await a.socket.emitWithAck('queue:leave')).toEqual({ ok: true, removed: false });
    await a.join();
    a.socket.disconnect();
    await expect.poll(() => app.gameRooms.stats().queued).toBe(0);
    const b = await login('b');
    await b.join();
    await settle();
    expect(b.all('match:found')).toEqual([]);
  });

  it('reports VOCAB_UNAVAILABLE instead of starting a match that cannot ask questions', async () => {
    await start(FAST, []);
    const a = await login('a');
    expect(await a.join()).toMatchObject({ ok: false, error: { code: 'VOCAB_UNAVAILABLE' } });
  });

  it('cancels the match when someone never gets ready, and both can queue again', async () => {
    await start({ ...FAST, readyTimeoutMs: 60 });
    const { a, b, matchId } = await pair();
    await a.socket.emitWithAck('room:ready', { matchId });
    expect(await a.next('match:cancelled')).toMatchObject({ matchId, reason: 'READY_TIMEOUT' });
    await b.next('match:cancelled');
    expect(app.gameRooms.stats().rooms).toBe(0);
    expect(await a.join()).toEqual({ ok: true });
  });
});

describe('battle', () => {
  it('plays a full match to KO with server-computed combo damage, seen identically by both', async () => {
    await start();
    const { a, b, matchId, qa, qb } = await play();
    expect(JSON.stringify([qa, qb])).not.toMatch(/correctIndex|vocabId/);

    let q = qa;
    for (let hit = 1; ; hit++) {
      expect(await a.answer(matchId, q, true)).toMatchObject({ accepted: true, correct: true });
      if (hit === 5) break;
      ({ question: q } = await a.next('round:question'));
    }
    const end = await a.next('match:end');
    expect(end.result).toMatchObject({ outcome: 'WIN', winner: 'p1', reason: 'KO' });
    expect(end.state).toMatchObject({ phase: 'ENDED', p1: { hp: MAX_HP, maxCombo: 5 }, p2: { hp: 0 } });
    await b.next('match:end');

    const hits = a.all('round:result');
    expect(hits.map((h) => (h.kind === 'HIT' ? [h.label, h.damage] : h.kind))).toEqual([
      ['1 HIT', 160],
      ['2 HIT', 220],
      ['3 HIT', 300],
      ['4 HIT', 360],
      ['5 HIT', 440],
    ]);
    expect(b.all('round:result')).toEqual(hits);
    expect(b.all('round:question')).toHaveLength(1); // คำถามของคู่แข่งไม่ถูกส่งมา
    expect(app.gameRooms.stats().rooms).toBe(0);
    expect(await a.join()).toEqual({ ok: true });
  });

  it('a correct answer inside the window BLOCKs and nobody loses HP', async () => {
    await start({ ...FAST, match: { blockWindowMs: 1000 } });
    const { a, b, matchId, qa, qb } = await play();
    await a.answer(matchId, qa, true);
    await b.next('round:pending');
    await b.answer(matchId, qb, true);
    expect(await a.next('round:result')).toMatchObject({
      kind: 'BLOCK',
      attacker: 'p1',
      blocker: 'p2',
      state: { p1: { hp: MAX_HP, correctCount: 1 }, p2: { hp: MAX_HP, correctCount: 1 } },
    });
    await a.next('round:question');
    await b.next('round:question');
  });

  it('a wrong answer reveals the answer to that player only, locks them out, then asks again', async () => {
    await start();
    const { a, b, matchId, qa } = await play();
    const res = await a.answer(matchId, qa, false);
    expect(res).toMatchObject({ accepted: true, correct: false });
    if (!res.accepted) throw new Error('unreachable');
    expect(qa.choices[res.correctIndex]).toBe(meaningOf.get(qa.wordEn));
    expect(await a.answer(matchId, qa, true)).toMatchObject({ accepted: false, reason: 'LOCKED_OUT' });

    const seen = await b.next('round:result');
    expect(seen).toMatchObject({ kind: 'WRONG', side: 'p1', state: { p1: { hp: MAX_HP, comboCount: 0 } } });
    expect(seen).not.toHaveProperty('correctIndex');
    const { question } = await a.next('round:question');
    expect(question.issuedAtMs).toBeGreaterThanOrEqual(res.lockoutUntilMs!);
  });

  it('ends by TIME_UP on the server clock, decided by remaining HP', async () => {
    await start({ ...FAST, match: { durationMs: 250, blockWindowMs: 30 } });
    const { a, b, matchId, qb } = await play();
    await b.answer(matchId, qb, true);
    expect((await a.next('match:end')).result).toEqual({ outcome: 'WIN', winner: 'p2', reason: 'TIME_UP', decidedBy: 'HP' });
  });

  it('ignores forged fields and rejects bad payloads, outsiders and replays without crashing', async () => {
    await start({ ...FAST, match: { blockWindowMs: 1000 } });
    const { a, b, matchId, qa } = await play();
    const raw = a.socket as unknown as Socket;
    for (const bad of [null, 'x', {}, { matchId, questionId: qa.questionId, choiceIndex: 9 }]) {
      expect(await raw.emitWithAck('round:answer', bad)).toMatchObject({ ok: false, error: { code: 'INVALID_PAYLOAD' } });
    }
    raw.emit('round:answer'); // ไม่มีทั้ง payload และ ack
    raw.emit('queue:join', 'x', 'not-a-function');

    const c = await login('c');
    const asOutsider = { matchId, questionId: qa.questionId, choiceIndex: 0 };
    expect(await c.socket.emitWithAck('round:answer', asOutsider)).toMatchObject({ error: { code: 'NOT_IN_MATCH' } });

    const wrong = (qa.choices.indexOf(meaningOf.get(qa.wordEn)!) + 1) % 4;
    const forged = { matchId, questionId: qa.questionId, choiceIndex: wrong, correct: true, damage: 9999 };
    expect(await raw.emitWithAck('round:answer', forged)).toMatchObject({ ok: true, answer: { correct: false } });
    expect(await b.next('round:result')).toMatchObject({ kind: 'WRONG', state: { p2: { hp: MAX_HP } } });
  });
});

describe('disconnect', () => {
  it('reconnecting in time resumes the same match with the same question', async () => {
    await start();
    const { a, b, matchId, qb } = await play();
    b.socket.disconnect();
    expect(await a.next('opponent:disconnected')).toMatchObject({ matchId });

    const b2 = await login('b');
    const resumed = await b2.next('match:resume');
    expect(resumed).toMatchObject({ matchId, side: 'p2', question: qb, state: { phase: 'PLAYING' } });
    await a.next('opponent:reconnected');

    await b2.answer(matchId, qb, true);
    expect(await a.next('round:result')).toMatchObject({ kind: 'HIT', attacker: 'p2', damage: 160 });
  });

  it('a new connection takes over without counting as a disconnect', async () => {
    await start();
    const { a, b, matchId } = await play();
    const b2 = await login('b');
    await b.next('session:replaced');
    expect(await b2.next('match:resume')).toMatchObject({ matchId });
    await settle();
    expect(a.all('opponent:disconnected')).toEqual([]);
  });

  it('not coming back in time gives the win to the other side', async () => {
    await start({ ...FAST, disconnectGraceMs: 80 });
    const { a, b } = await play();
    b.socket.disconnect();
    expect((await a.next('match:end')).result).toEqual({ outcome: 'WIN', winner: 'p1', reason: 'DISCONNECT' });
    expect(app.gameRooms.stats().rooms).toBe(0);
  });

  it('leaving is an immediate forfeit', async () => {
    await start();
    const { a, b, matchId } = await play();
    expect(await a.socket.emitWithAck('match:leave', { matchId })).toEqual({ ok: true });
    expect((await b.next('match:end')).result).toEqual({ outcome: 'WIN', winner: 'p2', reason: 'FORFEIT' });
  });

  it('dropping before the match starts cancels it', async () => {
    await start();
    const { a, b } = await pair();
    b.socket.disconnect();
    expect(await a.next('match:cancelled')).toMatchObject({ reason: 'PLAYER_LEFT' });
  });

  it('the server closes promptly with a match in progress', async () => {
    await start();
    const { a } = await play();
    const gone = new Promise((r) => a.socket.once('disconnect', r));
    await app.close();
    await gone;
  });
});
