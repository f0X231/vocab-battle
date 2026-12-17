/**
 * Tunable battle constants. ทุกค่าเป็น single source of truth
 * ที่ mobile / web / server ต้องใช้ร่วมกัน — ห้ามประกาศซ้ำในแอป
 */

/** HP เริ่มต้นของผู้เล่นแต่ละฝั่ง */
export const MAX_HP = 1000;

/** ถ้าทั้งสองฝั่งตอบถูกห่างกันไม่เกินค่านี้ (ms) => ผลเป็น BLOCK */
export const BLOCK_WINDOW_MS = 300;

/** ระดับความยากคำศัพท์ (1 = ง่ายสุด) */
export const MIN_DIFFICULTY = 1;
export const MAX_DIFFICULTY = 5;

/** ดาเมจของ hit แรก (combo = 1) => "-160" */
export const BASE_DAMAGE = 160;

/** ดาเมจที่เพิ่มต่อ combo step => combo 2 = "-220" */
export const COMBO_DAMAGE_STEP = 60;

/** เพดาน combo ที่ใช้คิดดาเมจ (กันดาเมจพุ่งไม่จำกัด) */
export const MAX_COMBO_FOR_DAMAGE = 5;
