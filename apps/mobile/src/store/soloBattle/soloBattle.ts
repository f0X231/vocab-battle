import {
  createMatchState,
  createSeededRng,
  submitAnswer,
  tick,
  type MatchConfig,
  type MatchEvent,
  type MatchState,
  type MatchStep,
  type PlayerSide,
  type Rng,
} from '@vocab-battle/game-core';
import { startLevelForDifficulty, type VocabItem } from '../../services/vocab';
import { maybeCounter, planBotAnswer, type BotPlan, type BotProfile } from './bot';
import { createDeck, drawQuestion, type DeckState, type Question } from './questionDeck';

/**
 * Solo vs Bot session — ห่อ state machine ของ game-core (createMatchState / submitAnswer / tick)
 * เพิ่มเฉพาะสิ่งที่ game-core ไม่รู้จัก: คิวคำถามของแต่ละฝั่ง, Bot, และ log ของ events สำหรับ UI
 * ทุกฟังก์ชันเป็น pure: (state, nowMs) → state ใหม่ — RNG เก็บเป็นตัวเลขใน state
 */

export const PLAYER: PlayerSide = 'p1';
export const BOT: PlayerSide = 'p2';
/** เก็บ events ล่าสุดกี่ตัว (UI อ่านตาม seq) */
export const EVENT_LOG_LIMIT = 40;

export interface SubmittedAnswer {
  choiceIndex: number;
  correct: boolean;
  atMs: number;
}

export interface ActiveQuestion {
  question: Question;
  issuedAtMs: number;
  /** null = ยังไม่ตอบ; ไม่ null = รอ resolve (ตอบถูก) หรือรอหมด lockout (ตอบผิด) ก่อนออกข้อใหม่ */
  answer: SubmittedAnswer | null;
}

export interface LoggedEvent {
  seq: number;
  event: MatchEvent;
}

export interface SoloBattleState {
  match: MatchState;
  deck: DeckState;
  active: Record<PlayerSide, ActiveQuestion>;
  bot: BotProfile;
  botPlan: BotPlan | null;
  rngState: number;
  log: readonly LoggedEvent[];
  nextSeq: number;
}

export interface StartOptions {
  vocab: readonly VocabItem[];
  nowMs: number;
  seed: number;
  bot: BotProfile;
  matchConfig?: Partial<MatchConfig>;
}

// --------------------------------------------------------------------------- rng

function withRng<T>(s: SoloBattleState, fn: (rng: Rng) => T): [T, number] {
  const rng = createSeededRng(s.rngState);
  const out = fn(rng);
  return [out, Math.floor(rng() * 0x100000000)];
}

// --------------------------------------------------------------------------- public API

export function startSoloBattle({ vocab, nowMs, seed, bot, matchConfig }: StartOptions): SoloBattleState {
  const rng = createSeededRng(seed);
  let deck = createDeck(vocab, bot.difficulty);
  const match = createMatchState(nowMs, matchConfig);
  const startLevel = startLevelForDifficulty(bot.difficulty);

  const p1 = drawQuestion(deck, PLAYER, startLevel, rng);
  deck = p1.deck;
  const p2 = drawQuestion(deck, BOT, startLevel, rng);
  deck = p2.deck;

  return {
    match,
    deck,
    active: {
      p1: { question: p1.question, issuedAtMs: nowMs, answer: null },
      p2: { question: p2.question, issuedAtMs: nowMs, answer: null },
    },
    bot,
    botPlan: planBotAnswer(bot, p2.question, nowMs, rng),
    rngState: Math.floor(rng() * 0x100000000),
    log: [],
    nextSeq: 1,
  };
}

/** เรียกจาก game loop (เช่นทุก 50ms): เดินเวลา → ให้ bot ตอบถ้าถึงเวลา → ออกคำถามใหม่ให้ฝั่งที่พร้อม */
export function stepSoloBattle(s: SoloBattleState, nowMs: number): SoloBattleState {
  if (s.match.result) return s;
  let next = appendStep(s, tick(s.match, nowMs));

  const plan = next.botPlan;
  const botQ = next.active[BOT];
  if (!next.match.result && plan && nowMs >= plan.atMs && botQ.question.id === plan.questionId && !botQ.answer) {
    next = submit({ ...next, botPlan: null }, BOT, plan.choiceIndex, nowMs);
  }
  return refreshQuestions(next, nowMs);
}

/** ผู้เล่นกดตัวเลือก — ส่งผ่าน game-core submitAnswer ตัวเดียวกับ bot */
export function answerAsPlayer(s: SoloBattleState, choiceIndex: number, nowMs: number): SoloBattleState {
  if (s.match.result) return s;
  let next = submit(s, PLAYER, choiceIndex, nowMs);

  // ผู้เล่นเพิ่งเปิดการโจมตี → bot อาจสวนให้ทัน BLOCK
  if (next.match.pendingHit?.attacker === PLAYER && next.botPlan && !next.active[BOT].answer) {
    const plan = next.botPlan;
    const [countered, rngState] = withRng(next, (rng) => maybeCounter(next.bot, plan, nowMs, rng));
    next = { ...next, botPlan: countered, rngState };
  }
  return refreshQuestions(next, nowMs);
}

/** ฝั่งนี้กดตอบได้ตอนนี้ไหม (สำหรับ disable ปุ่ม) — game-core จะตรวจซ้ำอีกชั้นตอน submit */
export function canAnswer(s: SoloBattleState, side: PlayerSide, nowMs: number): boolean {
  const m = s.match;
  return (
    !m.result &&
    nowMs < m.endsAtMs &&
    !s.active[side].answer &&
    m.pendingHit?.attacker !== side &&
    nowMs >= m[side].lockoutUntil
  );
}

// --------------------------------------------------------------------------- internals

function appendStep(s: SoloBattleState, step: MatchStep): SoloBattleState {
  if (step.events.length === 0 && step.state === s.match) return s;
  const logged = step.events.map((event, i) => ({ seq: s.nextSeq + i, event }));
  return {
    ...s,
    match: step.state,
    log: logged.length ? [...s.log, ...logged].slice(-EVENT_LOG_LIMIT) : s.log,
    nextSeq: s.nextSeq + logged.length,
  };
}

function submit(s: SoloBattleState, side: PlayerSide, choiceIndex: number, nowMs: number): SoloBattleState {
  const aq = s.active[side];
  if (aq.answer) return s; // ตอบข้อนี้ไปแล้ว
  const correct = choiceIndex === aq.question.correctIndex;
  const step = submitAnswer(s.match, side, { correct, questionLevel: aq.question.level }, nowMs);
  const rejected = step.events.some((e) => e.type === 'ANSWER_REJECTED' && e.side === side);

  let next = appendStep(s, step);
  if (!rejected) {
    next = {
      ...next,
      active: { ...next.active, [side]: { ...aq, answer: { choiceIndex, correct, atMs: nowMs } } },
    };
  }
  return next;
}

/**
 * ออกคำถามใหม่ให้ฝั่งที่ตอบไปแล้วและพร้อม (GAME_DESIGN §3.5 ข้อ 3):
 * - ตอบถูกแล้วกำลังโจมตี → รอ pendingHit ของตัวเอง resolve (ได้ currentLevel ใหม่)
 * - ตอบผิด → รอหมด lockout (ช่วงนี้ UI โชว์เฉลย)
 * - ตอบถูกแล้ว BLOCK → ได้ข้อใหม่ทันที
 */
function refreshQuestions(s: SoloBattleState, nowMs: number): SoloBattleState {
  if (s.match.result) return s;
  let next = s;
  for (const side of [PLAYER, BOT] as const) {
    const aq = next.active[side];
    const ready = aq.answer && next.match.pendingHit?.attacker !== side && nowMs >= next.match[side].lockoutUntil;
    if (!ready) continue;

    const level = next.match[side].currentLevel;
    const [drawn, rngState] = withRng(next, (rng) => {
      const d = drawQuestion(next.deck, side, level, rng);
      const plan = side === BOT ? planBotAnswer(next.bot, d.question, nowMs, rng) : next.botPlan;
      return { ...d, plan };
    });
    next = {
      ...next,
      deck: drawn.deck,
      active: { ...next.active, [side]: { question: drawn.question, issuedAtMs: nowMs, answer: null } },
      botPlan: drawn.plan,
      rngState,
    };
  }
  return next;
}
