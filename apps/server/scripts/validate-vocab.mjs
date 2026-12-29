import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../prisma/data');
const OUT_FILE = path.join(DATA_DIR, 'vocab-5000.json');

const POS_SET = new Set(['NOUN', 'VERB', 'ADJECTIVE', 'ADVERB']);
const EXPECTED_TOTAL = 5000;
const EXPECTED_PER_LEVEL = 1000;
const MIN_PER_GROUP = 12;
const THAI_RE = /[\u0E00-\u0E7F]/;

export function validateVocabEntries(entries) {
  const errors = [];
  if (!Array.isArray(entries)) {
    return { ok: false, errors: ['Dataset is not an array'], stats: {} };
  }

  if (entries.length !== EXPECTED_TOTAL) {
    errors.push(`Expected ${EXPECTED_TOTAL} total words, got ${entries.length}`);
  }

  const seenWords = new Set();
  const seenKeys = new Set();
  const byLevel = new Map();
  const byGroup = new Map();
  const meaningsByGroup = new Map();

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const wordEn = typeof e?.wordEn === 'string' ? e.wordEn.trim() : '';
    const meaningTh = typeof e?.meaningTh === 'string' ? e.meaningTh.trim() : '';
    const pos = e?.partOfSpeech;
    const level = e?.difficultyLevel;

    if (!wordEn || !/^[a-zA-Z][a-zA-Z\-' ]*$/.test(wordEn)) {
      errors.push(`Row ${i}: invalid wordEn=${JSON.stringify(e?.wordEn)}`);
    }
    if (!meaningTh || !THAI_RE.test(meaningTh)) {
      errors.push(`Row ${i} (${wordEn}): meaningTh missing or has no Thai chars: ${JSON.stringify(e?.meaningTh)}`);
    }
    if (!POS_SET.has(pos)) {
      errors.push(`Row ${i} (${wordEn}): invalid partOfSpeech=${JSON.stringify(pos)}`);
    }
    if (!Number.isInteger(level) || level < 1 || level > 5) {
      errors.push(`Row ${i} (${wordEn}): invalid difficultyLevel=${JSON.stringify(level)}`);
    }

    const lower = wordEn.toLowerCase();
    if (seenWords.has(lower)) {
      errors.push(`Duplicate wordEn across dataset: "${wordEn}" (row ${i})`);
    }
    seenWords.add(lower);

    const key = `${lower}|${pos}`;
    if (seenKeys.has(key)) {
      errors.push(`Duplicate (wordEn, partOfSpeech): "${key}" (row ${i})`);
    }
    seenKeys.add(key);

    byLevel.set(level, (byLevel.get(level) ?? 0) + 1);
    const groupKey = `L${level}-${pos}`;
    byGroup.set(groupKey, (byGroup.get(groupKey) ?? 0) + 1);

    if (!meaningsByGroup.has(groupKey)) meaningsByGroup.set(groupKey, new Set());
    const mSet = meaningsByGroup.get(groupKey);
    if (mSet.has(meaningTh)) {
      errors.push(`Duplicate meaningTh in ${groupKey}: "${meaningTh}" (${wordEn})`);
    }
    mSet.add(meaningTh);
  }

  for (let level = 1; level <= 5; level++) {
    const cnt = byLevel.get(level) ?? 0;
    if (cnt !== EXPECTED_PER_LEVEL) {
      errors.push(`Level ${level}: expected ${EXPECTED_PER_LEVEL} words, got ${cnt}`);
    }
    for (const pos of POS_SET) {
      const gk = `L${level}-${pos}`;
      const gc = byGroup.get(gk) ?? 0;
      if (gc < MIN_PER_GROUP) {
        errors.push(`Group ${gk}: expected >= ${MIN_PER_GROUP} words, got ${gc}`);
      }
    }
  }

  // Verify every entry can build 4 unique choices with correctIndex pointing to true meaningTh
  if (errors.length === 0) {
    const poolByGroup = new Map();
    for (const e of entries) {
      const gk = `L${e.difficultyLevel}-${e.partOfSpeech}`;
      if (!poolByGroup.has(gk)) poolByGroup.set(gk, []);
      poolByGroup.get(gk).push(e);
    }
    for (const [gk, list] of poolByGroup.entries()) {
      for (let i = 0; i < list.length; i++) {
        const answer = list[i];
        const d1 = list[(i + 1) % list.length];
        const d2 = list[(i + 2) % list.length];
        const d3 = list[(i + 3) % list.length];
        const choices = [answer.meaningTh, d1.meaningTh, d2.meaningTh, d3.meaningTh];
        const correctIndex = choices.indexOf(answer.meaningTh);
        if (new Set(choices).size !== 4 || correctIndex !== 0) {
          errors.push(`Choice check failed in ${gk} for "${answer.wordEn}"`);
          break;
        }
      }
    }
  }

  const stats = {
    total: entries.length,
    uniqueWords: seenWords.size,
    byLevel: Object.fromEntries([...byLevel.entries()].sort((a, b) => a[0] - b[0])),
    byGroup: Object.fromEntries([...byGroup.entries()].sort()),
  };
  return { ok: errors.length === 0, errors, stats };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fileArg = process.argv[2] ? path.resolve(process.argv[2]) : OUT_FILE;
  const raw = fs.readFileSync(fileArg, 'utf8');
  const entries = JSON.parse(raw);
  const res = validateVocabEntries(entries);
  console.log('Stats:', JSON.stringify(res.stats, null, 2));
  if (!res.ok) {
    console.error(`VALIDATION FAILED (${res.errors.length} errors):`);
    for (const err of res.errors.slice(0, 40)) console.error('  -', err);
    if (res.errors.length > 40) console.error(`  ... and ${res.errors.length - 40} more`);
    process.exit(1);
  }
  console.log('VALIDATION PASSED: 5,000 unique EN-TH words, 0 errors.');
}
