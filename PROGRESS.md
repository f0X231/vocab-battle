# PROGRESS

- **Current Phase:** Phase 4 Online PvP — server + mobile client เล่นกันได้แล้ว (ทดสอบบน iOS Simulator), เหลือบันทึกผลแมตช์ + rate limit + ทดสอบเครื่องจริง 2 เครื่อง · Phase 3 เหลือ playtest และ Android build
- **Last Updated:** 2026-12-29

> อ่านไฟล์นี้ทุกครั้งที่เริ่ม session และอัปเดตตอนจบ (ดู skill `session-progress-sync`)

## Phase 0 — Workspace Foundation

- [x] Workspace audit (โฟลเดอร์เดิมว่างทั้งหมด, `README.md` ว่าง)
- [x] Folder structure + `.gitkeep`
- [x] Root config: `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `turbo.json`, `docker-compose.yml`, `.env.example`, `.gitignore`
- [x] `packages/tsconfig` (base / node / react)
- [x] `apps/server` starter (Fastify + Socket.io stub, Prisma schema, seed, Dockerfile)
- [x] Claude foundation: `CLAUDE.md` + 4 skills ใน `.claude/skills/`
- [x] Docs: `README.md`, `PROGRESS.md`, `docs/ARCHITECTURE.md`, `docs/API_SOCKET_EVENTS.md`, `docs/DECISIONS.md`, `docs/GAME_DESIGN.md`
- [x] pnpm 10.12.1 + `pnpm install` + `pnpm-lock.yaml`
- [x] `pnpm typecheck` ผ่าน (3/3 tasks)
- [x] PostgreSQL (Podman) + migration แรก
- [x] Initial git commit
- [x] Init `apps/mobile` ด้วย `@react-native-community/cli` 21.1.2 → RN 0.89.1 (ดู Phase 3)

## Phase 1 — `packages/game-core` ✅

- [x] `docs/GAME_DESIGN.md` = balance spec (source of truth)
- [x] Constants ตามสเปก §2 (ตรงกับสเปกทุกค่า)
- [x] `calculateDamage`, `calculateBlockDamage`, `toHitLabel`, `isBlock` (§3.1, §3.3)
- [x] `levelAfterCorrect`, `levelAfterWrong`, `clampDifficulty` (§3.2)
- [x] `resolveHit`, `applyDamageTaken`, `applyWrongAnswer`, `resolveBlock`, `isLockedOut` (§3.2, §3.3)
- [x] `determineMatchResult` (§3.4)
- [x] `pickDistractors`, `buildChoices`, `createQuestionChoices`, seeded RNG + `shuffle` (§4)
- [x] Pending Hit Window (ADR-006): `createMatchState`, `submitAnswer`, `tick` (§3.5)
- [x] `vitest` scripts: `test` (`vitest run`), `test:watch`
- [x] **76 tests ผ่านใน repo** (`pnpm --filter @vocab-battle/game-core test`, vitest 3.2.7) — รวมเคส defender ตอบผิดระหว่าง pending hit แล้ว `tick` +600ms → HIT

## Phase 2 — Backend Monolith (`apps/server`)

- [x] Migration แรก `20261217082632_init` (apply กับ Postgres local แล้ว)
- [x] Seed คำศัพท์ EN–TH 80 คำ (5 ระดับ × NOUN/VERB/ADJECTIVE/ADVERB × 4) แบบ idempotent — รัน 2 รอบ ได้ 80 แถวเท่าเดิม
- [x] Migration `20261217094353_guest_auth_and_match_answer`: `MatchRound` → `MatchAnswer` (1 แถวต่อคำตอบ, enum `AnswerOutcome`), `User.deviceId` (unique) + `nickname`, `username`/`email`/`passwordHash` optional — Vocabulary ยัง 80 แถว
- [x] Module `auth`: `POST /api/auth/guest` (upsert ตาม deviceId → JWT 30d), `GET /api/auth/me`, guard `app.authenticate` (ADR-008)
- [x] Module `vocab`: `GET /api/vocab/pack` (version hash สำหรับ mobile cache), `GET /api/vocab/question` (Solo preview/debug — มีเฉลย)
- [x] Env validation (Zod) + JSON error handler `{ error, message }` + CORS/JWT plugins + server tests 25 ตัว (`app.inject()` + in-memory repo)
- [x] `pnpm db:up` / `db:down` ใช้ `podman compose`
- [ ] Rate limit `POST /api/auth/guest` (ADR-008) ก่อนเปิด public
- [ ] Module `match`: สร้าง/บันทึกผลแมตช์ + `MatchAnswer`
- [ ] ขยายคลังคำ (ชุดใหญ่) — ดู Open Decisions

## Phase 3 — Mobile MVP (`apps/mobile`, Bare RN CLI)

- [x] Init project (RN 0.89.1, New Arch + Hermes เปิดเป็นค่าเริ่มต้น, ไม่มี Expo) — init ในโฟลเดอร์ชั่วคราวแล้ว `rsync --ignore-existing` เข้ามา (`android/`, `ios/` เดิมว่าง)
- [x] `@vocab-battle/mobile` + `@vocab-battle/game-core: workspace:*`, `metro.config.js` (watchFolders + nodeModulesPaths), scripts `typecheck`/`test`
- [x] Metro bundle จริงผ่านทั้ง iOS และ Android (`react-native bundle --dev false`, ~1.8 MB, มี game-core อยู่ใน bundle)
- [x] BattleScreen (logic + UI): HP bar, ตัวเลขดาเมจเด้ง, ป้าย `1 HIT`/`2 HIT COMBO`/`BLOCK`/`MISS`, แถบนับถอยหลัง Pending Hit Window, ตัวจับเวลา, หน้าสรุปผล + Play Again — **ยังไม่ได้รันบนเครื่อง/simulator**
- [x] Solo vs Bot: bot 3 ระดับ (EASY/NORMAL/HARD — ความแม่นยำลดตาม level คำ, คิด 1.8–4.2s, มีโอกาส "สวน" ให้เกิด BLOCK) ผ่าน `submitAnswer`/`tick` ของ game-core
- [x] คลังคำ starter 80 คำฝังในแอป (สำเนาจาก seed) + interface `VocabSource` เตรียมต่อ `GET /api/vocab/pack`
- [x] jest 18 tests (deck, bot, flow 1 HIT/2 HIT/BLOCK/WRONG/KO/TIME_UP, deterministic replay, feedback mapping, render App)
- [x] Build native + รันบน iOS Simulator (`pod install` + `xcodebuild` Debug iphonesimulator ผ่าน, ติดตั้ง/เปิดด้วย `simctl` แล้ว) — Android ยังไม่ได้ build
- [x] หน้าจบเกม: แถว 1 เลือกความยาก EASY/NORMAL/HARD (แค่เลือก), แถว 2 `Play Again` เต็มความกว้าง — ตรวจบน iPhone 17 Pro Simulator แล้ว
- [x] เชื่อม `POST /api/auth/guest` + `GET /api/vocab/pack` (deviceId/nickname/session ใน MMKV, cache pack + version, fallback cached → bundled) + StatusStrip/SettingsSheet (ตั้ง API URL, Login, Sync, เสียง/สั่น) — ทดสอบกับ server จริงบน Simulator: live ✅, ปิด server แล้วเปิดแอปใหม่ = cached ✅
- [x] Android readiness: `scripts/android.mjs` (`android:link-deps` / `android:doctor` / `android:reverse` / `android:bundle-check`, ADR-011) — symlink ครบ, Metro bundle Android มี sprite 72/72, ไม่มีไฟล์ค้างใน `android/app/src/main`
- [ ] Build + รันบน Android จริง (รอ Build-Tools 37.0.0 + NDK 28.2 + พื้นที่ดิสก์ — ดู Blockers)
- [ ] ย้าย cache คลังคำไป OP-SQLite (เมื่อคลังคำใหญ่ — ตอนนี้ JSON ใน MMKV, ADR-009)
- [ ] Local Split-screen 2 ผู้เล่น
- [ ] คลังคำ offline ด้วย OP-SQLite + settings ด้วย MMKV
- [x] โครง Rive: `components/fighter/` (`FighterAvatar` รับ `side` + `animState`, `CharacterStage`, `riveContract.ts` = artboard/state machine/input) — placeholder emoji + Animated (native driver)
- [x] ตัวละคร sprite PNG 12 ตัว × 6 ท่า (ADR-010): `services/characters` (registry + `resolveCharacterPose` + MMKV `character.selectedId`), `scripts/generate-sprites.mjs`, `FighterAvatar` แสดงภาพจริง (p2 พลิก, เท้าชิดพื้นตาม `bottomPad`, preload 6 ท่า), `CharacterPickerModal` (grid 3 คอลัมน์), Bot สุ่มตัวไม่ซ้ำผู้เล่น — ตรวจบน iPhone 17 Pro Simulator (สนาม + หน้าจบเกม) แล้ว; **ยังไม่ได้แตะเลือกตัวละครบน Simulator** (ทดสอบผ่าน jest)
- [x] ชื่อตัวละครตรงกับภาพ (ตรวจทุกท่า) + กระสือ (`char-07`) ลอยเหนือพื้น (`floating` ใน catalog) — `char-10` = ขุนช้าง (ผู้ใช้ยืนยัน 2026-12-19), ยังรอยืนยัน char-05 (ดู Blockers)
- [ ] Rive character จริง (ต้องมีไฟล์ `.riv` + ตรวจ `rive-react-native` กับ New Architecture)
- [x] SFX (`react-native-sound` + `.wav` สังเคราะห์ 8 ไฟล์) + Haptics (`react-native-haptic-feedback`) + ปุ่ม Mute — **ยังไม่ได้ยินเสียง/รู้สึกสั่นจริง** (Simulator ไม่สั่น; ไม่ได้ฟังเสียงระหว่างทดสอบ)

## Phase 4 — Online PvP

- [x] Protocol + room state machine ใน `game-core` (`pvpProtocol.ts`, `pvpRoom.ts`, GAME_DESIGN §3.6, ADR-012)
- [x] Module `game-room`: คิว 1v1 + ห้อง in-memory บน Socket.io, auth ด้วย guest JWT
- [x] Server-authoritative timeline ด้วย `game-core` + events ตาม `docs/API_SOCKET_EVENTS.md`
- [x] Ready timeout, reconnect ภายใน grace 10 วินาที, ปรับแพ้เมื่อหลุด/ออก
- [ ] บันทึกผลลง `Match` / `MatchAnswer` (module `match`)
- [ ] Rate limit ของ socket events ก่อนเปิด public
- [x] Mobile client: เลือกโหมด Solo / PvP, หาคู่, ready, countdown 3 วิ, ต่อสู้, resume, ออกกลางแมตช์ (`services/pvp`, `store/pvpBattle`, `hooks/usePvpBattle`, `screens/PvpScreen`)
- [ ] ทดสอบ PvP บนเครื่องจริง 2 เครื่องผ่าน LAN (รวมสลับแอปไป background / เปลี่ยน Wi-Fi)

## Phase 5 — Web (`apps/web`, Next.js)

- [ ] `create-next-app` ลงใน `apps/web` (merge กับโฟลเดอร์ที่มีอยู่) + `transpilePackages: ['@vocab-battle/game-core']`
- [ ] Battle UI ด้วย Framer Motion + Rive
- [ ] Online PvP ข้ามแพลตฟอร์มกับ mobile

## Blockers / Open Decisions

- **iOS build (เครื่องนี้):** ใช้ได้แล้ว — CocoaPods 1.15.2 อยู่ใน `apps/mobile/vendor/bundle` รันด้วย `/usr/bin/bundle exec pod install` (system Ruby 2.6); `bundle` ของ Homebrew Ruby 4.0 ยังไม่มี gems ชุดนี้
- **`react-native-sound` 0.13.0 patch:** podspec ไม่ link `AVFoundation` → แก้ด้วย `patches/react-native-sound@0.13.0.patch` (ADR-009) ต้องตรวจอีกครั้งเมื่ออัปเวอร์ชัน
- **Guest JWT เก็บใน MMKV ไม่เข้ารหัส** — ย้ายไป Keychain/Keystore ก่อนมีบัญชีจริง/เปิด public
- **Android build (เครื่องนี้, ตรวจ 2026-12-19):** มีแล้ว: JDK 17, `ANDROID_HOME`, `adb`, Platform 37.0, AVD 2 ตัว (API 36 / 36.1) · **ยังขาด:** Build-Tools **37.0.0** (มี 36.1.0, 38.0.0-rc2) และ NDK **28.2.13676358** (มี 30.0) — `./gradlew help` หยุดที่ `NDK not configured` · **ดิสก์ว่าง ~4.6 GB** ควรเคลียร์ก่อนติดตั้ง/build · หลังติดตั้ง: `android:doctor` → เปิด emulator → `android` → `android:reverse` (คำสั่งเต็มใน README)
- **`apps/mobile` ใช้ TypeScript 6.0.3** (ตาม template RN 0.89) ขณะที่ส่วนอื่นใช้ 5.x — typecheck ผ่านทั้งคู่ (pnpm แยก version ให้)
- **คลังคำ starter ใน mobile ซ้ำกับ `apps/server/prisma/seed.ts`** — ตอนนี้เป็นแค่ fallback สุดท้าย (โหลดจริงจาก `GET /api/vocab/pack` แล้ว)
- **Balance (simulation 200 แมตช์/ระดับ, ผู้เล่นจำลองถูก 80% คิด 1.5–3.5s):** จบด้วย KO เกือบทั้งหมด, median 32–40s จาก 90s — ยังไม่แก้ (รอ playtest จริงก่อนแก้ GAME_DESIGN)
- **UI asset / Rive:** ทำ asset เอง, จ้าง, หรือใช้ placeholder ก่อน
- **แหล่งคลังคำศัพท์ชุดใหญ่** (หลักพันคำ) และ license ของข้อมูล — ตอนนี้มี 80 คำที่เขียนเอง
- **`prisma migrate dev` ไม่รันใน shell ที่ไม่ใช่ TTY** เมื่อมี data-loss warning → migration #2 สร้างด้วย `prisma migrate diff` แล้ว apply ด้วย `prisma migrate deploy` (ตรวจ drift = 0 แล้ว); ถ้ารันเองใน terminal ปกติใช้ `pnpm db:migrate` ได้
- **Prisma 7:** `package.json#prisma` (seed config) deprecated ใน Prisma 7 — ย้ายไป `prisma.config.ts` เมื่ออัปเกรด (ADR-007 ล็อก Prisma 6 ไว้ก่อน)
- **ตัวเลขสมดุลเกม + กติกาย่อย §3.5** (ATTACK_IN_PROGRESS, buzzer-beater, ms เดียวกัน) — ยืนยันตอน playtest
- **PvP ไม่มีเวลาต่อข้อ / จำนวนข้อ:** โจทย์รอบ Phase 4 ระบุไว้ แต่ GAME_DESIGN ไม่มีกติกานี้ (จบด้วย KO หรือ 90 วินาที) จึงไม่ได้เพิ่ม — ถ้าต้องการ ต้องกำหนดเวลาและบทลงโทษใน GAME_DESIGN ก่อน
- **ค่าเวลา PvP §3.6** (ready 10s, countdown 3s, grace 10s) เป็นค่าตั้งต้น รอยืนยันตอน playtest
- **Latency ใน PvP:** BLOCK window 600ms วัดจาก server clock — ประเมินหลัง playtest

- **ชื่อตัวละครที่ยังไม่มั่นใจ:** `char-05` = ยักษ์วัดแจ้ง (ยักษ์ตัวขาวหน้าเขียว ถือกระบองทอง — อาจเป็นสหัสเดชะ) · `char-02` = ทศกัณฐ์ (ท่า combo มีหลายแขน) · แก้ได้ที่ `CHARACTER_INFO` ใน `apps/mobile/src/services/characters/catalog.ts` + `EXPECTED_NAMES` ใน `characters.test.ts`
- **ภาพตัวละคร 1.5 MB (12 ตัว)** — ถึง 24 ตัวราว 3 MB; พิจารณา WebP/ลดขนาดภายหลัง

## Session Log

1. **2026-12-17** — ตั้งโครงสร้าง monorepo รอบแรก: audit workspace (ทุกโฟลเดอร์ว่าง), สร้าง root configs, `packages/tsconfig`, `packages/game-core` stubs, `apps/server` starter, `CLAUDE.md`, 4 skills, README/PROGRESS/docs ยังไม่ได้รัน `pnpm install`, typecheck, docker หรือ RN init

2. **2026-12-17** — รับ Game Design & Balance Spec → `docs/GAME_DESIGN.md`; เขียน `packages/game-core` ตามสเปก (constants, damage, block, difficulty, player state transitions, match result, distractors, seeded RNG) + 42 unit tests; อัปเดต skill `game-core-rules`, CLAUDE.md, README เทสผ่านใน scratchpad copy (vitest 3.2.7 + tsc 5) ยังไม่ได้รันผ่าน pnpm ใน repo

3. **2026-12-17** — ตัดสินใจ BLOCK timing แบบ (A) Pending Hit Window (ADR-006); เพิ่ม match reducer `createMatchState`/`submitAnswer`/`tick` ใน `packages/game-core/src/match.ts` + types; เทสรวม 64 ตัวผ่าน (vitest 3.2.7 + tsc ใน scratchpad copy); อัปเดต GAME_DESIGN §1/§3.3/§3.4/§3.5/§4, ARCHITECTURE (state machine + PvP flow แบบคิวอิสระ), API_SOCKET_EVENTS (`attack:pending`, `battle:resolve` HIT/BLOCK, `answer:result`), mark `Vocabulary.distractors` เป็น optional override (`@default([])`) — ยังไม่ได้รัน `prisma format`/migrate

4. **2026-12-17** — ล็อกการตัดสินใจ: ADR-005 → Accepted, ADR-007 (Fastify 5 + Prisma 6), ADR-008 (Guest/Device ID auth; ผู้ใช้ขอเลข 006 แต่ใช้ไปแล้ว) · อัปเดต CLAUDE.md (Prisma 6, Auth MVP) · `GAME_DESIGN.md` มีอยู่แล้วและตรงกับสเปกที่ส่งมาทุกค่า จึงแก้แค่ §4 · root `package.json`: `pnpm.onlyBuiltDependencies` (esbuild, prisma, @prisma/*) · `turbo.json`: `typecheck`/`test` dependsOn `db:generate` · game-core: เพิ่ม `question.ts` (`createQuestionChoices`) + เทสขอบ 599/600/601ms, cap 480 → **75/75 ผ่าน**, `pnpm typecheck` ผ่าน · seed 80 คำ (ตรวจกลุ่มละ 4 คำ, ความหมายไม่ซ้ำ, ตัวเลือกจาก game-core ใช้ได้ทุกคำ) · `prisma migrate dev --name init` + `pnpm db:seed` ×2 → 80 แถว ตรวจใน Postgres แล้วครบ 20 กลุ่ม × 4

5. **2026-12-17** — Phase 2 foundation: root `db:up`/`db:down` → `podman compose` (+ README, CLAUDE.md, คอมเมนต์ใน compose) · game-core เพิ่มเทส defender WRONG ภายใน window ไม่ยกเลิก pending hit → `tick` +600ms = HIT (**76/76 ผ่าน**, ไม่ต้องแก้ `match.ts`) · ตรวจ DB ก่อนแก้: User 0, Match 0, MatchRound 0, Vocabulary 80 → migration `20261217094353_guest_auth_and_match_answer` (สร้างด้วย `migrate diff` + `migrate deploy`, drift 0) · deps ใหม่ใน server: `@fastify/jwt` 10, `fastify-plugin` 6, `zod` 4 · เพิ่ม `src/plugins/{prisma,error-handler}.ts`, `src/lib/http-error.ts`, `src/modules/auth/*`, `src/modules/vocab/*`, env validation ด้วย Zod · `pnpm typecheck` 3/3, `pnpm test` (game-core 76 + server 25), `server build` ผ่าน · HTTP smoke test 18 ข้อกับ `dist/server.js` + Postgres (Podman) ผ่านทั้งหมด, ปิด server และลบ guest user ทดสอบ 2 แถวแล้ว (User 0, Vocabulary 80) · อัปเดต `docs/API_SOCKET_EVENTS.md` (REST auth/vocab + error format), ARCHITECTURE, ADR-008 consequences, skill `monolith-module`

6. **2026-12-17** — Phase 3 เริ่ม: ตรวจ toolchain (Node 24.15, Xcode 27.3 + simulators, ไม่มี CocoaPods, Ruby 2.6.10, ไม่มี Java/ANDROID_HOME/adb) · init RN **0.89.1** ใน scratchpad (`--skip-install --skip-git-init --install-pods false`) แล้ว `rsync --ignore-existing` เข้า `apps/mobile` (ไม่มีไฟล์เดิมถูกทับ; `android/`/`ios/` เดิมว่าง; ไม่มี Expo) · package `@vocab-battle/mobile` + game-core workspace dep, ตัด `@react-native/new-app-screen`, merge metro config, tsconfig เพิ่ม `noUncheckedIndexedAccess` · เขียน `src/store/soloBattle/` (questionDeck, bot, soloBattle reducer, feedback), `src/hooks/` (useSoloBattle loop 50ms, useBattleFeedback, clock), `src/components/` (HpBar, FighterHud, Fighter, DamagePopup, ChoiceGrid, BlockWindowBar, MatchTimer, ResultOverlay), `src/screens/BattleScreen.tsx`, starter vocab 80 คำ · `pnpm typecheck` 4/4, `pnpm test` (game-core 76, mobile 18, server 25), eslint 0 problems, Metro bundle iOS+Android ผ่าน · **ยังไม่ได้ build native / รันบน simulator** (ติด CocoaPods และ Java)

7. **2026-12-17** — Phase 3 polish + server integration: ResultOverlay ใหม่ (segmented EASY/NORMAL/HARD + Play Again เต็มแถว) · deps native ใหม่ `react-native-mmkv` 4.3.2, `react-native-nitro-modules` 0.37.2, `react-native-haptic-feedback` 3.0.0, `react-native-sound` 0.13.0 (ทุกตัวมี TurboModule/Nitro spec, ไม่มี Expo) + `pnpm patch` podspec ของ react-native-sound (ขาด AVFoundation → link ไม่ผ่าน, เจอจาก xcodebuild) · `src/services/{api,auth,storage,feedback}` + `vocab/pack.ts` (sync/cache/fallback, ตัดคำที่สร้างตัวเลือกไม่ได้) · hooks `useServerSync`, `useFeedbackPrefs` · `StatusStrip`, `SettingsSheet`, `components/fighter/*` (แทน `Fighter.tsx`) · `scripts/generate-sfx.mjs` → 8 `.wav` · ADR-009 · ผลจริง: mobile lint 0 problems, `pnpm typecheck` 4/4, `pnpm test` (game-core 76, mobile 53, server 25), Metro bundle iOS/Android ผ่าน (wav อยู่ใน assets / `raw/`), `pod install` + `xcodebuild` iphonesimulator **BUILD SUCCEEDED**, รันบน iPhone 17 Pro Simulator กับ `apps/server` + Postgres: guest 201 + pack 200 → `Server · live`, ปิด server แล้วเปิดแอปใหม่ → `Server · cached` (MMKV จำข้ามการเปิดแอป) · ลบ guest user ที่เกิดจากการทดสอบแล้ว (User 0, Vocabulary 80) · ยังไม่ได้: Android build, ฟังเสียง/ทดสอบสั่นบนเครื่องจริง, กดปุ่มในหน้าตั้งค่าบน Simulator (ไม่มีเครื่องมือแตะจอ)

8. **2026-12-18** — ตัวละคร sprite: ไฟล์อยู่ที่ `apps/mobile/src/assets/characters/` อยู่แล้ว (72 PNG 200×200 RGBA มุมโปร่งใส, 1,540,169 bytes + `.DS_Store` 1 ไฟล์ที่ gitignore อยู่แล้ว — สคริปต์ข้าม) · ทุกตัวหันขวาในภาพต้นฉบับ · ใหม่: `scripts/generate-sprites.mjs` (+ script `sprites:generate`) → `src/services/characters/sprites.generated.ts`, `catalog.ts`, `pose.ts`, `selection.ts`, `hooks/useCharacterSelection.ts`, `components/CharacterPickerModal.tsx` · แก้: `FighterAvatar`/`CharacterStage` (sprite + Animated: charging ออร่า/โน้มตัว, block โล่/ถอย, hit กระพริบแดง, ขนาดตามสนาม + ยกพื้น), `useBattleFeedback` + `feedbackForEvent` (ส่ง `comboCount` ของ HIT event → ท่า combo), `FighterHud` (`tag`), `StatusStrip` (ปุ่มรูปตัวละคร), `ResultOverlay` (sprite win/lose + ชื่อ + ปุ่มเปลี่ยนตัวละคร, props ใหม่เป็น optional), `BattleScreen`, `App` · ADR-010 · ไม่มี native package ใหม่, ไม่แตะ game-core/server · ผลจริง: game-core 76/76, mobile 85/85 (8 suites), server 25/25, `pnpm typecheck` 4/4, mobile lint 0 problems, Metro bundle iOS/Android ผ่าน (PNG 72 ไฟล์ทั้งสองแพลตฟอร์ม, JS iOS 1,951,626 → 2,021,929 bytes), `xcodebuild` Debug iphonesimulator BUILD SUCCEEDED + รันบน iPhone 17 Pro Simulator: สนามแสดง sprite/พลิก p2/ชื่อ HUD ถูก, หน้าจบเกมแสดง lose/win ถูกฝั่ง · ยังไม่ได้: แตะเลือกตัวละคร/ดูท่า combo บน Simulator ด้วยตัวเอง (ไม่มีเครื่องมือแตะจอ), Android build

9. **2026-12-18** — แก้ชื่อตัวละครตามภาพจริง (ดูทุกท่าแบบเต็มขนาด): 01 กินรี, 02 ทศกัณฐ์, 03 ผีกระหัง (กระด้งเป็นปีก + สาก), 04 ชาละวัน, 05 ยักษ์วัดแจ้ง*, 06 เอราวัณ, 07 กระสือ, 08 นางเงือก, 09 เปรต, 10 ผีปอบ*, 11 แม่นาค, 12 พญานาค (* = รอยืนยัน) · เพิ่ม `CharacterDefinition.floating` (`height`, `groundedPoses`) + `floatHeightFor` — กระสือลอย 0.14 ของกรอบ ทุกท่ายกเว้น `lose` (ภาพนอนกับพื้น) + ลอยขึ้นลง ±2.5% / 1.1s, เงาเล็กลงเมื่อลอย · ไม่แตะสคริปต์ generate-sprites · ผลจริง: mobile 89/89, `pnpm typecheck` 4/4, mobile lint 0 problems · **ยังไม่ได้ดูกระสือบน Simulator** (แตะเลือกตัวไม่ได้) — ตรวจระยะลอยด้วยภาพ preview ที่ใช้สูตรเดียวกับแอปแทน

10. **2026-12-19** — Android readiness (ไม่แตะ game-core/server/GAME_DESIGN/`android/`, ไม่มี package ใหม่): symlink `apps/mobile/node_modules/react-native` ที่ทำมือไว้ชี้ผิด (ไป `apps/node_modules`) และ `@react-native/codegen` ไม่มี → `scripts/android.mjs link-deps` ซ่อมให้ รันซ้ำได้ และลิงก์อยู่รอดหลัง `pnpm install` · script `android` เรียก link-deps ให้ก่อนเสมอ · ตรวจแล้วไม่ต้องแก้ manifest: RN Gradle Plugin ตั้ง `usesCleartextTraffic` = true (debug) / false (release) และ debug manifest ของ RN มี `ACCESS_LOCAL_NETWORK` (Android 17) · API ใช้พอร์ต **4000** (ไม่ใช่ 3000) · ผลจริง: game-core 76/76, mobile 89/89, server 25/25, `pnpm typecheck` 4/4, mobile lint 0 problems, Metro bundle Android 2,031,779 bytes + sprite 72/72 · `android:reverse` ทดสอบกับ adb จำลองเท่านั้น · **ยังไม่ได้:** build APK, รันบน emulator/เครื่องจริง

11. **2026-12-19** — เปลี่ยนชื่อ `char-10` จาก ผีปอบ / Phi Pop เป็น **ขุนช้าง / Khun Chang** ตามที่ผู้ใช้ยืนยัน (`catalog.ts` + `EXPECTED_NAMES`) · mobile 89/89, `pnpm typecheck` 4/4, mobile lint 0 problems

12. **2026-12-19** — Phase 4 server: GAME_DESIGN §3.6 + ค่าคงที่ `PVP_*`, `game-core/pvpRoom.ts` + `pvpProtocol.ts`, module `game-room` (socket/service/queue/room/questions), Socket.io ย้ายจาก `server.ts` เป็น plugin ใน `app.ts`, devDependency `socket.io-client` · ไม่แตะ `apps/mobile` และ schema · ผลจริง: game-core 116/116, server 48/48 (17 ข้อเป็น integration ผ่าน socket จริง), mobile 89/89, `pnpm typecheck` 4/4 · smoke test `dist/server.js` + Postgres ด้วยค่า default: จับคู่ → KO 5 hit (160/220/300/360/440) แล้วลบ guest ทดสอบ 2 แถว · ไม่มี script lint ใน server/game-core/root (มีเฉพาะ mobile)

13. **2026-12-19** — Phase 4 mobile client: dependency ใหม่ตัวเดียว `socket.io-client` 4.8.4 (JS ล้วน) · HP/ดาเมจ/ผลแพ้ชนะมาจาก event ทั้งหมด client ส่งแค่ `choiceIndex` · ผู้เล่นอยู่ฝั่งซ้ายเสมอ (กลับด้านใน reducer เมื่อ server ให้เป็น p2) · แยก `BattleField` / `ResultCard` ใช้ร่วมกับ Solo · ผลจริง: mobile 120/120 (ใหม่ 31), `pnpm typecheck` 4/4, mobile lint 0 problems, `android:bundle-check` ผ่าน (sprite 72/72) · E2E ด้วย session ของ mobile 2 ตัวกับ server + Postgres จริง (KO, WRONG, หลุดแล้ว resume ข้อเดิม, rematch, forfeit) ผ่าน · ดูหน้าจอบน iOS Simulator ตั้งแต่หาคู่จนจบแมตช์โดยให้โค้ดชั่วคราวกดแทน (คืนค่าแล้ว) · ยังไม่ได้ทดสอบ: การแตะจริง, เครื่องจริง, Android build · ไม่แตะ `android/`, game-core, server, GAME_DESIGN

14. **2026-12-25** — Pre-Battle Setup Flow & 3-Second Countdown (ไม่แตะ `android/`, `GAME_DESIGN.md`, Prisma schema, `game-core`, `apps/server`; ไม่มี native package ใหม่): เพิ่มหน้า `SetupScreen` เป็นหน้าแรก (`CharacterPickerModal` 12 ตัวรวมกระสือลอยฟ้า/ขุนช้าง + พรีวิวตัวละคร + เลือกระดับความยาก `EASY`/`NORMAL`/`HARD` บันทึกลง MMKV ผ่าน `services/preferences/difficulty.ts` & `hooks/useDifficultySelection.ts` + ปุ่ม `Solo vs Bot` / `PvP 1v1` โดยคงปุ่ม `⚙️` และ `StatusStrip` ไว้) · เพิ่ม `CountdownOverlay` ใช้ร่วมกันทั้ง Solo (`3 → 2 → 1 → FIGHT!`, หยุด game loop ด้วย `paused` ใน `useSoloBattle` และล็อกปุ่มตอบจนครบ 3 วิ + คงเวลา 90s เต็มเมื่อเริ่มสู้) และ PvP (`counting` ผูกกับ `room.phase === 'COUNTDOWN'`, ล็อก `canAnswer` ระหว่างนับถอยหลังแม้คำถามมาก่อนเวลา, และรองรับ `match:resume` ใน `PLAYING` ข้าม countdown ทันทีแม้ clock skew) · แก้/เพิ่มเทสใน `App.test.tsx` และ `PvpScreen.test.tsx` · ผลจริง: mobile **123/123 (10 suites)**, `pnpm typecheck` **4/4**, mobile lint **0 problems**, `android:bundle-check` ผ่าน (JS 2,249,816 bytes · sprite 72/72 · ไม่มีไฟล์ค้างใน `android/app/src/main`)

15. **2026-12-25** — Battle VFX & Motion Polish (pure RN Animated API, ไม่มี Expo/native package ใหม่, ไม่แตะ `android/`): เพิ่ม `BattleVfxOverlay` (speed lines ตอนโจมตี, slash/shockwave burst ตามระดับคอมโบ, shield flare สีฟ้า-ทอง + shock ring + ป้าย `BLOCKED` ตอน `BLOCK`, full-arena flash ตอน `KO`) · ขยาย `DamagePopup` ให้ขนาดและสีเปลี่ยนตามระดับคอมโบ `160`/`220`/`300`/`360`/`440` (`damageStyleForCombo`) · เพิ่ม `impact` burst + `koFlash` + shake throttle (`SHAKE_THROTTLE_MS = 140`, KO override เสมอ) ใน `useBattleFeedback` พร้อม cleanup ทุก timer เมื่อ unmount / `resetKey` (`match:resume` / `Play Again`) · เพิ่ม micro screen shake ใน `BattleField`, อัปเกรด `BlockWindowBar` (pulse + `BLOCK!` badge, วางใต้พื้นสนามไม่บังตัวละครรวมกระสือลอยฟ้า), ปรับโล่สีฟ้า-ทองและ KO slow-fade/knockback ใน `FighterAvatar`, และปรับ `ResultCard` fade-in ช้าลงหลัง KO flash ด้วย interpolation (ไม่มี `setTimeout` ค้าง) · เพิ่มเทส `__tests__/battleVfx.test.tsx` · ผลจริง: mobile **129/129 (11 suites)**, `pnpm typecheck` **4/4**, mobile lint **0 errors**, `android:bundle-check` ผ่าน (JS 2,270,410 bytes · sprite 72/72 · ไม่มีไฟล์ค้างใน `android/app/src/main`)

16. **2026-12-25** — Exit App button & platform-aware helper (ไม่มี Expo/native package ใหม่, ไม่แตะ `android/`, `game-core`, `server`, Prisma schema): เพิ่ม `services/app/exitApp.ts` (`canExitApp`, `confirmExitApp` — Android แสดง `Alert.alert` ยืนยันแล้วรัน `onBeforeExit()` ก่อน `BackHandler.exitApp()`, iOS ไม่บังคับปิดแอปและแจ้งให้ปัดปิดแทน) และ `components/ExitAppButton.tsx` (แสดงเฉพาะ Android, ซ่อนบน iOS) · วางปุ่ม `setup-exit-app` ใน `SetupScreen` และ `result-exit-app` ใน `ResultCard` (ครอบคลุมทั้ง Solo `ResultOverlay` และ PvP `PvpScreen`) เชื่อม `closeSheets` cleanup ใน `App.tsx` · เพิ่มเทส `__tests__/exitApp.test.tsx` · ผลจริง: mobile **135/135 (12 suites)**, `pnpm typecheck` **4/4**, mobile lint **0 problems**, `android:bundle-check` ผ่าน (JS 2,274,733 bytes · sprite 72/72 · ไม่มีไฟล์ค้างใน `android/app/src/main`)

17. **2026-12-29** — 5-Tier Difficulty Model & 5,000-Word EN–TH Dataset (ไม่ใช้ Expo/native package ใหม่, ไม่แตะ `android/`, `docs/GAME_DESIGN.md`, `packages/game-core/`, Prisma schema): ขยายความยากเป็น 5 ระดับ (`VERY_EASY` / `EASY` / `NORMAL` / `HARD` / `VERY_HARD`, default `NORMAL`, แยก CEFR 1:1 แบบ disjoint L1–L5) พร้อม backward-compat ค่าเก่าใน MMKV (`EASY`/`NORMAL`/`HARD`) · อัปเดต `services/preferences/difficulty.ts`, `services/vocab/difficulty.ts`, `BOT_PROFILES`, `questionDeck.ts` (`RECENT_WINDOW=16`), `soloBattle.ts`, `SetupScreen`, `ResultOverlay` · สร้างชุดคำ **5,000 คำ** แยกไฟล์ที่ `apps/server/prisma/data/vocab-5000.json` (รวม 240 starter words + เติมจาก public Oxford/CEFR EN–TH lexicon `Gamezxz/flashcard` — 1,000 คำต่อระดับ ไม่ซ้ำข้ามระดับ 0 คำ, หมายเหตุ: repository ต้นทางไม่มีไฟล์ LICENSE ให้ตรวจ attribution ก่อนเผยแพร่เชิงพาณิชย์) พร้อมสคริปต์ตรวจ `apps/server/scripts/validate-vocab.mjs` · ปรับ `seed.ts` เป็น batch upsert (idempotent ทีละ 250 แถว) และเพิ่ม `vocab.fallback.ts` ให้ `/api/vocab/pack` และ `/api/vocab/question` fallback เมื่อ DB ล่ม · คง `STARTER_VOCAB` ฝั่ง mobile ขนาดเบา (240 คำ) เพื่อไม่ให้ JS/APK bundle บวม · เพิ่ม/อัปเดตเทส `difficulty.test.ts`, `soloBattle.test.ts`, `App.test.tsx`, `ResultOverlay.test.tsx`, `serverServices.test.ts`, `vocab.test.ts` · ผลจริง: validate-vocab **5,000/5,000 PASS**, mobile **143/143 (13 suites)**, server **49/49 (4 suites)**, game-core **116/116 (7 suites)**, `pnpm typecheck` **4/4**, mobile lint **0 problems**, `android:bundle-check` ผ่าน (JS **2,290,146** bytes · sprite **72/72** · ไม่มีไฟล์ค้างใน `android/app/src/main`)

## Next Recommended Task

ทดสอบ PvP บนเครื่องจริง 2 เครื่องผ่าน LAN แล้วทำ module `match` บน server: บันทึกผล PvP ลง `Match`/`MatchAnswer` + rate limit ของ socket events · งานค้างจาก Phase 3: ยืนยันชื่อ char-05, playtest บน iPhone จริง (เสียง, haptics), ติดตั้ง Build-Tools 37.0.0 / NDK 28.2.13676358 แล้ว build Android ครั้งแรก
