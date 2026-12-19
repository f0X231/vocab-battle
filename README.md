# vocab-battle ⚔️

เกมทายคำศัพท์ภาษาอังกฤษ–ไทย แบบต่อสู้ 1v1 สไตล์ Fighting Game
ทำ **Mobile App (Bare React Native)** ก่อน แล้วขยายไป **Web (Next.js)** ในเฟสถัดไป

## กติกาหลัก

- ผู้เล่นแต่ละฝั่งมีคิวคำศัพท์ภาษาอังกฤษของตัวเอง เลือกความหมายภาษาไทยจาก 4 ตัวเลือก (Grid 2×2)
- แต่ละฝั่งมี **หลอดเลือด (HP)** — ตอบถูกก่อน = โจมตีอีกฝั่ง แสดงเลขดาเมจ เช่น `-160`, `-220`
- **Combo:** ตอบถูกต่อเนื่อง → `1 HIT`, `2 HIT`, … ดาเมจแรงขึ้นเรื่อยๆ
- **BLOCK:** ถ้าทั้งสองฝั่งตอบถูกในเวลาไล่เลี่ยกัน (ภายใน block window) → ไม่มีใครโดนดาเมจ
- **Dynamic Difficulty:** ตอบถูกต่อเนื่อง → คำศัพท์ยากขึ้น (A1–C1), ตอบผิด → รีเซ็ต Combo, ผ่อนความยากลง และล็อกปุ่มชั่วครู่
- HP ฝั่งไหนหมดก่อน = แพ้ (KO) หรือหมดเวลา 90 วินาทีแล้วตัดสินจาก HP ที่เหลือ

ตัวเลขและสูตรทั้งหมดอยู่ใน [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)

โหมดที่วางแผนไว้: Solo vs Bot, Local Split-screen, Online PvP (realtime)

## Tech Stack

| ส่วน | เทคโนโลยี | เหตุผล |
|---|---|---|
| Mobile | Bare React Native CLI + TypeScript (ไม่ใช้ Expo) | ควบคุม native ได้เต็มที่, ใช้ไลบรารี native ประสิทธิภาพสูงได้ตรงๆ |
| Animation | `react-native-reanimated`, `rive-react-native` | animation 60fps บน UI thread, ตัวละคร/เอฟเฟกต์จาก Rive |
| Mobile storage | `@op-engineering/op-sqlite`, `react-native-mmkv` | SQLite เร็วสำหรับคลังคำศัพท์ offline, MMKV สำหรับ settings |
| Feedback | `react-native-haptic-feedback` | สั่นตอนโดนโจมตี/ทำ combo |
| Web | Next.js (App Router) + Framer Motion + Rive | เฟส 5 — แชร์กติกาเกมเดียวกับมือถือ |
| Server | Node.js Monolith: Fastify + Socket.io | REST + realtime ใน process เดียว ดูแลง่ายช่วงเริ่มต้น |
| Database | PostgreSQL + Prisma | relational data (users, vocab, matches), migration ชัดเจน |
| Shared logic | `packages/game-core` (Pure TypeScript) | สูตร Combo/Damage/Block/Difficulty ชุดเดียว ใช้ได้ทั้ง mobile, web, server |
| Tooling | pnpm workspaces + Turborepo + Docker Compose | monorepo, cache build, ฐานข้อมูล local ด้วยคำสั่งเดียว |

## โครงสร้างโฟลเดอร์

```text
vocab-battle/
├── apps/
│   ├── mobile/      # Bare React Native CLI (src/: screens, components, hooks, services, store, assets)
│   ├── web/         # Next.js App Router (เฟส 5)
│   └── server/      # Fastify + Socket.io + Prisma (src/modules/: auth, vocab, match, game-room)
├── packages/
│   ├── game-core/   # กติกาเกม Pure TS
│   └── tsconfig/    # base / node / react tsconfig
├── docs/            # ARCHITECTURE, API_SOCKET_EVENTS, DECISIONS
├── .claude/skills/  # skill สำหรับ Claude Code
├── docker-compose.yml
├── turbo.json
├── pnpm-workspace.yaml
├── CLAUDE.md
└── PROGRESS.md
```

## Prerequisites

- **Node.js** ≥ 22 (LTS)
- **pnpm** 10 — `corepack enable` (หรือ `npm i -g pnpm`)
- **Podman** + `podman compose` สำหรับ PostgreSQL (สคริปต์ `db:up`/`db:down` เรียก `podman compose`; ถ้าใช้ Docker ให้รัน `docker compose up -d postgres` เอง)
- **Android:** Android Studio + Android SDK + JDK 17
- **iOS (macOS เท่านั้น):** Xcode, CocoaPods / Ruby bundler
- ดูรายละเอียด environment ของ RN: <https://reactnative.dev/docs/set-up-your-environment>

## เริ่มต้นใช้งาน

```bash
# 1) ติดตั้ง dependencies
corepack enable
pnpm install

# 2) ตั้งค่า environment
cp .env.example .env
cp .env.example apps/server/.env      # Prisma/server อ่าน .env จาก apps/server

# 3) ฐานข้อมูล
pnpm db:up                             # podman compose up -d postgres
pnpm db:migrate                        # สร้างตารางจาก prisma/schema.prisma
pnpm db:seed                           # ใส่คำศัพท์ตัวอย่าง

# 4) รัน server
pnpm dev:server                        # http://localhost:4000/health
```

### แอปมือถือ (`apps/mobile`)

init แล้วด้วย React Native CLI **0.89.1** (New Architecture + Hermes, ไม่มี Expo) — **ห้าม init ซ้ำ** อัปเกรดใช้ React Native Upgrade Helper
หน้าแรกคือ `BattleScreen` แบบ Solo vs Bot — เปิดแอปแล้ว Guest Login + โหลดคลังคำจาก `apps/server` อัตโนมัติ;
ถ้าไม่ได้เปิด server จะใช้คลังคำที่ cache ไว้ หรือ 80 คำที่ฝังในแอป (ดูป้าย `Server · live / cached / Bundled` มุมบนซ้าย)

- **API base URL:** default `http://127.0.0.1:4000` (iOS Simulator) / `http://10.0.2.2:4000` (Android emulator) — เครื่องจริงตั้ง IP ของ Mac ใน LAN ได้ที่ปุ่ม ⚙️ ในแอป (จำไว้ใน MMKV)
- **Native libs:** MMKV (Nitro), haptic-feedback, sound — เพิ่ม/อัปเดตแล้วต้อง `pod install` + build ใหม่ (`react-native-sound` มี patch ใน `patches/`)
- **SFX:** `pnpm --filter @vocab-battle/mobile sfx:generate` สร้าง `.wav` ใน `src/assets/sfx/` ใหม่

```bash
pnpm install                                         # ที่ root
pnpm --filter @vocab-battle/mobile typecheck
pnpm --filter @vocab-battle/mobile test              # jest (logic ของ Solo vs Bot + render test)
pnpm dev:mobile                                      # Metro

pnpm db:up && pnpm dev:server                        # (ไม่บังคับ) server จริงที่ :4000 สำหรับ guest login + vocab pack

# iOS (macOS): ต้องมี CocoaPods — Gemfile อยู่ที่ apps/mobile, gems อยู่ใน apps/mobile/vendor/bundle
cd apps/mobile/ios && bundle exec pod install && cd ../../..   # เครื่องนี้ใช้ /usr/bin/bundle (system Ruby) ที่ติดตั้ง gems ไว้แล้ว
pnpm --filter @vocab-battle/mobile ios

# Android: ต้องมี JDK 17+, ANDROID_HOME, SDK Platform 37, Build-Tools 37.0.0, NDK 28.2.13676358
pnpm --filter @vocab-battle/mobile android:doctor        # ตรวจ toolchain / symlink / device / server
pnpm --filter @vocab-battle/mobile android               # link-deps + build + ติดตั้งลง emulator/เครื่อง
pnpm --filter @vocab-battle/mobile android:reverse       # ต่อพอร์ต 4000 (API) + 8081 (Metro) ผ่าน adb
pnpm --filter @vocab-battle/mobile android:bundle-check  # ตรวจ JS bundle + sprite โดยไม่ต้องมี SDK
```

Android ต่อ `apps/server` ได้ 3 แบบ:

| อุปกรณ์ | API URL ในแอป (⚙️) | ต้องทำเพิ่ม |
|---|---|---|
| Emulator | ค่าเริ่มต้น `http://10.0.2.2:4000` | — |
| เครื่องจริงผ่าน USB | `http://127.0.0.1:4000` | `android:reverse` (ทำใหม่ทุกครั้งที่เสียบสาย/รีสตาร์ต) |
| เครื่องจริงผ่าน Wi-Fi | `http://<IP ของ Mac>:4000` | อยู่วง LAN เดียวกัน; Android 17 ขึ้นไปต้องกดอนุญาต local network |

HTTP ธรรมดาใช้ได้เฉพาะ debug build — release build ต้องใช้ HTTPS
ถ้า clone ใหม่แล้วจะเปิดด้วย Android Studio หรือ `./gradlew` โดยตรง ให้รัน `android:link-deps` ก่อนหนึ่งครั้ง (ADR-011)

รายละเอียดเพิ่มเติม: `.claude/skills/rn-bare-monorepo/SKILL.md`

### คำสั่งอื่นๆ

```bash
pnpm typecheck        # ตรวจ type ทุก package
pnpm test             # unit tests (game-core, server)
pnpm build            # build ทุก package
pnpm db:down          # ปิดฐานข้อมูล
podman compose --profile app up -d --build   # รัน server ใน container (ต้องมี pnpm-lock.yaml)
```

## เอกสารเพิ่มเติม

- [CLAUDE.md](CLAUDE.md) — กฎและบริบทสำหรับ Claude Code / Vibe Coding
- [PROGRESS.md](PROGRESS.md) — สถานะงานและ Next Task
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) — Game Design & Balance Spec (ตัวเลข/สูตรเกม)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — สถาปัตยกรรมระบบ
- [docs/API_SOCKET_EVENTS.md](docs/API_SOCKET_EVENTS.md) — REST + Socket.io contract
- [docs/DECISIONS.md](docs/DECISIONS.md) — Architecture Decision Records
