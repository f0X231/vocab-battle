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

`apps/mobile` มี `src/` อยู่แล้ว จึง init ในโฟลเดอร์ชั่วคราวแล้ว merge เข้ามาโดยไม่ทับไฟล์เดิม:

```bash
npx @react-native-community/cli@latest init VocabBattle \
  --directory /tmp/vocab-battle-rn --skip-install --skip-git-init
rsync -a --ignore-existing /tmp/vocab-battle-rn/ apps/mobile/
```

จากนั้น:
1. แก้ `apps/mobile/package.json` → `"name": "@vocab-battle/mobile"` และเพิ่ม `"@vocab-battle/game-core": "workspace:*"`
2. merge `metro.config.monorepo.example.js` เข้า `metro.config.js`
3. `pnpm install` ที่ root → `cd apps/mobile/ios && bundle install && bundle exec pod install`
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

`screens/` (หน้าจอ), `components/` (HP bar, damage number, hit label), `hooks/`, `services/` (api, socket, db), `store/` (game state ที่เรียก `game-core`), `assets/` (Rive `.riv`, SFX)
