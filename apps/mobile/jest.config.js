module.exports = {
  preset: '@react-native/jest-preset',
  moduleNameMapper: {
    // ไฟล์เสียง (Metro asset) — jest preset รู้จักแค่รูปภาพ
    '\\.(wav|mp3|m4a|aac)$': '<rootDir>/__mocks__/fileMock.js',
  },
};
