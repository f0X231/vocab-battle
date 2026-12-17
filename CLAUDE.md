# CLAUDE.md — vocab-battle

เกมทายคำศัพท์ EN–TH แบบ 1v1 Fighting UI (HP bar, เลขดาเมจ `-160`/`-220`, ป้าย `1 HIT`/`2 HIT`/`BLOCK`)
Monorepo + Monolith — **Mobile ก่อน, Web ทีหลัง**

**เริ่มทุก Session:** อ่าน `PROGRESS.md` (เฟสปัจจุบัน + Next Recommended Task) และไฟล์นี้ก่อนแก้โค้ด

## Stack constraints (ห้ามเปลี่ยนโดยไม่ถามผู้ใช้ก่อน)

| ส่วน | Stack |
|---|---|
| `apps/mobile` | **Bare React Native CLI** + TypeScript — **ห้ามใช้ Expo ทุกรูปแบบ** (ไม่มี `expo`, `expo-*`, `app.json` แบบ Expo, EAS) |
| `apps/web` | Next.js App Router + TypeScript (+ Framer Motion, Rive) |
| `apps/server` | Node.js Monolith: **Fastify 5** + Socket.io + **Prisma 6** + PostgreSQL (ล็อกไว้ ADR-007) |
| `packages/game-core` | **Pure TypeScript เท่านั้น** — ห้าม import React / React Native / Node APIs / DOM |
| `packages/tsconfig` | base / node / react tsconfig ที่แชร์ทั้ง repo |
| Tooling | pnpm workspaces (`node-linker=hoisted`) + Turborepo + `docker-compose.yml` (รันด้วย `podman compose`) |

หลักสถาปัตยกรรม:
- **PvP: Server เป็น Source of Truth** — client ส่งแค่ "คำตอบ" server คำนวณ HP/damage/combo/block ด้วย `game-core` แล้ว broadcast
- กติกาเกม (combo, damage, block window, difficulty) อยู่ที่ `packages/game-core` ที่เดียว ห้ามเขียนซ้ำในแอป
- **ตัวเลขและสูตรเกมยึด `docs/GAME_DESIGN.md`** — ปรับสมดุลต้องแก้เอกสารนั้นก่อน แล้วค่อยแก้โค้ด + unit test
- Mobile: คลังคำศัพท์ offline = `@op-engineering/op-sqlite`, settings/flags เล็กๆ = `react-native-mmkv`
- **Auth MVP = Guest / Device ID + nickname → JWT** (ADR-008); Google/Apple Login เฟสถัดไป

## Folder map (โค้ดใหม่วางที่ไหน)

```
apps/mobile/src/{screens,components,hooks,services,store,assets}   # UI + state ของแอปมือถือ
apps/mobile/android, apps/mobile/ios                               # สร้างโดย RN CLI เท่านั้น — แตะเมื่อจำเป็น
apps/web/src/{app,components,lib}                                  # Next.js (เฟส 5)
apps/server/src/modules/<name>/                                    # 1 โฟลเดอร์ต่อ 1 domain: auth, vocab, match, game-room
apps/server/src/config/                                            # env, config กลาง
apps/server/prisma/                                                # schema.prisma, migrations, seed.ts
packages/game-core/src/                                            # กติกาเกม pure TS + unit tests
docs/                                                              # GAME_DESIGN (balance spec), ARCHITECTURE, API_SOCKET_EVENTS, DECISIONS (ADR)
.claude/skills/                                                    # skill เฉพาะโปรเจกต์
```

## Commands

```bash
pnpm install                       # ติดตั้งทั้ง workspace
pnpm db:up / pnpm db:down          # เปิด/ปิด PostgreSQL (podman compose)
pnpm db:migrate                    # prisma migrate dev (apps/server)
pnpm db:seed                       # seed คำศัพท์ตัวอย่าง
pnpm dev:server                    # Fastify + Socket.io (tsx watch) ที่ :4000
pnpm dev:mobile                    # Metro bundler
pnpm --filter @vocab-battle/mobile android | ios
pnpm dev:web                       # Next.js (หลัง init apps/web)
pnpm typecheck / pnpm test / pnpm build
pnpm --filter @vocab-battle/game-core test
podman compose --profile app up -d --build   # รัน server ใน container
```

## Vibe Coding workflow rules

1. เริ่ม session: อ่าน `PROGRESS.md` + `CLAUDE.md` → ยืนยันงานที่จะทำกับผู้ใช้ถ้าไม่ชัด
2. แก้เฉพาะไฟล์ในขอบเขตงาน ห้ามรื้อ/ย้าย/rename โฟลเดอร์ที่ไม่ได้ขอ
3. ตรวจก่อนสร้าง: ห้ามเขียนทับไฟล์ที่มีเนื้อหาอยู่แล้วโดยไม่อ่านก่อน
4. ก่อนเพิ่มแพ็กเกจ React Native: ตรวจว่ารองรับ **New Architecture** (Fabric/TurboModules) และเวอร์ชัน RN ปัจจุบัน; หลีกเลี่ยงการแก้ `android/`/`ios/` ถ้าไม่จำเป็น — ถ้าต้องแก้ ให้บอกผู้ใช้ว่าแก้อะไรและทำไม
5. เปลี่ยนกติกาเกม → แก้ `docs/GAME_DESIGN.md` ก่อน → แก้ `packages/game-core` + unit test ทุกครั้ง
6. เปลี่ยน Socket event / REST endpoint → อัปเดต `docs/API_SOCKET_EVENTS.md` ใน commit เดียวกัน
7. เปลี่ยน `schema.prisma` → สร้าง migration ด้วย `pnpm db:migrate` ห้ามแก้ไฟล์ migration เก่า
8. จบ milestone: อัปเดต `PROGRESS.md` และบันทึกการตัดสินใจสำคัญเป็น ADR ใน `docs/DECISIONS.md` (ดู skill `session-progress-sync`)
9. รายงานตามจริง: ถ้ายังไม่ได้รันคำสั่ง/เทส ให้บอกว่ายังไม่ได้รัน

## Skills ในโปรเจกต์

- `game-core-rules` — ออกแบบ/ปรับสูตร combo, damage, block, difficulty + checklist เทส
- `monolith-module` — เพิ่ม/แก้ module ใน `apps/server/src/modules/<name>/`
- `rn-bare-monorepo` — งานใน `apps/mobile` (Bare RN, Metro + pnpm, SQLite vs MMKV)
- `session-progress-sync` — ปิดรอบงาน: PROGRESS.md, ADR, Next Task

## DO NOT

- ❌ ติดตั้ง Expo / `expo-*` / `npx create-expo-app` / ใช้ Expo Router
- ❌ import `react`, `react-native`, `node:*`, `fs`, `process`, `window`, `Date.now()` แบบ implicit หรือ `Math.random()` แบบ implicit ใน `packages/game-core` (ให้รับเวลา/RNG เป็น parameter)
- ❌ คำนวณ damage/HP ฝั่ง client แล้วเชื่อผลนั้นในโหมด PvP
- ❌ สร้างไฟล์ Gradle/Xcode เอง หรือรัน `init` ทับ `apps/mobile` ที่มี `android/`/`ios/` อยู่แล้ว
- ❌ ใช้ npm/yarn (ใช้ `pnpm` เท่านั้น) หรือ commit `.env`
- ❌ แก้ migration ที่ apply ไปแล้ว / รัน `prisma migrate reset` โดยไม่ถาม
- ❌ เปลี่ยน Fastify → Express, Prisma → ORM อื่น, หรือ upgrade major version โดยไม่ถาม
