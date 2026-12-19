#!/usr/bin/env node
/**
 * เครื่องมือฝั่ง Android สำหรับ dev (ไม่มี dependency เพิ่ม, ไม่แก้ไฟล์ใน android/)
 *
 *   pnpm --filter @vocab-battle/mobile android:link-deps     symlink แพ็กเกจที่ Gradle หาใน apps/mobile/node_modules
 *   pnpm --filter @vocab-battle/mobile android:doctor        ตรวจ toolchain / symlink / device / server (อ่านอย่างเดียว)
 *   pnpm --filter @vocab-battle/mobile android:reverse       adb reverse API + Metro ให้ทุกเครื่องที่ต่ออยู่
 *   pnpm --filter @vocab-battle/mobile android:bundle-check  bundle JS + assets ลงโฟลเดอร์ชั่วคราว แล้วนับ sprite
 *
 * env: API_PORT (default 4000 = PORT ของ apps/server), METRO_PORT (default 8081)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statfsSync, symlinkSync, unlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(APP, '..', '..');
const API_PORT = process.env.API_PORT ?? '4000';
const METRO_PORT = process.env.METRO_PORT ?? '8081';

/**
 * node-linker=hoisted วางแพ็กเกจไว้ที่ root node_modules แต่ default ของ React Native Gradle Plugin
 * (settings.gradle, reactNativeDir, codegenDir) ชี้ที่ apps/mobile/node_modules
 */
const LINKED = ['react-native', '@react-native/gradle-plugin', '@react-native/codegen'];

const lstat = (p) => lstatSync(p, { throwIfNoEntry: false });
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 15_000, ...opts });

// ---------- link-deps ----------

/** 'ok' = ใช้ได้, 'missing' = ไม่มี, 'broken' = symlink เสียหรือชี้ผิดที่, 'invalid' = มีของจริงอยู่แต่ไม่ใช่แพ็กเกจ */
function linkState(name) {
  const link = join(APP, 'node_modules', name);
  const target = join(REPO, 'node_modules', name);
  const st = lstat(link);
  if (!st) return 'missing';
  // pnpm อาจวางแพ็กเกจจริงไว้ในแอปเองเมื่อเวอร์ชันไม่ตรงกับ root — ใช้ตัวนั้น ไม่แตะ
  if (!st.isSymbolicLink()) return existsSync(join(link, 'package.json')) ? 'ok' : 'invalid';
  if (!existsSync(link) || !existsSync(target)) return 'broken';
  return realpathSync(link) === realpathSync(target) ? 'ok' : 'broken';
}

function linkDeps() {
  for (const name of LINKED) {
    const link = join(APP, 'node_modules', name);
    const target = join(REPO, 'node_modules', name);
    const state = linkState(name);
    if (state === 'ok') {
      console.log(`✓ ${name}`);
      continue;
    }
    if (state === 'invalid') throw new Error(`${link} มีอยู่แต่ไม่ใช่แพ็กเกจ — ตรวจแล้วลบเอง จากนั้นรันใหม่`);
    if (!existsSync(join(target, 'package.json'))) throw new Error(`ไม่พบ ${target} — รัน pnpm install ที่ root ก่อน`);
    mkdirSync(dirname(link), { recursive: true });
    if (state === 'broken') unlinkSync(link);
    const to = relative(realpathSync(dirname(link)), target);
    symlinkSync(to, link, 'dir');
    console.log(`+ ${name} -> ${to}${state === 'broken' ? ' (แทนลิงก์เดิมที่เสีย)' : ''}`);
  }
}

// ---------- adb ----------

function sdkDir() {
  const dirs = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), 'Library/Android/sdk'), join(homedir(), 'Android/Sdk')];
  return dirs.find((d) => d && existsSync(d));
}

function adbPath() {
  const sdk = sdkDir();
  const bundled = sdk && join(sdk, 'platform-tools', 'adb');
  return bundled && existsSync(bundled) ? bundled : 'adb';
}

/** [{ serial, state }] หรือ null ถ้าเรียก adb ไม่ได้ */
function listDevices() {
  const r = run(adbPath(), ['devices']);
  if (r.error || r.status !== 0) return null;
  return r.stdout
    .split('\n')
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .filter((p) => p.length >= 2 && !p[0].startsWith('*'))
    .map(([serial, state]) => ({ serial, state }));
}

function reverse() {
  const devices = listDevices();
  if (!devices) throw new Error('เรียก adb ไม่ได้ — ติดตั้ง platform-tools และตั้ง ANDROID_HOME');
  const ready = devices.filter((d) => d.state === 'device');
  for (const d of devices) if (d.state !== 'device') console.warn(`! ข้าม ${d.serial} (${d.state})`);
  if (ready.length === 0) throw new Error('ไม่มี emulator/เครื่องที่พร้อม — เปิด emulator หรือต่อ USB + อนุญาต USB debugging');
  let failed = false;
  for (const { serial } of ready) {
    for (const port of new Set([API_PORT, METRO_PORT])) {
      const r = run(adbPath(), ['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`]);
      const ok = !r.error && r.status === 0;
      failed ||= !ok;
      console.log(`${ok ? '✓' : '✗'} ${serial} tcp:${port}${ok ? '' : ` — ${(r.stderr || r.error?.message || '').trim()}`}`);
    }
  }
  if (failed) throw new Error('ต่อพอร์ตไม่ครบ');
  console.log(`เครื่องจริง: ตั้ง API URL ในแอป (⚙️) เป็น http://127.0.0.1:${API_PORT} · emulator ใช้ค่าเริ่มต้น 10.0.2.2 ได้เลย`);
}

// ---------- doctor ----------

async function doctor() {
  let failures = 0;
  const pass = (m) => console.log(`✓ ${m}`);
  const warn = (m) => console.log(`! ${m}`);
  const fail = (m) => {
    failures += 1;
    console.log(`✗ ${m}`);
  };
  const check = (ok, label, hint) => (ok ? pass(label) : fail(`${label} — ${hint}`));

  for (const name of LINKED) check(linkState(name) === 'ok', `node_modules/${name}`, 'รัน android:link-deps');

  // Gradle ใช้ JAVA_HOME ก่อน java ใน PATH
  const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
  const jv = run(java, ['-version']);
  const major = Number(/version "(\d+)/.exec(`${jv.stderr ?? ''}${jv.stdout ?? ''}`)?.[1] ?? 0);
  check(major >= 17, `JDK ${major || 'ไม่พบ'}`, 'ต้องใช้ JDK 17 ขึ้นไป');

  const sdk = sdkDir();
  if (!process.env.ANDROID_HOME) warn('ไม่ได้ตั้ง ANDROID_HOME');
  if (!sdk) fail('Android SDK — ไม่พบ');
  else {
    pass(`Android SDK ${sdk}`);
    const gradle = readFileSync(join(APP, 'android', 'build.gradle'), 'utf8');
    const want = (key) => new RegExp(`${key}\\s*=\\s*"?([\\d.]+)`).exec(gradle)?.[1];
    const ls = (d) => (existsSync(join(sdk, d)) ? readdirSync(join(sdk, d)).filter((n) => !n.startsWith('.')) : []);
    const api = want('compileSdkVersion');
    const platforms = ls('platforms');
    const hint = (have) => `มี: ${have.join(', ') || 'ไม่มี'} · ติดตั้งที่ Android Studio > SDK Manager`;
    check(platforms.some((p) => p === `android-${api}` || p === `android-${api}.0`), `SDK Platform ${api}`, hint(platforms));
    const bt = want('buildToolsVersion');
    check(ls('build-tools').includes(bt), `Build-Tools ${bt}`, hint(ls('build-tools')));
    const ndk = want('ndkVersion');
    check(ls('ndk').includes(ndk), `NDK ${ndk}`, hint(ls('ndk')));
  }

  const { bavail, bsize } = statfsSync(APP);
  const freeGb = (bavail * bsize) / 1024 ** 3;
  // เกณฑ์ประมาณ: NDK + Gradle cache + ผล compile C++ ของทุก ABI
  if (freeGb < 15) warn(`ดิสก์ว่าง ${freeGb.toFixed(1)} GB — build ครั้งแรกอาจไม่พอ (แนะนำ 15 GB ขึ้นไป)`);
  else pass(`ดิสก์ว่าง ${freeGb.toFixed(1)} GB`);

  const devices = listDevices();
  if (!devices) fail('adb — เรียกไม่ได้');
  else if (devices.length === 0) warn('ยังไม่มี emulator/เครื่องที่ต่ออยู่');
  else for (const d of devices) (d.state === 'device' ? pass : warn)(`device ${d.serial} (${d.state})`);

  try {
    const res = await fetch(`http://127.0.0.1:${API_PORT}/health`, { signal: AbortSignal.timeout(2000) });
    (res.ok ? pass : warn)(`apps/server :${API_PORT} ตอบ ${res.status}`);
  } catch {
    warn(`apps/server :${API_PORT} ไม่ตอบ (ไม่บังคับ — แอปใช้คลังคำ cached/bundled ได้)`);
  }

  console.log(failures ? `\n${failures} ข้อต้องแก้ก่อน build Android` : '\nพร้อม build Android');
  if (failures) process.exitCode = 1;
}

// ---------- bundle-check ----------

const listFiles = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);

function bundleCheck() {
  const isSprite = /^char-\d{2}-[a-z]+\.png$/;
  const sources = readdirSync(join(APP, 'src/assets/characters')).filter((n) => isSprite.test(n));
  const out = mkdtempSync(join(tmpdir(), 'vocab-battle-android-'));
  try {
    const js = join(out, 'index.android.bundle');
    const cli = join(REPO, 'node_modules/react-native/cli.js');
    const args = [cli, 'bundle', '--platform', 'android', '--dev', 'false', '--entry-file', 'index.js', '--bundle-output', js, '--assets-dest', join(out, 'res')];
    const r = run(process.execPath, args, { cwd: APP, stdio: 'inherit', timeout: 600_000 });
    if (r.error || r.status !== 0) throw new Error('Metro bundle ไม่ผ่าน');

    // Android เปลี่ยนชื่อเป็น src_assets_characters_char01idle.png (ตัด "-" ออก)
    const packed = listFiles(join(out, 'res')).filter((n) => /characters_char.*\.png$/.test(n));
    const missing = sources.filter((s) => !packed.some((p) => p.endsWith(`_${s.replace(/-/g, '')}`)));
    console.log(`JS ${readFileSync(js).length} bytes · sprite ${packed.length}/${sources.length}`);
    if (missing.length || packed.length !== sources.length) throw new Error(`sprite ไม่ตรง: ขาด ${missing.join(', ') || '-'}`);

    // ผล bundle ที่เคยเขียนลง src/main จะซ้ำกับที่ Gradle สร้างเอง (duplicate resources ตอน build release)
    const stray = listFiles(join(APP, 'android/app/src/main')).filter((n) => /^(src_assets_|node_modules_)|\.bundle$/.test(n));
    if (stray.length) throw new Error(`มีไฟล์ bundle ค้างใน android/app/src/main: ${stray.join(', ')}`);
    console.log('✓ ไม่มีไฟล์ bundle ค้างใน android/app/src/main');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

const commands = { 'link-deps': linkDeps, reverse, doctor, 'bundle-check': bundleCheck };
const command = commands[process.argv[2]];
if (!command) {
  console.error(`ใช้: node scripts/android.mjs <${Object.keys(commands).join('|')}>`);
  process.exit(2);
}
try {
  await command();
} catch (err) {
  console.error(`✗ ${err.message}`);
  process.exit(1);
}
