module.exports = {
  preset: '@react-native/jest-preset',
  // ตัวช่วยของเทส ไม่ใช่ไฟล์เทส
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/__tests__/support/'],
  moduleNameMapper: {
    // ไฟล์เสียง (Metro asset) — jest preset รู้จักแค่รูปภาพ
    '\\.(wav|mp3|m4a|aac)$': '<rootDir>/__mocks__/fileMock.js',
  },
};
