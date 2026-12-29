import { BLOCK_WINDOW_MS, MATCH_DURATION_SEC, MAX_HP, WRONG_LOCKOUT_MS, createSeededRng } from '@vocab-battle/game-core';
import {
  DIFFICULTY_LEVEL_RANGES,
  STARTER_VOCAB,
  filterVocabByDifficulty,
  startLevelForDifficulty,
} from '../../../services/vocab';
import {
  BOT_PROFILES,
  type BotProfile,
  answerAsPlayer,
  botAccuracy,
  canAnswer,
  createDeck,
  drawQuestion,
  feedbackForEvent,
  maybeCounter,
  planBotAnswer,
  startSoloBattle,
  stepSoloBattle,
  type SoloBattleState,
} from '..';

const T0 = 10_000;
/** bot ที่ไม่ตอบเลย — ใช้ทดสอบฝั่งผู้เล่นแบบ deterministic (เริ่มที่ L1) */
const IDLE_BOT: BotProfile = { ...BOT_PROFILES.VERY_EASY, minDelayMs: 1e9, maxDelayMs: 1e9, counterChance: 0 };

const start = (bot: BotProfile = IDLE_BOT, seed = 42) => startSoloBattle({ vocab: STARTER_VOCAB, nowMs: T0, seed, bot });
const correctOf = (s: SoloBattleState) => s.active.p1.question.correctIndex;
const wrongOf = (s: SoloBattleState) => (correctOf(s) + 1) % 4;
const types = (s: SoloBattleState) => s.log.map((l) => l.event.type);

/** ผู้เล่นตอบถูกที่ t แล้วเดินเวลาให้ hit ลง */
function landPlayerHit(s: SoloBattleState, t: number) {
  const a = answerAsPlayer(s, correctOf(s), t);
  return stepSoloBattle(a, t + BLOCK_WINDOW_MS);
}

describe('starter vocab', () => {
  it('has 240 words = 5 levels × 4 POS × 12, unique ids, unique wordEn across levels, and unique meanings per (level, POS)', () => {
    expect(STARTER_VOCAB).toHaveLength(240);
    expect(new Set(STARTER_VOCAB.map((v) => v.id)).size).toBe(240);
    expect(new Set(STARTER_VOCAB.map((v) => v.wordEn.toLowerCase())).size).toBe(240);
    const groups = new Map<string, Set<string>>();
    for (const v of STARTER_VOCAB) {
      const key = `${v.difficultyLevel}-${v.partOfSpeech}`;
      groups.set(key, (groups.get(key) ?? new Set()).add(v.meaningTh));
    }
    expect(groups.size).toBe(20);
    for (const meanings of groups.values()) expect(meanings.size).toBe(12);
  });
});

describe('difficulty filtering (5 tiers)', () => {
  it.each([
    ['VERY_EASY', 1, 1, 1],
    ['EASY', 2, 2, 2],
    ['NORMAL', 3, 3, 3],
    ['HARD', 4, 4, 4],
    ['VERY_HARD', 5, 5, 5],
  ] as const)('%s starts at L%i and keeps drawn questions within L%i..L%i', (diff, expectedStart, minL, maxL) => {
    expect(startLevelForDifficulty(diff)).toBe(expectedStart);
    expect(DIFFICULTY_LEVEL_RANGES[diff]).toEqual([minL, maxL]);

    const s = startSoloBattle({ vocab: STARTER_VOCAB, nowMs: T0, seed: 11, bot: BOT_PROFILES[diff] });
    expect(s.active.p1.question.level).toBe(expectedStart);

    const rng = createSeededRng(77);
    let deck = createDeck(STARTER_VOCAB, diff);
    for (const reqLevel of [1, 2, 3, 4, 5]) {
      for (let i = 0; i < 6; i++) {
        const r = drawQuestion(deck, 'p1', reqLevel, rng);
        deck = r.deck;
        expect(r.question.level).toBeGreaterThanOrEqual(minL);
        expect(r.question.level).toBeLessThanOrEqual(maxL);
        expect(r.question.choices).toHaveLength(4);
        expect(new Set(r.question.choices).size).toBe(4);
      }
    }
  });

  it('falls back to full pool if a small custom pack has fewer than minItems in range', () => {
    const small = STARTER_VOCAB.filter((v) => v.difficultyLevel === 1).slice(0, 6);
    expect(filterVocabByDifficulty(small, 'VERY_HARD')).toBe(small);
  });
});

describe('question deck', () => {
  it('draws 4 unique Thai choices with the real answer, at the requested level and same POS', () => {
    const rng = createSeededRng(1);
    let deck = createDeck(STARTER_VOCAB);
    for (let level = 1; level <= 5; level++) {
      for (let i = 0; i < 20; i++) {
        const r = drawQuestion(deck, 'p1', level, rng);
        deck = r.deck;
        const q = r.question;
        const answer = STARTER_VOCAB.find((v) => v.id === q.vocabId)!;
        expect(q.level).toBe(level);
        expect(q.choices).toHaveLength(4);
        expect(new Set(q.choices).size).toBe(4);
        expect(q.choices[q.correctIndex]).toBe(answer.meaningTh);
        for (const c of q.choices) {
          const owner = STARTER_VOCAB.find((v) => v.meaningTh === c && v.partOfSpeech === answer.partOfSpeech);
          expect(owner).toBeDefined();
        }
      }
    }
  });

  it('does not repeat a word within the recent window for the same side', () => {
    const rng = createSeededRng(2);
    let deck = createDeck(STARTER_VOCAB);
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      const r = drawQuestion(deck, 'p1', 1, rng);
      deck = r.deck;
      seen.push(r.question.vocabId);
    }
    expect(new Set(seen).size).toBe(8);
  });
});

describe('bot controller', () => {
  it('accuracy drops with question level and stays within [min, max]', () => {
    const p = BOT_PROFILES.NORMAL;
    const acc = [1, 2, 3, 4, 5].map((l) => botAccuracy(p, l));
    expect(acc).toEqual([...acc].sort((a, b) => b - a));
    for (const a of acc) expect(a).toBeGreaterThanOrEqual(p.minAccuracy);
    expect(botAccuracy({ ...p, baseAccuracy: 2 }, 1)).toBe(p.maxAccuracy);
  });

  it('plans within the delay range; a wrong plan never picks the correct index', () => {
    const rng = createSeededRng(3);
    const deck = createDeck(STARTER_VOCAB);
    const p = { ...BOT_PROFILES.NORMAL, baseAccuracy: 0.5, minAccuracy: 0.5, maxAccuracy: 0.5 };
    let wrong = 0;
    for (let i = 0; i < 200; i++) {
      const { question } = drawQuestion(deck, 'p2', 3, rng);
      const plan = planBotAnswer(p, question, 1000, rng);
      expect(plan.atMs).toBeGreaterThanOrEqual(1000 + p.minDelayMs);
      expect(plan.atMs).toBeLessThanOrEqual(1000 + p.maxDelayMs);
      expect(plan.correct).toBe(plan.choiceIndex === question.correctIndex);
      if (!plan.correct) wrong++;
    }
    expect(wrong).toBeGreaterThan(50);
    expect(wrong).toBeLessThan(150);
  });

  it('maybeCounter pulls a correct answer inside the block window, never a wrong one', () => {
    const p = { ...BOT_PROFILES.HARD, counterChance: 1 };
    const plan = { questionId: 'q', atMs: 99_999, choiceIndex: 0, correct: true };
    const c = maybeCounter(p, plan, 5000, createSeededRng(4));
    expect(c.atMs - 5000).toBeLessThanOrEqual(BLOCK_WINDOW_MS);
    expect(maybeCounter(p, { ...plan, correct: false }, 5000, createSeededRng(4))).toEqual({ ...plan, correct: false });
  });
});

describe('solo battle flow (game-core state machine)', () => {
  it('start: fresh match, both sides have a level-1 question, bot has a plan', () => {
    const s = start(BOT_PROFILES.VERY_EASY);
    expect(s.match.p1.hp).toBe(MAX_HP);
    expect(s.match.endsAtMs).toBe(T0 + MATCH_DURATION_SEC * 1000);
    expect(s.active.p1.question.level).toBe(1);
    expect(s.active.p2.question.level).toBe(1);
    expect(s.botPlan?.questionId).toBe(s.active.p2.question.id);
    expect(canAnswer(s, 'p1', T0)).toBe(true);
  });

  it('1 HIT (-160) then 2 HIT (-220); attacker waits for resolve before the next question', () => {
    let s = start();
    const q1 = s.active.p1.question.id;
    s = answerAsPlayer(s, correctOf(s), T0 + 1000);
    expect(types(s)).toEqual(['ATTACK_PENDING']);
    expect(s.active.p1.question.id).toBe(q1); // ยังไม่ได้ข้อใหม่ระหว่างชาร์จ
    expect(canAnswer(s, 'p1', T0 + 1100)).toBe(false);

    s = stepSoloBattle(s, T0 + 1000 + BLOCK_WINDOW_MS - 1);
    expect(s.match.p2.hp).toBe(MAX_HP);
    s = stepSoloBattle(s, T0 + 1000 + BLOCK_WINDOW_MS);
    expect(s.match.p2.hp).toBe(MAX_HP - 160);
    expect(s.log.at(-1)?.event).toMatchObject({ type: 'HIT', damage: 160, label: '1 HIT' });
    expect(s.active.p1.question.id).not.toBe(q1);

    s = landPlayerHit(s, T0 + 3000);
    expect(s.match.p2.hp).toBe(MAX_HP - 160 - 220);
    expect(s.log.at(-1)?.event).toMatchObject({ type: 'HIT', damage: 220, label: '2 HIT', comboCount: 2 });
    expect(s.match.p1.currentLevel).toBe(2); // game-core ไต่ระดับทุก 2 combo
    expect(s.active.p1.question.level).toBe(1); // deck ของ VERY_EASY คงคำศัพท์ไว้ที่ L1 (disjoint)
  });

  it('wrong answer: WRONG + lockout, answer revealed until lockout ends, then a new question', () => {
    let s = start();
    s = landPlayerHit(s, T0 + 1000); // combo 1
    const q = s.active.p1.question.id;
    s = answerAsPlayer(s, wrongOf(s), T0 + 3000);
    expect(s.log.at(-1)?.event).toMatchObject({ type: 'WRONG', side: 'p1', lockoutUntil: T0 + 3000 + WRONG_LOCKOUT_MS });
    expect(s.match.p1.comboCount).toBe(0);
    expect(s.active.p1.answer).toMatchObject({ correct: false });
    expect(canAnswer(s, 'p1', T0 + 3500)).toBe(false);

    s = stepSoloBattle(s, T0 + 3000 + WRONG_LOCKOUT_MS - 1);
    expect(s.active.p1.question.id).toBe(q);
    s = stepSoloBattle(s, T0 + 3000 + WRONG_LOCKOUT_MS);
    expect(s.active.p1.question.id).not.toBe(q);
    expect(canAnswer(s, 'p1', T0 + 3000 + WRONG_LOCKOUT_MS)).toBe(true);
  });

  it('bot counter inside 600ms => BLOCK: no HP loss, both get new questions', () => {
    let s = start({ ...BOT_PROFILES.NORMAL, counterChance: 1, baseAccuracy: 1, minAccuracy: 1, maxAccuracy: 1 });
    expect(s.botPlan?.correct).toBe(true);
    const [q1, q2] = [s.active.p1.question.id, s.active.p2.question.id];

    s = answerAsPlayer(s, correctOf(s), T0 + 500);
    const counterAt = s.botPlan!.atMs;
    expect(counterAt - (T0 + 500)).toBeLessThanOrEqual(BLOCK_WINDOW_MS);

    s = stepSoloBattle(s, counterAt);
    expect(types(s)).toEqual(['ATTACK_PENDING', 'BLOCK']);
    expect([s.match.p1.hp, s.match.p2.hp]).toEqual([MAX_HP, MAX_HP]);
    expect(s.match.pendingHit).toBeNull();
    expect(s.active.p1.question.id).not.toBe(q1);
    expect(s.active.p2.question.id).not.toBe(q2);
  });

  it('player can BLOCK the bot attack within the window; bot hit lands if the player is late', () => {
    const sure = { ...BOT_PROFILES.VERY_EASY, baseAccuracy: 1, minAccuracy: 1, maxAccuracy: 1, counterChance: 0 };
    let s = start(sure);
    const botAt = s.botPlan!.atMs;
    s = stepSoloBattle(s, botAt);
    expect(s.match.pendingHit?.attacker).toBe('p2');

    const blocked = answerAsPlayer(s, correctOf(s), botAt + BLOCK_WINDOW_MS);
    expect(blocked.log.at(-1)?.event.type).toBe('BLOCK');
    expect(blocked.match.p1.hp).toBe(MAX_HP);

    const late = answerAsPlayer(s, correctOf(s), botAt + BLOCK_WINDOW_MS + 1);
    expect(types(late).slice(-2)).toEqual(['HIT', 'ATTACK_PENDING']);
    expect(late.match.p1.hp).toBe(MAX_HP - 160);
    expect(late.match.p1.comboCount).toBe(0);
  });

  it('a wrong bot answer drops its level and it answers again after lockout', () => {
    const never = { ...BOT_PROFILES.NORMAL, baseAccuracy: 0, minAccuracy: 0, maxAccuracy: 0, counterChance: 0 };
    let s = start(never);
    const at = s.botPlan!.atMs;
    s = stepSoloBattle(s, at);
    expect(s.log.at(-1)?.event).toMatchObject({ type: 'WRONG', side: 'p2' });
    expect(s.botPlan).toBeNull();
    s = stepSoloBattle(s, at + WRONG_LOCKOUT_MS);
    expect(s.botPlan?.questionId).toBe(s.active.p2.question.id);
  });

  it('TIME_UP ends the match; later input is ignored', () => {
    let s = start();
    s = landPlayerHit(s, T0 + 1000);
    s = stepSoloBattle(s, s.match.endsAtMs);
    expect(s.match.result).toEqual({ outcome: 'WIN', winner: 'p1', reason: 'TIME_UP', decidedBy: 'HP' });
    expect(answerAsPlayer(s, 0, s.match.endsAtMs + 10)).toBe(s);
    expect(stepSoloBattle(s, s.match.endsAtMs + 10)).toBe(s);
  });

  it('KO: player can knock the bot out before time up', () => {
    let s = start();
    let t = T0 + 1000;
    while (!s.match.result) {
      s = landPlayerHit(s, t);
      t += 1000;
    }
    expect(s.match.result).toMatchObject({ outcome: 'WIN', winner: 'p1', reason: 'KO' });
    expect(s.match.p2.hp).toBe(0);
  });

  it('same seed => same match (deterministic, replayable)', () => {
    const run = () => {
      let s = start(BOT_PROFILES.HARD, 7);
      for (let t = T0; t < T0 + 20_000; t += 50) s = stepSoloBattle(s, t);
      return s;
    };
    expect(run()).toEqual(run());
  });
});

describe('feedback mapping', () => {
  it('HIT => damage number on defender, hit label on attacker', () => {
    const fx = feedbackForEvent({
      type: 'HIT', attacker: 'p1', defender: 'p2', damage: 220, label: '2 HIT', comboCount: 2, defenderHp: 820, atMs: 0, buzzer: false,
    });
    expect(fx.popups).toEqual([
      { side: 'p2', text: '-220', tone: 'damage' },
      { side: 'p1', text: '2 HIT COMBO', tone: 'combo' },
    ]);
    expect(fx.anims).toEqual({ p1: 'attack', p2: 'hit' });
  });

  it('BLOCK and MATCH_END cues', () => {
    expect(
      feedbackForEvent({ type: 'BLOCK', attacker: 'p2', blocker: 'p1', damage: { p1: 0, p2: 0 }, hp: { p1: 1200, p2: 1200 }, atMs: 0 })
        .popups.map((p) => p.text),
    ).toEqual(['BLOCK', 'BLOCK']);
    const end = feedbackForEvent({ type: 'MATCH_END', result: { outcome: 'WIN', winner: 'p2', reason: 'KO', decidedBy: 'KO' }, atMs: 0 });
    expect(end.cues).toEqual(['ko', 'defeat']);
    expect(end.anims).toEqual({ p1: 'ko' });
  });
});
