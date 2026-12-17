import { resolveBlock, resolveHit, applyWrongAnswer, createPlayerState, isLockedOut } from './battle';
import { isBlock } from './combo';
import {
  BLOCK_DAMAGE_MULTIPLIER,
  BLOCK_WINDOW_MS,
  MATCH_DURATION_SEC,
  WRONG_LOCKOUT_MS,
} from './constants';
import type {
  AnswerInput,
  MatchConfig,
  MatchEvent,
  MatchResult,
  MatchState,
  MatchStep,
  PlayerSide,
  PlayerState,
} from './types';

/**
 * ตัดสินผลแมตช์ — GAME_DESIGN.md §3.4
 * @param timeUp true เมื่อหมด MATCH_DURATION_SEC แล้ว
 * @returns null ถ้าแมตช์ยังไม่จบ
 */
export function determineMatchResult(p1: PlayerState, p2: PlayerState, timeUp: boolean): MatchResult | null {
  const p1Ko = p1.hp === 0;
  const p2Ko = p2.hp === 0;
  if (p1Ko && p2Ko) return { outcome: 'DRAW', reason: 'DOUBLE_KO' };
  if (p2Ko) return { outcome: 'WIN', winner: 'p1', reason: 'KO', decidedBy: 'KO' };
  if (p1Ko) return { outcome: 'WIN', winner: 'p2', reason: 'KO', decidedBy: 'KO' };
  if (!timeUp) return null;

  const tiebreakers = [
    ['HP', (p: PlayerState) => p.hp],
    ['MAX_COMBO', (p: PlayerState) => p.maxCombo],
    ['CORRECT_COUNT', (p: PlayerState) => p.correctCount],
  ] as const;

  for (const [decidedBy, score] of tiebreakers) {
    const diff = score(p1) - score(p2);
    if (diff !== 0) {
      return { outcome: 'WIN', winner: diff > 0 ? 'p1' : 'p2', reason: 'TIME_UP', decidedBy };
    }
  }
  return { outcome: 'DRAW', reason: 'TIME_UP' };
}

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  durationMs: MATCH_DURATION_SEC * 1000,
  blockWindowMs: BLOCK_WINDOW_MS,
  blockDamageMultiplier: BLOCK_DAMAGE_MULTIPLIER,
  wrongLockoutMs: WRONG_LOCKOUT_MS,
};

export function opponentOf(side: PlayerSide): PlayerSide {
  return side === 'p1' ? 'p2' : 'p1';
}

/** สร้างแมตช์ใหม่ที่เริ่ม ณ startedAtMs (clock เดียวกับ nowMs ที่จะส่งเข้า tick/submitAnswer) */
export function createMatchState(startedAtMs: number, config: Partial<MatchConfig> = {}): MatchState {
  const cfg: MatchConfig = { ...DEFAULT_MATCH_CONFIG, ...config };
  return {
    config: cfg,
    startedAtMs,
    endsAtMs: startedAtMs + cfg.durationMs,
    p1: createPlayerState(),
    p2: createPlayerState(),
    pendingHit: null,
    result: null,
    endedAtMs: null,
  };
}

/**
 * เดินเวลาไปถึง nowMs — GAME_DESIGN.md §3.5
 * - pendingHit ที่ nowMs >= resolvesAtMs → HIT (ลดเลือด, เช็ก KO)
 * - nowMs >= endsAtMs → TIME_UP (pendingHit ที่ค้างอยู่ถูกตัดสินเป็น HIT ที่ endsAtMs ก่อน)
 */
export function tick(state: MatchState, nowMs: number): MatchStep {
  return advance(state, nowMs, 'inclusive');
}

/**
 * ผู้เล่นส่งคำตอบ — GAME_DESIGN.md §3.5
 * ลำดับ: เดินเวลาก่อน (hit ที่เลย window แล้วจะ resolve ก่อน) → ตรวจสิทธิ์ → ถูก/ผิด
 */
export function submitAnswer(state: MatchState, side: PlayerSide, answer: AnswerInput, nowMs: number): MatchStep {
  // 'exclusive': คำตอบที่มาตรง resolvesAtMs พอดียังนับว่าอยู่ใน window (BLOCK, §3.3 ขอบรวม)
  const pre = advance(state, nowMs, 'exclusive');
  let s = pre.state;
  const events = [...pre.events];
  const reject = (reason: 'MATCH_ENDED' | 'LOCKED_OUT' | 'ATTACK_IN_PROGRESS'): MatchStep => ({
    state: s,
    events: [...events, { type: 'ANSWER_REJECTED', side, reason, atMs: nowMs }],
  });

  if (s.result) return reject('MATCH_ENDED');
  if (isLockedOut(s[side], nowMs)) return reject('LOCKED_OUT');
  if (s.pendingHit?.attacker === side) return reject('ATTACK_IN_PROGRESS');

  if (!answer.correct) {
    const player = applyWrongAnswer(s[side], nowMs, s.config.wrongLockoutMs);
    s = withPlayer(s, side, player);
    events.push({ type: 'WRONG', side, lockoutUntil: player.lockoutUntil, newLevel: player.currentLevel, atMs: nowMs });
    return { state: s, events };
  }

  const pending = s.pendingHit;
  if (pending) {
    // advance('exclusive') ด้านบนรับประกันว่า nowMs <= resolvesAtMs; ถ้าไม่อยู่ใน window แปลว่า clock ย้อนหลัง
    if (!isBlock(pending.startedAtMs, nowMs, s.config.blockWindowMs)) {
      throw new RangeError(`nowMs ${nowMs} is before pending hit window starting at ${pending.startedAtMs}`);
    }
    const attacker = pending.attacker;
    const r = resolveBlock(
      s[attacker],
      pending.questionLevel,
      s[side],
      answer.questionLevel,
      s.config.blockDamageMultiplier,
    );
    s = withPlayer(withPlayer({ ...s, pendingHit: null }, attacker, r.a), side, r.b);
    events.push({
      type: 'BLOCK',
      attacker,
      blocker: side,
      damage: { [attacker]: r.damageToA, [side]: r.damageToB } as Record<PlayerSide, number>,
      hp: { p1: s.p1.hp, p2: s.p2.hp },
      atMs: nowMs,
    });
    return finishIfKo(s, events, nowMs);
  }

  const resolvesAtMs = nowMs + s.config.blockWindowMs;
  s = {
    ...s,
    pendingHit: { attacker: side, questionLevel: answer.questionLevel, startedAtMs: nowMs, resolvesAtMs },
  };
  events.push({ type: 'ATTACK_PENDING', attacker: side, questionLevel: answer.questionLevel, atMs: nowMs, resolvesAtMs });
  return { state: s, events };
}

// ---------------------------------------------------------------------------

function advance(state: MatchState, nowMs: number, boundary: 'inclusive' | 'exclusive'): MatchStep {
  if (state.result) return { state, events: [] };
  let s = state;
  const events: MatchEvent[] = [];

  const pending = s.pendingHit;
  if (pending && pending.resolvesAtMs <= s.endsAtMs) {
    const due = boundary === 'inclusive' ? nowMs >= pending.resolvesAtMs : nowMs > pending.resolvesAtMs;
    if (due) {
      s = landPendingHit(s, events, pending.resolvesAtMs, false);
      const ko = finishIfKo(s, events, pending.resolvesAtMs);
      if (ko.state.result) return ko;
    }
  }

  if (nowMs >= s.endsAtMs) {
    if (s.pendingHit) s = landPendingHit(s, events, s.endsAtMs, true);
    const result = determineMatchResult(s.p1, s.p2, true);
    if (result) {
      s = { ...s, result, endedAtMs: s.endsAtMs };
      events.push({ type: 'MATCH_END', result, atMs: s.endsAtMs });
    }
  }
  return { state: s, events };
}

function landPendingHit(s: MatchState, events: MatchEvent[], atMs: number, buzzer: boolean): MatchState {
  const pending = s.pendingHit;
  if (!pending) return s;
  const attacker = pending.attacker;
  const defender = opponentOf(attacker);
  const r = resolveHit(s[attacker], s[defender], pending.questionLevel);
  events.push({
    type: 'HIT',
    attacker,
    defender,
    damage: r.damage,
    label: r.label,
    comboCount: r.attacker.comboCount,
    defenderHp: r.defender.hp,
    atMs,
    buzzer,
  });
  return withPlayer(withPlayer({ ...s, pendingHit: null }, attacker, r.attacker), defender, r.defender);
}

function finishIfKo(s: MatchState, events: MatchEvent[], atMs: number): MatchStep {
  const result = determineMatchResult(s.p1, s.p2, false);
  if (!result) return { state: s, events };
  return {
    state: { ...s, result, endedAtMs: atMs, pendingHit: null },
    events: [...events, { type: 'MATCH_END', result, atMs }],
  };
}

function withPlayer(s: MatchState, side: PlayerSide, player: PlayerState): MatchState {
  return side === 'p1' ? { ...s, p1: player } : { ...s, p2: player };
}
