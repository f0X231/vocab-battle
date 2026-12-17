#!/usr/bin/env node
/**
 * สร้างไฟล์เสียง SFX placeholder (.wav 16-bit mono 22.05 kHz) ด้วยการสังเคราะห์เสียงล้วน — ไม่ใช้ไฟล์/ไลบรารีภายนอก
 * ผลลัพธ์ deterministic (RNG มี seed) → รันซ้ำได้ไฟล์เดิม
 *
 *   pnpm --filter @vocab-battle/mobile sfx:generate
 *
 * เปลี่ยนเป็นเสียงจริงภายหลังได้โดยวางไฟล์ชื่อเดิมทับใน src/assets/sfx/ (ต้องเป็น .wav หรือแก้ require ใน services/feedback/sound.ts)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'sfx');

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const buf = (sec) => new Float32Array(Math.round(sec * RATE));
const env = (t, attack, decay) => (t < attack ? t / attack : Math.exp(-(t - attack) / decay));

/** โน้ต (oscillator + envelope) บวกลงใน out ที่เวลา start */
function tone(out, { start = 0, dur, f0, f1 = f0, type = 'sine', gain = 0.5, attack = 0.005, decay = dur / 3, vibrato = 0 }) {
  const n = Math.round(dur * RATE);
  const s0 = Math.round(start * RATE);
  let phase = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / RATE;
    const f = f0 * Math.pow(f1 / f0, t / dur) * (1 + vibrato * Math.sin(TAU * 6 * t));
    phase += (TAU * f) / RATE;
    const p = (phase / TAU) % 1;
    const w =
      type === 'square' ? (p < 0.5 ? 1 : -1) * 0.6 : type === 'triangle' ? 1 - 4 * Math.abs(p - 0.5) : Math.sin(phase);
    out[s0 + i] += w * gain * env(t, attack, decay);
  }
}

/** noise ผ่าน low-pass 1-pole ที่ cutoff เลื่อนจาก c0 → c1 Hz */
function noise(out, { start = 0, dur, c0, c1 = c0, gain = 0.4, attack = 0.002, decay = dur / 3, seed = 1 }) {
  const rnd = mulberry32(seed);
  const n = Math.round(dur * RATE);
  const s0 = Math.round(start * RATE);
  let y = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / RATE;
    const c = c0 * Math.pow(c1 / c0, t / dur);
    const a = 1 - Math.exp((-TAU * c) / RATE);
    y += a * (rnd() * 2 - 1 - y);
    out[s0 + i] += y * gain * env(t, attack, decay);
  }
}

const SOUNDS = {
  // ง้างหมัด: ลมหวือ (noise cutoff ขึ้น)
  attack: () => {
    const o = buf(0.24);
    noise(o, { dur: 0.24, c0: 400, c1: 3500, gain: 0.9, attack: 0.12, decay: 0.05, seed: 11 });
    return o;
  },
  // โดนตี: ตุบต่ำ + เสียงแตก
  hit: () => {
    const o = buf(0.28);
    tone(o, { dur: 0.28, f0: 160, f1: 45, gain: 0.9, decay: 0.08 });
    noise(o, { dur: 0.06, c0: 5000, c1: 900, gain: 0.7, decay: 0.02, seed: 7 });
    return o;
  },
  // บล็อก: เหล็กกระทบ (sine ไม่ลงตัวกันหลายตัว)
  block: () => {
    const o = buf(0.4);
    for (const [f, g, d] of [[520, 0.35, 0.12], [1230, 0.25, 0.08], [1870, 0.2, 0.06], [2650, 0.15, 0.04]]) {
      tone(o, { dur: 0.4, f0: f, gain: g, decay: d, attack: 0.001 });
    }
    noise(o, { dur: 0.02, c0: 8000, gain: 0.4, decay: 0.006, seed: 3 });
    return o;
  },
  // ตอบผิด: buzzer 2 จังหวะลง
  wrong: () => {
    const o = buf(0.36);
    tone(o, { dur: 0.15, f0: 220, type: 'square', gain: 0.35, decay: 0.2, attack: 0.004 });
    tone(o, { start: 0.17, dur: 0.19, f0: 155, type: 'square', gain: 0.35, decay: 0.12, attack: 0.004 });
    return o;
  },
  // KO: บูมใหญ่ + rumble
  ko: () => {
    const o = buf(0.8);
    tone(o, { dur: 0.8, f0: 110, f1: 32, gain: 1, decay: 0.25 });
    noise(o, { dur: 0.8, c0: 1800, c1: 120, gain: 0.6, decay: 0.2, seed: 5 });
    return o;
  },
  // ชนะ: arpeggio ขึ้น C5 E5 G5 C6
  win: () => {
    const o = buf(0.75);
    [523.25, 659.25, 783.99].forEach((f, i) => tone(o, { start: i * 0.1, dur: 0.14, f0: f, type: 'triangle', gain: 0.5, decay: 0.08 }));
    tone(o, { start: 0.3, dur: 0.45, f0: 1046.5, type: 'triangle', gain: 0.55, decay: 0.2, vibrato: 0.004 });
    return o;
  },
  // แพ้: ไล่ลง G4 E4 C4
  lose: () => {
    const o = buf(0.85);
    [392, 329.63].forEach((f, i) => tone(o, { start: i * 0.18, dur: 0.2, f0: f, type: 'triangle', gain: 0.5, decay: 0.12 }));
    tone(o, { start: 0.36, dur: 0.49, f0: 261.63, f1: 246.94, type: 'triangle', gain: 0.5, decay: 0.22, vibrato: 0.01 });
    return o;
  },
  // เสมอ: โน้ตเดียวกัน 2 ครั้ง
  draw: () => {
    const o = buf(0.5);
    tone(o, { dur: 0.18, f0: 440, type: 'triangle', gain: 0.45, decay: 0.1 });
    tone(o, { start: 0.22, dur: 0.28, f0: 440, type: 'triangle', gain: 0.45, decay: 0.12 });
    return o;
  },
};

function toWav(samples) {
  // normalize ให้ peak = 0.7 (≈ -3 dBFS) + fade 3ms หัวท้ายกันเสียงคลิก
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const k = peak > 0 ? 0.7 / peak : 0;
  const fade = Math.round(0.003 * RATE);
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => {
    const edge = Math.min(1, i / fade, (samples.length - 1 - i) / fade);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * k * edge)) * 32767), i * 2);
  });
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const [name, make] of Object.entries(SOUNDS)) {
  const wav = toWav(make());
  writeFileSync(join(OUT_DIR, `${name}.wav`), wav);
  console.log(`${name}.wav  ${(wav.length / 1024).toFixed(1)} KB`);
}
