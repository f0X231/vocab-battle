import { DIFFICULTIES, DIFFICULTY_KEY, loadDifficulty, saveDifficulty } from '../src/services/preferences/difficulty';
import { createMemoryStore } from '../src/services/storage/keyValueStore';

describe('5-tier difficulty persistence', () => {
  it('supports all 5 difficulty levels and defaults to NORMAL', () => {
    expect(DIFFICULTIES).toEqual(['VERY_EASY', 'EASY', 'NORMAL', 'HARD', 'VERY_HARD']);
    const store = createMemoryStore();
    expect(loadDifficulty(store)).toBe('NORMAL');

    for (const d of DIFFICULTIES) {
      expect(saveDifficulty(store, d)).toBe(true);
      expect(store.getString(DIFFICULTY_KEY)).toBe(d);
      expect(loadDifficulty(store)).toBe(d);
    }
  });

  it('preserves backward compatibility for legacy 3-tier MMKV values and rejects unknown values', () => {
    for (const legacy of ['EASY', 'NORMAL', 'HARD'] as const) {
      const store = createMemoryStore({ [DIFFICULTY_KEY]: legacy });
      expect(loadDifficulty(store)).toBe(legacy);
    }

    const bad = createMemoryStore({ [DIFFICULTY_KEY]: 'INSANE' });
    expect(loadDifficulty(bad)).toBe('NORMAL');
    expect(saveDifficulty(bad, 'UNKNOWN')).toBe(false);
    expect(bad.getString(DIFFICULTY_KEY)).toBe('INSANE');
  });
});
