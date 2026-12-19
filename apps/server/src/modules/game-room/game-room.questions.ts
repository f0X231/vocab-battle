import {
  InsufficientDistractorsError,
  MAX_DIFFICULTY,
  MIN_DIFFICULTY,
  createQuestionChoices,
  pickDistractors,
  randomInt,
  type PvpActiveQuestion,
  type Rng,
  type VocabCandidate,
} from '@vocab-battle/game-core';

export interface PvpWord extends VocabCandidate {
  wordEn: string;
}

export interface WordPool {
  /** คลังทั้งหมด ใช้สร้างตัวเลือกหลอก */
  all: readonly PvpWord[];
  /** คำที่ถามได้จริง (มีตัวเลือกหลอกครบ) แยกตามระดับ — ทุกระดับมีอย่างน้อย 1 คำ */
  byLevel: ReadonlyMap<number, readonly PvpWord[]>;
}

/** @throws Error ถ้ามีระดับที่ไม่มีคำให้ถาม — ตรวจก่อนเริ่มแมตช์ดีกว่าไปพังกลางแมตช์ */
export function buildWordPool(all: readonly PvpWord[]): WordPool {
  const byLevel = new Map<number, PvpWord[]>();
  for (let level = MIN_DIFFICULTY; level <= MAX_DIFFICULTY; level++) {
    const words = all.filter((w) => w.difficultyLevel === level && hasDistractors(w, all));
    if (words.length === 0) throw new Error(`No playable vocabulary at level ${level}`);
    byLevel.set(level, words);
  }
  return { all, byLevel };
}

function hasDistractors(word: PvpWord, all: readonly PvpWord[]): boolean {
  try {
    pickDistractors(word, all, () => 0);
    return true;
  } catch (err) {
    if (err instanceof InsufficientDistractorsError) return false;
    throw err;
  }
}

/** คลังคำที่โหลดล่าสุด: ใช้ซ้ำภายใน ttlMs และใช้เป็น fallback เมื่อ DB มีปัญหา */
export function createWordPoolCache(load: () => Promise<readonly PvpWord[]>, onStale: (err: unknown) => void, ttlMs = 60_000) {
  let cached: { pool: WordPool; loadedAtMs: number } | null = null;
  return async function getPool(): Promise<WordPool> {
    if (cached && Date.now() - cached.loadedAtMs < ttlMs) return cached.pool;
    try {
      cached = { pool: buildWordPool(await load()), loadedAtMs: Date.now() };
    } catch (err) {
      if (!cached) throw err;
      onStale(err);
    }
    return cached.pool;
  };
}

/** ตัวออกคำถามของผู้เล่นหนึ่งคนในหนึ่งแมตช์ — ไม่ซ้ำคำจนกว่าจะหมดคำในระดับนั้น */
export function createQuestionSource(pool: WordPool, idPrefix: string, rng: Rng) {
  const asked = new Set<string>();
  let lastId: string | null = null;
  let seq = 0;
  return function next(level: number, issuedAtMs: number): PvpActiveQuestion {
    const words = pool.byLevel.get(level) ?? [];
    let choices = words.filter((w) => !asked.has(w.id));
    if (choices.length === 0) {
      for (const w of words) asked.delete(w.id);
      choices = words.length > 1 ? words.filter((w) => w.id !== lastId) : [...words];
    }
    const word = choices[randomInt(rng, choices.length)];
    if (!word) throw new Error(`No playable vocabulary at level ${level}`);
    asked.add(word.id);
    lastId = word.id;
    const set = createQuestionChoices(word, pool.all, rng);
    return {
      questionId: `${idPrefix}-${++seq}`,
      vocabId: word.id,
      wordEn: word.wordEn,
      partOfSpeech: word.partOfSpeech,
      level,
      choices: set.choices,
      correctIndex: set.correctIndex,
      issuedAtMs,
    };
  };
}
