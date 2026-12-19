---
name: game-core-rules
description: ใช้เมื่อออกแบบ แก้ไข หรือเทสกติกาเกมใน packages/game-core — สูตร combo, damage, block window, dynamic difficulty, HP, lockout, การตัดสินแพ้ชนะ, การสร้างตัวเลือกหลอก — และเมื่อต้องตรวจว่า game-core ยัง pure TypeScript อยู่
---

# game-core rules

**Source of truth: `docs/GAME_DESIGN.md`** — ตัวเลขและสูตรทั้งหมดต้องตรงกับเอกสารนั้น
ลำดับการปรับสมดุล: แก้ `docs/GAME_DESIGN.md` → แก้ `src/constants.ts` / สูตร → แก้ unit test → รันเทส

## แผนที่ไฟล์

| ไฟล์ | หน้าที่ | สเปก |
|---|---|---|
| `constants.ts` | ค่าคงที่ทั้งหมด | §2 |
| `combo.ts` | `calculateDamage`, `calculateBlockDamage`, `toHitLabel`, `isBlock` | §3.1, §3.3 |
| `difficulty.ts` | `clampDifficulty`, `levelAfterCorrect`, `levelAfterWrong` | §3.2 |
| `battle.ts` | การเปลี่ยน `PlayerState`: `resolveHit`, `applyDamageTaken`, `applyWrongAnswer`, `resolveBlock`, `isLockedOut` | §3.2, §3.3 |
| `match.ts` | `determineMatchResult` + match reducer `createMatchState` / `submitAnswer` / `tick` (Pending Hit Window) | §3.4, §3.5 |
| `pvpRoom.ts` | ห้อง Online PvP: ready, countdown, คำถาม, หลุด/ออก (ครอบ `match.ts`) | §3.6 |
| `pvpProtocol.ts` | type ของ Socket.io events, ตัวตรวจ payload, public state | — |
| `choices.ts` | `pickDistractors`, `buildChoices` | §4 |
| `question.ts` | `createQuestionChoices` (เฉลย + ตัวหลอก 3 ตัว สลับด้วย RNG ภายนอก) | §4 |
| `rng.ts` | `createSeededRng`, `shuffle`, `randomInt` | — |

## กฎความ Pure (ต้องผ่านทุกข้อ)

- [ ] ไม่ import `react`, `react-native`, `node:*`, หรือ lib ที่พึ่ง DOM/Node
- [ ] ไม่เรียก `Date.now()`, `Math.random()`, `process`, `window` — รับเป็น argument (`nowMs`, `rng: Rng`)
- [ ] deterministic: input เดิม → output เดิม; **ไม่ mutate input** (return object ใหม่)
- [ ] ไม่มี side effect ระดับ module (`sideEffects: false`)
- [ ] `tsconfig.json` ใช้ `lib: ["ES2022"]`, `types: []` — ถ้าใช้ `process`/`window`/`Buffer` typecheck จะไม่ผ่าน

## ขั้นตอนเพิ่ม/แก้สูตร

1. ตรวจว่า `docs/GAME_DESIGN.md` อัปเดตแล้ว (ถ้ายัง → ถามผู้ใช้ / แก้เอกสารก่อน)
2. แก้ constants / ฟังก์ชัน แล้ว export ผ่าน `src/index.ts`
3. แก้/เพิ่มเทส `src/<name>.test.ts` (vitest) — เทสตารางดาเมจใน `battle.test.ts` ต้องตรงกับตาราง §3.1 เสมอ
4. `pnpm --filter @vocab-battle/game-core typecheck && pnpm --filter @vocab-battle/game-core test` (watch: `test:watch`)
5. แจ้งผลกระทบต่อ server (`game-room`) และ mobile (store/UI)

## Checklist unit test

- [ ] damage: ตาราง §3.1 ทุกแถว, cap combo bonus, clamp level, combo < 1 → throw
- [ ] block: ขอบ window พอดี → block, เกิน 1ms → ไม่ block, สลับลำดับเวลาได้, chip damage ปัดเศษด้วย `Math.round`
- [ ] difficulty: ขึ้นทุก `DIFFICULTY_STEP_CORRECT` combo, ลง 1 เมื่อผิด, อยู่ใน MIN..MAX
- [ ] โดนตี: HP ไม่ติดลบ, combo แตก, level ไม่ลด
- [ ] ตอบผิด: HP ไม่ลด, lockout ถึง `now + WRONG_LOCKOUT_MS` (exclusive)
- [ ] ผลแมตช์: KO, DOUBLE_KO = DRAW, tiebreak HP → maxCombo → correctCount → DRAW
- [ ] timeline (§3.5): pending ไม่ลด HP, tick ก่อน/ตรง/หลัง window, BLOCK ในและตรงขอบ window, คำตอบหลัง window, ATTACK_IN_PROGRESS, LOCKED_OUT, buzzer-beater, คำตอบที่ `endsAtMs` ถูกปฏิเสธ
- [ ] ตัวเลือก: POS เดียวกัน, level เดียวกันก่อนแล้ว ±1, meaning ไม่ซ้ำ, seed เดิมได้ผลเดิม
- [ ] ไม่ mutate input
