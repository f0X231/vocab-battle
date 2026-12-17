/**
 * ตัวอย่าง metro.config.js สำหรับ pnpm monorepo
 * หลังรัน init ด้วย @react-native-community/cli แล้ว ให้ "merge" ส่วนนี้เข้า metro.config.js ที่ CLI สร้างให้
 * (อย่าเขียนทับทั้งไฟล์)
 *
 * Docs: https://reactnative.dev/docs/metro
 */
const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

/** @type {import('@react-native/metro-config').MetroConfig} */
const config = {
  // ให้ Metro เห็นไฟล์ใน packages/* (เช่น @vocab-battle/game-core ที่เป็น TS source)
  watchFolders: [monorepoRoot],
  resolver: {
    // ค้น node_modules ทั้งในแอปและที่ root (pnpm + node-linker=hoisted)
    nodeModulesPaths: [
      path.resolve(projectRoot, 'node_modules'),
      path.resolve(monorepoRoot, 'node_modules'),
    ],
    unstable_enableSymlinks: true,
    unstable_enablePackageExports: true,
  },
};

module.exports = mergeConfig(getDefaultConfig(projectRoot), config);
