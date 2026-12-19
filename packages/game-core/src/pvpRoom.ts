import { isLockedOut } from './battle';
import { PVP_COUNTDOWN_MS, PVP_DISCONNECT_GRACE_MS, PVP_READY_TIMEOUT_MS } from './constants';
import { createMatchState, opponentOf, submitAnswer, tick } from './match';
import type { AnswerRejectReason, MatchConfig, MatchEvent, MatchResult, MatchState, MatchStep, PlayerSide } from './types';

/**
 * ห้อง Online PvP เป็น pure state machine — GAME_DESIGN.md §3.6
 * ครอบ match reducer (§3.5) ด้วย ready / countdown / คำถามของแต่ละฝั่ง / การหลุดและออกจากห้อง
 * ผู้เรียก (server) รับผิดชอบ clock, timer, การสุ่มคำถาม และการส่ง event ออกไป
 */
export type PvpPhase = 'READY' | 'COUNTDOWN' | 'PLAYING' | 'ENDED' | 'CANCELLED';

export type PvpResult =
  | MatchResult
  | { outcome: 'WIN'; winner: PlayerSide; reason: 'FORFEIT' | 'DISCONNECT' }
  | { outcome: 'DRAW'; reason: 'ABANDONED' };

export type PvpCancelReason = 'READY_TIMEOUT' | 'PLAYER_LEFT';

export interface PvpConfig {
  readyTimeoutMs: number;
  countdownMs: number;
  disconnectGraceMs: number;
  match: Partial<MatchConfig>;
}

export const DEFAULT_PVP_CONFIG: PvpConfig = {
  readyTimeoutMs: PVP_READY_TIMEOUT_MS,
  countdownMs: PVP_COUNTDOWN_MS,
  disconnectGraceMs: PVP_DISCONNECT_GRACE_MS,
  match: {},
};

export interface PvpPlayerInfo {
  userId: string;
  nickname: string;
  characterId: string;
}

export interface PvpPlayer extends PvpPlayerInfo {
  ready: boolean;
  /** null = เชื่อมต่ออยู่, ตัวเลข = เวลาที่จะถูกปรับแพ้ถ้ายังไม่กลับมา */
  graceEndsAtMs: number | null;
}

/** คำถามที่ออกให้ผู้เล่นแล้วและยังไม่ได้ตอบ — มีเฉลย ห้ามส่งให้ client ทั้งก้อน */
export interface PvpActiveQuestion {
  questionId: string;
  vocabId: string;
  wordEn: string;
  partOfSpeech: string;
  level: number;
  choices: string[];
  correctIndex: number;
  issuedAtMs: number;
}

export interface PvpRoomState {
  matchId: string;
  config: PvpConfig;
  phase: PvpPhase;
  readyDeadlineMs: number;
  players: Record<PlayerSide, PvpPlayer>;
  /** null จนกว่าจะพร้อมทั้งคู่ */
  match: MatchState | null;
  questions: Record<PlayerSide, PvpActiveQuestion | null>;
  /** เวลาที่ต้องออกคำถามข้อถัดไป; null = ยังไม่ต้องออก */
  questionDueAtMs: Record<PlayerSide, number | null>;
  result: PvpResult | null;
}

export type PvpRoomEvent =
  | Exclude<MatchEvent, { type: 'ANSWER_REJECTED' } | { type: 'MATCH_END' }>
  | { type: 'COUNTDOWN'; startsAtMs: number; endsAtMs: number }
  | { type: 'STARTED'; atMs: number }
  | { type: 'DISCONNECTED'; side: PlayerSide; graceEndsAtMs: number }
  | { type: 'RECONNECTED'; side: PlayerSide }
  | { type: 'CANCELLED'; reason: PvpCancelReason; atMs: number }
  | { type: 'ENDED'; result: PvpResult; atMs: number };

export interface PvpStep {
  room: PvpRoomState;
  events: PvpRoomEvent[];
}

export type PvpAnswerRejectReason = AnswerRejectReason | 'NOT_STARTED' | 'STALE_QUESTION';

export type PvpAnswerResult =
  | { accepted: true; questionId: string; correct: boolean; correctIndex: number; lockoutUntilMs: number | null }
  | { accepted: false; questionId: string; reason: PvpAnswerRejectReason };

export interface PvpAnswerStep extends PvpStep {
  answer: PvpAnswerResult;
}

const SIDES: readonly PlayerSide[] = ['p1', 'p2'];

export function createPvpRoom(
  matchId: string,
  players: Record<PlayerSide, PvpPlayerInfo>,
  nowMs: number,
  config: Partial<PvpConfig> = {},
): PvpRoomState {
  if (players.p1.userId === players.p2.userId) throw new RangeError('A player cannot be matched with themselves');
  const cfg = { ...DEFAULT_PVP_CONFIG, ...config };
  return {
    matchId,
    config: cfg,
    phase: 'READY',
    readyDeadlineMs: nowMs + cfg.readyTimeoutMs,
    players: {
      p1: { ...players.p1, ready: false, graceEndsAtMs: null },
      p2: { ...players.p2, ready: false, graceEndsAtMs: null },
    },
    match: null,
    questions: { p1: null, p2: null },
    questionDueAtMs: { p1: null, p2: null },
    result: null,
  };
}

export function isPvpRoomOver(room: PvpRoomState): boolean {
  return room.phase === 'ENDED' || room.phase === 'CANCELLED';
}

/** เดินเวลาไปถึง nowMs: ready timeout, เริ่มแมตช์, HIT ที่ครบ window, หมดเวลา, grace หมด — ตามลำดับเวลาจริง */
export function advancePvpRoom(room: PvpRoomState, nowMs: number): PvpStep {
  return advance(room, (deadline) => deadline <= nowMs);
}

/** ผู้เล่นกดพร้อม; ครบทั้งคู่ → COUNTDOWN */
export function markPvpReady(room: PvpRoomState, side: PlayerSide, nowMs: number): PvpStep {
  const pre = advancePvpRoom(room, nowMs);
  if (pre.room.phase !== 'READY') return pre;
  const next = withPvpPlayer(pre.room, side, { ready: true });
  if (!next.players.p1.ready || !next.players.p2.ready) return { room: next, events: pre.events };
  const match = createMatchState(nowMs + next.config.countdownMs, next.config.match);
  return {
    room: { ...next, phase: 'COUNTDOWN', match },
    events: [...pre.events, { type: 'COUNTDOWN', startsAtMs: match.startedAtMs, endsAtMs: match.endsAtMs }],
  };
}

export function disconnectPvpPlayer(room: PvpRoomState, side: PlayerSide, nowMs: number): PvpStep {
  const pre = advancePvpRoom(room, nowMs);
  if (isPvpRoomOver(pre.room) || pre.room.players[side].graceEndsAtMs !== null) return pre;
  if (pre.room.phase === 'READY') return cancel(pre, 'PLAYER_LEFT', nowMs);
  const graceEndsAtMs = nowMs + pre.room.config.disconnectGraceMs;
  return {
    room: withPvpPlayer(pre.room, side, { graceEndsAtMs }),
    events: [...pre.events, { type: 'DISCONNECTED', side, graceEndsAtMs }],
  };
}

export function reconnectPvpPlayer(room: PvpRoomState, side: PlayerSide, nowMs: number): PvpStep {
  const pre = advancePvpRoom(room, nowMs);
  if (isPvpRoomOver(pre.room) || pre.room.players[side].graceEndsAtMs === null) return pre;
  return {
    room: withPvpPlayer(pre.room, side, { graceEndsAtMs: null }),
    events: [...pre.events, { type: 'RECONNECTED', side }],
  };
}

/** กดออกจากห้องเอง: ก่อนเริ่ม = ยกเลิก, หลังพร้อมทั้งคู่ = แพ้ทันที */
export function leavePvpRoom(room: PvpRoomState, side: PlayerSide, nowMs: number): PvpStep {
  const pre = advancePvpRoom(room, nowMs);
  if (isPvpRoomOver(pre.room)) return pre;
  if (pre.room.phase === 'READY') return cancel(pre, 'PLAYER_LEFT', nowMs);
  return end(pre, { outcome: 'WIN', winner: opponentOf(side), reason: 'FORFEIT' }, nowMs);
}

/** ฝั่งที่ถึงเวลาออกคำถามข้อใหม่ */
export function pvpQuestionsDue(room: PvpRoomState, nowMs: number): PlayerSide[] {
  if (room.phase !== 'PLAYING') return [];
  return SIDES.filter((side) => {
    const due = room.questionDueAtMs[side];
    return due !== null && due <= nowMs;
  });
}

export function issuePvpQuestion(room: PvpRoomState, side: PlayerSide, question: PvpActiveQuestion): PvpRoomState {
  if (room.phase !== 'PLAYING' || room.questionDueAtMs[side] === null) {
    throw new RangeError(`No question is due for ${side}`);
  }
  return {
    ...room,
    questions: { ...room.questions, [side]: question },
    questionDueAtMs: { ...room.questionDueAtMs, [side]: null },
  };
}

/** ตรวจคำตอบกับเฉลยที่ server ถืออยู่ แล้วส่งต่อให้ match reducer */
export function submitPvpAnswer(
  room: PvpRoomState,
  side: PlayerSide,
  { questionId, choiceIndex }: { questionId: string; choiceIndex: number },
  nowMs: number,
): PvpAnswerStep {
  // '<' : คำตอบที่มาตรง resolvesAtMs พอดียังเป็น BLOCK ได้ (§3.5 ข้อ 4) — submitAnswer จัดการขอบเวลานี้เอง
  const pre = advance(room, (deadline) => deadline < nowMs);
  const reject = (step: PvpStep, reason: PvpAnswerRejectReason): PvpAnswerStep => ({
    ...step,
    answer: { accepted: false, questionId, reason },
  });

  const { match, phase } = pre.room;
  if (isPvpRoomOver(pre.room)) return reject(pre, 'MATCH_ENDED');
  if (phase !== 'PLAYING' || !match) return reject(pre, 'NOT_STARTED');

  const question = pre.room.questions[side];
  if (!question || question.questionId !== questionId) {
    if (match.pendingHit?.attacker === side) return reject(pre, 'ATTACK_IN_PROGRESS');
    return reject(pre, isLockedOut(match[side], nowMs) ? 'LOCKED_OUT' : 'STALE_QUESTION');
  }

  const correct = choiceIndex === question.correctIndex;
  const step = submitAnswer(match, side, { correct, questionLevel: question.level }, nowMs);
  const rejected = step.events.find((e) => e.type === 'ANSWER_REJECTED');
  if (rejected) return reject(applyMatchStep(pre, step), rejected.reason);

  const answered: PvpStep = { ...pre, room: { ...pre.room, questions: { ...pre.room.questions, [side]: null } } };
  return {
    ...applyMatchStep(answered, step),
    answer: {
      accepted: true,
      questionId,
      correct,
      correctIndex: question.correctIndex,
      lockoutUntilMs: correct ? null : step.state[side].lockoutUntil,
    },
  };
}

/** เวลาถัดไปที่ผู้เรียกต้องกลับมา advance หรือออกคำถาม; null = ห้องจบแล้ว */
export function nextPvpDeadline(room: PvpRoomState): number | null {
  const due = room.phase === 'PLAYING' ? SIDES.map((s) => room.questionDueAtMs[s]) : [];
  return earliest([nextTransition(room), ...due]);
}

// ---------------------------------------------------------------------------

function earliest(times: readonly (number | null)[]): number | null {
  const known = times.filter((t): t is number => t !== null);
  return known.length > 0 ? Math.min(...known) : null;
}

function nextMatchDeadline(match: MatchState): number {
  return Math.min(match.pendingHit?.resolvesAtMs ?? match.endsAtMs, match.endsAtMs);
}

function nextTransition(room: PvpRoomState): number | null {
  if (isPvpRoomOver(room)) return null;
  if (!room.match) return room.readyDeadlineMs;
  return earliest([
    room.phase === 'COUNTDOWN' ? room.match.startedAtMs : nextMatchDeadline(room.match),
    room.players.p1.graceEndsAtMs,
    room.players.p2.graceEndsAtMs,
  ]);
}

function advance(room: PvpRoomState, isDue: (deadlineMs: number) => boolean): PvpStep {
  let step: PvpStep = { room, events: [] };
  for (;;) {
    const deadline = nextTransition(step.room);
    if (deadline === null || !isDue(deadline)) return step;
    step = fire(step, deadline);
  }
}

/** ประมวลผลหนึ่ง transition ที่เวลา atMs — แต่ละครั้งต้องทำให้ nextTransition เดินหน้าเสมอ */
function fire(step: PvpStep, atMs: number): PvpStep {
  const { room, events } = step;
  const { match } = room;
  if (!match) return cancel(step, 'READY_TIMEOUT', atMs);

  if (room.phase === 'COUNTDOWN' && match.startedAtMs <= atMs) {
    return {
      room: { ...room, phase: 'PLAYING', questionDueAtMs: { p1: match.startedAtMs, p2: match.startedAtMs } },
      events: [...events, { type: 'STARTED', atMs: match.startedAtMs }],
    };
  }
  if (room.phase === 'PLAYING' && nextMatchDeadline(match) <= atMs) return applyMatchStep(step, tick(match, atMs));

  const loser = SIDES.find((s) => room.players[s].graceEndsAtMs === atMs) as PlayerSide;
  const winner = opponentOf(loser);
  return end(
    step,
    room.players[winner].graceEndsAtMs === null
      ? { outcome: 'WIN', winner, reason: 'DISCONNECT' }
      : { outcome: 'DRAW', reason: 'ABANDONED' },
    atMs,
  );
}

function applyMatchStep(prev: PvpStep, { state, events }: MatchStep): PvpStep {
  const due = { ...prev.room.questionDueAtMs };
  const out: PvpRoomEvent[] = [...prev.events];
  let finished: { result: MatchResult; atMs: number } | null = null;
  for (const e of events) {
    switch (e.type) {
      case 'ANSWER_REJECTED':
        continue;
      case 'MATCH_END':
        finished = e;
        continue;
      case 'HIT':
        due[e.attacker] = e.atMs;
        break;
      case 'BLOCK':
        due.p1 = e.atMs;
        due.p2 = e.atMs;
        break;
      case 'WRONG':
        due[e.side] = e.lockoutUntil;
        break;
      case 'ATTACK_PENDING':
        break;
    }
    out.push(e);
  }
  const step: PvpStep = { room: { ...prev.room, match: state, questionDueAtMs: due }, events: out };
  return finished ? end(step, finished.result, finished.atMs) : step;
}

function end({ room, events }: PvpStep, result: PvpResult, atMs: number): PvpStep {
  return {
    room: { ...close(room), phase: 'ENDED', result },
    events: [...events, { type: 'ENDED', result, atMs }],
  };
}

function cancel({ room, events }: PvpStep, reason: PvpCancelReason, atMs: number): PvpStep {
  return { room: { ...close(room), phase: 'CANCELLED' }, events: [...events, { type: 'CANCELLED', reason, atMs }] };
}

/** ห้องปิดแล้วต้องไม่มีคำถามหรือ hit ค้าง */
function close(room: PvpRoomState): PvpRoomState {
  return {
    ...room,
    match: room.match && { ...room.match, pendingHit: null },
    questions: { p1: null, p2: null },
    questionDueAtMs: { p1: null, p2: null },
  };
}

function withPvpPlayer(room: PvpRoomState, side: PlayerSide, patch: Partial<PvpPlayer>): PvpRoomState {
  return { ...room, players: { ...room.players, [side]: { ...room.players[side], ...patch } } };
}
