# Game Design & Balance Spec (Single Source of Truth)

> ค่าคงที่และสูตรใน `packages/game-core` รวมถึงฝั่ง `apps/server` และ `apps/mobile` ต้องยึดตามเอกสารนี้เป็นหลัก หากมีการปรับสมดุลให้แก้เอกสารนี้ก่อนแล้วค่อยอัปเดตโค้ดและ Unit Test

## 1. Core Loop & Match Format
- **รูปแบบ:** 1v1 Real-time Quiz Battle (รองรับ Solo vs Bot, Local Split-screen และ Online PvP)
- **คิวคำศัพท์อิสระ:** ผู้เล่นแต่ละฝั่งได้รับคำถามภาษาอังกฤษของตัวเองพร้อมตัวเลือกภาษาไทย **4 ตัวเลือก (Grid 2×2)**
- **การโจมตี:** ตอบถูก = ปล่อยการโจมตีทันที (ตัวละครพุ่งเข้าไป/ชาร์จพลัง) แล้วดาเมจจะ **ถึงตัวหลัง `BLOCK_WINDOW_MS`** (`1 HIT`, `2 HIT`, `3 HIT`, ...) ยิ่งตอบถูกต่อเนื่องยิ่งติด Combo ดาเมจแรงขึ้น และระดับความยากของคำศัพท์ฝั่งนั้นจะค่อยๆ ไต่ขึ้น — ดู §3.5 Pending Hit Window
- **การปะทะ (`BLOCK`):** หากอีกฝั่งตอบถูกตามมาภายใน `BLOCK_WINDOW_MS` ระหว่างที่การโจมตียังไม่ถึงตัว → ปะทะกันกลางทางเป็น `BLOCK`

## 2. Core Constants

| Constant | Default | คำอธิบาย |
| :--- | :---: | :--- |
| `MAX_HP` | `1200` | เลือดเริ่มต้นของแต่ละฝั่ง |
| `MATCH_DURATION_SEC` | `90` | เวลาต่อแมตช์ (วินาที) |
| `CHOICES_COUNT` | `4` | จำนวนตัวเลือกต่อข้อ |
| `MIN_DIFFICULTY` | `1` | ระดับความยากต่ำสุด (A1) |
| `MAX_DIFFICULTY` | `5` | ระดับความยากสูงสุด (C1) |
| `DIFFICULTY_STEP_CORRECT` | `2` | ตอบถูกติดกันทุกกี่ข้อจึงขยับขึ้น 1 ระดับ |
| `BASE_DAMAGE` | `160` | ดาเมจพื้นฐานเมื่อตอบถูกครั้งแรก |
| `COMBO_DAMAGE_STEP` | `60` | ดาเมจเพิ่มต่อขั้น Combo |
| `MAX_COMBO_BONUS_STACK` | `5` | เพดานขั้น Combo ที่นำมาคิดโบนัสดาเมจ (`+240` สูงสุด) |
| `DIFFICULTY_DAMAGE_STEP` | `20` | โบนัสดาเมจต่อระดับความยากของคำที่ตอบถูก |
| `BLOCK_WINDOW_MS` | `600` | ช่วงเวลาปะทะที่นับเป็น `BLOCK` (มิลลิวินาที) |
| `BLOCK_DAMAGE_MULTIPLIER` | `0` | ตัวคูณดาเมจเมื่อเกิด `BLOCK` (`0` = กันหมด, เปลี่ยนเป็น `0.25` ได้หากอยากมี chip damage) |
| `WRONG_LOCKOUT_MS` | `1200` | เวลาล็อกปุ่มเมื่อตอบผิด (กันกดมั่ว + โชว์เฉลยสั้นๆ) |
| `HIT_STUN_MS` | `400` | เวลาแอนิเมชันชะงักเมื่อโดนโจมตี (ใช้ควบคุม UI) |
| `PVP_READY_TIMEOUT_MS` | `10000` | Online PvP: เวลารอ `room:ready` ของทั้งสองฝั่งหลังจับคู่ |
| `PVP_COUNTDOWN_MS` | `3000` | Online PvP: นับถอยหลังหลังพร้อมทั้งคู่ ก่อนเวลาแมตช์เริ่มเดิน |
| `PVP_DISCONNECT_GRACE_MS` | `10000` | Online PvP: เวลาให้ผู้เล่นที่หลุดกลับเข้าห้องก่อนปรับแพ้ |

## 3. Formulas & State Rules

### 3.1 Damage Calculation (เมื่อโจมตีไม่ติด Block)
คำนวณโดยใช้ **`comboCount` หลังบวก +1 แล้ว** และ **`questionLevel` ของคำศัพท์ข้อที่เพิ่งตอบถูก**:

$$\text{damage} = \text{BASE\_DAMAGE} + (\min(\text{comboCount}, \text{MAX\_COMBO\_BONUS\_STACK}) - 1) \times \text{COMBO\_DAMAGE\_STEP} + (\text{questionLevel} - \text{MIN\_DIFFICULTY}) \times \text{DIFFICULTY\_DAMAGE\_STEP}$$

ตารางตัวอย่างดาเมจ (เริ่มที่ `level = 1`, `MAX_HP = 1200`):

| ครั้งที่ตอบถูกติดกัน | `comboCount` | ระดับคำที่ตอบ (`questionLevel`) | Label | Damage | ระดับคำข้อถัดไป |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | `1` | `1` | `1 HIT` | `-160` | `1` |
| 2 | `2` | `1` | `2 HIT` | `-220` | `2` |
| 3 | `3` | `2` | `3 HIT` | `-300` | `2` |
| 4 | `4` | `2` | `4 HIT` | `-360` | `3` |
| 5 | `5` | `3` | `5 HIT` | `-440` | `3` |
| สูงสุด (`>= 9`) | `>= 9` (cap bonus `5`) | `5` | `N HIT` | `-480` | `5` |

### 3.2 Difficulty Progression
- **ตอบถูก (Unblocked Hit):**
  - `comboCount += 1`
  - ถ้า `comboCount % DIFFICULTY_STEP_CORRECT === 0` → `currentLevel = clampDifficulty(currentLevel + 1)`
- **ตอบผิด:**
  - **ไม่ลดเลือดตัวเอง** (เสียจังหวะและ Combo แทน)
  - `comboCount = 0`
  - `currentLevel = clampDifficulty(currentLevel - 1)`
  - ติดสถานะ `lockoutUntil = now + WRONG_LOCKOUT_MS` และเปลี่ยนเป็นคำถามข้อใหม่หลังหมดเวลา
- **โดนอีกฝั่งโจมตี (Unblocked):**
  - `hp = max(0, hp - damage)`
  - `comboCount = 0` (โดนตีแล้วคอมโบแตก)
  - **ไม่ลด `currentLevel`** (เพื่อให้ผู้เล่นที่รู้คำศัพท์ไม่ต้องถูกลดไปเจอคำง่ายเกินเพียงเพราะกดช้ากว่า)

### 3.3 Block / Clash Rule
- หากผู้เล่น A และ B ตอบถูกโดยมีระยะเวลาห่างกัน `0 <= |tA - tB| <= BLOCK_WINDOW_MS`:
  - ผลลัพธ์เป็น `BLOCK`
  - `damage = Math.round(rawDamage * BLOCK_DAMAGE_MULTIPLIER)` (ค่าเริ่มต้น = `0`)
  - ทั้งสองฝั่งคง `comboCount` และ `currentLevel` เดิมไว้ (ไม่แตกและไม่บวกเพิ่มจากการปะทะรอบนั้น)
  - ทั้งสองฝั่งนับเป็นข้อที่ตอบถูก (`correctCount += 1` ทั้งคู่)
  - `rawDamage` ของแต่ละฝั่ง = ดาเมจที่ฝั่งนั้นจะทำได้ถ้าไม่ติด block (`calculateDamage(comboCount + 1, questionLevel)`)

### 3.4 Win / Draw Conditions
1. **KO:** ฝ่ายใด `hp === 0` ก่อน → อีกฝ่ายชนะทันที (`reason: 'KO'`)
   - ถ้า `hp === 0` ทั้งสองฝั่งพร้อมกัน (เกิดได้เฉพาะ chip damage จาก `BLOCK` เมื่อ `BLOCK_DAMAGE_MULTIPLIER > 0`) → `DRAW` (`reason: 'DOUBLE_KO'`)
2. **หมดเวลา (`TIME_UP`):**
   - เปรียบเทียบ `hp` ที่เหลือ (มากกว่าชนะ)
   - ถ้าเท่ากัน → ดู `maxCombo` สูงสุดในแมตช์
   - ถ้ายังเท่ากัน → ดู `correctCount` ที่ตอบถูกทั้งหมด
   - ถ้ายังเท่ากัน → `DRAW`

### 3.5 Pending Hit Window (Timeline) — ADR-006
ใช้ Pending Hit Window แทนการ rollback HP ย้อนหลัง ดาเมจจะถูกตัดสินครั้งเดียวและไม่ถูกแก้ภายหลัง (Server เป็น Source of Truth ในโหมด PvP)

```text
t0: A ตอบถูก ──► pendingHit(A) เปิด  [UI: A พุ่งเข้าไป / ชาร์จพลัง]   HP ยังไม่ลด
     │
     ├─ B ตอบถูกที่ t ≤ t0 + BLOCK_WINDOW_MS ──► BLOCK (ปะทะกลางทาง), ล้าง pendingHit
     │
     └─ ครบ t0 + BLOCK_WINDOW_MS โดยไม่มีใคร block ──► HIT (ดาเมจถึงตัว), เช็ก KO
```

กติกา:
1. **เปิด pendingHit:** ตอบถูกขณะที่ไม่มี pendingHit → `pendingHit = { attacker, questionLevel, startedAtMs: now, resolvesAtMs: now + BLOCK_WINDOW_MS }` ยังไม่เปลี่ยน HP, combo, level หรือ `correctCount`
2. **มี pendingHit ได้ครั้งละ 1 ตัว** ทั้งแมตช์
3. **ฝั่งที่กำลังโจมตีส่งคำตอบไม่ได้** จนกว่า pendingHit ของตัวเองจะ resolve (`ATTACK_IN_PROGRESS`) — คำถามข้อถัดไปของผู้โจมตีออกหลัง resolve เพื่อให้ใช้ `currentLevel` ใหม่
4. **BLOCK:** อีกฝั่งตอบถูกที่ `now <= resolvesAtMs` (ขอบรวม ตาม §3.3) → `BLOCK` ตาม §3.3 แล้วล้าง pendingHit
5. **HIT:** เมื่อเวลาเดินถึง `resolvesAtMs` (ผ่าน `tick(now >= resolvesAtMs)` หรือคำตอบใดๆ ที่ `now > resolvesAtMs`) → ตัดสินเป็น HIT ตาม §3.1/§3.2 ที่เวลา `resolvesAtMs` แล้วเช็ก KO
6. **คำตอบที่มาหลัง window:** hit เดิม resolve เป็น HIT ก่อน แล้วคำตอบใหม่ค่อยถูกประมวลผล (ถ้าถูก → เปิด pendingHit ใหม่)
7. **ตอบผิดระหว่างมี pendingHit ของอีกฝั่ง:** ใช้กติกาตอบผิด §3.2 ตามปกติ pendingHit ยังอยู่
8. **เวลาเท่ากันพอดี (`tick` กับคำตอบที่ ms เดียวกัน):** ตัดสินตามลำดับที่ server ได้รับ — `tick` ก่อน = HIT, คำตอบก่อน = BLOCK
9. **หมดเวลา:** แมตช์อยู่ในช่วง `[startedAt, startedAt + MATCH_DURATION_SEC × 1000)` คำตอบที่ `now >= endsAt` ถูกปฏิเสธ (`MATCH_ENDED`)
   - pendingHit ที่ `resolvesAtMs <= endsAt` → resolve ตามปกติก่อน
   - pendingHit ที่ยังชาร์จค้างตอนหมดเวลา (`resolvesAtMs > endsAt`) → **ลงเป็น HIT ที่ `endsAt` (buzzer-beater)** ก่อนตัดสินผล ถ้าทำให้ HP เหลือ 0 → ผลเป็น `KO`
10. **ล็อกปุ่ม:** ผู้เล่นที่ `now < lockoutUntil` ส่งคำตอบไม่ได้ (`LOCKED_OUT`)

### 3.6 Online PvP: วงจรชีวิตห้อง — ADR-012
ใช้เฉพาะ Online PvP กติกาการต่อสู้ยังเป็น §3.1–§3.5 ทั้งหมด (ไม่มีเวลาต่อข้อ และไม่จำกัดจำนวนข้อ — จบด้วย KO หรือ `TIME_UP`)

```text
READY ──พร้อมทั้งคู่──► COUNTDOWN ──ครบ PVP_COUNTDOWN_MS──► PLAYING ──► ENDED
  └─ไม่พร้อมทันเวลา / มีคนออก──► CANCELLED (ไม่มีผลแพ้ชนะ)
```

1. **READY:** รอ `PVP_READY_TIMEOUT_MS`; หมดเวลา, หลุด หรือกดออกช่วงนี้ → ยกเลิกห้อง ไม่มีใครแพ้
2. **หลุดระหว่าง COUNTDOWN / PLAYING:** มีเวลา `PVP_DISCONNECT_GRACE_MS` ให้กลับมา **เวลาแมตช์ไม่หยุด** และอีกฝั่งโจมตีต่อได้
   - กลับมาทัน → เล่นต่อจากสถานะปัจจุบัน (คำถามเดิมถ้ายังไม่ได้ตอบ)
   - ไม่ทัน → อีกฝั่งชนะ (`reason: 'DISCONNECT'`)
   - ไม่ทันและอีกฝั่งก็หลุดอยู่ → `DRAW` (`reason: 'ABANDONED'`)
   - KO / `TIME_UP` ที่เกิดก่อนหรือพร้อมกับเวลาที่ grace หมด → ใช้ผลนั้นตามปกติ
3. **กดออกระหว่าง COUNTDOWN / PLAYING:** แพ้ทันที (`reason: 'FORFEIT'`)

## 4. Vocabulary Difficulty Tiers & Distractor Rules
| Level | เทียบระดับ | กลุ่มเป้าหมาย | ตัวอย่างคำ |
| :---: | :---: | :--- | :--- |
| `1` | A1 | ป.1–ป.4 / พื้นฐาน | `water`, `always`, `run`, `happy` |
| `2` | A2 | ป.5–ม.ต้น | `weekday`, `borrow`, `careful`, `sometimes` |
| `3` | B1 | ม.ต้น–ม.ปลาย | `achieve`, `improve`, `nervous`, `actually` |
| `4` | B2 | ม.ปลาย / สอบเข้า | `accurate`, `benefit`, `maintain`, `merely` |
| `5` | C1 | วิชาการ / ท้าทาย | `ambiguous`, `resilient`, `mitigate`, `inevitably` |

- **กฎสร้างตัวเลือกหลอก (3 ตัวเลือกหลอก + 1 เฉลย):**
  - เลือกจาก `partOfSpeech` เดียวกันและ `difficultyLevel` เดียวกันก่อน (ถ้าคลังไม่พอค่อยขยายเป็น `±1` level โดย **ยังต้องเป็น `partOfSpeech` เดียวกัน**; ถ้ายังไม่พอ → error ให้เติมคลังคำ)
  - คอลัมน์ `Vocabulary.distractors` ใน DB เป็นข้อมูลอ้างอิง/fallback (deprecated สำหรับการสร้างตัวเลือกปกติ) — seed เติมด้วยความหมายของอีก 3 คำในกลุ่มเดียวกัน
  - คลังเริ่มต้น (`apps/server/prisma/seed.ts`): 80 คำ = 5 ระดับ × 4 ชนิดคำ (`NOUN`, `VERB`, `ADJECTIVE`, `ADVERB`) × 4 คำ ทุกคำจึงมีตัวเลือกหลอกใน level + POS เดียวกันครบ
  - ห้ามมี `meaningTh` ซ้ำกันในข้อเดียวกัน
  - ฟังก์ชันสลับตำแหน่งตัวเลือกใน `game-core` ต้องรับ RNG ภายนอกได้เพื่อให้เขียน Unit Test แบบ deterministic ได้
