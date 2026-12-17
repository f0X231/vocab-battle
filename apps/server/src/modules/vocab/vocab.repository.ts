import type { PrismaClient, Vocabulary } from '@prisma/client';

export type VocabRow = Pick<Vocabulary, 'id' | 'wordEn' | 'meaningTh' | 'partOfSpeech' | 'difficultyLevel' | 'updatedAt'>;

const select = {
  id: true,
  wordEn: true,
  meaningTh: true,
  partOfSpeech: true,
  difficultyLevel: true,
  updatedAt: true,
} as const;

export function createVocabRepository(prisma: PrismaClient) {
  return {
    /** เรียงตาม difficultyLevel, partOfSpeech, wordEn (ลำดับคงที่สำหรับ hash version) */
    list(level?: number): Promise<VocabRow[]> {
      return prisma.vocabulary.findMany({
        where: level === undefined ? undefined : { difficultyLevel: level },
        select,
        orderBy: [{ difficultyLevel: 'asc' }, { partOfSpeech: 'asc' }, { wordEn: 'asc' }],
      });
    },

    /** คำทั้งหมดในช่วง level [min, max] — ใช้เป็น pool ของตัวเลือกหลอก */
    listInLevelRange(min: number, max: number): Promise<VocabRow[]> {
      return prisma.vocabulary.findMany({
        where: { difficultyLevel: { gte: min, lte: max } },
        select,
        orderBy: { id: 'asc' },
      });
    },
  };
}

export type VocabRepository = ReturnType<typeof createVocabRepository>;
