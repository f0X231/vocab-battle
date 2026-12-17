/** ฝั่งผู้เล่นในการต่อสู้ 1v1 */
export type PlayerSide = 'p1' | 'p2';

/** ระดับความยาก อยู่ในช่วง MIN_DIFFICULTY..MAX_DIFFICULTY (1 = A1 ... 5 = C1) */
export type DifficultyLevel = number;

/** ป้ายสถานะที่แสดงบน Fighting UI เช่น "1 HIT", "2 HIT", "BLOCK" */
export type HitLabel = `${number} HIT` | 'BLOCK' | 'MISS';

/**
 * RNG ที่ inject จากภายนอก: คืนค่าใน [0, 1) เหมือน Math.random
 * game-core ห้ามเรียก Math.random เอง
 */
export type Rng = () => number;

/** สถานะของผู้เล่นหนึ่งฝั่ง (GAME_DESIGN.md §3.2) */
export interface PlayerState {
  hp: number;
  /** ตอบถูกต่อเนื่องที่ไม่โดน block/ตีแตก */
  comboCount: number;
  /** ระดับความยากของคำถามข้อถัดไปของฝั่งนี้ */
  currentLevel: DifficultyLevel;
  /** combo สูงสุดในแมตช์ (ใช้ตัดสินตอน TIME_UP) */
  maxCombo: number;
  /** จำนวนข้อที่ตอบถูกทั้งหมด (ใช้ตัดสินตอน TIME_UP) */
  correctCount: number;
  /** timestamp (ms, clock เดียวกับ nowMs ที่ส่งเข้ามา) ที่ปลดล็อก — 0 = ไม่ติดล็อก */
  lockoutUntil: number;
}

/** ผลการโจมตีที่ไม่ติด block */
export interface HitResult {
  attacker: PlayerState;
  defender: PlayerState;
  damage: number;
  label: `${number} HIT`;
}

/** ผลการปะทะ (BLOCK) ระหว่างสองฝั่ง */
export interface BlockResult {
  a: PlayerState;
  b: PlayerState;
  /** ดาเมจที่ a ได้รับ (chip damage จาก b) */
  damageToA: number;
  /** ดาเมจที่ b ได้รับ (chip damage จาก a) */
  damageToB: number;
  label: 'BLOCK';
}

export type MatchEndReason = 'KO' | 'TIME_UP';

/** เกณฑ์ที่ใช้ตัดสินผู้ชนะ */
export type DecidedBy = 'KO' | 'HP' | 'MAX_COMBO' | 'CORRECT_COUNT';

export type MatchResult =
  | { outcome: 'WIN'; winner: PlayerSide; reason: MatchEndReason; decidedBy: DecidedBy }
  | { outcome: 'DRAW'; reason: MatchEndReason | 'DOUBLE_KO' };

/** ข้อมูลคำศัพท์ขั้นต่ำที่ใช้สร้างตัวเลือก */
export interface VocabCandidate {
  id: string;
  meaningTh: string;
  partOfSpeech: string;
  difficultyLevel: DifficultyLevel;
}

/** ตัวเลือก 4 ช่องที่สลับตำแหน่งแล้ว */
export interface ChoiceSet {
  choices: string[];
  correctIndex: number;
}

// ---------------------------------------------------------------------------
// Match timeline (Pending Hit Window) — GAME_DESIGN.md §3.5
// ---------------------------------------------------------------------------

/** ค่าที่ปรับได้ต่อแมตช์ (default มาจาก constants.ts) */
export interface MatchConfig {
  durationMs: number;
  blockWindowMs: number;
  blockDamageMultiplier: number;
  wrongLockoutMs: number;
}

/** การโจมตีที่กำลัง "ชาร์จ" รอครบ BLOCK_WINDOW_MS ก่อนตัดสิน */
export interface PendingHit {
  attacker: PlayerSide;
  /** ระดับของคำที่ผู้โจมตีตอบถูก (ใช้คิดดาเมจ) */
  questionLevel: number;
  startedAtMs: number;
  /** startedAtMs + blockWindowMs */
  resolvesAtMs: number;
}

export interface MatchState {
  config: MatchConfig;
  startedAtMs: number;
  endsAtMs: number;
  p1: PlayerState;
  p2: PlayerState;
  /** มีได้มากสุด 1 ตัวในเวลาเดียวกัน */
  pendingHit: PendingHit | null;
  result: MatchResult | null;
  endedAtMs: number | null;
}

export interface AnswerInput {
  correct: boolean;
  /** ระดับของคำถามที่ตอบ (server/caller เป็นผู้กำหนดตอนออกคำถาม) */
  questionLevel: number;
}

export type AnswerRejectReason = 'MATCH_ENDED' | 'LOCKED_OUT' | 'ATTACK_IN_PROGRESS';

export type MatchEvent =
  | { type: 'ATTACK_PENDING'; attacker: PlayerSide; questionLevel: number; atMs: number; resolvesAtMs: number }
  | {
      type: 'HIT';
      attacker: PlayerSide;
      defender: PlayerSide;
      damage: number;
      label: `${number} HIT`;
      comboCount: number;
      defenderHp: number;
      atMs: number;
      /** true = hit ที่ค้างอยู่ตอนหมดเวลาแล้วถูกตัดสินที่ endsAtMs */
      buzzer: boolean;
    }
  | {
      type: 'BLOCK';
      attacker: PlayerSide;
      blocker: PlayerSide;
      damage: Record<PlayerSide, number>;
      hp: Record<PlayerSide, number>;
      atMs: number;
    }
  | { type: 'WRONG'; side: PlayerSide; lockoutUntil: number; newLevel: DifficultyLevel; atMs: number }
  | { type: 'ANSWER_REJECTED'; side: PlayerSide; reason: AnswerRejectReason; atMs: number }
  | { type: 'MATCH_END'; result: MatchResult; atMs: number };

/** ผลของ submitAnswer / tick: state ใหม่ + เหตุการณ์ที่เกิดขึ้นตามลำดับ */
export interface MatchStep {
  state: MatchState;
  events: MatchEvent[];
}
