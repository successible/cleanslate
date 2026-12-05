module.exports = {
  transform: {
    '^.+\\.(t|j)sx?$': '@swc/jest',
  },
  testPathIgnorePatterns: [
    '/node_modules/',
    '/e2e/',
    '/\\.Trash',
  ],
  modulePathIgnorePatterns: ['\\.Trash'],
    // Bypass some issues with CommonJS vs ESM mode
  transformIgnorePatterns: [
      'e2e/',
      'node_modules/.pnpm/(?!(uuid@|lodash-es@))',
      '\.Trash*'
      ],
}
