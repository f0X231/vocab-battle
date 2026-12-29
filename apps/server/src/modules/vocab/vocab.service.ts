import { createHash, randomInt as cryptoRandomInt } from 'node:crypto';
import {
  InsufficientDistractorsError,
  MAX_DIFFICULTY,
  MIN_DIFFICULTY,
  createQuestionChoices,
  createSeededRng,
  randomInt,
  type Rng,
  type VocabCandidate,
} from '@vocab-battle/game-core';
import { HttpError, notFound } from '../../lib/http-error';
import type { VocabRepository, VocabRow } from './vocab.repository';
import type { QuestionPreview, QuestionQuery, VocabPack } from './vocab.schema';

const toCandidate = (v: VocabRow): VocabCandidate => ({
  id: v.id,
  meaningTh: v.meaningTh,
  partOfSpeech: v.partOfSpeech,
  difficultyLevel: v.difficultyLevel,
});

export interface VocabServiceOptions {
  /** fallback เมื่อ DB ล่ม — คืนคลังคำสำรอง (กรองตาม level ได้) */
  fallbackRows?: () => VocabRow[];
  onFallback?: (err: unknown) => void;
}

export function createVocabService(
  repo: VocabRepository,
  makeRng: () => Rng = () => createSeededRng(cryptoRandomInt(2 ** 31)),
  opts: VocabServiceOptions = {},
) {
  async function listWithFallback(level?: number): Promise<VocabRow[]> {
    try {
      return await repo.list(level);
    } catch (err) {
      if (!opts.fallbackRows) throw err;
      opts.onFallback?.(err);
      const rows = opts.fallbackRows();
      return level === undefined ? rows : rows.filter((r) => r.difficultyLevel === level);
    }
  }

  async function listRangeWithFallback(min: number, max: number): Promise<VocabRow[]> {
    try {
      return await repo.listInLevelRange(min, max);
    } catch (err) {
      if (!opts.fallbackRows) throw err;
      opts.onFallback?.(err);
      return opts.fallbackRows().filter((r) => r.difficultyLevel >= min && r.difficultyLevel <= max);
    }
  }

  return {
    async getPack(level?: number): Promise<VocabPack> {
      const rows = await listWithFallback(level);
      const items = rows.map((v) => ({
        id: v.id,
        wordEn: v.wordEn,
        meaningTh: v.meaningTh,
        partOfSpeech: v.partOfSpeech,
        difficultyLevel: v.difficultyLevel,
        updatedAt: v.updatedAt.toISOString(),
      }));
      const latest = rows.reduce<Date | null>((max, v) => (!max || v.updatedAt > max ? v.updatedAt : max), null);
      // hash ของ (id, updatedAt) ทุกแถว → เปลี่ยนทั้งตอนเพิ่ม/ลบ/แก้ ไม่ใช่แค่ตอนแก้
      const hash = createHash('sha256');
      for (const it of items) hash.update(`${it.id}|${it.updatedAt}\n`);
      return {
        version: hash.digest('hex').slice(0, 16),
        latestUpdatedAt: latest?.toISOString() ?? null,
        count: items.length,
        items,
      };
    },

    /**
     * คำถาม + ตัวเลือก 4 ข้อ + เฉลย — สำหรับ Solo preview / debug เท่านั้น
     * โหมด PvP จริงส่งคำถามผ่าน Socket.io `round:question` และไม่ส่งเฉลยให้ client
     */
    async getQuestion({ level, excludeIds }: QuestionQuery): Promise<QuestionPreview> {
      const pool = await listRangeWithFallback(
        Math.max(MIN_DIFFICULTY, level - 1),
        Math.min(MAX_DIFFICULTY, level + 1),
      );
      const atLevel = pool.filter((v) => v.difficultyLevel === level);
      if (atLevel.length === 0) throw notFound(`No vocabulary at level ${level}`);

      const excluded = new Set(excludeIds);
      const fresh = atLevel.filter((v) => !excluded.has(v.id));
      const excludeFallback = fresh.length === 0;
      const candidates = excludeFallback ? atLevel : fresh;

      const rng = makeRng();
      const answer = candidates[randomInt(rng, candidates.length)]!;
      try {
        const q = createQuestionChoices(toCandidate(answer), pool.map(toCandidate), rng);
        return {
          questionId: answer.id,
          wordEn: answer.wordEn,
          partOfSpeech: answer.partOfSpeech,
          difficultyLevel: answer.difficultyLevel,
          choices: q.choices,
          correctIndex: q.correctIndex,
          excludeFallback,
        };
      } catch (err) {
        if (err instanceof InsufficientDistractorsError) {
          throw new HttpError(503, 'INSUFFICIENT_DISTRACTORS', `Not enough vocabulary to build choices for "${answer.wordEn}"`);
        }
        throw err;
      }
    },
  };
}

export type VocabService = ReturnType<typeof createVocabService>;
