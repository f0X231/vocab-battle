/** ฝั่งผู้เล่นในการต่อสู้ 1v1 */
export type PlayerSide = 'p1' | 'p2';

/** ระดับความยาก อยู่ในช่วง MIN_DIFFICULTY..MAX_DIFFICULTY */
export type DifficultyLevel = number;

/** ป้ายสถานะที่แสดงบน Fighting UI เช่น "1 HIT", "2 HIT", "BLOCK" */
export type HitLabel = `${number} HIT` | 'BLOCK' | 'MISS';

/** คำตอบของผู้เล่นหนึ่งคนในหนึ่งคำถาม */
export interface PlayerAnswer {
  side: PlayerSide;
  questionId: string;
  correct: boolean;
  /** เวลาที่ตอบ (ms) นับจากตอนที่คำถามแสดง — server เป็นผู้กำหนดใน PvP */
  answeredAtMs: number;
}

/** สถานะต่อสู้ของผู้เล่นหนึ่งฝั่ง */
export interface PlayerBattleState {
  side: PlayerSide;
  hp: number;
  /** จำนวนครั้งที่ตอบถูกต่อเนื่อง (0 = ไม่มี combo) */
  combo: number;
  difficulty: DifficultyLevel;
}

/** สถานะการต่อสู้ทั้งหมด */
export interface BattleState {
  p1: PlayerBattleState;
  p2: PlayerBattleState;
  round: number;
  winner: PlayerSide | null;
}

/** ผลลัพธ์ของหนึ่งรอบ (ส่งให้ client ผ่าน battle:resolve) */
export interface RoundResolution {
  /** ฝั่งที่โจมตีสำเร็จ (null เมื่อ BLOCK หรือผิดทั้งคู่) */
  attacker: PlayerSide | null;
  damage: number;
  label: HitLabel;
  next: BattleState;
}
