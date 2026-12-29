import fs from 'node:fs';
import path from 'node:path';
import type { PartOfSpeech } from '@prisma/client';
import type { VocabRow } from './vocab.repository';

interface RawFallbackRow {
  wordEn: string;
  meaningTh: string;
  partOfSpeech: PartOfSpeech;
  difficultyLevel: number;
}

const FALLBACK_EPOCH = new Date('2026-12-29T00:00:00.000Z');
const FALLBACK_FILE = path.resolve(__dirname, '../../../prisma/data/vocab-5000.json');

let cachedRows: VocabRow[] | null = null;

/**
 * โหลดคลังคำ 5,000 คำจากไฟล์ JSON เป็น fallback ฝั่ง server เมื่อ PostgreSQL ล่ม/เข้าไม่ได้
 * โหลดครั้งเดียวเข้า memory (lazy)
 */
export function loadFallbackVocabRows(filePath: string = FALLBACK_FILE): VocabRow[] {
  if (filePath === FALLBACK_FILE && cachedRows) return cachedRows;
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as RawFallbackRow[];
  const rows: VocabRow[] = raw.map((r) => ({
    id: `fallback-L${r.difficultyLevel}-${r.partOfSpeech}-${r.wordEn}`,
    wordEn: r.wordEn,
    meaningTh: r.meaningTh,
    partOfSpeech: r.partOfSpeech,
    difficultyLevel: r.difficultyLevel,
    updatedAt: FALLBACK_EPOCH,
  }));
  if (filePath === FALLBACK_FILE) cachedRows = rows;
  return rows;
}
