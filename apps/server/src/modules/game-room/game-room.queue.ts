import type { PvpPlayerInfo } from '@vocab-battle/game-core';

/** คิวจับคู่ 1v1 แบบเข้าก่อนได้ก่อน — key ด้วย userId จึงจับคู่กับตัวเองไม่ได้ */
export class MatchmakingQueue {
  private readonly waiting = new Map<string, PvpPlayerInfo>();

  get size(): number {
    return this.waiting.size;
  }

  /** เข้าคิวซ้ำ = อัปเดตข้อมูล (เช่นเปลี่ยนตัวละคร) โดยไม่เสียลำดับ */
  join(player: PvpPlayerInfo): void {
    this.waiting.set(player.userId, player);
  }

  /** คืน false ถ้าไม่ได้อยู่ในคิว */
  leave(userId: string): boolean {
    return this.waiting.delete(userId);
  }

  takePair(): [PvpPlayerInfo, PvpPlayerInfo] | null {
    const [a, b] = this.waiting.values();
    if (!a || !b) return null;
    this.waiting.delete(a.userId);
    this.waiting.delete(b.userId);
    return [a, b];
  }
}
