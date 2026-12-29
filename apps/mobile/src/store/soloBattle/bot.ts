import { randomInt, type Rng } from '@vocab-battle/game-core';
import type { Question } from './questionDeck';

export type BotDifficulty = 'VERY_EASY' | 'EASY' | 'NORMAL' | 'HARD' | 'VERY_HARD';

/**
 * พฤติกรรม Bot 5 ระดับ — เป็นค่าฝั่ง client เท่านั้น ไม่ใช่กติกาเกม (กติกาอยู่ใน game-core)
 * ปรับได้อิสระระหว่าง playtest
 */
export interface BotProfile {
  difficulty: BotDifficulty;
  name: string;
  /** โอกาสตอบถูกที่คำระดับ 1 */
  baseAccuracy: number;
  /** โอกาสตอบถูกลดลงต่อระดับคำที่สูงขึ้น 1 ขั้น */
  accuracyDropPerLevel: number;
  minAccuracy: number;
  maxAccuracy: number;
  /** ช่วงเวลาคิดก่อนตอบ (ms) นับจากได้คำถาม */
  minDelayMs: number;
  maxDelayMs: number;
  /** โอกาสที่ bot "สวน" เมื่อผู้เล่นเปิด ATTACK_PENDING ขณะที่ bot กำลังจะตอบถูก → ตอบเร็วขึ้นให้ทัน BLOCK */
  counterChance: number;
  /** หน่วงก่อนสวน (ms) — ต้องอยู่ภายใน BLOCK_WINDOW_MS จึงจะ BLOCK ได้ */
  counterDelayMs: readonly [min: number, max: number];
}

export const BOT_PROFILES: Record<BotDifficulty, BotProfile> = {
  VERY_EASY: {
    difficulty: 'VERY_EASY',
    name: 'Novice Bot',
    baseAccuracy: 0.62,
    accuracyDropPerLevel: 0.1,
    minAccuracy: 0.25,
    maxAccuracy: 0.9,
    minDelayMs: 3400,
    maxDelayMs: 4800,
    counterChance: 0.08,
    counterDelayMs: [360, 580],
  },
  EASY: {
    difficulty: 'EASY',
    name: 'Rookie Bot',
    baseAccuracy: 0.72,
    accuracyDropPerLevel: 0.09,
    minAccuracy: 0.3,
    maxAccuracy: 0.92,
    minDelayMs: 3000,
    maxDelayMs: 4300,
    counterChance: 0.15,
    counterDelayMs: [300, 560],
  },
  NORMAL: {
    difficulty: 'NORMAL',
    name: 'Battle Bot',
    baseAccuracy: 0.82,
    accuracyDropPerLevel: 0.08,
    minAccuracy: 0.4,
    maxAccuracy: 0.95,
    minDelayMs: 2400,
    maxDelayMs: 4000,
    counterChance: 0.3,
    counterDelayMs: [220, 520],
  },
  HARD: {
    difficulty: 'HARD',
    name: 'Master Bot',
    baseAccuracy: 0.9,
    accuracyDropPerLevel: 0.06,
    minAccuracy: 0.55,
    maxAccuracy: 0.97,
    minDelayMs: 1900,
    maxDelayMs: 3300,
    counterChance: 0.45,
    counterDelayMs: [160, 490],
  },
  VERY_HARD: {
    difficulty: 'VERY_HARD',
    name: 'Legend Bot',
    baseAccuracy: 0.96,
    accuracyDropPerLevel: 0.04,
    minAccuracy: 0.68,
    maxAccuracy: 0.99,
    minDelayMs: 1500,
    maxDelayMs: 2800,
    counterChance: 0.58,
    counterDelayMs: [130, 450],
  },
};

/** คำตอบที่ bot วางแผนไว้สำหรับคำถามหนึ่งข้อ */
export interface BotPlan {
  questionId: string;
  atMs: number;
  choiceIndex: number;
  correct: boolean;
}

export function botAccuracy(profile: BotProfile, questionLevel: number): number {
  const raw = profile.baseAccuracy - (questionLevel - 1) * profile.accuracyDropPerLevel;
  return Math.min(profile.maxAccuracy, Math.max(profile.minAccuracy, raw));
}

const between = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

/** ตัดสินล่วงหน้าว่า bot จะตอบข้อนี้เมื่อไรและตอบช่องไหน */
export function planBotAnswer(profile: BotProfile, question: Question, issuedAtMs: number, rng: Rng): BotPlan {
  const correct = rng() < botAccuracy(profile, question.level);
  let choiceIndex = question.correctIndex;
  if (!correct) {
    // เลือกช่องผิดแบบสุ่มจาก 3 ช่องที่เหลือ
    const wrong = question.choices.map((_, i) => i).filter((i) => i !== question.correctIndex);
    choiceIndex = wrong[randomInt(rng, wrong.length)]!;
  }
  return {
    questionId: question.id,
    atMs: issuedAtMs + between(rng, profile.minDelayMs, profile.maxDelayMs),
    choiceIndex,
    correct,
  };
}

/**
 * ผู้เล่นเพิ่งเปิด ATTACK_PENDING — ถ้า bot กำลังจะตอบถูก มีโอกาส `counterChance` ที่จะตอบเร็วขึ้นเพื่อ BLOCK
 * คืน plan เดิมถ้าไม่สวน
 */
export function maybeCounter(profile: BotProfile, plan: BotPlan, nowMs: number, rng: Rng): BotPlan {
  if (!plan.correct || rng() >= profile.counterChance) return plan;
  const atMs = nowMs + between(rng, profile.counterDelayMs[0], profile.counterDelayMs[1]);
  return atMs < plan.atMs ? { ...plan, atMs } : plan;
}
