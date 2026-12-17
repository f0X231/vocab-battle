# PROGRESS

- **Current Phase:** Phase 2 foundation เสร็จ (schema คิวอิสระ + Guest auth + module `auth`/`vocab`) → ถัดไป Phase 3 Mobile MVP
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
- [ ] Init `apps/mobile` ด้วย `@react-native-community/cli` (ดู README)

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

- [ ] Init project + merge metro config + เชื่อม `game-core`
- [ ] BattleScreen: HP bar, damage number, hit label (`1 HIT`/`2 HIT`/`BLOCK`), แอนิเมชันชาร์จระหว่าง pending hit
- [ ] Solo vs Bot (bot ตอบด้วยความแม่นยำ/เวลาที่ปรับตาม difficulty)
- [ ] Local Split-screen 2 ผู้เล่น
- [ ] คลังคำ offline ด้วย OP-SQLite + settings ด้วย MMKV
- [ ] Animation (Reanimated) + Rive character
- [ ] SFX + Haptics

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

- **iOS build:** ต้องใช้ macOS + Xcode — ยืนยันเครื่องที่ใช้ build/test iOS
- **UI asset / Rive:** ทำ asset เอง, จ้าง, หรือใช้ placeholder ก่อน
- **แหล่งคลังคำศัพท์ชุดใหญ่** (หลักพันคำ) และ license ของข้อมูล — ตอนนี้มี 80 คำที่เขียนเอง
- **`prisma migrate dev` ไม่รันใน shell ที่ไม่ใช่ TTY** เมื่อมี data-loss warning → migration #2 สร้างด้วย `prisma migrate diff` แล้ว apply ด้วย `prisma migrate deploy` (ตรวจ drift = 0 แล้ว); ถ้ารันเองใน terminal ปกติใช้ `pnpm db:migrate` ได้
- **`apps/server/.env` ยังใช้ `JWT_SECRET` เป็นค่า placeholder** จาก `.env.example` — dev แค่เตือน แต่ production จะไม่บูต (ต้อง ≥ 32 ตัวและไม่ใช่ placeholder)
- **Prisma 7:** `package.json#prisma` (seed config) deprecated ใน Prisma 7 — ย้ายไป `prisma.config.ts` เมื่ออัปเกรด (ADR-007 ล็อก Prisma 6 ไว้ก่อน)
- **ตัวเลขสมดุลเกม + กติกาย่อย §3.5** (ATTACK_IN_PROGRESS, buzzer-beater, ms เดียวกัน) — ยืนยันตอน playtest
- **Latency ใน PvP:** BLOCK window 600ms วัดจาก server clock — ประเมินหลัง playtest

## Session Log

1. **2026-12-17** — ตั้งโครงสร้าง monorepo รอบแรก: audit workspace (ทุกโฟลเดอร์ว่าง), สร้าง root configs, `packages/tsconfig`, `packages/game-core` stubs, `apps/server` starter, `CLAUDE.md`, 4 skills, README/PROGRESS/docs ยังไม่ได้รัน `pnpm install`, typecheck, docker หรือ RN init

2. **2026-12-17** — รับ Game Design & Balance Spec → `docs/GAME_DESIGN.md`; เขียน `packages/game-core` ตามสเปก (constants, damage, block, difficulty, player state transitions, match result, distractors, seeded RNG) + 42 unit tests; อัปเดต skill `game-core-rules`, CLAUDE.md, README เทสผ่านใน scratchpad copy (vitest 3.2.7 + tsc 5) ยังไม่ได้รันผ่าน pnpm ใน repo

3. **2026-12-17** — ตัดสินใจ BLOCK timing แบบ (A) Pending Hit Window (ADR-006); เพิ่ม match reducer `createMatchState`/`submitAnswer`/`tick` ใน `packages/game-core/src/match.ts` + types; เทสรวม 64 ตัวผ่าน (vitest 3.2.7 + tsc ใน scratchpad copy); อัปเดต GAME_DESIGN §1/§3.3/§3.4/§3.5/§4, ARCHITECTURE (state machine + PvP flow แบบคิวอิสระ), API_SOCKET_EVENTS (`attack:pending`, `battle:resolve` HIT/BLOCK, `answer:result`), mark `Vocabulary.distractors` เป็น optional override (`@default([])`) — ยังไม่ได้รัน `prisma format`/migrate

4. **2026-12-17** — ล็อกการตัดสินใจ: ADR-005 → Accepted, ADR-007 (Fastify 5 + Prisma 6), ADR-008 (Guest/Device ID auth; ผู้ใช้ขอเลข 006 แต่ใช้ไปแล้ว) · อัปเดต CLAUDE.md (Prisma 6, Auth MVP) · `GAME_DESIGN.md` มีอยู่แล้วและตรงกับสเปกที่ส่งมาทุกค่า จึงแก้แค่ §4 · root `package.json`: `pnpm.onlyBuiltDependencies` (esbuild, prisma, @prisma/*) · `turbo.json`: `typecheck`/`test` dependsOn `db:generate` · game-core: เพิ่ม `question.ts` (`createQuestionChoices`) + เทสขอบ 599/600/601ms, cap 480 → **75/75 ผ่าน**, `pnpm typecheck` ผ่าน · seed 80 คำ (ตรวจกลุ่มละ 4 คำ, ความหมายไม่ซ้ำ, ตัวเลือกจาก game-core ใช้ได้ทุกคำ) · `prisma migrate dev --name init` + `pnpm db:seed` ×2 → 80 แถว ตรวจใน Postgres แล้วครบ 20 กลุ่ม × 4

5. **2026-12-17** — Phase 2 foundation: root `db:up`/`db:down` → `podman compose` (+ README, CLAUDE.md, คอมเมนต์ใน compose) · game-core เพิ่มเทส defender WRONG ภายใน window ไม่ยกเลิก pending hit → `tick` +600ms = HIT (**76/76 ผ่าน**, ไม่ต้องแก้ `match.ts`) · ตรวจ DB ก่อนแก้: User 0, Match 0, MatchRound 0, Vocabulary 80 → migration `20261217094353_guest_auth_and_match_answer` (สร้างด้วย `migrate diff` + `migrate deploy`, drift 0) · deps ใหม่ใน server: `@fastify/jwt` 10, `fastify-plugin` 6, `zod` 4 · เพิ่ม `src/plugins/{prisma,error-handler}.ts`, `src/lib/http-error.ts`, `src/modules/auth/*`, `src/modules/vocab/*`, env validation ด้วย Zod · `pnpm typecheck` 3/3, `pnpm test` (game-core 76 + server 25), `server build` ผ่าน · HTTP smoke test 18 ข้อกับ `dist/server.js` + Postgres (Podman) ผ่านทั้งหมด, ปิด server และลบ guest user ทดสอบ 2 แถวแล้ว (User 0, Vocabulary 80) · อัปเดต `docs/API_SOCKET_EVENTS.md` (REST auth/vocab + error format), ARCHITECTURE, ADR-008 consequences, skill `monolith-module`

## Next Recommended Task

Phase 3: Init `apps/mobile` (Bare RN CLI) และเริ่มหน้า BattleScreen แบบ Solo vs Bot เชื่อมกับ `packages/game-core` — ใช้ skill `rn-bare-monorepo` (คำสั่ง init อยู่ใน README) และ `game-core-rules`; คลังคำโหลดจาก `GET /api/vocab/pack` ลง OP-SQLite ได้ภายหลัง
