---
name: session-progress-sync
description: ใช้ตอนปิดรอบ Vibe Coding หรือจบ milestone — อัปเดต PROGRESS.md (checklist, Session Log, Blockers, Next Recommended Task), บันทึก ADR ใน docs/DECISIONS.md, และสรุปไฟล์ที่แก้/งานค้าง ให้ session ถัดไปทำต่อได้ทันที
---

# Session progress sync

ทำเมื่อผู้ใช้บอกว่าจบ session, จบ milestone, หรือก่อน context จะถูกสรุป

## ขั้นตอน

1. **รวบรวมข้อเท็จจริง** (ห้ามเดา)
   - `git status` + `git diff --stat` → ไฟล์ที่เพิ่ม/แก้/ลบ
   - คำสั่งที่รันจริงและผล (typecheck / test / build) — ถ้าไม่ได้รัน ให้เขียนว่า "ยังไม่ได้รัน"
2. **อัปเดต `PROGRESS.md`**
   - `Current Phase` และ `Last Updated` (วันที่จริง YYYY-MM-DD)
   - ติ๊ก checklist ที่เสร็จจริงเท่านั้น; งานที่ทำครึ่งทางให้คง `[ ]` แล้วเติม `(in progress: …)`
   - เพิ่มรายการใน **Session Log**: วันที่, สิ่งที่ทำ, ไฟล์หลักที่แตะ, ผลการรันเทส
   - ปรับ **Blockers / Open Decisions** (ลบที่ตัดสินใจแล้ว, เพิ่มที่เจอใหม่)
   - เขียน **Next Recommended Task** เพียง 1 งาน ที่เริ่มได้ทันที พร้อมไฟล์ที่ต้องแตะ
3. **ADR ใน `docs/DECISIONS.md`** (เฉพาะเมื่อมีการตัดสินใจที่ย้อนกลับยาก: เลือกไลบรารี, เปลี่ยนกติกาเกม, เปลี่ยน schema/โปรโตคอล)
   ```md
   ## ADR-00N: <หัวข้อ>
   - **Date:** YYYY-MM-DD
   - **Status:** Accepted | Proposed | Superseded by ADR-00X
   - **Context:** ปัญหา/ข้อจำกัด
   - **Decision:** เลือกอะไร
   - **Consequences:** ผลดี / ผลเสีย / สิ่งที่ต้องทำต่อ
   ```
4. **ตรวจเอกสารที่เกี่ยวข้อง**: ถ้าเปลี่ยน event/endpoint → `docs/API_SOCKET_EVENTS.md`; เปลี่ยนโครงสร้าง → `docs/ARCHITECTURE.md` / `CLAUDE.md`
5. **สรุปให้ผู้ใช้** สั้นๆ: ทำอะไรเสร็จ, อะไรค้าง, คำสั่งที่ผู้ใช้ควรรันเอง, Next Task

## ห้าม

- ห้ามติ๊กงานที่ยังไม่ได้ verify
- ห้ามลบ Session Log เก่า (เพิ่มต่อท้ายเสมอ)
- ห้ามแก้ ADR ที่ Accepted แล้ว — ให้เขียน ADR ใหม่ที่ supersede
