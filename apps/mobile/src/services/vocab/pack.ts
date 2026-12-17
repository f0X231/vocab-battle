import { InsufficientDistractorsError, createQuestionChoices, createSeededRng } from '@vocab-battle/game-core';
import { ApiError, describeApiError, type ApiClient } from '../api/client';
import { readJson, writeJson, type KeyValueStore } from '../storage/keyValueStore';
import { STARTER_VOCAB } from './starterVocab';
import type { VocabItem } from './types';

/**
 * คลังคำจาก `GET /api/vocab/pack` + cache ในเครื่อง + fallback
 * ลำดับ: live (เพิ่งโหลดสำเร็จ) → cached (pack ล่าสุดที่เคยโหลด) → bundled (STARTER_VOCAB ในแอป)
 *
 * Cache ตอนนี้เก็บเป็น JSON ใน MMKV (pack 80 คำ ≈ 10 KB) — ADR-009
 * TODO: ย้ายไป OP-SQLite เมื่อคลังคำใหญ่ระดับหลักพันคำ (CLAUDE.md)
 */
export type VocabOrigin = 'live' | 'cached' | 'bundled';

export interface VocabPackInfo {
  origin: VocabOrigin;
  items: readonly VocabItem[];
  /** version จาก server; bundled = 'bundled' */
  version: string;
  /** เวลาที่โหลดจาก server สำเร็จ (ISO) — bundled = null */
  fetchedAt: string | null;
  /** ข้อความ error ล่าสุด (ถ้า sync ไม่สำเร็จแล้ว fallback) */
  error?: string;
}

interface CachedPack {
  version: string;
  fetchedAt: string;
  baseUrl: string;
  items: VocabItem[];
}

export const BUNDLED_VERSION = 'bundled';
/** คำที่สร้างคำถามได้ต้องมีอย่างน้อยเท่านี้ ไม่งั้นถือว่า pack ใช้เล่นไม่ได้ */
export const MIN_PLAYABLE_WORDS = 8;

export const vocabCacheKey = (level?: number) => (level === undefined ? 'vocab.pack.v1' : `vocab.pack.v1.L${level}`);

export function bundledVocab(error?: string): VocabPackInfo {
  return { origin: 'bundled', items: STARTER_VOCAB, version: BUNDLED_VERSION, fetchedAt: null, ...(error ? { error } : {}) };
}

function isVocabItem(v: unknown): v is VocabItem {
  const i = v as VocabItem;
  return (
    !!i &&
    typeof i.id === 'string' &&
    i.id.length > 0 &&
    typeof i.wordEn === 'string' &&
    i.wordEn.trim().length > 0 &&
    typeof i.meaningTh === 'string' &&
    i.meaningTh.trim().length > 0 &&
    typeof i.partOfSpeech === 'string' &&
    Number.isInteger(i.difficultyLevel)
  );
}

/** response ของ GET /api/vocab/pack → items ที่ตัด updatedAt ออก (ข้ามแถวที่รูปไม่ถูก) */
export function parseVocabPack(json: unknown): { version: string; items: VocabItem[] } {
  const p = json as { version?: unknown; items?: unknown } | null;
  if (!p || typeof p.version !== 'string' || !Array.isArray(p.items)) {
    throw new ApiError('parse', 'Unexpected /api/vocab/pack response');
  }
  const items = p.items.filter(isVocabItem).map(({ id, wordEn, meaningTh, partOfSpeech, difficultyLevel }) => ({
    id,
    wordEn,
    meaningTh,
    partOfSpeech,
    difficultyLevel,
  }));
  return { version: p.version, items };
}

/**
 * ตัดคำที่สร้างตัวเลือกหลอก 3 ข้อไม่ได้ (game-core: POS เดียวกัน, level เดียวกัน/±1) ออก
 * ทำซ้ำจนนิ่ง เพราะการตัดคำหนึ่งอาจทำให้คำอื่นขาดตัวเลือกหลอก
 */
export function playableVocab(items: readonly VocabItem[]): VocabItem[] {
  let pool = [...items];
  for (;;) {
    const rng = createSeededRng(1);
    const next = pool.filter((v) => {
      try {
        createQuestionChoices(v, pool, rng);
        return true;
      } catch (err) {
        if (err instanceof InsufficientDistractorsError) return false;
        throw err;
      }
    });
    if (next.length === pool.length) return next;
    pool = next;
  }
}

function isCachedPack(v: unknown): v is CachedPack {
  const c = v as CachedPack;
  return !!c && typeof c.version === 'string' && typeof c.fetchedAt === 'string' && Array.isArray(c.items) && c.items.every(isVocabItem);
}

export function loadCachedVocab(store: KeyValueStore, level?: number): VocabPackInfo | null {
  const c = readJson(store, vocabCacheKey(level), isCachedPack);
  if (!c || c.items.length < MIN_PLAYABLE_WORDS) return null;
  return { origin: 'cached', items: c.items, version: c.version, fetchedAt: c.fetchedAt };
}

/** คลังคำที่ใช้ได้ทันทีตอนเปิดแอป (ไม่รอ network): cache ถ้ามี ไม่งั้น bundled */
export function initialVocab(store: KeyValueStore): VocabPackInfo {
  return loadCachedVocab(store) ?? bundledVocab();
}

export async function fetchVocabPack(api: ApiClient, level?: number): Promise<{ version: string; items: VocabItem[] }> {
  const json = await api.request('GET', '/api/vocab/pack', { query: { level } });
  return parseVocabPack(json);
}

export interface SyncVocabOptions {
  level?: number;
  now?: () => Date;
}

/**
 * โหลด pack ล่าสุดจาก server → เขียน cache → คืน live
 * ไม่สำเร็จ (server ไม่เปิด / offline / ข้อมูลพัง / คำน้อยเกินไป) → cached หรือ bundled พร้อม `error` — ไม่ throw
 */
export async function syncVocabPack(api: ApiClient, store: KeyValueStore, opts: SyncVocabOptions = {}): Promise<VocabPackInfo> {
  const { level, now = () => new Date() } = opts;
  try {
    const pack = await fetchVocabPack(api, level);
    const items = playableVocab(pack.items);
    if (items.length < MIN_PLAYABLE_WORDS) {
      throw new ApiError('parse', `pack มีคำที่เล่นได้แค่ ${items.length} คำ`);
    }
    const fetchedAt = now().toISOString();
    const cache: CachedPack = { version: pack.version, fetchedAt, baseUrl: api.baseUrl, items };
    writeJson(store, vocabCacheKey(level), cache);
    return { origin: 'live', items, version: pack.version, fetchedAt };
  } catch (err) {
    const error = describeApiError(err);
    const cached = loadCachedVocab(store, level);
    return cached ? { ...cached, error } : bundledVocab(error);
  }
}
