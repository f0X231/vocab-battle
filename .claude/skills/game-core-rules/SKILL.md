---
name: game-core-rules
description: ใช้เมื่อออกแบบ แก้ไข หรือเทสกติกาเกมใน packages/game-core — สูตร combo, damage, block window, dynamic difficulty, HP, การ resolve รอบ — และเมื่อต้องตรวจว่า game-core ยัง pure TypeScript อยู่
---

# game-core rules

`packages/game-core` คือ single source of truth ของกติกาการต่อสู้ ใช้ร่วมกันโดย mobile (Solo/Local), web และ server (PvP authoritative)

## กติกาหลัก (ปัจจุบัน)

- ตอบถูกครั้งแรก → โจมตี (`1 HIT`, `-BASE_DAMAGE`) และ **เพิ่ม** difficulty
- ตอบถูกต่อเนื่อง → combo +1, ดาเมจเพิ่มทีละ `COMBO_DAMAGE_STEP` (160 → 220 → …) จำกัดที่ `MAX_COMBO_FOR_DAMAGE`
- ตอบผิด → combo = 0 และ **ลด** difficulty
- ทั้งสองฝั่งตอบถูก ห่างกัน ≤ `BLOCK_WINDOW_MS` → `BLOCK` (ไม่มีดาเมจ)
- difficulty อยู่ใน `MIN_DIFFICULTY..MAX_DIFFICULTY` เสมอ (`clampDifficulty`)

ค่าตัวเลขทั้งหมดอยู่ใน `src/constants.ts` — ห้าม hardcode ในแอป

## กฎความ Pure (ต้องผ่านทุกข้อ)

- [ ] ไม่ import `react`, `react-native`, `node:*`, หรือ lib ที่พึ่ง DOM/Node
- [ ] ไม่อ่าน `Date.now()`, `Math.random()`, `process`, `window` ตรงๆ — รับเป็น argument (`nowMs`, `rng: () => number`)
- [ ] ฟังก์ชันเป็น deterministic: input เดิม → output เดิม; ไม่ mutate input (return state ใหม่)
- [ ] ไม่มี side effect ระดับ module (`sideEffects: false`)
- [ ] `tsconfig.json` ใช้ `lib: ["ES2022"]`, `types: []` — ถ้า typecheck ผ่านแปลว่าไม่ได้ใช้ global ของ platform

## ขั้นตอนเพิ่ม/แก้สูตร

1. อัปเดต type ใน `src/types.ts` (ถ้าจำเป็น) และค่าใน `src/constants.ts`
2. เขียนฟังก์ชันใน `combo.ts` / `difficulty.ts` (หรือไฟล์ใหม่ เช่น `battle.ts` สำหรับ `resolveRound`) แล้ว export ผ่าน `src/index.ts`
3. เขียนเทสก่อนหรือพร้อมกัน: `src/<name>.test.ts` (vitest)
4. รัน `pnpm --filter @vocab-battle/game-core typecheck && pnpm --filter @vocab-battle/game-core test`
5. ถ้ากติกาเปลี่ยนพฤติกรรมเกม → บันทึก ADR ใน `docs/DECISIONS.md` และแจ้งว่ากระทบ server/mobile ตรงไหน

## Checklist unit test

- [ ] combo: ถูก→+1, ผิด→0, combo ติดลบไม่เกิดขึ้น
- [ ] damage: combo 1 = 160, combo 2 = 220, เกินเพดานไม่เพิ่ม, combo 0 = 0 หรือ throw (ตามที่ตัดสินใจ)
- [ ] block: ขอบ window พอดี (`=== BLOCK_WINDOW_MS` → block), เกิน 1ms → ไม่ block, มีฝั่งตอบผิด → ไม่ block
- [ ] difficulty: ไม่ต่ำกว่า MIN / ไม่สูงกว่า MAX, ขึ้นเมื่อถูก, ลงเมื่อผิด
- [ ] HP: ไม่ติดลบ, HP = 0 → มี winner, ไม่มีดาเมจหลังจบเกม
- [ ] ใช้ RNG/clock แบบ inject ได้ในเทส (ไม่มี flaky test)
