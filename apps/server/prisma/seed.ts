import { PrismaClient, type PartOfSpeech } from '@prisma/client';

const prisma = new PrismaClient();

// ตัวอย่างข้อมูลขั้นต่ำสำหรับทดสอบ — TODO(phase-2): โหลดคลังคำศัพท์จริงจากไฟล์ JSON/CSV
const SAMPLE_WORDS: Array<{
  wordEn: string;
  meaningTh: string;
  partOfSpeech: PartOfSpeech;
  difficultyLevel: number;
  distractors: string[];
}> = [
  { wordEn: 'apple', meaningTh: 'แอปเปิล', partOfSpeech: 'NOUN', difficultyLevel: 1, distractors: ['ส้ม', 'กล้วย', 'องุ่น'] },
  { wordEn: 'brave', meaningTh: 'กล้าหาญ', partOfSpeech: 'ADJECTIVE', difficultyLevel: 2, distractors: ['ขี้อาย', 'เหนื่อย', 'โกรธ'] },
  { wordEn: 'negotiate', meaningTh: 'เจรจาต่อรอง', partOfSpeech: 'VERB', difficultyLevel: 4, distractors: ['ปฏิเสธ', 'ละเลย', 'ทำลาย'] },
];

async function main() {
  for (const word of SAMPLE_WORDS) {
    await prisma.vocabulary.upsert({
      where: { wordEn_partOfSpeech: { wordEn: word.wordEn, partOfSpeech: word.partOfSpeech } },
      update: word,
      create: word,
    });
  }
  console.log(`Seeded ${SAMPLE_WORDS.length} vocabulary rows`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
