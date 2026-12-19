import type { MatchEvent } from '@vocab-battle/game-core';
import {
  CHARACTERS,
  CHARACTER_IDS,
  CHARACTER_POSES,
  DEFAULT_CHARACTER_ID,
  floatHeightFor,
  SELECTED_CHARACTER_KEY,
  fighterOutcome,
  getCharacterById,
  isCharacterId,
  loadSelectedCharacterId,
  pickRandomOpponent,
  resolveCharacterPose,
  saveSelectedCharacterId,
  shouldFlipSprite,
  type CharacterPose,
  type ResolvePoseInput,
} from '../characters';
import { createMemoryStore } from '../storage/keyValueStore';
import { feedbackForEvent } from '../../store/soloBattle';

const EXPECTED_NAMES: [string, string, string][] = [
  ['char-01', 'Kinnari', 'กินรี'],
  ['char-02', 'Thotsakan', 'ทศกัณฐ์'],
  ['char-03', 'Phi Krahang', 'ผีกระหัง'],
  ['char-04', 'Chalawan', 'ชาละวัน'],
  ['char-05', 'Yak Wat Chaeng', 'ยักษ์วัดแจ้ง'],
  ['char-06', 'Erawan', 'เอราวัณ'],
  ['char-07', 'Krasue', 'กระสือ'],
  ['char-08', 'Mermaid', 'นางเงือก'],
  ['char-09', 'Phi Pret', 'เปรต'],
  ['char-10', 'Khun Chang', 'ขุนช้าง'],
  ['char-11', 'Mae Nak', 'แม่นาค'],
  ['char-12', 'Phaya Nak', 'พญานาค'],
];

describe('character catalog', () => {
  it('has the first 12 characters in order with the agreed names', () => {
    expect(CHARACTERS).toHaveLength(12);
    expect(CHARACTERS.map((c) => [c.id, c.nameEn, c.nameTh])).toEqual(EXPECTED_NAMES);
    expect(new Set(CHARACTER_IDS).size).toBe(CHARACTER_IDS.length);
  });

  it('every character has all 6 poses bundled + a sane bottom padding', () => {
    expect(CHARACTER_POSES).toEqual(['idle', 'attack', 'combo', 'hurt', 'win', 'lose']);
    for (const c of CHARACTERS) {
      expect(Object.keys(c.sprites).sort()).toEqual([...CHARACTER_POSES].sort());
      for (const p of CHARACTER_POSES) {
        expect(c.sprites[p]).toBeTruthy();
        expect(c.bottomPad[p]).toBeGreaterThanOrEqual(0);
        expect(c.bottomPad[p]).toBeLessThan(0.5);
      }
      expect(c.facing).toBe('right');
    }
  });

  it('getCharacterById: known id, unknown id / null → char-01', () => {
    expect(getCharacterById('char-09').nameTh).toBe('เปรต');
    expect(getCharacterById('char-99').id).toBe('char-01');
    expect(getCharacterById('').id).toBe('char-01');
    expect(getCharacterById(null).id).toBe(DEFAULT_CHARACTER_ID);
    expect(getCharacterById(undefined).id).toBe(DEFAULT_CHARACTER_ID);
    expect(isCharacterId('char-12')).toBe(true);
    expect(isCharacterId('char-13')).toBe(false);
    expect(isCharacterId(7)).toBe(false);
  });

  it('pickRandomOpponent never returns the player character and can reach every other one', () => {
    const rngValues = [0, 0.1, 0.25, 0.5, 0.75, 0.9999999, 1, -1, Number.NaN];
    for (const exclude of CHARACTER_IDS) {
      const seen = new Set<string>();
      for (let i = 0; i < 110; i++) seen.add(pickRandomOpponent(exclude, () => i / 110));
      for (const r of rngValues) seen.add(pickRandomOpponent(exclude, () => r));
      expect(seen.has(exclude)).toBe(false);
      expect(seen.size).toBe(CHARACTER_IDS.length - 1);
    }
    // ไม่ระบุตัวผู้เล่น → สุ่มจากทุกตัว
    expect(CHARACTER_IDS).toContain(pickRandomOpponent(null, () => 0.5));
  });

  it('names fit the HUD (≤ 12 Thai chars incl. marks)', () => {
    for (const c of CHARACTERS) expect(c.nameTh.length).toBeLessThanOrEqual(12);
  });

  it('only Krasue floats; its lose pose lies on the ground', () => {
    const krasue = getCharacterById('char-07');
    for (const p of ['idle', 'attack', 'combo', 'hurt', 'win'] as const) expect(floatHeightFor(krasue, p)).toBeGreaterThan(0);
    expect(floatHeightFor(krasue, 'lose')).toBe(0);
    for (const c of CHARACTERS.filter((x) => x.id !== 'char-07')) {
      expect(c.floating).toBeUndefined();
      for (const p of CHARACTER_POSES) expect(floatHeightFor(c, p)).toBe(0);
    }
    expect(floatHeightFor({ floating: { height: -1 } }, 'idle')).toBe(0);
  });

  it('p2 sprite is flipped so both fighters face each other', () => {
    expect(shouldFlipSprite('p1', 'right')).toBe(false);
    expect(shouldFlipSprite('p2', 'right')).toBe(true);
    expect(shouldFlipSprite('p1', 'left')).toBe(true);
    expect(shouldFlipSprite('p2', 'left')).toBe(false);
    expect(shouldFlipSprite('p2')).toBe(true);
  });
});

describe('resolveCharacterPose', () => {
  const cases: [string, ResolvePoseInput, CharacterPose][] = [
    ['idle', { animState: 'idle' }, 'idle'],
    ['charging (no own sprite)', { animState: 'charging' }, 'idle'],
    ['block (no own sprite)', { animState: 'block' }, 'idle'],
    ['attack combo 1', { animState: 'attack', isComboAttack: false }, 'attack'],
    ['attack combo ≥ 2', { animState: 'attack', isComboAttack: true }, 'combo'],
    ['hit', { animState: 'hit' }, 'hurt'],
    ['ko', { animState: 'ko' }, 'lose'],
    ['combo flag ignored outside attack', { animState: 'hit', isComboAttack: true }, 'hurt'],
    ['match won (last anim idle)', { animState: 'idle', matchOutcome: 'win' }, 'win'],
    ['match won (last anim attack combo)', { animState: 'attack', isComboAttack: true, matchOutcome: 'win' }, 'win'],
    ['match lost (last anim attack)', { animState: 'attack', matchOutcome: 'lose' }, 'lose'],
    ['match lost by time (idle)', { animState: 'idle', matchOutcome: 'lose' }, 'lose'],
    ['draw → idle', { animState: 'ko', matchOutcome: 'draw' }, 'idle'],
    ['still playing (null)', { animState: 'hit', matchOutcome: null }, 'hurt'],
  ];
  it.each(cases)('%s', (_name, input, pose) => {
    expect(resolveCharacterPose(input)).toBe(pose);
  });

  it('fighterOutcome maps the game-core result to each side', () => {
    const win = { outcome: 'WIN', winner: 'p2', reason: 'TIME_UP', decidedBy: 'HP' } as const;
    expect(fighterOutcome(null, 'p1')).toBeNull();
    expect(fighterOutcome(win, 'p1')).toBe('lose');
    expect(fighterOutcome(win, 'p2')).toBe('win');
    expect(fighterOutcome({ outcome: 'DRAW', reason: 'DOUBLE_KO' }, 'p1')).toBe('draw');
  });

  it('HIT feedback carries the combo count of that attack (not the possibly-reset player state)', () => {
    const hit = (comboCount: number): MatchEvent => ({
      type: 'HIT', attacker: 'p2', defender: 'p1', damage: 160, label: '1 HIT', comboCount, defenderHp: 900, atMs: 0, buzzer: false,
    });
    expect(feedbackForEvent(hit(1)).attackCombo).toEqual({ side: 'p2', count: 1 });
    expect(feedbackForEvent(hit(3)).attackCombo).toEqual({ side: 'p2', count: 3 });
    expect(feedbackForEvent({ type: 'WRONG', side: 'p1', atMs: 0 } as MatchEvent).attackCombo).toBeUndefined();
  });
});

describe('selected character persistence (keyValueStore)', () => {
  it('defaults to char-01 when nothing is stored', () => {
    expect(loadSelectedCharacterId(createMemoryStore())).toBe('char-01');
  });

  it('saves a valid id and reads it back (same store = next app launch)', () => {
    const store = createMemoryStore();
    expect(saveSelectedCharacterId(store, 'char-07')).toBe(true);
    expect(store.getString(SELECTED_CHARACTER_KEY)).toBe('char-07');
    expect(loadSelectedCharacterId(store)).toBe('char-07');
  });

  it('rejects unknown ids without overwriting, and ignores corrupt stored values', () => {
    const store = createMemoryStore({ [SELECTED_CHARACTER_KEY]: 'char-04' });
    expect(saveSelectedCharacterId(store, 'char-42')).toBe(false);
    expect(loadSelectedCharacterId(store)).toBe('char-04');
    expect(loadSelectedCharacterId(createMemoryStore({ [SELECTED_CHARACTER_KEY]: 'garbage' }))).toBe('char-01');
    expect(loadSelectedCharacterId(createMemoryStore({ [SELECTED_CHARACTER_KEY]: true }))).toBe('char-01');
  });
});
