#!/usr/bin/env node
/**
 * ตรวจไฟล์ sprite ตัวละคร + สร้าง src/services/characters/sprites.generated.ts
 *
 *   pnpm --filter @vocab-battle/mobile sprites:generate
 *
 * - อ่าน src/assets/characters/char-NN-<pose>.png (pose = idle|attack|combo|hurt|win|lose)
 * - ไฟล์ขยะ (.DS_Store, ._*, __MACOSX) / ชื่อไม่ตรง pattern → เตือน และไม่ใส่ใน registry
 * - ตัวละครที่ท่าไม่ครบ 6 ท่า → เตือน และข้ามทั้งตัว (build ไม่พัง)
 * - ต้องเป็น PNG 8-bit RGBA ไม่ interlace (ถอดรหัสเองด้วย zlib — ไม่ต้องลงไลบรารีเพิ่ม)
 * - วัด "ช่องว่างโปร่งใสใต้ตัวละคร" ของแต่ละท่า (bottomPad, สัดส่วนของความสูงภาพ)
 *   → FighterAvatar เลื่อนภาพลงให้ขอบล่างของตัวละครแตะพื้นทุกท่า (เท้าไม่ลอย / ไม่เด้งตอนสลับท่า)
 *
 * เพิ่มตัวละครใหม่ (char-13 … char-24): วาง PNG 6 ท่า → รันสคริปต์นี้ → เพิ่มชื่อใน catalog.ts (typecheck จะบังคับ)
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSET_DIR = join(ROOT, 'src', 'assets', 'characters');
const OUT_FILE = join(ROOT, 'src', 'services', 'characters', 'sprites.generated.ts');
const POSES = ['idle', 'attack', 'combo', 'hurt', 'win', 'lose'];
const NAME_RE = /^(char-\d{2})-(idle|attack|combo|hurt|win|lose)\.png$/;
/** alpha ต่ำกว่านี้ถือว่าโปร่งใส (ขอบ anti-alias / เงาจาง) */
const ALPHA_THRESHOLD = 16;

function decodePngAlpha(buf, file) {
  const SIG = '89504e470d0a1a0a';
  if (buf.subarray(0, 8).toString('hex') !== SIG) throw new Error(`${file}: not a PNG`);
  let off = 8;
  let width = 0;
  let height = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const [depth, colorType, , , interlace] = data.subarray(8, 13);
      if (depth !== 8 || colorType !== 6 || interlace !== 0) {
        throw new Error(`${file}: need 8-bit RGBA non-interlaced (got depth ${depth}, colorType ${colorType}, interlace ${interlace})`);
      }
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = width * bpp;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * stride + x] = v & 0xff;
    }
  }
  return { width, height, alphaAt: (x, y) => px[y * stride + x * 4 + 3] };
}

function measure(file) {
  const { width, height, alphaAt } = decodePngAlpha(readFileSync(join(ASSET_DIR, file)), file);
  let top = height;
  let bottom = -1;
  let left = width;
  let right = -1;
  let transparent = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = alphaAt(x, y);
      if (a === 0) transparent++;
      if (a > ALPHA_THRESHOLD) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  const corners = [alphaAt(0, 0), alphaAt(width - 1, 0), alphaAt(0, height - 1), alphaAt(width - 1, height - 1)];
  return {
    width,
    height,
    bbox: [left, top, right, bottom],
    transparentRatio: transparent / (width * height),
    cornersTransparent: corners.every((a) => a === 0),
    bottomPad: bottom < 0 ? 0 : (height - 1 - bottom) / height,
  };
}

const warnings = [];
const byChar = new Map();
for (const name of readdirSync(ASSET_DIR).sort()) {
  const m = NAME_RE.exec(name);
  if (!m) {
    warnings.push(`skip (not char-NN-<pose>.png): ${name}`);
    continue;
  }
  const [, id, pose] = m;
  if (!byChar.has(id)) byChar.set(id, {});
  byChar.get(id)[pose] = name;
}

const chars = [];
let totalBytes = 0;
for (const [id, poses] of [...byChar].sort(([a], [b]) => a.localeCompare(b))) {
  const missing = POSES.filter((p) => !poses[p]);
  if (missing.length) {
    warnings.push(`skip ${id}: missing pose(s) ${missing.join(', ')}`);
    continue;
  }
  const metrics = {};
  for (const p of POSES) {
    const info = measure(poses[p]);
    totalBytes += statSync(join(ASSET_DIR, poses[p])).size;
    if (!info.cornersTransparent) warnings.push(`${poses[p]}: corners are not transparent (background?)`);
    if (info.width !== info.height) warnings.push(`${poses[p]}: not square (${info.width}x${info.height})`);
    metrics[p] = info;
  }
  chars.push({ id, poses, metrics });
}

const rel = (f) => `../../assets/characters/${f}`;
const lines = [
  '// AUTO-GENERATED by scripts/generate-sprites.mjs — อย่าแก้มือ (รัน `pnpm --filter @vocab-battle/mobile sprites:generate`)',
  "import type { ImageSourcePropType } from 'react-native';",
  '',
  `export const SPRITE_CHARACTER_IDS = [${chars.map((c) => `'${c.id}'`).join(', ')}] as const;`,
  'export type SpriteCharacterId = (typeof SPRITE_CHARACTER_IDS)[number];',
  `export const SPRITE_POSES = [${POSES.map((p) => `'${p}'`).join(', ')}] as const;`,
  'export type SpritePose = (typeof SPRITE_POSES)[number];',
  '',
  '/** require() แบบ static — Metro ต้องเห็น path ตรงตัวจึงจะ bundle ภาพเข้าไป */',
  'export const SPRITE_SOURCES: Record<SpriteCharacterId, Record<SpritePose, ImageSourcePropType>> = {',
  ...chars.flatMap((c) => [
    `  '${c.id}': {`,
    ...POSES.map((p) => `    ${p}: require('${rel(c.poses[p])}'),`),
    '  },',
  ]),
  '};',
  '',
  '/** ช่องว่างโปร่งใสใต้ตัวละคร (สัดส่วนของความสูงภาพ 0–1) — ใช้เลื่อนภาพให้เท้าแตะพื้น */',
  'export const SPRITE_BOTTOM_PAD: Record<SpriteCharacterId, Record<SpritePose, number>> = {',
  ...chars.map(
    (c) => `  '${c.id}': { ${POSES.map((p) => `${p}: ${c.metrics[p].bottomPad.toFixed(3)}`).join(', ')} },`,
  ),
  '};',
  '',
];
writeFileSync(OUT_FILE, lines.join('\n'));

const sizes = new Set(chars.flatMap((c) => POSES.map((p) => `${c.metrics[p].width}x${c.metrics[p].height}`)));
const pads = chars.flatMap((c) => POSES.map((p) => c.metrics[p].bottomPad));
console.log(`characters: ${chars.length} complete (${chars.length * POSES.length} PNG, ${(totalBytes / 1024).toFixed(0)} KiB)`);
console.log(`sizes: ${[...sizes].join(', ')} · bottomPad ${Math.min(...pads).toFixed(3)}–${Math.max(...pads).toFixed(3)}`);
for (const w of warnings) console.warn(`warn: ${w}`);
console.log(`wrote ${OUT_FILE.replace(ROOT + '/', '')}`);
