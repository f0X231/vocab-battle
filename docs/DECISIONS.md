# Architecture Decision Records

รูปแบบ: Context → Decision → Consequences · ADR ที่ Accepted แล้วห้ามแก้ ให้เขียนใหม่แล้ว supersede

---

## ADR-001: Bare React Native CLI แทน Expo

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** เกมต้องการ animation หนัก (Reanimated, Rive), SQLite ประสิทธิภาพสูง (OP-SQLite), MMKV, haptics และต้องการควบคุม native project เต็มที่
- **Decision:** ใช้ `@react-native-community/cli` (Bare) + TypeScript ห้ามใช้ Expo ทุกรูปแบบ
- **Consequences:** (+) ควบคุม Gradle/Xcode ได้เต็มที่ ไม่ติดข้อจำกัดของ Expo · (−) ต้องดูแล native build, อัปเกรด RN เอง, ไม่มี EAS/OTA สำเร็จรูป → ต้องเลือกวิธี CI/CD และ OTA เองภายหลัง

## ADR-002: Monorepo (pnpm + Turborepo) + Monolith server

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** ทีมเล็ก, มี 3 แอป (mobile, web, server) ที่ต้องแชร์กติกาเกมและ types
- **Decision:** ใช้ pnpm workspaces + Turborepo ใน repo เดียว; server เป็น Node.js monolith (Fastify + Socket.io + Prisma) process เดียว แบ่งตาม module
- **Consequences:** (+) แชร์โค้ดง่าย, deploy server ชิ้นเดียว, refactor ข้าม package ใน PR เดียว · (−) ต้องตั้ง Metro ให้รองรับ monorepo; การ scale realtime หลาย instance ต้องเพิ่ม adapter ภายหลัง

## ADR-003: Shared pure TypeScript `game-core`

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** สูตร combo / damage / block window / difficulty ต้องให้ผลเหมือนกันทั้งบน mobile (offline), web และ server (PvP)
- **Decision:** แยก `packages/game-core` เป็น pure TS ไม่มี dependency ของ platform, deterministic (รับ clock/RNG เป็น parameter), consume เป็น TS source
- **Consequences:** (+) กติกาเดียว, เทสง่าย, ไม่ต้อง build แยก · (−) ทุก consumer ต้อง compile TS ของ package นี้ได้ (Metro, Next `transpilePackages`, tsup `noExternal`)

## ADR-004: Server-authoritative Online PvP

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** PvP ต้องยุติธรรมและกันโกง (client แก้ดาเมจ/เวลาได้)
- **Decision:** server เป็น source of truth: client ส่งเฉพาะคำตอบ, server จับเวลา, ตรวจคำตอบ, resolve ด้วย `game-core` แล้ว broadcast
- **Consequences:** (+) กันโกง, state ตรงกันทุก client · (−) latency มีผลกับการตัดสิน BLOCK → อาจต้องชดเชย latency ภายหลัง; server ต้องถือ state ของห้องใน memory

## ADR-005: pnpm `node-linker=hoisted`

- **Date:** 2026-12-17
- **Status:** Accepted (2026-12-17)
- **Context:** React Native autolinking, CocoaPods และ Metro มีปัญหากับ symlink แบบ isolated ของ pnpm ในหลายเวอร์ชัน
- **Decision:** ตั้ง `node-linker=hoisted` ใน root `.npmrc` ตั้งแต่ก่อน `pnpm install` ครั้งแรก
- **Consequences:** (+) ลดปัญหา "Unable to resolve module" / autolinking · (−) เสีย strictness ของ pnpm (phantom dependency ใช้ได้โดยไม่ตั้งใจ) — ทบทวนได้เมื่อ RN tooling รองรับ isolated ดีขึ้น

## ADR-006: Pending Hit Window แทน rollback HP

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** สเปกกำหนดทั้ง "ตอบถูก = โจมตีทันที" และ "ตอบถูกห่างกัน ≤ `BLOCK_WINDOW_MS` = BLOCK" แต่คิวคำถามของแต่ละฝั่งแยกกัน ตอนที่ฝั่งแรกตอบจึงยังไม่รู้ว่าจะโดน block หรือไม่ ทางเลือก: (A) พักการโจมตีไว้ก่อนตัดสิน (B) ตีทันทีแล้ว rollback HP ย้อนหลัง (C) block เฉพาะตอนอีกฝั่งกำลังเล่นแอนิเมชันโจมตี
- **Decision:** เลือก (A) — คำตอบถูกเปิด `pendingHit` นาน `BLOCK_WINDOW_MS` (600ms) แล้วตัดสินเป็น `HIT` หรือ `BLOCK` ครั้งเดียว ใช้ช่วงนั้นเล่นแอนิเมชันพุ่ง/ชาร์จพลัง ทำเป็น reducer `submitAnswer` / `tick` ใน `game-core` (รายละเอียด: `docs/GAME_DESIGN.md` §3.5)
- **Consequences:** (+) ไม่มี HP rollback, server เป็น source of truth 100%, reducer เดียวใช้ได้ทั้ง local และ PvP · (−) ดาเมจถึงตัวช้า 600ms (กลบด้วยแอนิเมชัน); ผู้โจมตีตอบข้อถัดไปไม่ได้ระหว่างชาร์จ; ผู้เรียกต้อง tick ให้ทันเวลา; hit ที่ค้างตอนหมดเวลาถูกตัดสินเป็น buzzer-beater

## ADR-007: ล็อก Fastify 5 + Prisma 6 สำหรับ MVP

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** ยังไม่มีโค้ด server เดิมให้ต้องรักษา; Prisma 7 เปลี่ยนวิธีตั้ง datasource (`prisma.config.ts` + driver adapter) ซึ่งเพิ่มความซับซ้อนช่วงเริ่ม
- **Decision:** ใช้ **Fastify 5** (REST + ใช้ HTTP server เดียวกับ Socket.io) และ **Prisma 6** (`prisma-client-js`, `url = env("DATABASE_URL")`) ตลอดช่วง MVP — ห้ามเปลี่ยนเป็น Express หรืออัปเกรด Prisma major โดยไม่มี ADR ใหม่
- **Consequences:** (+) setup เรียบง่าย, เอกสาร/ตัวอย่างเยอะ · (−) ต้องวางแผน migrate ไป Prisma 7 ภายหลัง; pnpm 10 ต้องอนุญาต build script ของ `prisma`/`@prisma/*` (`pnpm.onlyBuiltDependencies` ใน root `package.json`)

## ADR-008: Guest / Device ID Auth สำหรับ MVP

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** ต้องการให้ผู้เล่นเข้าเกมได้ทันที เก็บสถิติ และแข่ง PvP ได้ โดยไม่ต้องทำ OAuth ตั้งแต่แรก
- **Decision:** MVP ใช้บัญชีแบบ **Guest ผูก Device ID + ตั้ง nickname** → server ออก **JWT** (ลงนามด้วย `JWT_SECRET`) ใช้กับ REST (`Authorization: Bearer`) และ Socket.io (`auth.token`); Google / Apple Sign-In ต่อยอดในเฟสถัดไปโดยผูกกับ `User` เดิม (account linking)
- **Consequences:** (+) onboarding ไม่มีแรงเสียดทาน, ทำได้เร็ว · (−) ลบแอป/เปลี่ยนเครื่อง = เสียบัญชีจนกว่าจะมี account linking; Device ID ปลอมได้ → ต้องมี rate limit และไม่ใช้เป็นหลักฐานตัวตนที่เชื่อถือได้; เพิ่ม `User.deviceId` (unique) + `nickname` แล้วใน migration `20261217094353_guest_auth_and_match_answer`; `POST /api/auth/guest` ยังไม่มี rate limit (ค้างไว้ก่อนเปิด public)

> หมายเหตุเลข ADR: ผู้ใช้ขอเป็น "ADR-006" แต่เลข 006 ถูกใช้กับ Pending Hit Window ไปแล้ว จึงใช้เลขถัดไป

## ADR-009: Native libs ชุดแรกของ mobile + cache คลังคำใน MMKV ชั่วคราว

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** Phase 3 ต้องมี storage ถาวร (deviceId, guest session, prefs, cache `GET /api/vocab/pack`), haptics และ SFX บน Bare RN 0.89.1 + New Architecture โดยไม่ใช้ Expo; CLAUDE.md วางไว้ว่าคลังคำ offline = OP-SQLite แต่ pack ตอนนี้มีแค่ 80 คำ (~10 KB)
- **Decision:** เพิ่ม `react-native-mmkv` 4.3.2 (+ `react-native-nitro-modules` 0.37.2), `react-native-haptic-feedback` 3.0.0, `react-native-sound` 0.13.0 — ทุกตัวมี TurboModule/Nitro spec; โหลดแบบ lazy ใน try/catch (ไม่มี native module = fallback memory store / เงียบ ไม่ crash) · เก็บ pack ล่าสุดเป็น JSON ใน MMKV (`vocab.pack.v1`) **ชั่วคราว** · SFX เป็น `.wav` ที่สังเคราะห์ด้วย `apps/mobile/scripts/generate-sfx.mjs` เล่นผ่าน Metro asset URI · `react-native-sound` 0.13.0 ไม่ประกาศ `AVFoundation` ใน podspec (link iOS ไม่ผ่าน) → แก้ด้วย `pnpm patch` (`patches/react-native-sound@0.13.0.patch`)
- **Consequences:** (+) เปิดแอปเล่นได้ทันทีด้วย cache/bundled, ไม่ต้องแก้ไฟล์ Xcode/Gradle เอง · (−) ต้อง `pod install` + rebuild native; patch ต้องอัปเดตเมื่อเปลี่ยนเวอร์ชัน `react-native-sound`; JWT guest เก็บใน MMKV แบบไม่เข้ารหัส (ย้ายไป Keychain/Keystore ก่อนมีบัญชีจริง); เมื่อคลังคำเกินหลักพันคำให้ย้าย cache ไป OP-SQLite ตาม CLAUDE.md

## ADR-010: ตัวละครเป็น sprite PNG ต่อท่า (ก่อนมี Rive) + registry ที่สร้างจากไฟล์

- **Date:** 2026-12-18
- **Status:** Accepted
- **Context:** มีภาพตัวละครชุดแรก 12 ตัว × 6 ท่า (`idle/attack/combo/hurt/win/lose`, PNG 200×200 RGBA พื้นโปร่งใส) แต่ยังไม่มีไฟล์ `.riv`; ต้องไม่เพิ่ม native package (ไม่ต้อง `pod install` ใหม่) และต้องขยายเป็น 18–24 ตัวได้ง่าย; ภาพแต่ละท่ามีช่องว่างโปร่งใสใต้เท้าไม่เท่ากัน (18–38% ของความสูง)
- **Decision:** ใช้ built-in `Image` + `Animated` · `scripts/generate-sprites.mjs` ตรวจไฟล์ (ชื่อ pattern, ครบ 6 ท่า, RGBA, มุมโปร่งใส) แล้วสร้าง `src/services/characters/sprites.generated.ts` (static `require()` + `bottomPad` ต่อท่า) · ชื่อ/ทิศทางตัวละครอยู่ที่ `catalog.ts` (`Record<CharacterId, …>` บังคับให้ครบ) · `resolveCharacterPose` (pure) แปลง `FighterAnim` + combo ของ HIT event + ผลแมตช์ → ท่า; `charging`/`block` ใช้ภาพ `idle` + เอฟเฟกต์ Animated · ตัวละครที่เลือกเก็บใน MMKV คีย์ `character.selectedId` · `FighterAnim` และ `riveContract.ts` ไม่เปลี่ยน
- **Consequences:** (+) ไม่มี native dependency ใหม่, เพิ่มตัวละคร = วางไฟล์ + รันสคริปต์ + ใส่ชื่อ, เท้าแตะพื้นทุกท่า · (−) ภาพ 72 ไฟล์ (~1.5 MB) ฝังในแอป — ถ้าถึง 24 ตัว (~3 MB) ควรพิจารณา WebP/ลดขนาด หรือดาวน์โหลดตามต้องการ; ต้องรัน `sprites:generate` ทุกครั้งที่เปลี่ยนไฟล์ภาพ (ลืม = `bottomPad` เก่า)

## ADR-011: Symlink แพ็กเกจ React Native ให้ Gradle ด้วยสคริปต์ แทนการแก้ไฟล์ใน `android/`

- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** `node-linker=hoisted` (ADR-005) วาง `react-native`, `@react-native/gradle-plugin`, `@react-native/codegen` ไว้ที่ root `node_modules` แต่ `settings.gradle` และค่าเริ่มต้น `reactNativeDir`/`codegenDir` ของ React Native Gradle Plugin หาที่ `apps/mobile/node_modules` ทางเลือก: (A) แก้ path ใน `settings.gradle` + `app/build.gradle` (B) symlink ด้วยสคริปต์ (C) `postinstall`
- **Decision:** เลือก (B) — `apps/mobile/scripts/android.mjs link-deps` รันซ้ำได้, แทนลิงก์ที่เสีย, ไม่แตะแพ็กเกจจริงที่ pnpm วางไว้เอง · script `android` เรียกให้อัตโนมัติ · ไม่ใช้ `postinstall` เพื่อไม่ให้กระทบการติดตั้งของ CI/iOS/server
- **Consequences:** (+) ไฟล์ใน `android/` ตรงกับ template จึงอัปเกรด RN ง่าย · (−) clone ใหม่หรือลบ `node_modules` แล้วเปิดผ่าน Android Studio / `./gradlew` โดยตรง ต้องรัน `android:link-deps` เองก่อนหนึ่งครั้ง; ถ้า RN เพิ่ม path ใหม่ต้องเพิ่มใน `LINKED`

## ADR-012: Socket.io PvP — ห้องเป็น pure state machine ใน game-core, ห้อง/คิวอยู่ใน memory ของ server

- **Date:** 2026-12-19
- **Status:** Accepted
- **Context:** ต้องมี PvP แบบ server-authoritative (ADR-004) ที่จัดการ ready, การหลุด และ timer หลายตัวพร้อมกัน (hit window, lockout, หมดเวลา, grace) ซึ่งทดสอบยากถ้าผูกกับ socket และเวลาจริง; `GAME_DESIGN.md` เดิมไม่มีกติกาตอนผู้เล่นหลุด
- **Decision:**
  - วงจรห้องทั้งหมดเป็น reducer ใน `game-core/pvpRoom.ts` (รับ `nowMs`, ประมวลผล deadline ตามลำดับเวลาจริงแม้ timer ปลุกช้า); server มีแค่ clock, timer เดียวต่อห้อง, การสุ่มคำถาม และการส่งข้อความ
  - type ของ event และตัวตรวจ payload อยู่ใน `game-core/pvpProtocol.ts` ใช้ร่วมกับ client; คำตอบ request/response ใช้ ack (เฉลยจึงไปถึงผู้ตอบคนเดียว)
  - ชื่อ event ใช้ชุด `queue:* / room:* / round:* / match:* / opponent:*` แทนร่างเดิม (`question:next`, `battle:resolve` ฯลฯ) — `round:*` หมายถึงข้อของผู้เล่นแต่ละคน ไม่ใช่รอบร่วม
  - 1 ผู้ใช้ = 1 socket (ตัวใหม่แทนตัวเดิม) และอยู่ได้ในคิวหรือห้องเดียว; หลุดกลางแมตช์มี grace 10 วินาทีโดยเวลาไม่หยุด (GAME_DESIGN §3.6)
  - โหลดคลังคำตอนเข้าคิว cache 60 วินาที; DB ล้ม = ใช้ชุดล่าสุดที่โหลดได้, ไม่เคยโหลดได้ = `VOCAB_UNAVAILABLE`
- **Consequences:** (+) กติกาและ edge case ของเวลาทดสอบได้แบบ deterministic, mobile ใช้ type เดียวกันได้ทันที · (−) server restart = แมตช์ที่เล่นอยู่หาย; ขยายเกิน 1 instance ต้องมี ADR ใหม่ (adapter + sticky session + ที่เก็บห้อง/คิว); ยังไม่บันทึกผลลง DB; คิวเป็น FIFO ไม่ดู rating
