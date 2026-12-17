# PROGRESS

- **Current Phase:** Phase 0 → พร้อมเริ่ม Phase 1 (`packages/game-core`)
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

- [ ] `nextCombo`, `calculateDamage`, `toHitLabel`
- [ ] `isBlock` (block window)
- [ ] `nextDifficulty` (dynamic difficulty)
- [ ] `createBattleState` / `resolveRound` (HP, winner) — รับ clock/RNG เป็น parameter
- [ ] Unit tests (vitest) ครบตาม checklist ใน skill `game-core-rules`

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
- **ตัวเลขสมดุลเกม:** `MAX_HP=1000`, `BASE_DAMAGE=160`, `COMBO_DAMAGE_STEP=60`, `BLOCK_WINDOW_MS=300` เป็นค่าตั้งต้น ต้อง playtest
- **แหล่งคลังคำศัพท์ EN–TH** และ license ของข้อมูล

## Session Log

1. **2026-12-17** — ตั้งโครงสร้าง monorepo รอบแรก: audit workspace (ทุกโฟลเดอร์ว่าง), สร้าง root configs, `packages/tsconfig`, `packages/game-core` stubs, `apps/server` starter, `CLAUDE.md`, 4 skills, README/PROGRESS/docs ยังไม่ได้รัน `pnpm install`, typecheck, docker หรือ RN init

## Next Recommended Task

ติดตั้ง dependency แล้วทำ **Phase 1: implement `nextCombo` + `calculateDamage` + `isBlock` + `nextDifficulty` ใน `packages/game-core` พร้อม unit tests (vitest)**
ไฟล์: `packages/game-core/src/{combo,difficulty}.ts`, `packages/game-core/src/*.test.ts` — ใช้ skill `game-core-rules`
