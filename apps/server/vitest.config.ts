import { defineConfig } from 'vitest/config';

// เทสของ server ไม่ต่อ DB จริง (ใช้ in-memory repo / fake prisma) — env ด้านล่างแค่ให้ config/env.ts โหลดผ่าน
export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://unused:unused@localhost:5432/unused',
      JWT_SECRET: 'test-secret-only-for-vitest-0123456789',
      CORS_ORIGIN: 'http://localhost:3000',
    },
  },
});
