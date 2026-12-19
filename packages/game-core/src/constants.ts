/**
 * Balance constants — ต้องตรงกับ docs/GAME_DESIGN.md §2 ทุกค่า
 * ปรับสมดุล: แก้ GAME_DESIGN.md ก่อน แล้วค่อยแก้ไฟล์นี้ + unit test
 */

/** เลือดเริ่มต้นของแต่ละฝั่ง */
export const MAX_HP = 1200;
/** เวลาต่อแมตช์ (วินาที) */
export const MATCH_DURATION_SEC = 90;
/** จำนวนตัวเลือกต่อข้อ (Grid 2×2) */
export const CHOICES_COUNT = 4;

/** ระดับความยากต่ำสุด (A1) */
export const MIN_DIFFICULTY = 1;
/** ระดับความยากสูงสุด (C1) */
export const MAX_DIFFICULTY = 5;
/** ตอบถูกติดกันทุกกี่ข้อจึงขยับขึ้น 1 ระดับ */
export const DIFFICULTY_STEP_CORRECT = 2;

/** ดาเมจพื้นฐานเมื่อตอบถูกครั้งแรก */
export const BASE_DAMAGE = 160;
/** ดาเมจเพิ่มต่อขั้น Combo */
export const COMBO_DAMAGE_STEP = 60;
/** เพดานขั้น Combo ที่นำมาคิดโบนัสดาเมจ (+240 สูงสุด) */
export const MAX_COMBO_BONUS_STACK = 5;
/** โบนัสดาเมจต่อระดับความยากของคำที่ตอบถูก */
export const DIFFICULTY_DAMAGE_STEP = 20;

/** ช่วงเวลาปะทะที่นับเป็น BLOCK (ms) */
export const BLOCK_WINDOW_MS = 600;
/** ตัวคูณดาเมจเมื่อเกิด BLOCK (0 = กันหมด, 0.25 = chip damage) */
export const BLOCK_DAMAGE_MULTIPLIER = 0;

/** เวลาล็อกปุ่มเมื่อตอบผิด (ms) */
export const WRONG_LOCKOUT_MS = 1200;
/** เวลาแอนิเมชันชะงักเมื่อโดนโจมตี (ms) — ใช้ควบคุม UI เท่านั้น */
export const HIT_STUN_MS = 400;

/** Online PvP (GAME_DESIGN.md §3.6): เวลารอให้ทั้งสองฝั่งกดพร้อม (ms) */
export const PVP_READY_TIMEOUT_MS = 10_000;
/** Online PvP: นับถอยหลังก่อนเวลาแมตช์เริ่มเดิน (ms) */
export const PVP_COUNTDOWN_MS = 3_000;
/** Online PvP: เวลาให้ผู้เล่นที่หลุดกลับเข้าห้องก่อนปรับแพ้ (ms) */
export const PVP_DISCONNECT_GRACE_MS = 10_000;
