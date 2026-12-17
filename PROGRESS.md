# PROGRESS

- **Current Phase:** Phase 3 Mobile MVP เริ่มแล้ว — `apps/mobile` init (RN 0.89.1) + BattleScreen Solo vs Bot (ยังไม่ได้ build native / รันบน simulator)
- **Last Updated:** 2026-12-17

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
- [ ] Build native + รันบน iOS Simulator / Android emulator (ติด toolchain — ดู Blockers)
- [ ] เชื่อม `POST /api/auth/guest` + `GET /api/vocab/pack` → OP-SQLite cache
- [ ] Local Split-screen 2 ผู้เล่น
- [ ] คลังคำ offline ด้วย OP-SQLite + settings ด้วย MMKV
- [ ] Animation (Reanimated) + Rive character (ตอนนี้เป็น placeholder emoji + `FighterAnim` state)
- [ ] SFX + Haptics (มี `FeedbackSink` / cues ไว้แล้ว ยังเป็น no-op)

## Phase 4 — Online PvP

- [ ] Module `game-room`: matchmaking + Socket.io rooms
- [ ] Server-authoritative timeline ด้วย `game-core` (`submitAnswer` / `tick`)
- [ ] Events ตาม `docs/API_SOCKET_EVENTS.md`
- [ ] Reconnect / disconnect / timeout handling
- [ ] Mobile client เชื่อม socket

## Phase 5 — Web (`apps/web`, Next.js)

- [ ] `create-next-app` ลงใน `apps/web` (merge กับโฟลเดอร์ที่มีอยู่) + `transpilePackages: ['@vocab-battle/game-core']`
- [ ] Battle UI ด้วย Framer Motion + Rive
- [ ] Online PvP ข้ามแพลตฟอร์มกับ mobile

## Blockers / Open Decisions

- **iOS build (เครื่องนี้):** มี Xcode 27.3 + iPhone simulators แต่ **ไม่มี CocoaPods** และ Ruby เป็น system 2.6.10 (bundler 1.17) → ยังไม่ได้ `pod install` / build — แนะนำติดตั้ง Ruby ใหม่ (Homebrew/rbenv) แล้ว `cd apps/mobile && bundle install && cd ios && bundle exec pod install`
- **Android build (เครื่องนี้):** **ไม่มี Java** ใน PATH (Android Studio มี JBR = OpenJDK 25 ใน `/Applications/Android Studio.app/Contents/jbr/Contents/Home`), `ANDROID_HOME` ไม่ได้ตั้ง (SDK อยู่ที่ `~/Library/Android/sdk`), ไม่มี `adb` ใน PATH; template ต้องการ compileSdk/build-tools **37** + NDK 28.2 แต่ SDK มีถึง 36.1 และยังไม่มี NDK (Gradle อาจดาวน์โหลดเองถ้ายอมรับ license แล้ว)
- **`apps/mobile` ใช้ TypeScript 6.0.3** (ตาม template RN 0.89) ขณะที่ส่วนอื่นใช้ 5.x — typecheck ผ่านทั้งคู่ (pnpm แยก version ให้)
- **คลังคำ starter ใน mobile ซ้ำกับ `apps/server/prisma/seed.ts`** — ชั่วคราวจนกว่าจะโหลดจาก `GET /api/vocab/pack`
- **Balance (simulation 200 แมตช์/ระดับ, ผู้เล่นจำลองถูก 80% คิด 1.5–3.5s):** จบด้วย KO เกือบทั้งหมด, median 32–40s จาก 90s — ยังไม่แก้ (รอ playtest จริงก่อนแก้ GAME_DESIGN)
- **UI asset / Rive:** ทำ asset เอง, จ้าง, หรือใช้ placeholder ก่อน
- **แหล่งคลังคำศัพท์ชุดใหญ่** (หลักพันคำ) และ license ของข้อมูล — ตอนนี้มี 80 คำที่เขียนเอง
- **`prisma migrate dev` ไม่รันใน shell ที่ไม่ใช่ TTY** เมื่อมี data-loss warning → migration #2 สร้างด้วย `prisma migrate diff` แล้ว apply ด้วย `prisma migrate deploy` (ตรวจ drift = 0 แล้ว); ถ้ารันเองใน terminal ปกติใช้ `pnpm db:migrate` ได้
- **Prisma 7:** `package.json#prisma` (seed config) deprecated ใน Prisma 7 — ย้ายไป `prisma.config.ts` เมื่ออัปเกรด (ADR-007 ล็อก Prisma 6 ไว้ก่อน)
- **ตัวเลขสมดุลเกม + กติกาย่อย §3.5** (ATTACK_IN_PROGRESS, buzzer-beater, ms เดียวกัน) — ยืนยันตอน playtest
- **Latency ใน PvP:** BLOCK window 600ms วัดจาก server clock — ประเมินหลัง playtest

## Session Log

1. **2026-12-17** — ตั้งโครงสร้าง monorepo รอบแรก: audit workspace (ทุกโฟลเดอร์ว่าง), สร้าง root configs, `packages/tsconfig`, `packages/game-core` stubs, `apps/server` starter, `CLAUDE.md`, 4 skills, README/PROGRESS/docs ยังไม่ได้รัน `pnpm install`, typecheck, docker หรือ RN init

2. **2026-12-17** — รับ Game Design & Balance Spec → `docs/GAME_DESIGN.md`; เขียน `packages/game-core` ตามสเปก (constants, damage, block, difficulty, player state transitions, match result, distractors, seeded RNG) + 42 unit tests; อัปเดต skill `game-core-rules`, CLAUDE.md, README เทสผ่านใน scratchpad copy (vitest 3.2.7 + tsc 5) ยังไม่ได้รันผ่าน pnpm ใน repo

3. **2026-12-17** — ตัดสินใจ BLOCK timing แบบ (A) Pending Hit Window (ADR-006); เพิ่ม match reducer `createMatchState`/`submitAnswer`/`tick` ใน `packages/game-core/src/match.ts` + types; เทสรวม 64 ตัวผ่าน (vitest 3.2.7 + tsc ใน scratchpad copy); อัปเดต GAME_DESIGN §1/§3.3/§3.4/§3.5/§4, ARCHITECTURE (state machine + PvP flow แบบคิวอิสระ), API_SOCKET_EVENTS (`attack:pending`, `battle:resolve` HIT/BLOCK, `answer:result`), mark `Vocabulary.distractors` เป็น optional override (`@default([])`) — ยังไม่ได้รัน `prisma format`/migrate

4. **2026-12-17** — ล็อกการตัดสินใจ: ADR-005 → Accepted, ADR-007 (Fastify 5 + Prisma 6), ADR-008 (Guest/Device ID auth; ผู้ใช้ขอเลข 006 แต่ใช้ไปแล้ว) · อัปเดต CLAUDE.md (Prisma 6, Auth MVP) · `GAME_DESIGN.md` มีอยู่แล้วและตรงกับสเปกที่ส่งมาทุกค่า จึงแก้แค่ §4 · root `package.json`: `pnpm.onlyBuiltDependencies` (esbuild, prisma, @prisma/*) · `turbo.json`: `typecheck`/`test` dependsOn `db:generate` · game-core: เพิ่ม `question.ts` (`createQuestionChoices`) + เทสขอบ 599/600/601ms, cap 480 → **75/75 ผ่าน**, `pnpm typecheck` ผ่าน · seed 80 คำ (ตรวจกลุ่มละ 4 คำ, ความหมายไม่ซ้ำ, ตัวเลือกจาก game-core ใช้ได้ทุกคำ) · `prisma migrate dev --name init` + `pnpm db:seed` ×2 → 80 แถว ตรวจใน Postgres แล้วครบ 20 กลุ่ม × 4

5. **2026-12-17** — Phase 2 foundation: root `db:up`/`db:down` → `podman compose` (+ README, CLAUDE.md, คอมเมนต์ใน compose) · game-core เพิ่มเทส defender WRONG ภายใน window ไม่ยกเลิก pending hit → `tick` +600ms = HIT (**76/76 ผ่าน**, ไม่ต้องแก้ `match.ts`) · ตรวจ DB ก่อนแก้: User 0, Match 0, MatchRound 0, Vocabulary 80 → migration `20261217094353_guest_auth_and_match_answer` (สร้างด้วย `migrate diff` + `migrate deploy`, drift 0) · deps ใหม่ใน server: `@fastify/jwt` 10, `fastify-plugin` 6, `zod` 4 · เพิ่ม `src/plugins/{prisma,error-handler}.ts`, `src/lib/http-error.ts`, `src/modules/auth/*`, `src/modules/vocab/*`, env validation ด้วย Zod · `pnpm typecheck` 3/3, `pnpm test` (game-core 76 + server 25), `server build` ผ่าน · HTTP smoke test 18 ข้อกับ `dist/server.js` + Postgres (Podman) ผ่านทั้งหมด, ปิด server และลบ guest user ทดสอบ 2 แถวแล้ว (User 0, Vocabulary 80) · อัปเดต `docs/API_SOCKET_EVENTS.md` (REST auth/vocab + error format), ARCHITECTURE, ADR-008 consequences, skill `monolith-module`

6. **2026-12-17** — Phase 3 เริ่ม: ตรวจ toolchain (Node 24.15, Xcode 27.3 + simulators, ไม่มี CocoaPods, Ruby 2.6.10, ไม่มี Java/ANDROID_HOME/adb) · init RN **0.89.1** ใน scratchpad (`--skip-install --skip-git-init --install-pods false`) แล้ว `rsync --ignore-existing` เข้า `apps/mobile` (ไม่มีไฟล์เดิมถูกทับ; `android/`/`ios/` เดิมว่าง; ไม่มี Expo) · package `@vocab-battle/mobile` + game-core workspace dep, ตัด `@react-native/new-app-screen`, merge metro config, tsconfig เพิ่ม `noUncheckedIndexedAccess` · เขียน `src/store/soloBattle/` (questionDeck, bot, soloBattle reducer, feedback), `src/hooks/` (useSoloBattle loop 50ms, useBattleFeedback, clock), `src/components/` (HpBar, FighterHud, Fighter, DamagePopup, ChoiceGrid, BlockWindowBar, MatchTimer, ResultOverlay), `src/screens/BattleScreen.tsx`, starter vocab 80 คำ · `pnpm typecheck` 4/4, `pnpm test` (game-core 76, mobile 18, server 25), eslint 0 problems, Metro bundle iOS+Android ผ่าน · **ยังไม่ได้ build native / รันบน simulator** (ติด CocoaPods และ Java)

## Next Recommended Task

ติดตั้ง toolchain แล้วรัน Solo vs Bot บน iOS Simulator (CocoaPods ผ่าน Ruby ใหม่ → `pod install` → `pnpm --filter @vocab-battle/mobile ios`) และ/หรือ Android emulator (JDK 17+ + `ANDROID_HOME`) เพื่อ playtest จริง — จากนั้นเชื่อม `POST /api/auth/guest` + `GET /api/vocab/pack` (cache ลง OP-SQLite หลังตรวจ New Architecture) แทนคลังคำ starter
