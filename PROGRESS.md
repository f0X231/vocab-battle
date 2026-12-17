# PROGRESS

- **Current Phase:** Phase 1 (`packages/game-core`) เสร็จในเชิงโค้ด — รอรันเทสใน repo จริง แล้วไป Phase 2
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
- [x] ตัดสินใจ BLOCK timing = Pending Hit Window แบบ (A) → ADR-006, GAME_DESIGN §3.5
- [x] Match reducer: `createMatchState`, `submitAnswer`, `tick`, `pendingHit`, events (`ATTACK_PENDING`/`HIT`/`BLOCK`/`WRONG`/`ANSWER_REJECTED`/`MATCH_END`)
- [x] Unit tests 64 ตัว ผ่าน (รันด้วย vitest 3.2.7 + tsc 5 ใน scratchpad copy ไม่ใช่ผ่าน `pnpm test` ใน repo)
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
- **กติกาย่อยของ §3.5 ที่ผมกำหนดเอง (รอยืนยันตอน playtest):** ผู้โจมตีตอบไม่ได้ระหว่างชาร์จ (`ATTACK_IN_PROGRESS`), hit ที่ค้างตอนหมดเวลาลงเป็น buzzer-beater ที่ `endsAt`, เหตุการณ์ ms เดียวกันตัดสินตามลำดับที่ server ประมวลผล
- **Prisma `MatchRound` ไม่เข้ากับคิวอิสระ:** model ปัจจุบันเก็บคำตอบ p1/p2 ต่อ "รอบ" แต่เกมไม่มีรอบร่วมแล้ว → ควรเปลี่ยนเป็น log ต่อคำตอบ/เหตุการณ์ (เช่น `MatchAnswer` + `MatchEvent`) ใน Phase 2 — ยังไม่ได้แก้ schema
- **Latency ใน PvP:** BLOCK window 600ms วัดจาก server clock ผู้เล่นที่ ping สูงจะ block ได้ยากกว่า — ประเมินหลัง playtest
- **แหล่งคลังคำศัพท์ EN–TH** และ license ของข้อมูล

## Session Log

1. **2026-12-17** — ตั้งโครงสร้าง monorepo รอบแรก: audit workspace (ทุกโฟลเดอร์ว่าง), สร้าง root configs, `packages/tsconfig`, `packages/game-core` stubs, `apps/server` starter, `CLAUDE.md`, 4 skills, README/PROGRESS/docs ยังไม่ได้รัน `pnpm install`, typecheck, docker หรือ RN init

2. **2026-12-17** — รับ Game Design & Balance Spec → `docs/GAME_DESIGN.md`; เขียน `packages/game-core` ตามสเปก (constants, damage, block, difficulty, player state transitions, match result, distractors, seeded RNG) + 42 unit tests; อัปเดต skill `game-core-rules`, CLAUDE.md, README เทสผ่านใน scratchpad copy (vitest 3.2.7 + tsc 5) ยังไม่ได้รันผ่าน pnpm ใน repo

3. **2026-12-17** — ตัดสินใจ BLOCK timing แบบ (A) Pending Hit Window (ADR-006); เพิ่ม match reducer `createMatchState`/`submitAnswer`/`tick` ใน `packages/game-core/src/match.ts` + types; เทสรวม 64 ตัวผ่าน (vitest 3.2.7 + tsc ใน scratchpad copy); อัปเดต GAME_DESIGN §1/§3.3/§3.4/§3.5/§4, ARCHITECTURE (state machine + PvP flow แบบคิวอิสระ), API_SOCKET_EVENTS (`attack:pending`, `battle:resolve` HIT/BLOCK, `answer:result`), mark `Vocabulary.distractors` เป็น optional override (`@default([])`) — ยังไม่ได้รัน `prisma format`/migrate

## Next Recommended Task

รัน `pnpm install` + `pnpm --filter @vocab-battle/game-core typecheck && pnpm --filter @vocab-battle/game-core test` ให้ผ่านใน repo จริง แล้วเริ่ม **Phase 2: ปรับ Prisma schema ให้เข้ากับคิวอิสระ (`MatchRound` → log ต่อคำตอบ/เหตุการณ์) + migration แรก** — ใช้ skill `monolith-module`
