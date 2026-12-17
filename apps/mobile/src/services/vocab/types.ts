/**
 * รูปคำศัพท์ฝั่ง mobile — ตรงกับ items ของ `GET /api/vocab/pack` (ตัด updatedAt ออก)
 * จึงสลับแหล่งข้อมูลจาก starter → server/OP-SQLite ได้โดยไม่ต้องแก้ตัวเกม
 */
export interface VocabItem {
  id: string;
  wordEn: string;
  meaningTh: string;
  partOfSpeech: string;
  difficultyLevel: number;
}

export type StarterPos = 'NOUN' | 'VERB' | 'ADJECTIVE' | 'ADVERB';

/** แหล่งคลังคำ — ตอนนี้มีแค่ starter; ถัดไป: apiVocabSource (pack) + sqliteVocabSource (cache) */
export interface VocabSource {
  readonly name: string;
  load(): Promise<readonly VocabItem[]>;
}
