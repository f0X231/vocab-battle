import { MAX_DIFFICULTY, MIN_DIFFICULTY } from '@vocab-battle/game-core';
import { z } from 'zod';

const Level = z.coerce.number().int().min(MIN_DIFFICULTY).max(MAX_DIFFICULTY);

export const MAX_EXCLUDE_IDS = 200;

export const PackQuery = z.object({
  level: Level.optional(),
});
export type PackQuery = z.infer<typeof PackQuery>;

export const QuestionQuery = z.object({
  level: Level.default(MIN_DIFFICULTY),
  /** comma-separated vocab ids ที่เคยถามแล้ว เช่น `?excludeIds=a,b,c` */
  excludeIds: z
    .string()
    .max(10_000)
    .optional()
    .transform((s) => [...new Set((s ?? '').split(',').map((x) => x.trim()).filter(Boolean))])
    .pipe(z.array(z.string().max(64)).max(MAX_EXCLUDE_IDS)),
});
export type QuestionQuery = z.infer<typeof QuestionQuery>;

export interface VocabPackItem {
  id: string;
  wordEn: string;
  meaningTh: string;
  partOfSpeech: string;
  difficultyLevel: number;
  updatedAt: string;
}

export interface VocabPack {
  /** hash ที่เปลี่ยนเมื่อมีคำถูกเพิ่ม/ลบ/แก้ — client เทียบเพื่อตัดสินใจโหลดใหม่ */
  version: string;
  /** updatedAt ล่าสุดในชุดนี้ (null ถ้าว่าง) */
  latestUpdatedAt: string | null;
  count: number;
  items: VocabPackItem[];
}

export interface QuestionPreview {
  /** = vocab id ของคำที่ถาม (ส่งกลับมาใน excludeIds ได้) */
  questionId: string;
  wordEn: string;
  partOfSpeech: string;
  difficultyLevel: number;
  choices: string[];
  correctIndex: number;
  /** true = คำใน level นี้ถูก exclude หมด จึงสุ่มใหม่จากทั้ง level โดยไม่สน excludeIds */
  excludeFallback: boolean;
}
