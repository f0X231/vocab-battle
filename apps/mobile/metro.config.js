const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration (pnpm monorepo, node-linker=hoisted)
 * https://reactnative.dev/docs/metro
 *
 * merge จาก metro.config.monorepo.example.js:
 * - watchFolders: ให้ Metro เห็น packages/* (เช่น @vocab-battle/game-core ที่ consume เป็น TS source)
 * - nodeModulesPaths: ค้น node_modules ทั้งในแอปและที่ root
 * (symlinks + package exports เปิดเป็นค่าเริ่มต้นใน Metro เวอร์ชันนี้แล้ว จึงไม่ต้องตั้ง unstable_* เอง)
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = {
  watchFolders: [monorepoRoot],
  resolver: {
    nodeModulesPaths: [
      path.resolve(projectRoot, 'node_modules'),
      path.resolve(monorepoRoot, 'node_modules'),
    ],
  },
};

module.exports = mergeConfig(getDefaultConfig(projectRoot), config);
