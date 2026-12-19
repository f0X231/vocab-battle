import type { ImageSourcePropType } from 'react-native';
import {
  SPRITE_BOTTOM_PAD,
  SPRITE_CHARACTER_IDS,
  SPRITE_POSES,
  SPRITE_SOURCES,
  type SpriteCharacterId,
  type SpritePose,
} from './sprites.generated';

/**
 * Character registry — ข้อมูลตัวละคร (ชื่อ/ทิศทาง) + sprite ที่สร้างจาก scripts/generate-sprites.mjs
 *
 * เพิ่มตัวละคร (char-13 … char-24):
 *   1. วาง src/assets/characters/char-NN-{idle,attack,combo,hurt,win,lose}.png (200×200 RGBA พื้นโปร่งใส)
 *   2. `pnpm --filter @vocab-battle/mobile sprites:generate`
 *   3. เพิ่มชื่อใน CHARACTER_INFO ด้านล่าง — ถ้าลืม typecheck จะฟ้อง (Record<CharacterId, …>)
 */
export type CharacterId = SpriteCharacterId;
export type CharacterPose = SpritePose;
export const CHARACTER_POSES: readonly CharacterPose[] = SPRITE_POSES;

/** ทิศที่ตัวละครหันในไฟล์ภาพต้นฉบับ */
export type CharacterFacing = 'right' | 'left';

export interface CharacterDefinition {
  id: CharacterId;
  nameEn: string;
  nameTh: string;
  /** ทิศที่หันในภาพต้นฉบับ (default 'right') — ใช้ตัดสินว่าต้องพลิกภาพเมื่ออยู่ฝั่งไหน */
  facing?: CharacterFacing;
  sprites: Record<CharacterPose, ImageSourcePropType>;
  /** ช่องว่างโปร่งใสใต้ตัวละครต่อท่า (สัดส่วน 0–1 ของความสูงภาพ) */
  bottomPad: Record<CharacterPose, number>;
  /** ตัวละครที่ลอยเหนือพื้น (เช่น กระสือ) — ไม่ระบุ = ยืนบนพื้น */
  floating?: CharacterFloating;
}

export interface CharacterFloating {
  /** ความสูงที่ลอยจากพื้น (สัดส่วนของขนาดกรอบภาพ) */
  height: number;
  /** ท่าที่แตะพื้นตามภาพ (เช่น lose = นอนกับพื้น) */
  groundedPoses?: readonly CharacterPose[];
}

type CharacterInfo = Pick<CharacterDefinition, 'nameEn' | 'nameTh' | 'facing' | 'floating'>;

// ชื่อยึดตามภาพจริง (ตรวจทุกท่า 2026-12-18) · ทุกตัวในชุดแรกหันขวาในภาพต้นฉบับ
const CHARACTER_INFO: Record<CharacterId, CharacterInfo> = {
  'char-01': { nameEn: 'Kinnari', nameTh: 'กินรี' },
  'char-02': { nameEn: 'Thotsakan', nameTh: 'ทศกัณฐ์' },
  'char-03': { nameEn: 'Phi Krahang', nameTh: 'ผีกระหัง' },
  'char-04': { nameEn: 'Chalawan', nameTh: 'ชาละวัน' },
  'char-05': { nameEn: 'Yak Wat Chaeng', nameTh: 'ยักษ์วัดแจ้ง' },
  'char-06': { nameEn: 'Erawan', nameTh: 'เอราวัณ' },
  // หัวลอย — ลอยทุกท่า ยกเว้น lose (ภาพนอนกับพื้น)
  'char-07': { nameEn: 'Krasue', nameTh: 'กระสือ', floating: { height: 0.14, groundedPoses: ['lose'] } },
  'char-08': { nameEn: 'Mermaid', nameTh: 'นางเงือก' },
  'char-09': { nameEn: 'Phi Pret', nameTh: 'เปรต' },
  'char-10': { nameEn: 'Khun Chang', nameTh: 'ขุนช้าง' },
  'char-11': { nameEn: 'Mae Nak', nameTh: 'แม่นาค' },
  'char-12': { nameEn: 'Phaya Nak', nameTh: 'พญานาค' },
};

export const CHARACTER_IDS: readonly CharacterId[] = SPRITE_CHARACTER_IDS;
export const DEFAULT_CHARACTER_ID: CharacterId = 'char-01';

export const CHARACTERS: readonly CharacterDefinition[] = CHARACTER_IDS.map((id) => ({
  id,
  facing: 'right',
  ...CHARACTER_INFO[id],
  sprites: SPRITE_SOURCES[id],
  bottomPad: SPRITE_BOTTOM_PAD[id],
}));

const BY_ID = new Map<string, CharacterDefinition>(CHARACTERS.map((c) => [c.id, c]));

export function isCharacterId(v: unknown): v is CharacterId {
  return typeof v === 'string' && BY_ID.has(v);
}

/** หาไม่เจอ (เช่นค่าเก่าใน storage) → ตัวละครเริ่มต้น char-01 */
export function getCharacterById(id: string | null | undefined): CharacterDefinition {
  return (id != null && BY_ID.get(id)) || (BY_ID.get(DEFAULT_CHARACTER_ID) as CharacterDefinition);
}

/** สุ่มตัวละครฝั่ง Bot ที่ไม่ซ้ำกับผู้เล่น — rng คืนค่าใน [0, 1) */
export function pickRandomOpponent(excludeId: CharacterId | null | undefined, rng: () => number = Math.random): CharacterId {
  const pool = CHARACTER_IDS.filter((id) => id !== excludeId);
  const r = rng();
  const i = Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * pool.length)));
  return pool[i] ?? DEFAULT_CHARACTER_ID;
}

/**
 * ต้องพลิกภาพแนวนอนไหม: p1 (ซ้าย) ต้องหันขวา, p2 (ขวา) ต้องหันซ้าย — เพื่อหันหน้าเข้าหากัน
 */
export function shouldFlipSprite(side: 'p1' | 'p2', facing: CharacterFacing = 'right'): boolean {
  const want: CharacterFacing = side === 'p1' ? 'right' : 'left';
  return want !== facing;
}

/** ระยะลอยจากพื้นของท่านี้ (สัดส่วนของกรอบภาพ) — 0 = แตะพื้น */
export function floatHeightFor(character: Pick<CharacterDefinition, 'floating'>, pose: CharacterPose): number {
  const f = character.floating;
  if (!f || f.groundedPoses?.includes(pose)) return 0;
  return Math.max(0, f.height);
}
