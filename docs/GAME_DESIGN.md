# Game Design & Balance Spec (Single Source of Truth)

> ค่าคงที่และสูตรใน `packages/game-core` รวมถึงฝั่ง `apps/server` และ `apps/mobile` ต้องยึดตามเอกสารนี้เป็นหลัก หากมีการปรับสมดุลให้แก้เอกสารนี้ก่อนแล้วค่อยอัปเดตโค้ดและ Unit Test

## 1. Core Loop & Match Format
- **รูปแบบ:** 1v1 Real-time Quiz Battle (รองรับ Solo vs Bot, Local Split-screen และ Online PvP)
- **คิวคำศัพท์อิสระ:** ผู้เล่นแต่ละฝั่งได้รับคำถามภาษาอังกฤษของตัวเองพร้อมตัวเลือกภาษาไทย **4 ตัวเลือก (Grid 2×2)**
- **การโจมตี:** ตอบถูก = โจมตีอีกฝั่งทันที (`1 HIT`, `2 HIT`, `3 HIT`, ...) ยิ่งตอบถูกต่อเนื่องยิ่งติด Combo ดาเมจแรงขึ้น และระดับความยากของคำศัพท์ฝั่งนั้นจะค่อยๆ ไต่ขึ้น
- **การปะทะ (`BLOCK`):** หากทั้งสองฝั่งตอบถูกไล่เลี่ยกันภายในช่วง `BLOCK_WINDOW_MS` ให้เกิดสถานะ `BLOCK`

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

### 3.4 Win / Draw Conditions
1. **KO:** ฝ่ายใด `hp === 0` ก่อน → อีกฝ่ายชนะทันที (`reason: 'KO'`)
2. **หมดเวลา (`TIME_UP`):**
   - เปรียบเทียบ `hp` ที่เหลือ (มากกว่าชนะ)
   - ถ้าเท่ากัน → ดู `maxCombo` สูงสุดในแมตช์
   - ถ้ายังเท่ากัน → ดู `correctCount` ที่ตอบถูกทั้งหมด
   - ถ้ายังเท่ากัน → `DRAW`

## 4. Vocabulary Difficulty Tiers & Distractor Rules
| Level | เทียบระดับ | กลุ่มเป้าหมาย | ตัวอย่างคำ |
| :---: | :---: | :--- | :--- |
| `1` | A1 | ป.1–ป.4 / พื้นฐาน | `water`, `always`, `run`, `happy` |
| `2` | A2 | ป.5–ม.ต้น | `weekday`, `borrow`, `careful`, `sometimes` |
| `3` | B1 | ม.ต้น–ม.ปลาย | `achieve`, `improve`, `nervous`, `actually` |
| `4` | B2 | ม.ปลาย / สอบเข้า | `accurate`, `benefit`, `maintain`, `merely` |
| `5` | C1 | วิชาการ / ท้าทาย | `ambiguous`, `resilient`, `mitigate`, `inevitably` |

- **กฎสร้างตัวเลือกหลอก (3 ตัวเลือกหลอก + 1 เฉลย):**
  - เลือกจาก `partOfSpeech` เดียวกันและ `difficultyLevel` เดียวกันก่อน (ถ้าคลังไม่พอค่อยขยายเป็น `±1` level)
  - ห้ามมี `meaningTh` ซ้ำกันในข้อเดียวกัน
  - ฟังก์ชันสลับตำแหน่งตัวเลือกใน `game-core` ต้องรับ RNG ภายนอกได้เพื่อให้เขียน Unit Test แบบ deterministic ได้
