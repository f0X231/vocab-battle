import {
  opponentOf,
  type PlayerSide,
  type PublicPvpQuestion,
  type PublicPvpState,
  type PvpAnswerResult,
  type PvpErrorCode,
  type PvpResult,
  type PvpServerToClientEvents,
  type RoundResultPayload,
} from '@vocab-battle/game-core';
import type { FeedbackEvent, LoggedFeedbackEvent } from '../soloBattle';

/**
 * สถานะ Online PvP ฝั่ง client (pure reducer) — แสดงตามที่ server บอกเท่านั้น ไม่คำนวณดาเมจ/HP/ผลเอง
 *
 * มุมมอง: server กำหนดให้เราเป็น p1 หรือ p2 ก็ได้ แต่บนจอเราอยู่ซ้าย (p1) เสมอ
 * → ทุกอย่างใน state นี้ถูกแปลงเป็น "ฝั่งบนจอ" ตั้งแต่ตอนรับข้อความ
 */
export const ME: PlayerSide = 'p1';
export const OPPONENT: PlayerSide = 'p2';

const EVENT_LOG_LIMIT = 40;

/** connecting = ครั้งแรก, retrying = หลุด/ต่อไม่ได้ กำลังลองใหม่เอง, stopped = ไม่ลองเองแล้ว (token ถูกปฏิเสธ / ถูกแทนที่) */
export type PvpConnection = 'connecting' | 'online' | 'retrying' | 'stopped';
export type PvpStage = 'IDLE' | 'QUEUED' | 'READY' | 'BATTLE' | 'ENDED';

type Message<E extends keyof PvpServerToClientEvents> = Parameters<PvpServerToClientEvents[E]>[0];

export type PvpNotice =
  | PvpErrorCode
  | Message<'match:cancelled'>['reason']
  | 'UNAUTHORIZED'
  | 'SESSION_REPLACED'
  /** กลับมาแล้วแต่ server ไม่มีแมตช์นี้แล้ว */
  | 'MATCH_GONE'
  /** กดออกตอนที่เน็ตหลุดอยู่ */
  | 'LEFT_OFFLINE';

export interface PvpQuestionView {
  question: PublicPvpQuestion;
  /** null = ยังไม่ตอบ; correctIndex = null ระหว่างรอ server ตอบกลับ */
  answer: { choiceIndex: number; correctIndex: number | null } | null;
}

export interface PvpBattleState {
  connection: PvpConnection;
  stage: PvpStage;
  notice: PvpNotice | null;
  matchId: string | null;
  /** true = server ให้เราเป็น p2 */
  flipped: boolean;
  readyDeadlineMs: number;
  readySent: boolean;
  room: PublicPvpState | null;
  /** คำถามล่าสุดของเรา (ค้างไว้โชว์เฉลยจนกว่าข้อใหม่จะมา) */
  question: PvpQuestionView | null;
  opponentGraceEndsAtMs: number | null;
  result: PvpResult | null;
  log: readonly LoggedFeedbackEvent[];
  nextSeq: number;
  /** เปลี่ยนเมื่อ log เริ่มใหม่ (แมตช์ใหม่ / กลับเข้าห้อง) → ล้างแอนิเมชันที่ค้าง */
  logKey: number;
  /** เวลา server − เวลาเครื่อง */
  clockOffsetMs: number;
}

export const INITIAL_PVP_STATE: PvpBattleState = {
  connection: 'connecting',
  stage: 'IDLE',
  notice: null,
  matchId: null,
  flipped: false,
  readyDeadlineMs: 0,
  readySent: false,
  room: null,
  question: null,
  opponentGraceEndsAtMs: null,
  result: null,
  log: [],
  nextSeq: 1,
  logKey: 0,
  clockOffsetMs: 0,
};

type ServerAction = {
  [E in Exclude<keyof PvpServerToClientEvents, 'session:replaced'>]: { type: E; message: Message<E>; nowMs: number };
}[Exclude<keyof PvpServerToClientEvents, 'session:replaced'>];

export type PvpAction =
  | { type: 'connection'; connection: PvpConnection }
  | { type: 'queued' }
  | { type: 'idle'; notice?: PvpNotice }
  | { type: 'readySent' }
  | { type: 'picked'; questionId: string; choiceIndex: number }
  | { type: 'answered'; answer: PvpAnswerResult }
  | ServerAction;

export const isInMatch = (s: PvpBattleState): boolean => s.stage === 'READY' || s.stage === 'BATTLE';

export function pvpReducer(s: PvpBattleState, a: PvpAction): PvpBattleState {
  switch (a.type) {
    case 'connection':
      return s.connection === a.connection ? s : { ...s, connection: a.connection };
    case 'queued':
      return { ...leaveMatch(s), stage: 'QUEUED' };
    case 'idle':
      return { ...leaveMatch(s), notice: a.notice ?? null };
    case 'readySent':
      return { ...s, readySent: true };
    case 'picked':
      return s.question?.question.questionId === a.questionId && !s.question.answer
        ? { ...s, question: { ...s.question, answer: { choiceIndex: a.choiceIndex, correctIndex: null } } }
        : s;
    case 'answered':
      return applyAnswer(s, a.answer);
    case 'match:found':
    case 'match:resume':
      return enterMatch(s, a);
    default:
      // ข้อความของแมตช์ที่ออกมาแล้ว / จบไปแล้ว
      return a.message.matchId === s.matchId && isInMatch(s) ? applyMessage(syncClock(s, a), a) : s;
  }
}

function applyMessage(
  s: PvpBattleState,
  a: Exclude<ServerAction, { type: 'match:found' | 'match:resume' }>,
): PvpBattleState {
  switch (a.type) {
    case 'match:cancelled':
      return { ...leaveMatch(s), notice: a.message.reason };
    case 'match:start':
      return { ...withRoom(s, a.message.state), stage: 'BATTLE' };
    case 'round:question':
      return { ...s, question: { question: a.message.question, answer: null } };
    case 'round:pending':
      return append(withRoom(s, a.message.state), {
        type: 'ATTACK_PENDING',
        attacker: toScreen(s, a.message.attacker),
      });
    case 'round:result':
      return append(withRoom(s, a.message.state), roundEvent(s, a.message));
    case 'match:end': {
      const result = flipResult(s, a.message.result);
      return append(
        { ...withRoom(s, a.message.state), stage: 'ENDED', result, question: null, opponentGraceEndsAtMs: null },
        { type: 'MATCH_END', result },
      );
    }
    case 'opponent:disconnected':
      return { ...s, opponentGraceEndsAtMs: a.message.graceEndsAtMs };
    case 'opponent:reconnected':
      return { ...s, opponentGraceEndsAtMs: null };
  }
}

function enterMatch(s: PvpBattleState, a: Extract<ServerAction, { type: 'match:found' | 'match:resume' }>): PvpBattleState {
  const base: PvpBattleState = {
    ...leaveMatch(s),
    matchId: a.message.matchId,
    flipped: a.message.side === 'p2',
    clockOffsetMs: a.message.serverNowMs - a.nowMs,
  };
  const entered = withRoom(base, a.message.state);
  if (a.type === 'match:found') return { ...entered, stage: 'READY', readyDeadlineMs: a.message.readyDeadlineMs };

  const { question } = a.message;
  const resumed: PvpBattleState = { ...entered, stage: 'BATTLE', question: question && { question, answer: null } };
  const attacker = resumed.room?.pendingHit?.attacker;
  return attacker ? append(resumed, { type: 'ATTACK_PENDING', attacker }) : resumed;
}

/** ล้างทุกอย่างของแมตช์ คงไว้แค่การเชื่อมต่อ */
function leaveMatch(s: PvpBattleState): PvpBattleState {
  return { ...INITIAL_PVP_STATE, connection: s.connection, logKey: s.logKey + 1 };
}

function applyAnswer(s: PvpBattleState, answer: PvpAnswerResult): PvpBattleState {
  const q = s.question;
  if (!q?.answer || q.question.questionId !== answer.questionId) return s;
  if (answer.accepted) {
    return { ...s, question: { ...q, answer: { ...q.answer, correctIndex: answer.correctIndex } } };
  }
  // ยังตอบข้อเดิมได้อีก → ปลดปุ่ม; เหตุผลอื่นแปลว่าข้อนี้จบไปแล้ว รอข้อความถัดไปจาก server
  const retryable = answer.reason === 'NOT_STARTED' || answer.reason === 'LOCKED_OUT';
  return retryable ? { ...s, question: { ...q, answer: null } } : s;
}

/**
 * ข้อความทุกตัวมาช้ากว่าเวลาที่ server ส่งเสมอ ค่าที่มากที่สุดจึงใกล้ความจริงที่สุด (latency น้อยสุด)
 * และรองรับนาฬิกา monotonic ของเครื่องที่หยุดเดินตอนจอดับ
 */
function syncClock(s: PvpBattleState, { message, nowMs }: ServerAction): PvpBattleState {
  const offset = message.serverNowMs - nowMs;
  return offset > s.clockOffsetMs ? { ...s, clockOffsetMs: offset } : s;
}

function append(s: PvpBattleState, event: FeedbackEvent): PvpBattleState {
  return { ...s, log: [...s.log, { seq: s.nextSeq, event }].slice(-EVENT_LOG_LIMIT), nextSeq: s.nextSeq + 1 };
}

// ---------- server side → ฝั่งบนจอ ----------

const toScreen = (s: PvpBattleState, side: PlayerSide): PlayerSide => (s.flipped ? opponentOf(side) : side);

function withRoom(s: PvpBattleState, room: PublicPvpState): PvpBattleState {
  if (!s.flipped) return { ...s, room };
  const pendingHit = room.pendingHit && { ...room.pendingHit, attacker: opponentOf(room.pendingHit.attacker) };
  return { ...s, room: { ...room, p1: room.p2, p2: room.p1, pendingHit } };
}

function flipResult(s: PvpBattleState, result: PvpResult): PvpResult {
  return result.outcome === 'WIN' ? { ...result, winner: toScreen(s, result.winner) } : result;
}

function roundEvent(s: PvpBattleState, r: RoundResultPayload): FeedbackEvent {
  switch (r.kind) {
    case 'HIT':
      return {
        type: 'HIT',
        attacker: toScreen(s, r.attacker),
        defender: toScreen(s, r.defender),
        damage: r.damage,
        label: r.label,
        comboCount: r.comboCount,
        defenderHp: r.state[r.defender].hp,
      };
    case 'BLOCK':
      return {
        type: 'BLOCK',
        attacker: toScreen(s, r.attacker),
        blocker: toScreen(s, r.blocker),
        damage: { [toScreen(s, 'p1')]: r.damage.p1, [toScreen(s, 'p2')]: r.damage.p2 } as Record<PlayerSide, number>,
      };
    case 'WRONG':
      return { type: 'WRONG', side: toScreen(s, r.side) };
  }
}
