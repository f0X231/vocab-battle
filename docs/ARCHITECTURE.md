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
        │ PostgreSQL   │  User · Vocabulary · Match · MatchAnswer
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

| โหมด | ใครรัน match state machine | หมายเหตุ |
|---|---|---|
| Solo vs Bot | mobile (game-core local) | เล่น offline ได้ |
| Local Split-screen | mobile (game-core local) | 2 คนบนเครื่องเดียว |
| Online PvP | **server** (game-core ใน `game-room`) | client ส่งเฉพาะคำตอบ, server จับเวลา resolve และ broadcast ผล — ไม่มี rollback HP |

## Match state machine (`packages/game-core/src/match.ts`)

ทุกโหมดใช้ reducer ชุดเดียวกัน ต่างกันแค่ว่าใครเรียก (mobile หรือ server) — สเปก: `docs/GAME_DESIGN.md` §3.5

```text
createMatchState(startedAtMs, config?) ──► MatchState
submitAnswer(state, side, { correct, questionLevel }, nowMs) ──► { state, events[] }
tick(state, nowMs) ──► { state, events[] }

MatchEvent: ATTACK_PENDING · HIT · BLOCK · WRONG · ANSWER_REJECTED · MATCH_END
```

- pure + deterministic: รับ `nowMs` จากผู้เรียก ไม่อ่าน clock เอง, ไม่ mutate state เดิม
- ผู้เรียกต้อง `tick` ให้ทันเวลา: ตั้ง timer ไปที่ `pendingHit.resolvesAtMs` และ `endsAtMs` (หรือ tick ทุก ~50ms) แล้วส่ง events ออกไป
- events → Socket.io (PvP) หรือ → animation/SFX/haptics (local) แบบ 1:1 (ดู mapping ใน `docs/API_SOCKET_EVENTS.md`)

## Data flow — PvP (คิวคำศัพท์อิสระ + Pending Hit Window)

แต่ละฝั่งมีคิวคำถามของตัวเอง ไม่มี "รอบ" ร่วมกัน

```text
 Client A                     Server (game-room)                         Client B
    │ ◄── round:question (A) ─── เลือกคำตาม A.currentLevel                    │
    │                             ──── round:question (B) ─────────────────────►│
    │ ── round:answer ──────────► ตรวจคำตอบ (server clock = nowMs)               │
    │                             submitAnswer() → ATTACK_PENDING               │
    │ ◄── round:pending ───────── broadcast ───────── round:pending ───────────►│  A พุ่งเข้าไป (600ms)
    │                                                                           │
    │        กรณี 1: B ตอบถูกภายใน 600ms                                        │
    │                             ◄──────────────────────── round:answer ───────│
    │ ◄── round:result(BLOCK) ─── submitAnswer() → BLOCK ── round:result ──────►│  ปะทะกลางทาง
    │                                                                           │
    │        กรณี 2: ครบ 600ms ไม่มีใคร block                                   │
    │ ◄── round:result(HIT) ───── tick() → HIT (+MATCH_END ถ้า KO) ────────────►│  ดาเมจถึงตัว
    │ ◄── round:question (A) ─── ออกคำถามข้อถัดไปของ A หลัง resolve             │
```

1. server ออก `round:question` ให้แต่ละฝั่งแยกกัน ตาม `currentLevel` ของฝั่งนั้น (สร้างตัวเลือกด้วย `pickDistractors` + `buildChoices` และไม่ส่งเฉลย)
2. client ส่ง `round:answer` (เฉพาะ `choiceIndex`) → server ตรวจถูก/ผิด แล้วเรียก `submitAnswer` ด้วย clock ของ server
3. ตอบถูก → `round:pending` broadcast ทั้งห้อง; ตอบผิด → ack (เฉลย + lockout) แล้วออกคำถามใหม่หลัง `lockoutUntil`
4. `tick` ที่ `resolvesAtMs` → `round:result` (`HIT`) หรือคำตอบถูกของอีกฝั่งใน window → `round:result` (`BLOCK`)
5. KO หรือ `endsAtMs` → `match:end` (การบันทึกผลลง PostgreSQL ยังไม่ได้ทำ)

### โครงของ PvP (ADR-012)

```text
game-core/pvpRoom.ts       pure state machine ของห้อง (ready, countdown, คำถาม, หลุด/ออก) ครอบ match.ts
game-core/pvpProtocol.ts   type ของ event, ตัวตรวจ payload, ตัดข้อมูลลับออกจาก state/คำถาม
server/modules/game-room/
  game-room.socket.ts      Fastify plugin: Socket.io, JWT, ack, 1 socket ต่อผู้ใช้
  game-room.service.ts     คิว + ทะเบียนห้อง (ผู้ใช้อยู่ได้ที่เดียว)
  game-room.queue.ts       คิว FIFO
  game-room.room.ts        clock + timer ของห้อง, แปลง event ของ game-core เป็นข้อความ
  game-room.questions.ts   cache คลังคำ + เลือกคำถามไม่ซ้ำ
```

## Mobile offline vocab

- server เป็นต้นฉบับคลังคำ (`Vocabulary`)
- mobile sync ลง OP-SQLite (TODO: กำหนดวิธี incremental sync ด้วย `updatedAt`)
- settings / last-sync timestamp เก็บใน MMKV

## Deployment (ร่าง)

- Server: Docker image จาก `apps/server/Dockerfile` (build context = repo root)
- Scale เกิน 1 instance ต้องเพิ่ม Socket.io adapter (เช่น Redis) + sticky sessions → ต้องมี ADR ก่อน
