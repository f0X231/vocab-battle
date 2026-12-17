# API & Socket.io Events (Draft)

> สถานะ: **ร่าง** — ยังไม่ได้ implement นอกจาก `GET /health`
> แก้ไฟล์นี้ใน commit เดียวกับที่เปลี่ยน endpoint/event

Base URL (dev): `http://localhost:4000`

## REST

| Method | Path | Auth | คำอธิบาย |
|---|---|---|---|
| GET | `/health` | – | ✅ implemented — `{ "status": "ok" }` |
| POST | `/api/auth/guest` | – | สร้าง guest user → `{ token, user }` |
| POST | `/api/auth/register` | – | `{ username, password }` → `{ token, user }` |
| POST | `/api/auth/login` | – | `{ username, password }` → `{ token, user }` |
| GET | `/api/auth/me` | Bearer | ข้อมูลผู้ใช้ปัจจุบัน |
| GET | `/api/vocab?difficulty=1&limit=50` | – | ดึงคำศัพท์ตาม difficulty |
| GET | `/api/vocab/sync?since=<ISO date>` | – | คำที่เปลี่ยนหลัง `since` สำหรับ offline sync ของ mobile |
| GET | `/api/matches?userId=` | Bearer | ประวัติแมตช์ |
| GET | `/api/matches/:id` | Bearer | รายละเอียดแมตช์ + rounds |
| POST | `/api/matches/local` | Bearer (optional) | บันทึกผลแมตช์ Solo/Local ที่เล่นบนเครื่อง |

## Socket.io

- Namespace: `/` · Auth: `io(url, { auth: { token } })`
- Room: `match:<matchId>`
- ทิศทาง: **C→S** = client ส่งหา server, **S→C** = server ส่งหา client

| Event | ทิศทาง | Payload (ร่าง) |
|---|---|---|
| `match:join` | C→S | `{ mode: "quick" } \| { matchId: string }` |
| `match:joined` | S→C | `{ matchId, side: "p1" \| "p2", opponent: { id, displayName } \| null }` |
| `match:start` | S→C | `{ matchId, state: BattleState, startsAt: number }` |
| `question:next` | S→C | `{ matchId, round, questionId, wordEn, partOfSpeech, choices: string[], timeLimitMs, difficulty: { p1, p2 } }` (**ไม่มีเฉลย**) |
| `answer:submit` | C→S | `{ matchId, questionId, choiceIndex: number }` |
| `answer:ack` | S→C | `{ questionId, accepted: boolean }` (ส่งเฉพาะคนที่ตอบ) |
| `battle:resolve` | S→C | `{ matchId, round, correctIndex, results: { p1: { correct, answeredAtMs }, p2: {...} }, attacker: "p1"\|"p2"\|null, damage, label: "1 HIT" \| "2 HIT" \| "BLOCK" \| "MISS", state: BattleState }` |
| `battle:end` | S→C | `{ matchId, winner: "p1"\|"p2"\|null, reason: "ko" \| "forfeit" \| "disconnect" \| "timeout", finalState: BattleState }` |
| `match:leave` | C→S | `{ matchId }` |
| `error` | S→C | `{ code: string, message: string }` |

`BattleState`, `HitLabel`, `PlayerSide` อ้างอิง type จาก `@vocab-battle/game-core`

### กฎ server-authoritative

- server ไม่เชื่อ `correct`, `damage`, `hp`, `combo` หรือ timestamp จาก client
- `answeredAtMs` = เวลาที่ server ได้รับ `answer:submit` ลบเวลาที่ส่ง `question:next`
- `answer:submit` ซ้ำในคำถามเดิม → ignore
- TODO: กำหนด timeout ต่อคำถาม และ grace period ของ reconnect
