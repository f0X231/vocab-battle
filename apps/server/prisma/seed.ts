import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient, type PartOfSpeech } from '@prisma/client';
import { createQuestionChoices, createSeededRng, type VocabCandidate } from '@vocab-battle/game-core';

const prisma = new PrismaClient();

type SeedPos = Extract<PartOfSpeech, 'NOUN' | 'VERB' | 'ADJECTIVE' | 'ADVERB'>;

interface SeedRow {
  wordEn: string;
  meaningTh: string;
  partOfSpeech: SeedPos;
  difficultyLevel: number;
  distractors: string[];
}

const DATA_FILE = path.resolve(__dirname, 'data/vocab-5000.json');
const EXPECTED_TOTAL = 5000;
const EXPECTED_PER_LEVEL = 1000;
const BATCH_SIZE = 250;

function loadAndValidateRows(): SeedRow[] {
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  const rows = JSON.parse(raw) as SeedRow[];
  if (!Array.isArray(rows) || rows.length !== EXPECTED_TOTAL) {
    throw new Error(`Expected ${EXPECTED_TOTAL} rows in vocab-5000.json, got ${Array.isArray(rows) ? rows.length : 'non-array'}`);
  }

  const seenWords = new Set<string>();
  const byLevel = new Map<number, number>();
  for (const r of rows) {
    const key = r.wordEn.toLowerCase();
    if (seenWords.has(key)) throw new Error(`Duplicate wordEn: "${r.wordEn}"`);
    seenWords.add(key);
    if (!r.meaningTh.trim()) throw new Error(`Empty meaningTh for "${r.wordEn}"`);
    byLevel.set(r.difficultyLevel, (byLevel.get(r.difficultyLevel) ?? 0) + 1);
  }
  for (let level = 1; level <= 5; level++) {
    const cnt = byLevel.get(level) ?? 0;
    if (cnt !== EXPECTED_PER_LEVEL) {
      throw new Error(`Level ${level}: expected ${EXPECTED_PER_LEVEL} rows, got ${cnt}`);
    }
  }
  return rows;
}

/** ตรวจสุ่มตัวอย่าง + ทุกกลุ่มว่าสร้างตัวเลือก 4 ช่องจากกลุ่มเดียวกันได้ครบ */
function assertPlayable(rows: SeedRow[]): void {
  const pool: VocabCandidate[] = rows.map((r) => ({
    id: `${r.wordEn}|${r.partOfSpeech}`,
    meaningTh: r.meaningTh,
    partOfSpeech: r.partOfSpeech,
    difficultyLevel: r.difficultyLevel,
  }));
  const rng = createSeededRng(2026);
  const byGroup = new Map<string, VocabCandidate[]>();
  for (const c of pool) {
    const gk = `${c.difficultyLevel}|${c.partOfSpeech}`;
    const list = byGroup.get(gk) ?? [];
    list.push(c);
    byGroup.set(gk, list);
  }
  for (const [gk, list] of byGroup.entries()) {
    if (list.length < 4) throw new Error(`Group ${gk} has fewer than 4 words (${list.length})`);
    // Verify first 10 words per group with full game-core choice builder
    for (const answer of list.slice(0, 10)) {
      const q = createQuestionChoices(answer, list, rng);
      if (q.choices.length !== 4 || new Set(q.choices).size !== 4) {
        throw new Error(`${answer.id}: invalid choice set`);
      }
      if (q.choices[q.correctIndex] !== answer.meaningTh) {
        throw new Error(`${answer.id}: correctIndex mismatch`);
      }
    }
  }
}

async function main() {
  const rows = loadAndValidateRows();
  assertPlayable(rows);

  // idempotent batch upsert ด้วย unique (wordEn, partOfSpeech) — รันซ้ำได้ ไม่ลบข้อมูลเดิม
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    await prisma.$transaction(
      batch.map((row) =>
        prisma.vocabulary.upsert({
          where: { wordEn_partOfSpeech: { wordEn: row.wordEn, partOfSpeech: row.partOfSpeech } },
          update: { meaningTh: row.meaningTh, difficultyLevel: row.difficultyLevel, distractors: row.distractors },
          create: row,
        }),
      ),
    );
  }

  const total = await prisma.vocabulary.count();
  console.log(`Seeded ${rows.length} vocabulary rows in batches of ${BATCH_SIZE} (table total: ${total})`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
