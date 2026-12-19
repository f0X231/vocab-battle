import { createSeededRng } from '@vocab-battle/game-core';
import { describe, expect, it, vi } from 'vitest';
import { buildWordPool, createQuestionSource, createWordPoolCache, type PvpWord } from './game-room.questions';
import { MatchmakingQueue } from './game-room.queue';

const player = (userId: string, characterId = 'char-01') => ({ userId, nickname: userId, characterId });

const words: PvpWord[] = [1, 2, 3, 4, 5].flatMap((level) =>
  [0, 1, 2, 3].map((i) => ({
    id: `w${level}-${i}`,
    wordEn: `word${level}${i}`,
    meaningTh: `คำ${level}${i}`,
    partOfSpeech: 'NOUN',
    difficultyLevel: level,
  })),
);

describe('MatchmakingQueue', () => {
  it('pairs in arrival order', () => {
    const q = new MatchmakingQueue();
    for (const id of ['a', 'b', 'c']) q.join(player(id));
    expect(q.takePair()?.map((p) => p.userId)).toEqual(['a', 'b']);
    expect(q.takePair()).toBeNull();
    expect(q.size).toBe(1);
  });

  it('never pairs a user with themselves; re-joining only updates the character', () => {
    const q = new MatchmakingQueue();
    q.join(player('a', 'char-01'));
    q.join(player('a', 'char-07'));
    expect(q.takePair()).toBeNull();
    q.join(player('b'));
    expect(q.takePair()?.[0]).toMatchObject({ userId: 'a', characterId: 'char-07' });
  });

  it('a player who left is not paired', () => {
    const q = new MatchmakingQueue();
    q.join(player('a'));
    expect(q.leave('a')).toBe(true);
    expect(q.leave('a')).toBe(false);
    q.join(player('b'));
    expect(q.takePair()).toBeNull();
  });
});

describe('question source', () => {
  it('asks every word of a level before repeating, and never the same word twice in a row', () => {
    const next = createQuestionSource(buildWordPool(words), 'p1', createSeededRng(7));
    const asked = Array.from({ length: 12 }, (_, i) => next(3, i));
    expect(new Set(asked.slice(0, 4).map((q) => q.vocabId)).size).toBe(4);
    for (let i = 1; i < asked.length; i++) expect(asked[i]!.vocabId).not.toBe(asked[i - 1]!.vocabId);
    expect(new Set(asked.map((q) => q.questionId)).size).toBe(12);
    for (const q of asked) {
      expect(q.level).toBe(3);
      expect(q.choices[q.correctIndex]).toBe(words.find((w) => w.id === q.vocabId)?.meaningTh);
    }
  });

  it('rejects a vocabulary with a level that cannot be asked', () => {
    expect(() => buildWordPool(words.filter((w) => w.difficultyLevel !== 5))).toThrow(/level 5/);
    expect(() => buildWordPool([])).toThrow(/level 1/);
  });
});

describe('word pool cache', () => {
  it('falls back to the last good pack when reloading fails, but fails when there is none', async () => {
    const load = vi.fn<() => Promise<PvpWord[]>>().mockRejectedValueOnce(new Error('db down'));
    const onStale = vi.fn();
    const get = createWordPoolCache(load, onStale, 0);
    await expect(get()).rejects.toThrow('db down');

    load.mockResolvedValueOnce(words);
    const pool = await get();
    load.mockRejectedValueOnce(new Error('db down again'));
    expect(await get()).toBe(pool);
    expect(onStale).toHaveBeenCalledOnce();
  });
});
