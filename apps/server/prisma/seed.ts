import { PrismaClient, type PartOfSpeech } from '@prisma/client';
import { createQuestionChoices, createSeededRng, type VocabCandidate } from '@vocab-battle/game-core';

const prisma = new PrismaClient();

type Pair = readonly [wordEn: string, meaningTh: string];
type SeedPos = Extract<PartOfSpeech, 'NOUN' | 'VERB' | 'ADJECTIVE' | 'ADVERB'>;

/**
 * คลังคำเริ่มต้น 80 คำ = 5 ระดับ (A1–C1) × 4 ชนิดคำ × 4 คำ — GAME_DESIGN.md §4
 * ทุกกลุ่ม (difficultyLevel, partOfSpeech) มี 4 คำ => ทุกคำมีตัวเลือกหลอกในกลุ่มเดียวกันครบ 3 ตัว
 * กฎ: meaningTh ห้ามซ้ำกันภายในกลุ่มเดียวกัน
 */
const VOCABULARY: Record<1 | 2 | 3 | 4 | 5, Record<SeedPos, readonly Pair[]>> = {
  // Level 1 — A1 (ป.1–ป.4 / พื้นฐาน)
  1: {
    NOUN: [['water', 'น้ำ'], ['house', 'บ้าน'], ['friend', 'เพื่อน'], ['book', 'หนังสือ']],
    VERB: [['run', 'วิ่ง'], ['eat', 'กิน'], ['sleep', 'นอนหลับ'], ['read', 'อ่าน']],
    ADJECTIVE: [['happy', 'มีความสุข'], ['big', 'ใหญ่'], ['hot', 'ร้อน'], ['new', 'ใหม่']],
    ADVERB: [['always', 'เสมอ'], ['often', 'บ่อย ๆ'], ['here', 'ที่นี่'], ['today', 'วันนี้']],
  },
  // Level 2 — A2 (ป.5–ม.ต้น)
  2: {
    NOUN: [['weekday', 'วันธรรมดา (จันทร์–ศุกร์)'], ['library', 'ห้องสมุด'], ['journey', 'การเดินทาง'], ['neighbor', 'เพื่อนบ้าน']],
    VERB: [['borrow', 'ยืม'], ['explain', 'อธิบาย'], ['forget', 'ลืม'], ['arrive', 'มาถึง']],
    ADJECTIVE: [['careful', 'ระมัดระวัง'], ['dangerous', 'อันตราย'], ['famous', 'มีชื่อเสียง'], ['polite', 'สุภาพ']],
    ADVERB: [['sometimes', 'บางครั้ง'], ['quickly', 'อย่างรวดเร็ว'], ['usually', 'โดยปกติ'], ['early', 'ก่อนเวลา']],
  },
  // Level 3 — B1 (ม.ต้น–ม.ปลาย)
  3: {
    NOUN: [['opportunity', 'โอกาส'], ['experience', 'ประสบการณ์'], ['environment', 'สิ่งแวดล้อม'], ['advice', 'คำแนะนำ']],
    VERB: [['achieve', 'ทำได้สำเร็จ'], ['improve', 'ปรับปรุงให้ดีขึ้น'], ['prepare', 'เตรียม'], ['refuse', 'ปฏิเสธ']],
    ADJECTIVE: [['nervous', 'ประหม่า'], ['curious', 'อยากรู้อยากเห็น'], ['honest', 'ซื่อสัตย์'], ['available', 'พร้อมใช้งาน']],
    ADVERB: [['actually', 'ที่จริงแล้ว'], ['probably', 'น่าจะ'], ['suddenly', 'ทันใดนั้น'], ['recently', 'เมื่อเร็ว ๆ นี้']],
  },
  // Level 4 — B2 (ม.ปลาย / สอบเข้า)
  4: {
    NOUN: [['benefit', 'ผลประโยชน์'], ['evidence', 'หลักฐาน'], ['consequence', 'ผลที่ตามมา'], ['strategy', 'กลยุทธ์']],
    VERB: [['maintain', 'รักษาให้คงอยู่'], ['negotiate', 'เจรจาต่อรอง'], ['emphasize', 'เน้นย้ำ'], ['acquire', 'ได้มาครอบครอง']],
    ADJECTIVE: [['accurate', 'แม่นยำ'], ['reluctant', 'ไม่เต็มใจ'], ['efficient', 'มีประสิทธิภาพ'], ['obvious', 'เห็นได้ชัด']],
    ADVERB: [['merely', 'เพียงแค่'], ['nevertheless', 'อย่างไรก็ตาม'], ['gradually', 'ทีละน้อย'], ['considerably', 'อย่างมาก']],
  },
  // Level 5 — C1 (วิชาการ / ท้าทาย)
  5: {
    NOUN: [['dilemma', 'ทางเลือกที่ลำบากใจ'], ['hypothesis', 'สมมติฐาน'], ['integrity', 'ความซื่อตรง'], ['scrutiny', 'การตรวจสอบอย่างละเอียด']],
    VERB: [['mitigate', 'บรรเทา'], ['undermine', 'บ่อนทำลาย'], ['advocate', 'สนับสนุนอย่างเปิดเผย'], ['deteriorate', 'เสื่อมโทรมลง']],
    ADJECTIVE: [['ambiguous', 'กำกวม'], ['resilient', 'ฟื้นตัวได้เร็ว'], ['meticulous', 'พิถีพิถัน'], ['plausible', 'ฟังดูมีเหตุผล']],
    ADVERB: [['inevitably', 'อย่างหลีกเลี่ยงไม่ได้'], ['predominantly', 'โดยส่วนใหญ่'], ['arguably', 'อาจกล่าวได้ว่า'], ['subsequently', 'ในเวลาต่อมา']],
  },
};

const EXPECTED_TOTAL = 80;
const WORDS_PER_GROUP = 4;

interface SeedRow {
  wordEn: string;
  meaningTh: string;
  partOfSpeech: SeedPos;
  difficultyLevel: number;
  /** ความหมายของอีก 3 คำในกลุ่มเดียวกัน (อ้างอิง/fallback — server ใช้ pickDistractors เป็นหลัก) */
  distractors: string[];
}

function buildSeedRows(): SeedRow[] {
  const rows: SeedRow[] = [];
  for (const [levelKey, byPos] of Object.entries(VOCABULARY)) {
    const difficultyLevel = Number(levelKey);
    for (const [pos, pairs] of Object.entries(byPos) as Array<[SeedPos, readonly Pair[]]>) {
      const group = `level ${difficultyLevel} ${pos}`;
      if (pairs.length !== WORDS_PER_GROUP) throw new Error(`${group}: expected ${WORDS_PER_GROUP} words, got ${pairs.length}`);
      if (new Set(pairs.map(([, th]) => th)).size !== pairs.length) throw new Error(`${group}: duplicate meaningTh`);
      for (const [wordEn, meaningTh] of pairs) {
        rows.push({
          wordEn,
          meaningTh,
          partOfSpeech: pos,
          difficultyLevel,
          distractors: pairs.filter(([w]) => w !== wordEn).map(([, th]) => th),
        });
      }
    }
  }
  if (rows.length !== EXPECTED_TOTAL) throw new Error(`expected ${EXPECTED_TOTAL} words, got ${rows.length}`);
  const keys = new Set(rows.map((r) => `${r.wordEn}|${r.partOfSpeech}`));
  if (keys.size !== rows.length) throw new Error('duplicate (wordEn, partOfSpeech)');
  return rows;
}

/** ยืนยันว่า game-core สร้างตัวเลือก 4 ช่องจากกลุ่มเดียวกันได้ครบทุกคำ */
function assertPlayable(rows: SeedRow[]): void {
  const pool: VocabCandidate[] = rows.map((r) => ({
    id: `${r.wordEn}|${r.partOfSpeech}`,
    meaningTh: r.meaningTh,
    partOfSpeech: r.partOfSpeech,
    difficultyLevel: r.difficultyLevel,
  }));
  const rng = createSeededRng(2026);
  for (const answer of pool) {
    const q = createQuestionChoices(answer, pool, rng);
    const sameGroup = q.distractorIds.every((id) => {
      const d = pool.find((p) => p.id === id);
      return d?.partOfSpeech === answer.partOfSpeech && d.difficultyLevel === answer.difficultyLevel;
    });
    if (!sameGroup) throw new Error(`${answer.id}: distractors left its (level, POS) group`);
  }
}

async function main() {
  const rows = buildSeedRows();
  assertPlayable(rows);

  // idempotent: upsert ด้วย unique (wordEn, partOfSpeech) — รันซ้ำได้ ไม่เพิ่มแถว
  await prisma.$transaction(
    rows.map((row) =>
      prisma.vocabulary.upsert({
        where: { wordEn_partOfSpeech: { wordEn: row.wordEn, partOfSpeech: row.partOfSpeech } },
        update: { meaningTh: row.meaningTh, difficultyLevel: row.difficultyLevel, distractors: row.distractors },
        create: row,
      }),
    ),
  );

  const total = await prisma.vocabulary.count();
  console.log(`Seeded ${rows.length} vocabulary rows (table total: ${total})`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
