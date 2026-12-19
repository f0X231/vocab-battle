import {
  advancePvpRoom,
  createPvpRoom,
  disconnectPvpPlayer,
  isPvpRoomOver,
  issuePvpQuestion,
  leavePvpRoom,
  markPvpReady,
  nextPvpDeadline,
  opponentOf,
  pvpQuestionsDue,
  reconnectPvpPlayer,
  submitPvpAnswer,
  toPublicPvpQuestion,
  toPublicPvpState,
  type PlayerSide,
  type PvpAnswerResult,
  type PvpConfig,
  type PvpPlayerInfo,
  type PvpRoomEvent,
  type PvpRoomState,
  type PvpServerToClientEvents,
  type PvpStep,
  type Rng,
} from '@vocab-battle/game-core';
import { createQuestionSource, type WordPool } from './game-room.questions';

type Events = PvpServerToClientEvents;

/** ช่องทางส่งข้อความออกจากห้อง — ห้องไม่รู้จัก Socket.io */
export interface RoomTransport {
  toAll<E extends keyof Events>(event: E, ...args: Parameters<Events[E]>): void;
  toPlayer<E extends keyof Events>(side: PlayerSide, event: E, ...args: Parameters<Events[E]>): void;
}

export interface GameRoomOptions {
  matchId: string;
  players: Record<PlayerSide, PvpPlayerInfo>;
  pool: WordPool;
  rng: Rng;
  transport: RoomTransport;
  config?: Partial<PvpConfig>;
  /** เรียกครั้งเดียวเมื่อห้องจบหรือถูกยกเลิก หลังส่งข้อความสุดท้ายแล้ว */
  onClosed: () => void;
  onError: (err: unknown) => void;
}

/**
 * ห้องแข่ง in-memory: เดิน state machine ของ game-core ด้วย clock/timer ของ server แล้วกระจาย event
 * ไม่มีกติกาเกมในไฟล์นี้ — ทั้งหมดอยู่ใน game-core
 */
export class GameRoom {
  readonly matchId: string;
  private state: PvpRoomState;
  private timer: NodeJS.Timeout | undefined;
  private lastNowMs = 0;
  private closed = false;
  private readonly nextQuestion: Record<PlayerSide, ReturnType<typeof createQuestionSource>>;

  constructor(private readonly opts: GameRoomOptions) {
    this.matchId = opts.matchId;
    this.state = createPvpRoom(opts.matchId, opts.players, this.now(), opts.config);
    this.nextQuestion = {
      p1: createQuestionSource(opts.pool, 'p1', opts.rng),
      p2: createQuestionSource(opts.pool, 'p2', opts.rng),
    };
  }

  /** แจ้งทั้งสองฝั่งว่าจับคู่ได้ และเริ่มจับเวลา ready */
  open(): void {
    this.sendFound('p1');
    this.sendFound('p2');
    this.schedule();
  }

  ready(side: PlayerSide): void {
    this.apply(markPvpReady(this.state, side, this.now()));
  }

  leave(side: PlayerSide): void {
    this.apply(leavePvpRoom(this.state, side, this.now()));
  }

  disconnect(side: PlayerSide): void {
    this.apply(disconnectPvpPlayer(this.state, side, this.now()));
  }

  /** socket ใหม่ของผู้เล่นเดิม: ปลด grace (ถ้ามี) แล้วส่งสถานะปัจจุบันให้ */
  resume(side: PlayerSide): void {
    this.apply(reconnectPvpPlayer(this.state, side, this.now()));
    if (this.closed) return;
    if (this.state.phase === 'READY') {
      this.sendFound(side);
      return;
    }
    const question = this.state.questions[side];
    this.opts.transport.toPlayer(side, 'match:resume', {
      ...this.snapshot(),
      side,
      question: question && toPublicPvpQuestion(question),
    });
  }

  /** reply ถูกเรียกก่อน broadcast เพื่อให้ผู้ตอบรู้ผลของตัวเองก่อนเห็น event ของห้อง */
  answer(side: PlayerSide, input: { questionId: string; choiceIndex: number }, reply: (answer: PvpAnswerResult) => void): void {
    const step = submitPvpAnswer(this.state, side, input, this.now());
    reply(step.answer);
    this.apply(step);
  }

  /** ปิดห้องโดยไม่มีผล (error ภายใน) */
  abort(): void {
    if (this.closed) return;
    this.opts.transport.toAll('match:cancelled', { ...this.header(), reason: 'INTERNAL_ERROR' });
    this.close();
  }

  /** หยุด timer โดยไม่ส่งข้อความ (server กำลังปิด) */
  dispose(): void {
    this.closed = true;
    clearTimeout(this.timer);
  }

  // -------------------------------------------------------------------------

  /** Date.now() อาจเดินถอยหลัง (NTP) แต่ match reducer ต้องการเวลาที่ไม่ย้อน */
  private now(): number {
    this.lastNowMs = Math.max(this.lastNowMs, Date.now());
    return this.lastNowMs;
  }

  private apply(step: PvpStep): void {
    if (this.closed) return;
    this.state = step.room;
    for (const event of step.events) this.publish(event);
    if (isPvpRoomOver(this.state)) {
      this.close();
      return;
    }
    for (const side of pvpQuestionsDue(this.state, this.now())) this.sendQuestion(side);
    this.schedule();
  }

  private schedule(): void {
    clearTimeout(this.timer);
    const deadline = nextPvpDeadline(this.state);
    if (deadline === null) return;
    // timer ที่ปลุกเร็วไปไม่เป็นไร: advance จะไม่ทำอะไร แล้วตั้งเวลาใหม่
    this.timer = setTimeout(() => {
      try {
        this.apply(advancePvpRoom(this.state, this.now()));
      } catch (err) {
        this.opts.onError(err);
        this.abort();
      }
    }, Math.max(1, deadline - this.now()));
  }

  private close(): void {
    this.dispose();
    this.opts.onClosed();
  }

  private sendFound(side: PlayerSide): void {
    this.opts.transport.toPlayer(side, 'match:found', {
      ...this.snapshot(),
      side,
      readyDeadlineMs: this.state.readyDeadlineMs,
    });
  }

  private sendQuestion(side: PlayerSide): void {
    const { match } = this.state;
    if (!match) return;
    const question = this.nextQuestion[side](match[side].currentLevel, this.now());
    this.state = issuePvpQuestion(this.state, side, question);
    this.opts.transport.toPlayer(side, 'round:question', { ...this.header(), question: toPublicPvpQuestion(question) });
  }

  private header() {
    return { matchId: this.matchId, serverNowMs: this.now() };
  }

  private snapshot() {
    return { ...this.header(), state: toPublicPvpState(this.state) };
  }

  private publish(e: PvpRoomEvent): void {
    const { toAll, toPlayer } = this.opts.transport;
    switch (e.type) {
      case 'COUNTDOWN':
        return toAll('match:start', this.snapshot());
      case 'STARTED':
        return; // client รู้เวลาเริ่มจาก match:start แล้ว และจะได้ round:question ทันที
      case 'ATTACK_PENDING':
        return toAll('round:pending', { ...this.snapshot(), attacker: e.attacker, resolvesAtMs: e.resolvesAtMs });
      case 'HIT':
        return toAll('round:result', {
          ...this.snapshot(),
          kind: 'HIT',
          attacker: e.attacker,
          defender: e.defender,
          damage: e.damage,
          label: e.label,
          comboCount: e.comboCount,
          buzzer: e.buzzer,
          atMs: e.atMs,
        });
      case 'BLOCK':
        return toAll('round:result', {
          ...this.snapshot(),
          kind: 'BLOCK',
          attacker: e.attacker,
          blocker: e.blocker,
          damage: e.damage,
          atMs: e.atMs,
        });
      case 'WRONG':
        return toAll('round:result', {
          ...this.snapshot(),
          kind: 'WRONG',
          side: e.side,
          lockoutUntilMs: e.lockoutUntil,
          atMs: e.atMs,
        });
      case 'DISCONNECTED':
        return toPlayer(opponentOf(e.side), 'opponent:disconnected', { ...this.header(), graceEndsAtMs: e.graceEndsAtMs });
      case 'RECONNECTED':
        return toPlayer(opponentOf(e.side), 'opponent:reconnected', this.header());
      case 'CANCELLED':
        return toAll('match:cancelled', { ...this.header(), reason: e.reason });
      case 'ENDED':
        return toAll('match:end', { ...this.snapshot(), result: e.result });
    }
  }
}
