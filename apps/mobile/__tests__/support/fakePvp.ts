import type { PublicPvpPlayer, PublicPvpState, PvpClientToServerEvents, PvpServerToClientEvents } from '@vocab-battle/game-core';
import { MAX_HP } from '@vocab-battle/game-core';
import type { PvpSocket } from '../../src/services/pvp';

type Handler = (...args: unknown[]) => void;
export interface Sent {
  event: keyof PvpClientToServerEvents;
  payload: unknown;
  ack: Handler;
}

/** แทน socket.io-client: เก็บสิ่งที่แอปส่ง และให้เทสเล่นเป็น server */
export class FakeSocket {
  connected = false;
  active = false;
  disposed = false;
  connectCalls = 0;
  readonly sent: Sent[] = [];
  private handlers = new Map<string, Handler[]>();

  on(event: string, fn: Handler) {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), fn]);
    return this;
  }
  off() {
    this.handlers.clear();
    return this;
  }
  connect() {
    this.connectCalls += 1;
    this.active = true;
    return this;
  }
  disconnect() {
    this.connected = false;
    this.active = false;
    this.disposed = true;
    return this;
  }
  emit(event: keyof PvpClientToServerEvents, ...args: unknown[]) {
    if (!this.connected) throw new Error(`${event} emitted while offline (socket.io would buffer it)`);
    const last = args.at(-1);
    const ack = typeof last === 'function' ? (last as Handler) : () => {};
    this.sent.push({ event, payload: typeof args[0] === 'function' ? undefined : args[0], ack });
    return this;
  }

  // ---------- ฝั่ง server ----------
  private fire(event: string, ...args: unknown[]) {
    for (const h of this.handlers.get(event) ?? []) h(...args);
  }
  open() {
    this.connected = true;
    this.active = true;
    this.fire('connect');
  }
  drop(reason = 'transport close') {
    this.connected = false;
    this.fire('disconnect', reason);
  }
  refuse(message: string) {
    this.active = false;
    this.fire('connect_error', new Error(message));
  }
  receive<E extends keyof PvpServerToClientEvents>(event: E, ...args: Parameters<PvpServerToClientEvents[E]>) {
    this.fire(event, ...args);
  }
  sentOf(event: Sent['event']): Sent[] {
    return this.sent.filter((s) => s.event === event);
  }
  last(event: Sent['event']): Sent {
    const s = this.sentOf(event).at(-1);
    if (!s) throw new Error(`${event} was not sent; sent: ${this.sent.map((x) => x.event).join(', ')}`);
    return s;
  }
  asSocket(): PvpSocket {
    return this as unknown as PvpSocket;
  }
}

export const MATCH = 'm1';
/** เวลาของ server ในเทส — ห่างจากเวลาเครื่องมาก เพื่อจับบั๊กที่ใช้นาฬิกาผิดตัว */
export const SERVER_T0 = 5_000_000;

const player = (over: Partial<PublicPvpPlayer>): PublicPvpPlayer => ({
  nickname: '',
  characterId: 'char-01',
  connected: true,
  hp: MAX_HP,
  comboCount: 0,
  currentLevel: 1,
  maxCombo: 0,
  correctCount: 0,
  lockoutUntil: 0,
  ...over,
});

/** p1 = Alice (กระสือ), p2 = Bob (ขุนช้าง) ในมุมของ server */
export function roomState(
  phase: PublicPvpState['phase'],
  over: Omit<Partial<PublicPvpState>, 'p1' | 'p2'> & { p1?: Partial<PublicPvpPlayer>; p2?: Partial<PublicPvpPlayer> } = {},
): PublicPvpState {
  const { p1, p2, ...rest } = over;
  const started = phase !== 'READY';
  return {
    phase,
    startsAtMs: started ? SERVER_T0 + 3000 : null,
    endsAtMs: started ? SERVER_T0 + 93_000 : null,
    pendingHit: null,
    ...rest,
    p1: player({ nickname: 'Alice', characterId: 'char-07', ...p1 }),
    p2: player({ nickname: 'Bob', characterId: 'char-10', ...p2 }),
  };
}

export const head = (atMs = SERVER_T0) => ({ matchId: MATCH, serverNowMs: atMs });

export const question = (n: number) => ({
  questionId: `q${n}`,
  wordEn: `word${n}`,
  partOfSpeech: 'NOUN',
  level: 1,
  choices: ['ก', 'ข', 'ค', 'ง'].map((c) => `${c}${n}`),
  issuedAtMs: SERVER_T0 + 3000,
});
