import { PrismaClient, type PartOfSpeech } from '@prisma/client';
import { createQuestionChoices, createSeededRng, type VocabCandidate } from '@vocab-battle/game-core';

const prisma = new PrismaClient();

type Pair = readonly [wordEn: string, meaningTh: string];
type SeedPos = Extract<PartOfSpeech, 'NOUN' | 'VERB' | 'ADJECTIVE' | 'ADVERB'>;

/**
 * คลังคำ 240 คำ = 5 ระดับ (A1–C1) × 4 ชนิดคำ × 12 คำ — GAME_DESIGN.md §4
 * ขยายจากชุดเดิม 80 คำ → 240 คำ (3×) โดยคงคำเดิมครบทุกคำ (upsert idempotent)
 * ⚠️ ตรงกับ apps/mobile/src/services/vocab/starterVocab.ts
 * กฎ: meaningTh ห้ามซ้ำกันภายในกลุ่ม (difficultyLevel, partOfSpeech) เดียวกัน
 */
const VOCABULARY: Record<1 | 2 | 3 | 4 | 5, Record<SeedPos, readonly Pair[]>> = {
  // Level 1 — A1 (EASY core: คำพื้นฐานคุ้นเคยสูง)
  1: {
    NOUN: [
      ['water', 'น้ำ'],
      ['house', 'บ้าน'],
      ['friend', 'เพื่อน'],
      ['book', 'หนังสือ'],
      ['apple', 'แอปเปิล'],
      ['chair', 'เก้าอี้'],
      ['school', 'โรงเรียน'],
      ['family', 'ครอบครัว'],
      ['morning', 'ตอนเช้า'],
      ['money', 'เงิน'],
      ['table', 'โต๊ะ'],
      ['street', 'ถนน'],
    ],
    VERB: [
      ['run', 'วิ่ง'],
      ['eat', 'กิน'],
      ['sleep', 'นอนหลับ'],
      ['read', 'อ่าน'],
      ['walk', 'เดิน'],
      ['write', 'เขียน'],
      ['drink', 'ดื่ม'],
      ['open', 'เปิด'],
      ['close', 'ปิด'],
      ['play', 'เล่น'],
      ['listen', 'ฟัง'],
      ['help', 'ช่วยเหลือ'],
    ],
    ADJECTIVE: [
      ['happy', 'มีความสุข'],
      ['big', 'ใหญ่'],
      ['hot', 'ร้อน'],
      ['new', 'ใหม่'],
      ['small', 'เล็ก'],
      ['cold', 'หนาว/เย็น'],
      ['good', 'ดี'],
      ['fast', 'เร็ว'],
      ['slow', 'ช้า'],
      ['clean', 'สะอาด'],
      ['easy', 'ง่าย'],
      ['quiet', 'เงียบ'],
    ],
    ADVERB: [
      ['always', 'เสมอ'],
      ['often', 'บ่อย ๆ'],
      ['here', 'ที่นี่'],
      ['today', 'วันนี้'],
      ['never', 'ไม่เคย'],
      ['now', 'ตอนนี้'],
      ['very', 'มาก'],
      ['well', 'อย่างดี'],
      ['tomorrow', 'พรุ่งนี้'],
      ['yesterday', 'เมื่อวาน'],
      ['again', 'อีกครั้ง'],
      ['together', 'ด้วยกัน'],
    ],
  },
  // Level 2 — A2 (EASY upper / NORMAL entry: คำที่ใช้ในชีวิตประจำวัน)
  2: {
    NOUN: [
      ['weekday', 'วันธรรมดา (จันทร์–ศุกร์)'],
      ['library', 'ห้องสมุด'],
      ['journey', 'การเดินทาง'],
      ['neighbor', 'เพื่อนบ้าน'],
      ['airport', 'สนามบิน'],
      ['ticket', 'ตั๋ว'],
      ['weather', 'สภาพอากาศ'],
      ['market', 'ตลาด'],
      ['kitchen', 'ห้องครัว'],
      ['bridge', 'สะพาน'],
      ['holiday', 'วันหยุดพักผ่อน'],
      ['hobby', 'งานอดิเรก'],
    ],
    VERB: [
      ['borrow', 'ยืม'],
      ['explain', 'อธิบาย'],
      ['forget', 'ลืม'],
      ['arrive', 'มาถึง'],
      ['repair', 'ซ่อมแซม'],
      ['invite', 'เชิญชวน'],
      ['decide', 'ตัดสินใจ'],
      ['prefer', 'ชอบมากกว่า'],
      ['return', 'ส่งคืน/กลับมา'],
      ['choose', 'เลือก'],
      ['share', 'แบ่งปัน'],
      ['visit', 'ไปเยี่ยม'],
    ],
    ADJECTIVE: [
      ['careful', 'ระมัดระวัง'],
      ['dangerous', 'อันตราย'],
      ['famous', 'มีชื่อเสียง'],
      ['polite', 'สุภาพ'],
      ['crowded', 'แออัด'],
      ['hungry', 'หิว'],
      ['healthy', 'สุขภาพดี'],
      ['broken', 'พัง/เสียหาย'],
      ['heavy', 'หนัก'],
      ['bright', 'สว่าง'],
      ['comfortable', 'สบาย'],
      ['excited', 'ตื่นเต้น'],
    ],
    ADVERB: [
      ['sometimes', 'บางครั้ง'],
      ['quickly', 'อย่างรวดเร็ว'],
      ['usually', 'โดยปกติ'],
      ['early', 'ก่อนเวลา'],
      ['slowly', 'อย่างช้า ๆ'],
      ['loudly', 'อย่างเสียงดัง'],
      ['almost', 'เกือบจะ'],
      ['already', 'เรียบร้อยแล้ว'],
      ['abroad', 'ในต่างประเทศ'],
      ['outside', 'ข้างนอก'],
      ['nearly', 'จวนจะ/แทบจะ'],
      ['quietly', 'อย่างเงียบ ๆ'],
    ],
  },
  // Level 3 — B1 (NORMAL core: คำระดับกลาง/บทความ/การทำงาน)
  3: {
    NOUN: [
      ['opportunity', 'โอกาส'],
      ['experience', 'ประสบการณ์'],
      ['environment', 'สิ่งแวดล้อม'],
      ['advice', 'คำแนะนำ'],
      ['deadline', 'กำหนดส่ง'],
      ['solution', 'ทางออก/วิธีแก้'],
      ['challenge', 'ความท้าทาย'],
      ['audience', 'ผู้ชม/ผู้ฟัง'],
      ['budget', 'งบประมาณ'],
      ['agreement', 'ข้อตกลง'],
      ['routine', 'กิจวัตรประจำวัน'],
      ['purpose', 'จุดประสงค์'],
    ],
    VERB: [
      ['achieve', 'ทำได้สำเร็จ'],
      ['improve', 'ปรับปรุงให้ดีขึ้น'],
      ['prepare', 'เตรียม'],
      ['refuse', 'ปฏิเสธ'],
      ['convince', 'โน้มน้าวใจ'],
      ['reduce', 'ลดลง'],
      ['manage', 'บริหารจัดการ'],
      ['support', 'สนับสนุน'],
      ['notice', 'สังเกตเห็น'],
      ['prevent', 'ป้องกันไม่ให้เกิด'],
      ['encourage', 'ให้กำลังใจ/ส่งเสริม'],
      ['organize', 'จัดระเบียบ/จัดงาน'],
    ],
    ADJECTIVE: [
      ['nervous', 'ประหม่า'],
      ['curious', 'อยากรู้อยากเห็น'],
      ['honest', 'ซื่อสัตย์'],
      ['available', 'พร้อมใช้งาน'],
      ['reliable', 'น่าเชื่อถือ'],
      ['creative', 'มีความคิดสร้างสรรค์'],
      ['patient', 'อดทน'],
      ['confident', 'มั่นใจ'],
      ['similar', 'คล้ายคลึงกัน'],
      ['suitable', 'เหมาะสม'],
      ['serious', 'จริงจัง/ร้ายแรง'],
      ['valuable', 'มีคุณค่า'],
    ],
    ADVERB: [
      ['actually', 'ที่จริงแล้ว'],
      ['probably', 'น่าจะ'],
      ['suddenly', 'ทันใดนั้น'],
      ['recently', 'เมื่อเร็ว ๆ นี้'],
      ['eventually', 'ในที่สุด'],
      ['especially', 'โดยเฉพาะอย่างยิ่ง'],
      ['directly', 'โดยตรง'],
      ['certainly', 'อย่างแน่นอน'],
      ['clearly', 'อย่างชัดเจน'],
      ['barely', 'แทบจะไม่'],
      ['frequently', 'อย่างสม่ำเสมอ'],
      ['mostly', 'เป็นส่วนใหญ่'],
    ],
  },
  // Level 4 — B2 (NORMAL upper / HARD entry: คำกึ่งทางการ/วิเคราะห์/ความหมายละเอียด)
  4: {
    NOUN: [
      ['benefit', 'ผลประโยชน์'],
      ['evidence', 'หลักฐาน'],
      ['consequence', 'ผลที่ตามมา'],
      ['strategy', 'กลยุทธ์'],
      ['incentive', 'แรงจูงใจ'],
      ['constraint', 'ข้อจำกัด'],
      ['criterion', 'เกณฑ์การพิจารณา'],
      ['perspective', 'มุมมอง'],
      ['compromise', 'การประนีประนอม'],
      ['priority', 'ลำดับความสำคัญ'],
      ['phenomenon', 'ปรากฏการณ์'],
      ['resource', 'ทรัพยากร'],
    ],
    VERB: [
      ['maintain', 'รักษาให้คงอยู่'],
      ['negotiate', 'เจรจาต่อรอง'],
      ['emphasize', 'เน้นย้ำ'],
      ['acquire', 'ได้มาครอบครอง'],
      ['implement', 'นำไปปฏิบัติจริง'],
      ['evaluate', 'ประเมินผล'],
      ['allocate', 'จัดสรร'],
      ['acknowledge', 'ยอมรับ/รับทราบ'],
      ['distinguish', 'แยกแยะความต่าง'],
      ['anticipate', 'คาดการณ์ล่วงหน้า'],
      ['sustain', 'ค้ำจุนให้ยั่งยืน'],
      ['facilitate', 'อำนวยความสะดวก'],
    ],
    ADJECTIVE: [
      ['accurate', 'แม่นยำ'],
      ['reluctant', 'ไม่เต็มใจ'],
      ['efficient', 'มีประสิทธิภาพ'],
      ['obvious', 'เห็นได้ชัด'],
      ['versatile', 'อเนกประสงค์/ปรับใช้ได้หลากหลาย'],
      ['feasible', 'เป็นไปได้ในทางปฏิบัติ'],
      ['adequate', 'เพียงพอ'],
      ['vulnerable', 'เปราะบาง/อ่อนไหว'],
      ['coherent', 'สอดคล้องเชื่อมโยงกัน'],
      ['crucial', 'สำคัญอย่างยิ่ง'],
      ['comprehensive', 'ครอบคลุมรอบด้าน'],
      ['tentative', 'ชั่วคราว/ยังไม่แน่นอน'],
    ],
    ADVERB: [
      ['merely', 'เพียงแค่'],
      ['nevertheless', 'อย่างไรก็ตาม'],
      ['gradually', 'ทีละน้อย'],
      ['considerably', 'อย่างมาก'],
      ['substantially', 'อย่างมีนัยสำคัญ'],
      ['consequently', 'ด้วยเหตุนี้'],
      ['precisely', 'อย่างเที่ยงตรง'],
      ['approximately', 'โดยประมาณ'],
      ['primarily', 'เป็นหลัก'],
      ['explicitly', 'อย่างชัดแจ้ง'],
      ['significantly', 'อย่างเห็นได้ชัด'],
      ['relatively', 'ค่อนข้าง/เมื่อเทียบกัน'],
    ],
  },
  // Level 5 — C1 (HARD core: คำขั้นสูง/nuance ละเอียด/วิชาการ/เฉียดความหมายใกล้เคียง)
  5: {
    NOUN: [
      ['dilemma', 'ทางเลือกที่ลำบากใจ'],
      ['hypothesis', 'สมมติฐาน'],
      ['integrity', 'ความซื่อตรง'],
      ['scrutiny', 'การตรวจสอบอย่างละเอียด'],
      ['ambiguity', 'ความคลุมเครือตีความได้หลายทาง'],
      ['precedent', 'บรรทัดฐาน/ตัวอย่างอ้างอิง'],
      ['discrepancy', 'ความคลาดเคลื่อนไม่ตรงกัน'],
      ['nuance', 'ความละเอียดอ่อนของความหมาย'],
      ['consensus', 'ฉันทามติ'],
      ['catalyst', 'ตัวเร่งให้เกิดการเปลี่ยนแปลง'],
      ['paradox', 'ความย้อนแย้งที่ดูขัดกัน'],
      ['implication', 'นัยสำคัญที่แฝงอยู่'],
    ],
    VERB: [
      ['mitigate', 'บรรเทาความรุนแรง'],
      ['undermine', 'บ่อนทำลายทีละน้อย'],
      ['advocate', 'สนับสนุนอย่างเปิดเผย'],
      ['deteriorate', 'เสื่อมโทรมลง'],
      ['exacerbate', 'ทำให้แย่ลงหนักขึ้น'],
      ['corroborate', 'ยืนยันด้วยหลักฐานเสริม'],
      ['alleviate', 'คลี่คลาย/ช่วยผ่อนคลาย'],
      ['consolidate', 'รวบรวมให้มั่นคง'],
      ['elicit', 'ดึงคำตอบ/กระตุ้นให้แสดงออก'],
      ['scrutinize', 'เพ่งพินิจตรวจสอบอย่างถี่ถ้วน'],
      ['bolster', 'เสริมกำลังให้แข็งแกร่ง'],
      ['circumvent', 'หลีกเลี่ยงกฎหรืออุปสรรค'],
    ],
    ADJECTIVE: [
      ['ambiguous', 'กำกวม'],
      ['resilient', 'ฟื้นตัวได้เร็ว'],
      ['meticulous', 'พิถีพิถันทุกจุด'],
      ['plausible', 'ฟังดูมีเหตุผล'],
      ['pragmatic', 'ยึดหลักปฏิบัติได้จริง'],
      ['tenuous', 'อ่อนแอ/คลอนแคลน'],
      ['ubiquitous', 'พบเห็นได้ทุกหนทุกแห่ง'],
      ['arbitrary', 'ตามอำเภอใจไร้หลักเกณฑ์'],
      ['eloquent', 'พูดจาโน้มน้าวสละสลวย'],
      ['inherent', 'ติดตัวมาโดยธรรมชาติ'],
      ['candid', 'ตรงไปตรงมาไม่ปิดบัง'],
      ['pervasive', 'แทรกซึมแพร่หลาย'],
    ],
    ADVERB: [
      ['inevitably', 'อย่างหลีกเลี่ยงไม่ได้'],
      ['predominantly', 'โดยส่วนใหญ่'],
      ['arguably', 'อาจกล่าวได้ว่า'],
      ['subsequently', 'ในเวลาต่อมา'],
      ['ostensibly', 'ดูเผิน ๆ เหมือนจะ'],
      ['inadvertently', 'โดยไม่ตั้งใจ/พลั้งเผลอ'],
      ['inherently', 'โดยเนื้อแท้แล้ว'],
      ['decisively', 'อย่างเด็ดขาด'],
      ['simultaneously', 'พร้อม ๆ กัน'],
      ['profoundly', 'อย่างลึกซึ้ง'],
      ['meticulously', 'อย่างละเมียดถี่ถ้วน'],
      ['unequivocally', 'อย่างชัดเจนไร้ข้อกังขา'],
    ],
  },
};

const EXPECTED_TOTAL = 240;
const WORDS_PER_GROUP = 12;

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
          distractors: pairs
            .filter(([w]) => w !== wordEn)
            .slice(0, 3)
            .map(([, th]) => th),
        });
      }
    }
  }
  if (rows.length !== EXPECTED_TOTAL) throw new Error(`expected ${EXPECTED_TOTAL} words, got ${rows.length}`);
  const keys = new Set(rows.map((r) => `${r.wordEn}|${r.partOfSpeech}`));
  if (keys.size !== rows.length) throw new Error('duplicate (wordEn, partOfSpeech)');
  const words = new Set(rows.map((r) => r.wordEn.toLowerCase()));
  if (words.size !== rows.length) throw new Error('duplicate wordEn across levels/POS');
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

  // idempotent: upsert ด้วย unique (wordEn, partOfSpeech) — รันซ้ำได้ ไม่เพิ่มแถวและไม่ลบข้อมูลเดิม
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
