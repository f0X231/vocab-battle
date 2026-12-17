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
| GET | `/api/matches/:id` | Bearer | รายละเอียดแมตช์ + timeline (ดู Open Decision เรื่อง `MatchRound`) |
| POST | `/api/matches/local` | Bearer (optional) | บันทึกผลแมตช์ Solo/Local ที่เล่นบนเครื่อง |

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
| `match:joined` | S→C | ผู้เข้าห้อง | `{ matchId, side: "p1" \| "p2", opponent: { id, displayName } \| null }` |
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
