import { describe, expect, it } from 'vitest';
import { calculateBlockDamage, calculateDamage, isBlock, toHitLabel } from './combo';
import { BLOCK_WINDOW_MS } from './constants';

describe('calculateDamage (GAME_DESIGN §3.1)', () => {
  it.each([
    [1, 1, 160],
    [2, 1, 220],
    [3, 2, 300],
    [4, 2, 360],
    [5, 3, 440],
    [9, 5, 480],
  ])('combo %i, level %i => %i', (combo, level, expected) => {
    expect(calculateDamage(combo, level)).toBe(expected);
  });

  it('max cap: combo >= 5 at level 5 => 480', () => {
    expect(calculateDamage(5, 5)).toBe(480);
    expect(calculateDamage(99, 5)).toBe(480);
  });

  it('caps combo bonus at MAX_COMBO_BONUS_STACK', () => {
    expect(calculateDamage(5, 1)).toBe(calculateDamage(50, 1));
  });

  it('clamps out-of-range question level', () => {
    expect(calculateDamage(1, 99)).toBe(calculateDamage(1, 5));
    expect(calculateDamage(1, -3)).toBe(calculateDamage(1, 1));
  });

  it.each([0, -1, 1.5])('rejects invalid combo %s', (combo) => {
    expect(() => calculateDamage(combo, 1)).toThrow(RangeError);
  });
});

describe('calculateBlockDamage (§3.3)', () => {
  it('defaults to full block (0)', () => {
    expect(calculateBlockDamage(300)).toBe(0);
  });
  it('supports chip damage with rounding', () => {
    expect(calculateBlockDamage(220, 0.25)).toBe(55);
    expect(calculateBlockDamage(162, 0.25)).toBe(41); // 40.5 -> 41
  });
});

describe('toHitLabel', () => {
  it('formats combo', () => {
    expect(toHitLabel(1)).toBe('1 HIT');
    expect(toHitLabel(12)).toBe('12 HIT');
  });
  it('rejects combo < 1', () => {
    expect(() => toHitLabel(0)).toThrow(RangeError);
  });
});

describe('isBlock (§3.3)', () => {
  it('blocks at 0ms and exactly at the window edge, in either order', () => {
    expect(isBlock(1000, 1000)).toBe(true);
    expect(isBlock(1000, 1000 + BLOCK_WINDOW_MS)).toBe(true);
    expect(isBlock(1000 + BLOCK_WINDOW_MS, 1000)).toBe(true);
  });
  it.each([
    [599, true],
    [600, true],
    [601, false],
  ])('gap %ims => block %s (BLOCK_WINDOW_MS = 600)', (gap, expected) => {
    expect(BLOCK_WINDOW_MS).toBe(600);
    expect(isBlock(5000, 5000 + gap)).toBe(expected);
    expect(isBlock(5000 + gap, 5000)).toBe(expected);
  });

  it('does not block 1ms past the window', () => {
    expect(isBlock(1000, 1001 + BLOCK_WINDOW_MS)).toBe(false);
  });
});
