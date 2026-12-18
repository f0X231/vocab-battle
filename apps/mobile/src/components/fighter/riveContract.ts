import type { FighterAnim } from '../../store/soloBattle';

/**
 * สัญญาระหว่างโค้ดกับไฟล์ Rive (.riv) ของตัวละคร — ให้คนทำ asset ตั้งชื่อตามนี้
 *
 * Artboard `Fighter` · State Machine `Battle`
 * Inputs:
 *   - `state` (Number)  : 0 idle · 1 charging · 2 attack · 3 block · 4 hit · 5 ko
 *   - `isP2`  (Boolean) : true = ตัวฝั่งขวา (หันซ้าย / สีทีม p2)
 * ท่า one-shot (attack / block / hit) ให้เล่นจบแล้วกลับ idle เอง — แอปจะส่ง state = 0 ตามเวลาใน ANIM_DURATION_MS ด้วย
 * ko ค้างท่าสุดท้ายจนกว่า state จะเปลี่ยน
 *
 * ไฟล์: src/assets/rive/fighter.riv (ยังไม่มี)
 *
 * ตอนนี้ (ก่อนมี Rive): ใช้ sprite PNG ต่อตัวละคร 6 ท่า — แมป animState → ท่า ด้วย
 * `resolveCharacterPose` (services/characters/pose.ts): ko→lose, hit→hurt, attack→attack/combo (comboCount ≥ 2),
 * charging/block/idle→idle (+ เอฟเฟกต์ Animated), จบแมตช์ → win/lose/idle(draw)
 * ถ้าทำ .riv ต่อตัวละคร ให้ใช้ input ชุดเดียวกันนี้ และตั้งชื่อไฟล์ตาม CharacterId (เช่น char-01.riv)
 */
export const FIGHTER_ANIM_STATES = ['idle', 'charging', 'attack', 'block', 'hit', 'ko'] as const satisfies readonly FighterAnim[];

export const RIVE_FIGHTER = {
  artboard: 'Fighter',
  stateMachine: 'Battle',
  stateInput: 'state',
  sideInput: 'isP2',
} as const;

export const RIVE_STATE_VALUE: Record<FighterAnim, number> = {
  idle: 0,
  charging: 1,
  attack: 2,
  block: 3,
  hit: 4,
  ko: 5,
};

/** ท่าที่เล่นครั้งเดียวแล้วกลับ idle */
export const RIVE_ONE_SHOT: Record<FighterAnim, boolean> = {
  idle: false,
  charging: false,
  attack: true,
  block: true,
  hit: true,
  ko: false,
};
