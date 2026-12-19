# API & Socket.io Events

> สถานะ: REST `health` / `auth` / `vocab` **implemented** (2026-12-17) · Socket.io PvP **implemented** (2026-12-19) · `matches` ยังเป็น**ร่าง**
> แก้ไฟล์นี้ใน commit เดียวกับที่เปลี่ยน endpoint/event

Base URL (dev): `http://localhost:4000`

## REST

| Method | Path | Auth | สถานะ | คำอธิบาย |
|---|---|---|---|---|
| GET | `/health` | – | ✅ | `{ "status": "ok" }` |
| POST | `/api/auth/guest` | – | ✅ | Guest login / upsert ตาม `deviceId` → `{ token, user }` (ADR-008) |
| GET | `/api/auth/me` | Bearer | ✅ | ผู้ใช้ปัจจุบัน |
| GET | `/api/vocab/pack?level=` | – | ✅ | คลังคำสำหรับ mobile cache (OP-SQLite) |
| GET | `/api/vocab/question?level=&excludeIds=` | – | ✅ ⚠️ debug | คำถาม + เฉลย สำหรับ **Solo preview / debug เท่านั้น** |
| GET | `/api/matches?userId=` | Bearer | ร่าง | ประวัติแมตช์ |
| GET | `/api/matches/:id` | Bearer | ร่าง | รายละเอียดแมตช์ + timeline จาก `MatchAnswer` |
| POST | `/api/matches/local` | Bearer (optional) | ร่าง | บันทึกผลแมตช์ Solo/Local ที่เล่นบนเครื่อง |

> `register` / `login` แบบ password ถูกตัดออกจาก MVP (ADR-008) — Google/Apple Sign-In จะผูกกับ `User` เดิมในเฟสถัดไป

### รูปแบบ error (ทุก endpoint)

```ts
{ error: string; message: string; issues?: { path: string; message: string }[] }
```

| Status | `error` | เมื่อไร |
|---|---|---|
| 400 | `VALIDATION_ERROR` | body/query ไม่ผ่าน Zod (มี `issues`) |
| 400 | `BAD_REQUEST` | JSON พัง ฯลฯ (error จาก Fastify) |
| 401 | `UNAUTHORIZED` | ไม่มี Bearer token / token ผิดหรือหมดอายุ / user ถูกลบแล้ว |
| 404 | `NOT_FOUND` | route ไม่มี หรือไม่มีคำศัพท์ใน level ที่ขอ |
| 413 | `PAYLOAD_TOO_LARGE` | body > 16 KB |
| 500 | `INTERNAL_SERVER_ERROR` | error ที่ไม่คาดไว้ — message เป็น `"Internal Server Error"` เสมอ (ไม่ส่ง stack) |
| 503 | `INSUFFICIENT_DISTRACTORS` | คลังคำไม่พอสร้างตัวเลือกหลอก 3 ข้อ |

### `POST /api/auth/guest`

Body (JSON) — ทุก field ถูก trim ก่อนตรวจ:

| Field | กติกา |
|---|---|
| `deviceId` | string 8–128 ตัว, `[A-Za-z0-9._:-]` เท่านั้น (เช่น UUID ที่แอปสร้างแล้วเก็บไว้) |
| `nickname` | string 2–24 ตัว (นับ UTF-16 code unit — สระ/วรรณยุกต์ไทยนับเป็นตัว), ห้ามอักขระควบคุม |

- `deviceId` ใหม่ → สร้าง `User` → **201**
- `deviceId` เดิม → **200**, `user.id` เดิม; อัปเดต `nickname` เฉพาะเมื่อส่งมาต่างจากเดิม; ออก token ใหม่ทุกครั้ง
- JWT: HS256 ลงนามด้วย `JWT_SECRET`, payload `{ sub: user.id }`, อายุ `JWT_EXPIRES_IN` (default `30d`)

```jsonc
// 200 / 201
{ "token": "<jwt>", "user": { "id": "cmx…", "nickname": "Alice", "createdAt": "2026-12-17T09:48:29.802Z", "updatedAt": "…" } }
```

ไม่ส่ง `deviceId`, `email`, `passwordHash` กลับไปใน response ใดๆ

### `GET /api/auth/me`

Header `Authorization: Bearer <token>` → **200** `{ "user": { id, nickname, createdAt, updatedAt } }` · ไม่มี/ผิด/หมดอายุ/ไม่พบ user → **401**

Guard เดียวกันใช้ซ้ำได้ใน module อื่น: `{ preHandler: app.authenticate }` แล้วอ่าน `request.authUser`

### `GET /api/vocab/pack`

Query: `level` (optional, integer 1–5; ผิด → 400)

```jsonc
// 200
{
  "version": "03bedba3c9473781",          // sha256(id|updatedAt ทุกแถว) 16 hex — เปลี่ยนเมื่อเพิ่ม/ลบ/แก้คำ
  "latestUpdatedAt": "2026-12-17T08:26:43.164Z", // null ถ้าว่าง
  "count": 80,
  "items": [{ "id", "wordEn", "meaningTh", "partOfSpeech", "difficultyLevel", "updatedAt" }]
}
```

- เรียงตาม `difficultyLevel` → `partOfSpeech` (**ลำดับ enum ใน schema**: NOUN, VERB, ADJECTIVE, ADVERB, …) → `wordEn`
- `version` คิดจากชุดที่กรองแล้ว (`?level=1` มี version ของตัวเอง) — client เก็บไว้แล้วเทียบเพื่อตัดสินใจโหลดใหม่
- ไม่ส่ง `distractors` (deprecated, GAME_DESIGN §4) — client สร้างตัวเลือกเองด้วย `createQuestionChoices` จาก `game-core`

### `GET /api/vocab/question` — ⚠️ Solo preview / debug เท่านั้น

> response **มีเฉลย** (`correctIndex`) — ห้ามใช้ในโหมด PvP; PvP จริงส่งคำถามผ่าน Socket.io `round:question` ซึ่ง**ไม่มีเฉลย** และ server เป็นคนตรวจคำตอบ

Query:

| Param | กติกา |
|---|---|
| `level` | integer 1–5, default `1` |
| `excludeIds` | optional, vocab id คั่นด้วย comma (ตัดช่องว่าง/ค่าว่าง/ซ้ำ), ไม่เกิน 200 id, id ละ ≤ 64 ตัว |

- สุ่มคำจาก `difficultyLevel = level` ที่ไม่อยู่ใน `excludeIds`; ถ้าถูก exclude หมด → สุ่มจากทั้ง level แล้วตั้ง `excludeFallback: true`
- ตัวเลือกหลอกจาก `createQuestionChoices` (POS เดียวกัน + level เดียวกันก่อน → ±1 level) ใช้ RNG ที่ seed จาก `crypto.randomInt`
- ตอบ `Cache-Control: no-store`

```jsonc
// 200
{ "questionId": "cmx…",   // = vocab id ของคำที่ถาม (ส่งกลับมาใน excludeIds ได้)
  "wordEn": "recently", "partOfSpeech": "ADVERB", "difficultyLevel": 3,
  "choices": ["ที่จริงแล้ว", "น่าจะ", "เมื่อเร็ว ๆ นี้", "ทันใดนั้น"],
  "correctIndex": 2, "excludeFallback": false }
```

## Socket.io (Online PvP)

Type ของทุก event และ payload: `packages/game-core/src/pvpProtocol.ts` (`PvpClientToServerEvents`, `PvpServerToClientEvents`) — client และ server ใช้ชุดเดียวกัน

- Namespace `/` · Auth: `io(url, { auth: { token } })` ด้วย guest JWT; ไม่ผ่าน → `connect_error` message `UNAUTHORIZED`
- คิวคำถามอิสระแยกแต่ละฝั่ง + Pending Hit Window (GAME_DESIGN §3.5); วงจรห้อง §3.6 — **ไม่มีรอบร่วมกัน ไม่มีเวลาต่อข้อ**
- เวลาทุกตัวเป็น **server clock (epoch ms)**; ทุกข้อความของแมตช์มี `matchId` และ `serverNowMs` ให้ client คำนวณส่วนต่างเวลา
- 1 บัญชี = 1 socket: เชื่อมต่อใหม่จะแทนตัวเดิม (ตัวเดิมได้ `session:replaced` แล้วถูกตัด)

### Client → Server (ทุก event มี ack)

ack: `{ ok: true, ... }` หรือ `{ ok: false, error: { code, message } }`
`code`: `INVALID_PAYLOAD` · `ALREADY_IN_MATCH` · `NOT_IN_MATCH` · `VOCAB_UNAVAILABLE` · `INTERNAL_ERROR`

| Event | Payload | ack เพิ่มเติม / หมายเหตุ |
|---|---|---|
| `queue:join` | `{ characterId }` (`char-NN`) | ส่งซ้ำ = เปลี่ยนตัวละครโดยไม่เสียลำดับ |
| `queue:leave` | – (ส่งแค่ ack) | `{ removed }` — `false` = ไม่ได้อยู่ในคิวแล้ว (อาจเพิ่งจับคู่ได้) |
| `room:ready` | `{ matchId }` | ต้องส่งก่อน `readyDeadlineMs` |
| `round:answer` | `{ matchId, questionId, choiceIndex: 0–3 }` | `{ answer }` ดูด้านล่าง |
| `match:leave` | `{ matchId }` | ก่อนพร้อมทั้งคู่ = ยกเลิก, หลังจากนั้น = แพ้ (`FORFEIT`) |

```ts
// ผลคำตอบ ส่งให้ผู้ตอบคนเดียว (เฉลยไม่ถูก broadcast)
type PvpAnswerResult =
  | { accepted: true; questionId; correct: boolean; correctIndex: number; lockoutUntilMs: number | null }
  | { accepted: false; questionId; reason: 'MATCH_ENDED' | 'LOCKED_OUT' | 'ATTACK_IN_PROGRESS' | 'NOT_STARTED' | 'STALE_QUESTION' };
```

### Server → Client

| Event | ส่งถึง | Payload (นอกจาก `matchId`, `serverNowMs`) |
|---|---|---|
| `match:found` | แต่ละฝั่ง | `side`, `readyDeadlineMs`, `state` |
| `match:cancelled` | ทั้งคู่ | `reason: READY_TIMEOUT \| PLAYER_LEFT \| INTERNAL_ERROR` |
| `match:start` | ทั้งคู่ | `state` (เริ่มที่ `state.startsAtMs`, หมดเวลาที่ `state.endsAtMs`) |
| `round:question` | เจ้าของคำถาม | `question: { questionId, wordEn, partOfSpeech, level, choices[4], issuedAtMs }` — **ไม่มีเฉลย** |
| `round:pending` | ทั้งคู่ | `attacker`, `resolvesAtMs`, `state` → เล่นแอนิเมชันชาร์จ |
| `round:result` | ทั้งคู่ | `kind: HIT \| BLOCK \| WRONG` + รายละเอียด, `atMs`, `state` |
| `match:end` | ทั้งคู่ | `result`, `state` |
| `opponent:disconnected` | ฝั่งที่ยังอยู่ | `graceEndsAtMs` |
| `opponent:reconnected` | ฝั่งที่ยังอยู่ | – |
| `match:resume` | ผู้ที่กลับมา | `side`, `state`, `question` (ข้อที่ค้าง หรือ `null`) |
| `session:replaced` | socket เดิม | ไม่มี payload |

`round:result` แต่ละ `kind`:
- `HIT`: `attacker, defender, damage, label, comboCount, buzzer`
- `BLOCK`: `attacker, blocker, damage: { p1, p2 }`
- `WRONG`: `side, lockoutUntilMs`

```ts
type PublicPvpState = {
  phase: 'READY' | 'COUNTDOWN' | 'PLAYING' | 'ENDED' | 'CANCELLED';
  startsAtMs: number | null;
  endsAtMs: number | null;
  pendingHit: { attacker: PlayerSide; resolvesAtMs: number } | null;
  p1: PublicPvpPlayer; // nickname, characterId, connected, hp, comboCount, currentLevel, maxCombo, correctCount, lockoutUntil
  p2: PublicPvpPlayer;
};
// result = MatchResult ของ game-core หรือ WIN ด้วย FORFEIT / DISCONNECT หรือ DRAW ด้วย ABANDONED
```

### ลำดับเหตุการณ์

```text
A, B  queue:join            → match:found (ทั้งคู่ เห็น characterId ของกันและกัน)
A, B  room:ready            → match:start → (3 วินาที) → round:question (แยกของใครของมัน)
A     round:answer (ถูก)     → ack → round:pending
        ├ B ตอบถูกใน 600ms   → round:result BLOCK → round:question (ทั้งคู่)
        └ ครบ 600ms         → round:result HIT   → round:question (A)
B     round:answer (ผิด)     → ack (เฉลย) → round:result WRONG → (1.2 วินาที) → round:question (B)
KO / หมด 90 วินาที            → match:end
```

### การเชื่อมต่อใหม่

- กลับมาภายใน grace → ได้ `match:resume` อัตโนมัติ ไม่ต้องส่งอะไร
- เชื่อมต่อแล้วไม่ได้ `match:resume` หรือ `match:found` = ไม่มีแมตช์ค้าง (จบไปแล้วระหว่างหลุด) → กลับหน้าหลัก
- หลุดระหว่างรอคิว = ออกจากคิว ต้อง `queue:join` ใหม่

### กฎ server-authoritative

- server ใช้แค่ `choiceIndex` จาก client; field อื่นถูกตัดทิ้ง เวลาตอบ = เวลาที่ server ได้รับ
- `characterId` ตรวจเฉพาะรูปแบบ (รายชื่ออยู่ฝั่ง client) → client ต้องใช้ตัว default เมื่อไม่รู้จัก id
- ยังไม่มี: บันทึกผลลง `Match`/`MatchAnswer`, rate limit, การชดเชย latency
