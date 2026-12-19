---
name: monolith-module
description: ใช้เมื่อเพิ่มหรือแก้ module ใน apps/server/src/modules/<name>/ (auth, vocab, match, game-room) — REST route ของ Fastify, service, validation schema, Prisma query, Socket.io event handler — และเมื่อเขียนลอจิก PvP ที่ต้องเป็น server-authoritative
---

# Monolith module pattern (apps/server)

Server เป็น Fastify + Socket.io ใน process เดียว แบ่งโค้ดตาม domain ใน `src/modules/<name>/`

## โครงไฟล์มาตรฐานของ module

```
src/modules/<name>/
├── <name>.routes.ts     # Fastify plugin: ประกาศ route + ผูก schema → เรียก service
├── <name>.service.ts    # business logic ล้วน (ไม่รู้จัก request/reply/socket)
├── <name>.schema.ts     # validation schema ของ body/params/query/socket payload
├── <name>.repository.ts # Prisma query ทั้งหมดของ domain นี้ (ที่เดียวที่แตะ prisma)
├── <name>.socket.ts     # (ถ้ามี) register Socket.io handlers: (io, socket) => void
├── <name>.types.ts      # (ถ้าจำเป็น) DTO / types ภายใน module
└── <name>.test.ts       # เทส service + route ด้วย app.inject()
```

ทิศทาง dependency: `routes/socket → service → repository → prisma` (ห้ามย้อนกลับ, ห้าม route เรียก prisma ตรง)
module หนึ่งเรียกอีก module ได้ผ่าน **service** เท่านั้น

## ขั้นตอนเพิ่ม module

1. สร้างไฟล์ตามโครงด้านบน (เฉพาะที่ต้องใช้)
2. route เป็น Fastify plugin แล้ว register ใน `src/app.ts` พร้อม prefix `/api/<name>`
3. socket handler อยู่ใน Fastify plugin `modules/<name>/<name>.socket.ts` แล้ว register ใน `src/app.ts` (ตัวอย่าง: `game-room.socket.ts`)
4. ถ้าต้องเพิ่มตาราง → แก้ `prisma/schema.prisma` → `pnpm db:migrate` (ตั้งชื่อ migration ให้สื่อความหมาย)
5. อัปเดต `docs/API_SOCKET_EVENTS.md` ทุกครั้งที่เพิ่ม/เปลี่ยน endpoint หรือ event
6. `pnpm --filter @vocab-battle/server typecheck && pnpm --filter @vocab-battle/server test`

## กฎ Server-authoritative (โหมด PvP)

- client ส่งได้แค่ **intent**: `round:answer { matchId, questionId, choiceIndex }` — ห้ามรับ `damage`, `hp`, `combo`, `correct`, หรือ timestamp จาก client เป็นความจริง
- server เป็นคนตรวจคำตอบ, จับเวลา (`answeredAtMs` จาก clock ของ server นับจากตอนส่ง `round:question`) และเรียก `@vocab-battle/game-core` เพื่อ resolve รอบ
- server ไม่ส่งคำตอบที่ถูกไปกับ `round:question` (ส่งเฉพาะ choices)
- state ของห้องที่กำลังเล่นเก็บใน memory ของ game-room (Map) (ยังไม่ทำ: persist คำตอบ/แมตช์ลง Prisma (`MatchAnswer` 1 แถวต่อคำตอบ, `Match`))
- validate ทุก socket payload; ตรวจว่า socket เป็นสมาชิกห้องนั้นจริง; กันส่งซ้ำ (answer ซ้ำต่อคำถาม = ignore)
- ส่งผ่าน `RoomTransport` ของ `GameRoom` (1 socket ต่อผู้ใช้ ไม่ใช้ Socket.io room); `round:result` / `match:end` ให้ผู้เล่นทั้งสองฝั่ง
- เมื่อขยายหลาย instance ภายหลัง: ต้องใช้ Socket.io adapter (เช่น Redis) + sticky session — บันทึกเป็น ADR ก่อน
