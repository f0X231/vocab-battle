import type { MatchResult, PlayerState } from './types';

/**
 * ตัดสินผลแมตช์ — GAME_DESIGN.md §3.4
 * @param timeUp true เมื่อหมด MATCH_DURATION_SEC แล้ว
 * @returns null ถ้าแมตช์ยังไม่จบ
 */
export function determineMatchResult(p1: PlayerState, p2: PlayerState, timeUp: boolean): MatchResult | null {
  const p1Ko = p1.hp === 0;
  const p2Ko = p2.hp === 0;
  // DOUBLE_KO เกิดได้เฉพาะเมื่อ BLOCK_DAMAGE_MULTIPLIER > 0 — สเปกยังไม่ระบุ จึงให้เสมอไว้ก่อน
  if (p1Ko && p2Ko) return { outcome: 'DRAW', reason: 'DOUBLE_KO' };
  if (p2Ko) return { outcome: 'WIN', winner: 'p1', reason: 'KO', decidedBy: 'KO' };
  if (p1Ko) return { outcome: 'WIN', winner: 'p2', reason: 'KO', decidedBy: 'KO' };
  if (!timeUp) return null;

  const tiebreakers = [
    ['HP', (p: PlayerState) => p.hp],
    ['MAX_COMBO', (p: PlayerState) => p.maxCombo],
    ['CORRECT_COUNT', (p: PlayerState) => p.correctCount],
  ] as const;

  for (const [decidedBy, score] of tiebreakers) {
    const diff = score(p1) - score(p2);
    if (diff !== 0) {
      return { outcome: 'WIN', winner: diff > 0 ? 'p1' : 'p2', reason: 'TIME_UP', decidedBy };
    }
  }
  return { outcome: 'DRAW', reason: 'TIME_UP' };
}
