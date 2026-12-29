import { createSeededRng } from '@vocab-battle/game-core';
import { describe, expect, it } from 'vitest';
import { loadFallbackVocabRows } from './vocab.fallback';
import type { VocabRepository, VocabRow } from './vocab.repository';
import { QuestionQuery } from './vocab.schema';
import { createVocabService } from './vocab.service';

// คลังจำลอง: 3 level × 2 POS × 4 คำ (ความหมายไม่ซ้ำ)
const ROWS: VocabRow[] = [1, 2, 3].flatMap((level) =>
  (['NOUN', 'VERB'] as const).flatMap((pos) =>
    [0, 1, 2, 3].map((i) => ({
      id: `L${level}-${pos}-${i}`,
      wordEn: `w${level}${pos}${i}`,
      meaningTh: `ความหมาย ${level}-${pos}-${i}`,
      partOfSpeech: pos,
      difficultyLevel: level,
      updatedAt: new Date(Date.UTC(2026, 11, level)),
    })),
  ),
);

const repoOf = (rows: VocabRow[]): VocabRepository => ({
  list: async (level) => rows.filter((r) => level === undefined || r.difficultyLevel === level),
  listInLevelRange: async (min, max) => rows.filter((r) => r.difficultyLevel >= min && r.difficultyLevel <= max),
});

const svc = (rows = ROWS, seed = 7) => createVocabService(repoOf(rows), () => createSeededRng(seed));

describe('QuestionQuery', () => {
  it('defaults level=1, splits/dedupes/trims excludeIds', () => {
    expect(QuestionQuery.parse({ excludeIds: ' a, b,,a ' })).toEqual({ level: 1, excludeIds: ['a', 'b'] });
  });
  it.each(['0', '6', '1.5', 'abc', ''])('rejects level=%j', (level) => {
    expect(QuestionQuery.safeParse({ level }).success).toBe(false);
  });
});

describe('vocab service', () => {
  it('pack: count, latestUpdatedAt, and a version that changes when a row is removed', async () => {
    const all = await svc().getPack();
    expect(all.count).toBe(24);
    expect(all.latestUpdatedAt).toBe(new Date(Date.UTC(2026, 11, 3)).toISOString());
    expect((await svc().getPack(1)).count).toBe(8);
    expect((await svc().getPack()).version).toBe(all.version);
    expect((await svc(ROWS.slice(1)).getPack()).version).not.toBe(all.version);
  });

  it('question: 4 unique choices, correctIndex points at the real meaning, same level', async () => {
    for (let seed = 1; seed <= 30; seed++) {
      const q = await svc(ROWS, seed).getQuestion({ level: 2, excludeIds: [] });
      const answer = ROWS.find((r) => r.id === q.questionId)!;
      expect(q.difficultyLevel).toBe(2);
      expect(q.choices).toHaveLength(4);
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices[q.correctIndex]).toBe(answer.meaningTh);
      expect(q.excludeFallback).toBe(false);
    }
  });

  it('question: respects excludeIds and falls back when the whole level is excluded', async () => {
    const level1 = ROWS.filter((r) => r.difficultyLevel === 1).map((r) => r.id);
    const keep = level1[5]!;
    const q = await svc().getQuestion({ level: 1, excludeIds: level1.filter((id) => id !== keep) });
    expect(q).toMatchObject({ questionId: keep, excludeFallback: false });

    const all = await svc().getQuestion({ level: 1, excludeIds: level1 });
    expect(all.excludeFallback).toBe(true);
    expect(level1).toContain(all.questionId);
  });

  it('question: 404 when the level has no vocabulary', async () => {
    await expect(svc().getQuestion({ level: 5, excludeIds: [] })).rejects.toMatchObject({ statusCode: 404 });
  });

  it('question: 503 INSUFFICIENT_DISTRACTORS when the pool is too small', async () => {
    await expect(svc(ROWS.slice(0, 2)).getQuestion({ level: 1, excludeIds: [] })).rejects.toMatchObject({
      statusCode: 503,
      code: 'INSUFFICIENT_DISTRACTORS',
    });
  });

  it('5,000-word JSON fallback: exact distribution, unique words, and serves pack/question when DB fails', async () => {
    const fallback = loadFallbackVocabRows();
    expect(fallback).toHaveLength(5000);
    expect(new Set(fallback.map((r) => r.wordEn.toLowerCase())).size).toBe(5000);
    for (let level = 1; level <= 5; level++) {
      expect(fallback.filter((r) => r.difficultyLevel === level)).toHaveLength(1000);
    }

    const brokenRepo: VocabRepository = {
      list: async () => {
        throw new Error('DB down');
      },
      listInLevelRange: async () => {
        throw new Error('DB down');
      },
    };
    let fellBack = 0;
    const resilient = createVocabService(brokenRepo, () => createSeededRng(42), {
      fallbackRows: () => fallback,
      onFallback: () => {
        fellBack += 1;
      },
    });

    const pack = await resilient.getPack(5);
    expect(pack.count).toBe(1000);
    expect(pack.items.every((i) => i.difficultyLevel === 5)).toBe(true);

    const q = await resilient.getQuestion({ level: 4, excludeIds: [] });
    expect(q.difficultyLevel).toBe(4);
    expect(q.choices).toHaveLength(4);
    expect(new Set(q.choices).size).toBe(4);
    expect(fellBack).toBe(2);
  });
});
