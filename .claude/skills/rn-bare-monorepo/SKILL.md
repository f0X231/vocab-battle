---
name: rn-bare-monorepo
description: ใช้เมื่อทำงานใน apps/mobile — init/อัปเกรด Bare React Native CLI (ไม่ใช้ Expo), ตั้ง metro.config.js กับ pnpm monorepo, เพิ่มไลบรารี native (reanimated, rive, op-sqlite, mmkv, haptic), ตรวจ New Architecture, และเลือกระหว่าง OP-SQLite กับ MMKV
---

# Bare React Native in pnpm monorepo

## กฎเหล็ก

- **ห้าม Expo** ทุกรูปแบบ (expo, expo-modules, EAS, Expo Router, create-expo-app)
- `android/` และ `ios/` ต้องมาจาก `@react-native-community/cli init` เท่านั้น — ห้ามเขียนไฟล์ Gradle/Xcode ขึ้นเอง
- ห้าม re-init ทับโฟลเดอร์ที่มี native project แล้ว; อัปเกรดใช้ React Native Upgrade Helper
- ใช้ `pnpm` + `node-linker=hoisted` (root `.npmrc`) — autolinking และ Metro เสถียรกว่า isolated linker

## Init (ทำครั้งเดียว ถ้ายังไม่มี `apps/mobile/package.json`)

> ✅ ทำแล้ว 2026-12-17 ด้วย RN **0.89.1** (CLI 21.1.2) — ห้ามรันซ้ำ เก็บขั้นตอนไว้เป็นบันทึก

`apps/mobile` มี `src/` อยู่แล้ว จึง init ในโฟลเดอร์ชั่วคราวแล้ว merge เข้ามาโดยไม่ทับไฟล์เดิม:

```bash
npx @react-native-community/cli@latest init VocabBattle \
  --directory /tmp/vocab-battle-rn --skip-install --skip-git-init
rsync -a --ignore-existing /tmp/vocab-battle-rn/ apps/mobile/
```

จากนั้น:
1. แก้ `apps/mobile/package.json` → `"name": "@vocab-battle/mobile"` และเพิ่ม `"@vocab-battle/game-core": "workspace:*"`
2. merge `metro.config.monorepo.example.js` เข้า `metro.config.js`
3. `pnpm install` ที่ root → `cd apps/mobile && bundle install && cd ios && bundle exec pod install` (Gemfile อยู่ที่ `apps/mobile`)
4. ย้าย/แก้ `App.tsx` ให้ชี้เข้า `src/` (เช่น `src/App.tsx`)

## Metro + pnpm

- `watchFolders: [monorepoRoot]` เพื่อให้เห็น `packages/*`
- `resolver.nodeModulesPaths` ใส่ทั้ง `apps/mobile/node_modules` และ root `node_modules`
- `game-core` เป็น TS source → Metro/Babel compile ให้เอง ไม่ต้อง build ก่อน
- ถ้าเจอ "Unable to resolve module": ตรวจ hoisting, `pnpm install` ใหม่, `pnpm --filter @vocab-battle/mobile start --reset-cache`

## Storage: เลือกอะไรเมื่อไหร่

| ข้อมูล | ใช้ | เหตุผล |
|---|---|---|
| คลังคำศัพท์ offline (หลักพัน+ แถว, query ตาม difficulty/POS, สุ่มคำ) | `@op-engineering/op-sqlite` | SQL query/index, ข้อมูลมีโครงสร้าง, sync จาก server ได้ |
| ประวัติแมตช์ local, สถิติ | `op-sqlite` | ต้อง aggregate |
| settings, เสียงเปิด/ปิด, haptic on/off, token, last-sync timestamp, feature flags | `react-native-mmkv` | key-value sync เร็วมาก |
| state ระหว่างเล่น (HP, combo) | memory (store ใน `src/store/`) | ไม่ต้อง persist |

## ก่อนเพิ่มไลบรารี native ทุกตัว

- [ ] รองรับ **New Architecture** (Fabric/TurboModules) และเวอร์ชัน RN ปัจจุบัน (ดู README/CHANGELOG ของไลบรารี, reactnative.directory)
- [ ] ไม่ต้องพึ่ง Expo modules
- [ ] ระบุขั้นตอน native setup ที่ต้องทำ (pod install, Gradle, Babel plugin เช่น reanimated/worklets) และแจ้งผู้ใช้ก่อนแก้ `android/`/`ios/`
- [ ] ติดตั้งด้วย `pnpm --filter @vocab-battle/mobile add <pkg>` แล้ว `pod install`
- [ ] build ทั้ง Android และ iOS (ถ้ามีเครื่อง macOS) ก่อนถือว่าเสร็จ

## โครง src/

`screens/` (หน้าจอ), `components/` (HP bar, damage number, hit label), `hooks/`, `services/` (api, socket, db, คลังคำ), `store/` (game state ที่เรียก `game-core`), `assets/` (Rive `.riv`, SFX)

- `store/soloBattle/` = pure TS (deck, bot, session reducer, feedback mapping) เทสด้วย jest ได้โดยไม่ต้อง render — ห้ามคำนวณ damage/combo เอง ให้เรียก `submitAnswer` / `tick` ของ game-core เท่านั้น
- hook ใน `hooks/` แค่ป้อนเวลา (`clock.ts`, monotonic) และ input เข้า reducer
- jest: `react-native-safe-area-context` ต้อง mock ด้วย `react-native-safe-area-context/jest/mock` (ดู `__tests__/App.test.tsx`)
- RN 0.89 ไม่มี `StyleSheet.absoluteFillObject` แล้ว

## Native libs ที่ติดตั้งแล้ว (ADR-009)

- `react-native-mmkv` 4.3.2 + `react-native-nitro-modules` 0.37.2 → `src/services/storage/keyValueStore.ts` (`getAppStorage()`; fallback memory store)
- `react-native-haptic-feedback` 3.0.0 → `src/services/feedback/haptics.ts`
- `react-native-sound` 0.13.0 → `src/services/feedback/sound.ts` + `src/assets/sfx/*.wav` (Metro asset; Android release ไปอยู่ `res/raw`)
  - podspec ต้นฉบับขาด `AVFoundation` → `patches/react-native-sound@0.13.0.patch` (root `package.json#pnpm.patchedDependencies`) — ถ้าอัปเวอร์ชันต้องทำ patch ใหม่หรือเช็กว่า upstream แก้แล้ว
- ทุก native module ต้อง `require` แบบ lazy ใน try/catch (TurboModuleRegistry.getEnforcing throw ตอน import ถ้ายังไม่ได้ pod install)
- jest: `.wav` map ไป `__mocks__/fileMock.js`; App รับ `store` / `fetchImpl` / `feedbackDrivers` ทาง props เพื่อเทสโดยไม่แตะ native/network
- ตรวจ native build บน CLI ได้ด้วย `xcodebuild -workspace ios/VocabBattle.xcworkspace -scheme VocabBattle -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build`

