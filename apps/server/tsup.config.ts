import { defineConfig } from 'tsup';

// game-core ถูก consume เป็น TS source -> ต้อง bundle เข้ามาใน dist (noExternal)
export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  sourcemap: true,
  noExternal: [/^@vocab-battle\//],
});
