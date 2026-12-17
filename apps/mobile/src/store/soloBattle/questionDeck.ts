import {
  MAX_DIFFICULTY,
  MIN_DIFFICULTY,
  createQuestionChoices,
  randomInt,
  type PlayerSide,
  type Rng,
  type VocabCandidate,
} from '@vocab-battle/game-core';
import type { VocabItem } from '../../services/vocab';

/** คำถาม 1 ข้อของผู้เล่นฝั่งหนึ่ง (Grid 2×2) */
export interface Question {
  id: string;
  vocabId: string;
  wordEn: string;
  partOfSpeech: string;
  /** ระดับของคำ — ส่งเข้า submitAnswer เป็น questionLevel */
  level: number;
  choices: string[];
  correctIndex: number;
}

/** state ของกองคำถาม (immutable) — คิวอิสระของแต่ละฝั่ง */
export interface DeckState {
  pool: readonly VocabItem[];
  /** vocab id ที่เพิ่งถามไปของแต่ละฝั่ง (กันคำซ้ำติดกัน) */
  recent: Record<PlayerSide, readonly string[]>;
  issued: number;
}

/** จำคำล่าสุดกี่คำต่อฝั่ง (แต่ละกลุ่ม level มี 16 คำใน starter) */
export const RECENT_WINDOW = 8;

export function createDeck(pool: readonly VocabItem[]): DeckState {
  if (pool.length === 0) throw new Error('Vocabulary pool is empty');
  return { pool, recent: { p1: [], p2: [] }, issued: 0 };
}

/** หาคำในระดับที่ใกล้ที่สุด ถ้าระดับที่ขอไม่มีคำเลย (คลังที่โหลดจาก server อาจไม่ครบ) */
function wordsNearLevel(pool: readonly VocabItem[], level: number): VocabItem[] {
  for (let d = 0; d <= MAX_DIFFICULTY - MIN_DIFFICULTY; d++) {
    for (const l of d === 0 ? [level] : [level - d, level + d]) {
      const words = pool.filter((v) => v.difficultyLevel === l);
      if (words.length > 0) return words;
    }
  }
  return [...pool];
}

const toCandidate = (v: VocabItem): VocabCandidate => ({
  id: v.id,
  meaningTh: v.meaningTh,
  partOfSpeech: v.partOfSpeech,
  difficultyLevel: v.difficultyLevel,
});

/**
 * สุ่มคำถามข้อถัดไปของ `side` ที่ระดับ `level`
 * ตัวเลือกหลอกมาจาก game-core `createQuestionChoices` (POS เดียวกัน, level เดียวกันก่อน → ±1, ไม่มีความหมายซ้ำ)
 */
export function drawQuestion(
  deck: DeckState,
  side: PlayerSide,
  level: number,
  rng: Rng,
): { deck: DeckState; question: Question } {
  const atLevel = wordsNearLevel(deck.pool, level);
  const recent = new Set(deck.recent[side]);
  const fresh = atLevel.filter((v) => !recent.has(v.id));
  const candidates = fresh.length > 0 ? fresh : atLevel;
  const answer = candidates[randomInt(rng, candidates.length)]!;

  const set = createQuestionChoices(toCandidate(answer), deck.pool.map(toCandidate), rng);
  const issued = deck.issued + 1;
  return {
    deck: {
      ...deck,
      issued,
      recent: { ...deck.recent, [side]: [...deck.recent[side], answer.id].slice(-RECENT_WINDOW) },
    },
    question: {
      id: `q${issued}`,
      vocabId: answer.id,
      wordEn: answer.wordEn,
      partOfSpeech: answer.partOfSpeech,
      level: answer.difficultyLevel,
      choices: set.choices,
      correctIndex: set.correctIndex,
    },
  };
}
