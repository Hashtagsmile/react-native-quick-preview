module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest-setup.js'],
  testMatch: ['**/__tests__/**/*.test.(ts|tsx)'],
  // The build output mirrors src/; keep Jest's module map to the source.
  modulePathIgnorePatterns: ['<rootDir>/lib/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-gesture-handler|react-native-reanimated|react-native-safe-area-context)/)',
  ],
}
