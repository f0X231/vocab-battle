# Architecture

## ภาพรวม

```text
┌──────────────────────┐        ┌──────────────────────┐
│ apps/mobile          │        │ apps/web (เฟส 5)      │
│ Bare RN CLI          │        │ Next.js App Router   │
│ - Solo / Local mode  │        │ - Online PvP         │
│   (game-core local)  │        │                      │
│ - OP-SQLite (vocab)  │        │                      │
│ - MMKV (settings)    │        │                      │
└───────┬──────────────┘        └──────────┬───────────┘
        │ REST (vocab sync, auth, history)  │
        │ Socket.io (PvP realtime)          │
        ▼                                   ▼
┌─────────────────────────────────────────────────────┐
│ apps/server — Node.js Monolith (1 process)          │
│ Fastify (REST)  +  Socket.io (same HTTP server)     │
│ modules/: auth · vocab · match · game-room          │
│ game-room = server-authoritative battle state       │
└───────────────┬─────────────────────────────────────┘
                │ Prisma
                ▼
        ┌──────────────┐
        │ PostgreSQL   │  User · Vocabulary · Match · MatchRound
        └──────────────┘

        packages/game-core (Pure TS) ──▶ ใช้โดย mobile, web, server
        packages/tsconfig            ──▶ ใช้โดยทุก package
```

## จุดที่แชร์โค้ด

| Package | ใช้โดย | วิธี consume |
|---|---|---|
| `@vocab-battle/game-core` | mobile, web, server | เป็น **TS source** (`exports: ./src/index.ts`) — Metro/Babel, Next (`transpilePackages`), tsx/tsup compile เอง ไม่ต้อง build แยก |
| `@vocab-battle/tsconfig` | ทุก package | `extends: "@vocab-battle/tsconfig/<base|node|react>.json"` |

`game-core` ห้ามพึ่ง platform ใดๆ (ตรวจด้วย `lib: ["ES2022"]`, `types: []`) และต้อง deterministic เพื่อให้ผลการคำนวณบน client (โหมด offline) และ server (PvP) ตรงกัน

## ใครเป็น Source of Truth

| โหมด | ใครคำนวณผลรอบ | หมายเหตุ |
|---|---|---|
| Solo vs Bot | mobile (game-core local) | เล่น offline ได้ |
| Local Split-screen | mobile (game-core local) | 2 คนบนเครื่องเดียว |
| Online PvP | **server** (game-core ใน `game-room`) | client ส่งเฉพาะคำตอบ, server จับเวลาและ broadcast ผล |

## Data flow — PvP หนึ่งรอบ

1. server ส่ง `question:next` (คำ + ตัวเลือก ไม่มีเฉลย) พร้อมบันทึกเวลาเริ่มของ server
2. client แต่ละฝั่งส่ง `answer:submit` (เฉพาะ choice)
3. server ตรวจคำตอบ, คำนวณ `answeredAtMs` จาก clock ของตัวเอง, เรียก `game-core` resolve (hit / combo / block / damage / difficulty)
4. server broadcast `battle:resolve` → client เล่น animation (damage number, hit label, HP bar)
5. HP ฝั่งใดหมด → `battle:end` และบันทึก `Match` / `MatchRound` ลง PostgreSQL

## Mobile offline vocab

- server เป็นต้นฉบับคลังคำ (`Vocabulary`)
- mobile sync ลง OP-SQLite (TODO: กำหนดวิธี incremental sync ด้วย `updatedAt`)
- settings / last-sync timestamp เก็บใน MMKV

## Deployment (ร่าง)

- Server: Docker image จาก `apps/server/Dockerfile` (build context = repo root)
- Scale เกิน 1 instance ต้องเพิ่ม Socket.io adapter (เช่น Redis) + sticky sessions → ต้องมี ADR ก่อน
