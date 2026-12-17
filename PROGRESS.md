# PROGRESS

- **Current Phase:** Phase 1 (`packages/game-core`) — สูตรตามสเปกเสร็จ, รอตัดสินใจเรื่อง timing ของ BLOCK
- **Last Updated:** 2026-12-17

> อ่านไฟล์นี้ทุกครั้งที่เริ่ม session และอัปเดตตอนจบ (ดู skill `session-progress-sync`)

## Phase 0 — Workspace Foundation

- [x] Workspace audit (โฟลเดอร์เดิมว่างทั้งหมด, `README.md` ว่าง)
- [x] Folder structure + `.gitkeep`
- [x] Root config: `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `turbo.json`, `docker-compose.yml`, `.env.example`, `.gitignore`
- [x] `packages/tsconfig` (base / node / react)
- [x] `packages/game-core` stubs (types, constants, function signatures)
- [x] `apps/server` starter (Fastify + Socket.io stub, Prisma schema, seed, Dockerfile)
- [x] Claude foundation: `CLAUDE.md` + 4 skills ใน `.claude/skills/`
- [x] Docs: `README.md`, `PROGRESS.md`, `docs/ARCHITECTURE.md`, `docs/API_SOCKET_EVENTS.md`, `docs/DECISIONS.md`
- [ ] ติดตั้ง pnpm และรัน `pnpm install` (สร้าง `pnpm-lock.yaml`)
- [ ] `pnpm typecheck` ผ่าน
- [ ] `pnpm db:up` + `pnpm db:migrate` ครั้งแรก
- [ ] Init `apps/mobile` ด้วย `@react-native-community/cli` (ดู README)
- [ ] Initial git commit

## Phase 1 — `packages/game-core`

- [x] `docs/GAME_DESIGN.md` = balance spec (source of truth)
- [x] Constants ตามสเปก §2
- [x] `calculateDamage`, `calculateBlockDamage`, `toHitLabel`, `isBlock` (§3.1, §3.3)
- [x] `levelAfterCorrect`, `levelAfterWrong`, `clampDifficulty` (§3.2)
- [x] `resolveHit`, `applyDamageTaken`, `applyWrongAnswer`, `resolveBlock`, `isLockedOut` (§3.2, §3.3)
- [x] `determineMatchResult` (§3.4)
- [x] `pickDistractors`, `buildChoices`, seeded RNG + `shuffle` (§4)
- [x] Unit tests 42 ตัว ผ่าน (รันด้วย vitest 3 + tsc ใน scratchpad copy ไม่ใช่ผ่าน `pnpm test` ใน repo)
- [ ] ตัดสินใจ timing ของ BLOCK กับคิวคำถามแยกกัน แล้วทำ match reducer (`submitAnswer` / `tick`) — ดู Open Decisions
- [ ] รัน `pnpm --filter @vocab-battle/game-core test` ใน repo จริงหลัง `pnpm install`

## Phase 2 — Backend Monolith (`apps/server`)

- [ ] Migration แรกจาก `schema.prisma`
- [ ] Seed คำศัพท์ EN–TH (ชุดเริ่มต้น ≥ 200 คำ ครบ difficulty 1–5 พร้อม distractors)
- [ ] Module `vocab`: `GET /api/vocab` (filter difficulty), endpoint สำหรับ sync คลังคำลงมือถือ
- [ ] Module `auth`: guest / register / login (JWT)
- [ ] Module `match`: สร้าง/บันทึกผลแมตช์
- [ ] Env validation + error handler + tests ด้วย `app.inject()`

## Phase 3 — Mobile MVP (`apps/mobile`, Bare RN CLI)

- [ ] Init project + merge metro config + เชื่อม `game-core`
- [ ] Battle screen: HP bar, damage number, hit label (`1 HIT`/`2 HIT`/`BLOCK`)
- [ ] Solo vs Bot (bot ตอบด้วยความแม่นยำ/เวลาที่ปรับตาม difficulty)
- [ ] Local Split-screen 2 ผู้เล่น
- [ ] คลังคำ offline ด้วย OP-SQLite + settings ด้วย MMKV
- [ ] Animation (Reanimated) + Rive character
- [ ] SFX + Haptics

## Phase 4 — Online PvP

- [ ] Module `game-room`: matchmaking + Socket.io rooms
- [ ] Server-authoritative round resolution ด้วย `game-core`
- [ ] Events ตาม `docs/API_SOCKET_EVENTS.md`
- [ ] Reconnect / disconnect / timeout handling
- [ ] Mobile client เชื่อม socket

## Phase 5 — Web (`apps/web`, Next.js)

- [ ] `create-next-app` ลงใน `apps/web` (merge กับโฟลเดอร์ที่มีอยู่) + `transpilePackages: ['@vocab-battle/game-core']`
- [ ] Battle UI ด้วย Framer Motion + Rive
- [ ] Online PvP ข้ามแพลตฟอร์มกับ mobile

## Blockers / Open Decisions

- **pnpm ยังไม่ได้ติดตั้งในเครื่อง** (ตรวจตอน audit: `pnpm: command not found`) → `corepack enable`; `packageManager` ตั้งไว้ที่ `pnpm@10.12.1` ปรับได้
- **Docker runtime:** เครื่องนี้ `docker --version` รายงานเป็น Podman 6.2.1 → ต้องยืนยันว่า `docker compose` ใช้งานได้
- **iOS build:** ต้องใช้ macOS + Xcode — ยืนยันเครื่องที่ใช้ build/test iOS
- **UI asset / Rive:** ทำ asset เอง, จ้าง, หรือใช้ placeholder ก่อน
- **Fastify vs Express:** เลือก Fastify ไว้ (ยังไม่มีโค้ดเดิม) — รอยืนยัน
- **Prisma 6 vs 7:** ตั้งไว้ Prisma 6 (schema แบบ `url = env(...)`) เพื่อความเรียบง่าย; Prisma 7 เปลี่ยนวิธีตั้ง datasource — พิจารณาอัปเกรดภายหลัง
- **Auth:** guest-first หรือบังคับ login, password vs OAuth
- **ตัวเลขสมดุลเกม:** ยึด `docs/GAME_DESIGN.md` แล้ว — ยังต้อง playtest (ตอนนี้ตอบถูก 5 ข้อติดกัน = KO คู่แข่งที่ HP เต็ม)
- **⚠️ BLOCK timing (สำคัญ):** สเปกบอกว่า "ตอบถูก = โจมตีทันที" และ "ตอบถูกห่างกัน ≤ 600ms = BLOCK" ซึ่งชนกัน เพราะตอนที่ฝั่งแรกตอบ ยังไม่รู้ว่าอีกฝั่งจะตอบถูกภายใน 600ms หรือไม่ ทางเลือก: (A) พักการโจมตีไว้ 600ms ก่อนตัดสิน (B) โจมตีทันทีแล้วหักล้างย้อนหลัง (C) BLOCK เฉพาะตอนที่อีกฝั่งยังเล่นแอนิเมชันโจมตีอยู่
- **BLOCK กับ `correctCount`:** โค้ดนับข้อที่ติด BLOCK เป็นข้อที่ตอบถูก (+1) เพราะสเปกไม่ได้ระบุ — ยืนยัน
- **DOUBLE_KO:** เกิดได้เมื่อ `BLOCK_DAMAGE_MULTIPLIER > 0` เท่านั้น ตอนนี้ตัดสินเป็น DRAW — ยืนยัน
- **Distractor ±1 level:** โค้ดยังบังคับ `partOfSpeech` เดียวกันเมื่อขยายไป ±1 level — ยืนยัน
- **Prisma `Vocabulary.distractors`:** สเปก §4 สร้างตัวเลือกหลอกจากคลังแบบ dynamic → คอลัมน์ `distractors` อาจไม่จำเป็น (หรือใช้เป็น override) — ยังไม่ได้แก้ schema
- **docs/API_SOCKET_EVENTS.md + ARCHITECTURE.md** ยังเขียนแบบ "รอบเดียวกัน คำเดียวกัน" ต้องแก้เป็นคิวแยกกันหลังตัดสินเรื่อง BLOCK timing
- **แหล่งคลังคำศัพท์ EN–TH** และ license ของข้อมูล

## Session Log

1. **2026-12-17** — ตั้งโครงสร้าง monorepo รอบแรก: audit workspace (ทุกโฟลเดอร์ว่าง), สร้าง root configs, `packages/tsconfig`, `packages/game-core` stubs, `apps/server` starter, `CLAUDE.md`, 4 skills, README/PROGRESS/docs ยังไม่ได้รัน `pnpm install`, typecheck, docker หรือ RN init

2. **2026-12-17** — รับ Game Design & Balance Spec → `docs/GAME_DESIGN.md`; เขียน `packages/game-core` ตามสเปก (constants, damage, block, difficulty, player state transitions, match result, distractors, seeded RNG) + 42 unit tests; อัปเดต skill `game-core-rules`, CLAUDE.md, README เทสผ่านใน scratchpad copy (vitest 3.2.7 + tsc 5) ยังไม่ได้รันผ่าน pnpm ใน repo

## Next Recommended Task

ตัดสินใจเรื่อง **BLOCK timing** (ดู Open Decisions) แล้วทำ match reducer ใน `packages/game-core/src/match.ts`: `createMatchState`, `submitAnswer(state, side, correct, questionLevel, nowMs)`, `tick(state, nowMs)` + unit tests — ใช้ skill `game-core-rules`
