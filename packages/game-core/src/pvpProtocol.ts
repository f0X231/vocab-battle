import { CHOICES_COUNT } from './constants';
import { createPlayerState } from './battle';
import type { PvpActiveQuestion, PvpAnswerResult, PvpCancelReason, PvpPhase, PvpResult, PvpRoomState } from './pvpRoom';
import type { HitLabel, PendingHit, PlayerSide, PlayerState } from './types';

/**
 * Socket.io contract ของ Online PvP ที่ client และ server ใช้ร่วมกัน — docs/API_SOCKET_EVENTS.md
 * เวลาทุกตัวเป็น server clock (epoch ms); client เทียบจาก serverNowMs
 */

// ---------- client → server ----------

export interface QueueJoinPayload {
  characterId: string;
}
export interface MatchRefPayload {
  matchId: string;
}
export interface RoundAnswerPayload extends MatchRefPayload {
  questionId: string;
  choiceIndex: number;
}

export type PvpErrorCode =
  | 'INVALID_PAYLOAD'
  | 'ALREADY_IN_MATCH'
  | 'NOT_IN_MATCH'
  | 'VOCAB_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export type PvpAck<T = object> = ({ ok: true } & T) | { ok: false; error: { code: PvpErrorCode; message: string } };
export type PvpAckFn<T = object> = (res: PvpAck<T>) => void;

export interface PvpClientToServerEvents {
  'queue:join': (payload: QueueJoinPayload, ack?: PvpAckFn) => void;
  /** removed = false: ไม่ได้อยู่ในคิวแล้ว (เช่นเพิ่งจับคู่ได้ → จะได้ match:found) */
  'queue:leave': (ack?: PvpAckFn<{ removed: boolean }>) => void;
  'room:ready': (payload: MatchRefPayload, ack?: PvpAckFn) => void;
  'round:answer': (payload: RoundAnswerPayload, ack?: PvpAckFn<{ answer: PvpAnswerResult }>) => void;
  'match:leave': (payload: MatchRefPayload, ack?: PvpAckFn) => void;
}

// ---------- server → client ----------

export interface PublicPvpPlayer extends PlayerState {
  nickname: string;
  characterId: string;
  connected: boolean;
}

/** สถานะห้องที่เปิดเผยได้ — ไม่มี userId, คำถาม หรือเฉลย */
export interface PublicPvpState {
  phase: PvpPhase;
  startsAtMs: number | null;
  endsAtMs: number | null;
  pendingHit: Pick<PendingHit, 'attacker' | 'resolvesAtMs'> | null;
  p1: PublicPvpPlayer;
  p2: PublicPvpPlayer;
}

export type PublicPvpQuestion = Pick<
  PvpActiveQuestion,
  'questionId' | 'wordEn' | 'partOfSpeech' | 'level' | 'choices' | 'issuedAtMs'
>;

interface PvpMessage {
  matchId: string;
  serverNowMs: number;
}
interface PvpStateMessage extends PvpMessage {
  state: PublicPvpState;
}

export type RoundResultPayload = PvpStateMessage & { atMs: number } & (
    | {
        kind: 'HIT';
        attacker: PlayerSide;
        defender: PlayerSide;
        damage: number;
        label: HitLabel;
        comboCount: number;
        /** hit ที่ค้างตอนหมดเวลาแล้วลงที่ endsAtMs */
        buzzer: boolean;
      }
    | { kind: 'BLOCK'; attacker: PlayerSide; blocker: PlayerSide; damage: Record<PlayerSide, number> }
    | { kind: 'WRONG'; side: PlayerSide; lockoutUntilMs: number }
  );

export interface PvpServerToClientEvents {
  'match:found': (p: PvpStateMessage & { side: PlayerSide; readyDeadlineMs: number }) => void;
  'match:cancelled': (p: PvpMessage & { reason: PvpCancelReason | 'INTERNAL_ERROR' }) => void;
  /** พร้อมทั้งคู่: เวลาเริ่มเดินที่ state.startsAtMs */
  'match:start': (p: PvpStateMessage) => void;
  /** เชื่อมต่อกลับเข้าห้องเดิม */
  'match:resume': (p: PvpStateMessage & { side: PlayerSide; question: PublicPvpQuestion | null }) => void;
  /** ส่งเฉพาะเจ้าของคำถาม */
  'round:question': (p: PvpMessage & { question: PublicPvpQuestion }) => void;
  /** ตอบถูกแล้ว กำลังชาร์จ — ดาเมจลงที่ resolvesAtMs ถ้าไม่ถูก BLOCK */
  'round:pending': (p: PvpStateMessage & { attacker: PlayerSide; resolvesAtMs: number }) => void;
  'round:result': (p: RoundResultPayload) => void;
  'match:end': (p: PvpStateMessage & { result: PvpResult }) => void;
  'opponent:disconnected': (p: PvpMessage & { graceEndsAtMs: number }) => void;
  'opponent:reconnected': (p: PvpMessage) => void;
  /** บัญชีเดียวกันเชื่อมต่อจากที่อื่น — socket นี้กำลังถูกตัด */
  'session:replaced': () => void;
}

export function toPublicPvpState(room: PvpRoomState): PublicPvpState {
  const { match } = room;
  const player = (side: PlayerSide): PublicPvpPlayer => ({
    ...(match?.[side] ?? createPlayerState()),
    nickname: room.players[side].nickname,
    characterId: room.players[side].characterId,
    connected: room.players[side].graceEndsAtMs === null,
  });
  return {
    phase: room.phase,
    startsAtMs: match?.startedAtMs ?? null,
    endsAtMs: match?.endsAtMs ?? null,
    pendingHit: match?.pendingHit
      ? { attacker: match.pendingHit.attacker, resolvesAtMs: match.pendingHit.resolvesAtMs }
      : null,
    p1: player('p1'),
    p2: player('p2'),
  };
}

/** เลือก field ทีละตัว เพื่อไม่ให้เฉลยหลุดไปเมื่อมีการเพิ่ม field */
export function toPublicPvpQuestion(q: PvpActiveQuestion): PublicPvpQuestion {
  return {
    questionId: q.questionId,
    wordEn: q.wordEn,
    partOfSpeech: q.partOfSpeech,
    level: q.level,
    choices: q.choices,
    issuedAtMs: q.issuedAtMs,
  };
}

// ---------- validation (payload จาก client เชื่อไม่ได้) — คืน null เมื่อรูปไม่ถูกต้อง ----------

/** ตรวจแค่รูปแบบ: รายชื่อตัวละครอยู่ฝั่ง client ซึ่งใช้ตัว default เมื่อไม่รู้จัก id */
const CHARACTER_ID = /^char-\d{2}$/;
const MAX_ID_LENGTH = 64;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_ID_LENGTH;

export function parseQueueJoin(input: unknown): QueueJoinPayload | null {
  if (!isRecord(input) || typeof input.characterId !== 'string' || !CHARACTER_ID.test(input.characterId)) return null;
  return { characterId: input.characterId };
}

export function parseMatchRef(input: unknown): MatchRefPayload | null {
  return isRecord(input) && isId(input.matchId) ? { matchId: input.matchId } : null;
}

export function parseRoundAnswer(input: unknown): RoundAnswerPayload | null {
  if (!isRecord(input) || !isId(input.matchId) || !isId(input.questionId)) return null;
  const { choiceIndex } = input;
  if (typeof choiceIndex !== 'number' || !Number.isInteger(choiceIndex)) return null;
  if (choiceIndex < 0 || choiceIndex >= CHOICES_COUNT) return null;
  return { matchId: input.matchId, questionId: input.questionId, choiceIndex };
}
