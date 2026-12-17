# Architecture Decision Records

รูปแบบ: Context → Decision → Consequences · ADR ที่ Accepted แล้วห้ามแก้ ให้เขียนใหม่แล้ว supersede

---

## ADR-001: Bare React Native CLI แทน Expo

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** เกมต้องการ animation หนัก (Reanimated, Rive), SQLite ประสิทธิภาพสูง (OP-SQLite), MMKV, haptics และต้องการควบคุม native project เต็มที่
- **Decision:** ใช้ `@react-native-community/cli` (Bare) + TypeScript ห้ามใช้ Expo ทุกรูปแบบ
- **Consequences:** (+) ควบคุม Gradle/Xcode ได้เต็มที่ ไม่ติดข้อจำกัดของ Expo · (−) ต้องดูแล native build, อัปเกรด RN เอง, ไม่มี EAS/OTA สำเร็จรูป → ต้องเลือกวิธี CI/CD และ OTA เองภายหลัง

## ADR-002: Monorepo (pnpm + Turborepo) + Monolith server

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** ทีมเล็ก, มี 3 แอป (mobile, web, server) ที่ต้องแชร์กติกาเกมและ types
- **Decision:** ใช้ pnpm workspaces + Turborepo ใน repo เดียว; server เป็น Node.js monolith (Fastify + Socket.io + Prisma) process เดียว แบ่งตาม module
- **Consequences:** (+) แชร์โค้ดง่าย, deploy server ชิ้นเดียว, refactor ข้าม package ใน PR เดียว · (−) ต้องตั้ง Metro ให้รองรับ monorepo; การ scale realtime หลาย instance ต้องเพิ่ม adapter ภายหลัง

## ADR-003: Shared pure TypeScript `game-core`

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** สูตร combo / damage / block window / difficulty ต้องให้ผลเหมือนกันทั้งบน mobile (offline), web และ server (PvP)
- **Decision:** แยก `packages/game-core` เป็น pure TS ไม่มี dependency ของ platform, deterministic (รับ clock/RNG เป็น parameter), consume เป็น TS source
- **Consequences:** (+) กติกาเดียว, เทสง่าย, ไม่ต้อง build แยก · (−) ทุก consumer ต้อง compile TS ของ package นี้ได้ (Metro, Next `transpilePackages`, tsup `noExternal`)

## ADR-004: Server-authoritative Online PvP

- **Date:** 2026-12-17
- **Status:** Accepted
- **Context:** PvP ต้องยุติธรรมและกันโกง (client แก้ดาเมจ/เวลาได้)
- **Decision:** server เป็น source of truth: client ส่งเฉพาะคำตอบ, server จับเวลา, ตรวจคำตอบ, resolve ด้วย `game-core` แล้ว broadcast
- **Consequences:** (+) กันโกง, state ตรงกันทุก client · (−) latency มีผลกับการตัดสิน BLOCK → อาจต้องชดเชย latency ภายหลัง; server ต้องถือ state ของห้องใน memory

## ADR-005: pnpm `node-linker=hoisted`

- **Date:** 2026-12-17
- **Status:** Proposed
- **Context:** React Native autolinking, CocoaPods และ Metro มีปัญหากับ symlink แบบ isolated ของ pnpm ในหลายเวอร์ชัน
- **Decision:** ตั้ง `node-linker=hoisted` ใน root `.npmrc` ตั้งแต่ก่อน `pnpm install` ครั้งแรก
- **Consequences:** (+) ลดปัญหา "Unable to resolve module" / autolinking · (−) เสีย strictness ของ pnpm (phantom dependency ใช้ได้โดยไม่ตั้งใจ) — ทบทวนได้เมื่อ RN tooling รองรับ isolated ดีขึ้น
