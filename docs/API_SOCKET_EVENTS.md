# API & Socket.io Events

> สถานะ: REST `health` / `auth` / `vocab` **implemented** (2026-12-17) · `matches` และ Socket.io ยังเป็น**ร่าง**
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

> response **มีเฉลย** (`correctIndex`) — ห้ามใช้ในโหมด PvP; PvP จริงส่งคำถามผ่าน Socket.io `question:next` ซึ่ง**ไม่มีเฉลย** และ server เป็นคนตรวจคำตอบ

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

## Socket.io

- Namespace: `/` · Auth: `io(url, { auth: { token } })`
- Room: `match:<matchId>`
- ทิศทาง: **C→S** = client ส่งหา server, **S→C** = server ส่งหา client
- รูปแบบเกม: **คิวคำศัพท์อิสระแยกแต่ละฝั่ง** + **Pending Hit Window** (`docs/GAME_DESIGN.md` §3.5) — ไม่มี "รอบ" ร่วมกัน
- เวลาทุกตัว (`atMs`, `resolvesAtMs`, `endsAtMs`, `lockoutUntil`) เป็น **server clock (epoch ms)**; client ใช้ `serverTimeOffset` จาก `match:start` เพื่อแปลงเป็นเวลาเครื่อง

### Lifecycle

| Event | ทิศทาง | ส่งถึง | Payload (ร่าง) |
|---|---|---|---|
| `match:join` | C→S | – | `{ mode: "quick" } \| { matchId: string }` |
| `match:joined` | S→C | ผู้เข้าห้อง | `{ matchId, side: "p1" \| "p2", opponent: { id, nickname } \| null }` |
| `match:start` | S→C | room | `{ matchId, serverNow: number, startedAtMs, endsAtMs, state: PublicMatchState }` |
| `match:leave` | C→S | – | `{ matchId }` |
| `error` | S→C | ผู้เกี่ยวข้อง | `{ code: string, message: string }` |

### Gameplay

| Event | ทิศทาง | ส่งถึง | Payload (ร่าง) | game-core event |
|---|---|---|---|---|
| `question:next` | S→C | **เฉพาะผู้เล่นคนนั้น** | `{ matchId, questionId, wordEn, partOfSpeech, level, choices: [string, string, string, string] }` (**ไม่มีเฉลย**) | – |
| `answer:submit` | C→S | – | `{ matchId, questionId, choiceIndex: 0 \| 1 \| 2 \| 3 }` | → `submitAnswer` |
| `answer:result` | S→C | **เฉพาะผู้ตอบ** | `{ questionId, accepted: boolean, correct: boolean, correctIndex, rejectReason?: "MATCH_ENDED" \| "LOCKED_OUT" \| "ATTACK_IN_PROGRESS" \| "STALE_QUESTION", lockoutUntil? }` | `WRONG` / `ANSWER_REJECTED` |
| `attack:pending` | S→C | room | `{ matchId, attacker: "p1" \| "p2", questionLevel, atMs, resolvesAtMs }` → UI เล่นแอนิเมชันพุ่ง/ชาร์จ | `ATTACK_PENDING` |
| `opponent:wrong` | S→C | ฝั่งตรงข้าม | `{ matchId, side, lockoutUntil }` (optional, สำหรับ UI) | `WRONG` |
| `battle:resolve` | S→C | room | ดูด้านล่าง | `HIT` / `BLOCK` |
| `battle:end` | S→C | room | `{ matchId, result: MatchResult \| { outcome: "WIN", winner, reason: "FORFEIT" \| "DISCONNECT" }, atMs, finalState: PublicMatchState }` | `MATCH_END` |

`battle:resolve` payload:

```ts
// HIT — ครบ BLOCK_WINDOW_MS โดยไม่มีใคร block (หรือ buzzer-beater ตอนหมดเวลา)
{ matchId, kind: "HIT", attacker, defender, damage, label: "N HIT", comboCount,
  defenderHp, atMs, buzzer: boolean, state: PublicMatchState }

// BLOCK — อีกฝั่งตอบถูกภายใน window
{ matchId, kind: "BLOCK", attacker, blocker, damage: { p1, p2 }, hp: { p1, p2 },
  atMs, state: PublicMatchState }
```

```ts
// ส่วนของ MatchState ที่เปิดเผยให้ client ได้ (ไม่มีข้อมูลคำถาม/เฉลย)
type PublicMatchState = {
  endsAtMs: number;
  pendingHit: { attacker: PlayerSide; resolvesAtMs: number } | null;
  p1: { hp: number; comboCount: number; currentLevel: number; maxCombo: number; correctCount: number; lockoutUntil: number };
  p2: { /* เหมือน p1 */ };
};
```

`PlayerSide`, `MatchResult`, `HitLabel` อ้างอิง type จาก `@vocab-battle/game-core`
`FORFEIT` / `DISCONNECT` เป็นผลระดับ server (ไม่อยู่ใน `game-core`)

### ลำดับเหตุการณ์ตัวอย่าง

```text
t=1000  A answer:submit (ถูก)   → attack:pending { attacker: p1, resolvesAtMs: 1600 }
t=1400  B answer:submit (ถูก)   → battle:resolve { kind: BLOCK }          ← ภายใน window
t=3000  A answer:submit (ถูก)   → attack:pending { resolvesAtMs: 3600 }
t=3600  (server tick)           → battle:resolve { kind: HIT, damage: 160 } → question:next (A)
t=3700  B answer:submit (ผิด)   → answer:result { correct: false, lockoutUntil: 4900 }
```

### กฎ server-authoritative

- server ไม่เชื่อ `correct`, `damage`, `hp`, `combo`, `level` หรือ timestamp จาก client — client ส่งแค่ `choiceIndex`
- `nowMs` ที่ส่งเข้า `submitAnswer` = เวลาที่ server ได้รับ `answer:submit`
- server ตั้ง timer ที่ `pendingHit.resolvesAtMs` และ `endsAtMs` เพื่อเรียก `tick` (เหตุการณ์ที่ ms เดียวกันตัดสินตามลำดับที่ server ประมวลผล)
- `questionId` ต้องเป็นคำถามล่าสุดที่ออกให้ผู้เล่นคนนั้น; ไม่ใช่ → `answer:result { accepted: false, rejectReason: "STALE_QUESTION" }`
- ผู้โจมตีได้ `question:next` ข้อถัดไปหลัง `battle:resolve` ของตัวเอง; ผู้ตอบผิดได้หลัง `lockoutUntil`
- TODO: grace period ของ reconnect, การชดเชย latency (ถ้าจำเป็นหลัง playtest)
