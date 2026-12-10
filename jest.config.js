// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextJest = require('next/jest')

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
})

// Add any custom config to be passed to Jest
const customJestConfig = {
  // Setup files to run before each test
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],

  // Test environment
  testEnvironment: 'jest-environment-jsdom',

  // Module name mapper for path aliases
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // d3 ships ESM only and next/jest never transforms node_modules, so tests
    // load its UMD bundle. The app build still imports the ESM modules.
    '^d3$': '<rootDir>/node_modules/d3/dist/d3.js',
  },

  // Coverage configuration
  collectCoverageFrom: [
    'src/**/*.{js,jsx,ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.stories.{js,jsx,ts,tsx}',
    '!src/**/__tests__/**',
    '!src/app/layout.tsx',
    '!src/app/page.tsx',
  ],

  // Coverage thresholds — enforced in CI (npm run test:ci)
  // Start at achievable levels; ratchet upward as coverage improves.
  coverageThreshold: {
    global: {
      // Measured 2026-12-09: 81.41 branches, 89.57 functions, 91.39 lines, 89.64 statements.
      branches: 78,
      functions: 86,
      lines: 88,
      statements: 86,
    },
  },

  // Test match patterns (exclude e2e tests)
  testMatch: [
    '**/__tests__/**/*.[jt]s?(x)',
    '**/?(*.)+(spec|test).[jt]s?(x)',
  ],

  // Exclude e2e tests from Jest
  testPathIgnorePatterns: [
    '/node_modules/',
    // Data fixtures live under __tests__/fixtures but are not test suites.
    '/__tests__/fixtures/',
    '/e2e/',
    '/.next/',
    // Jest matches these patterns against absolute paths, and a worktree under
    // .claude/worktrees/ has /.claude/ in every path. Anchoring keeps nested
    // clones out of root discovery and lets a worktree run its own tests.
    '<rootDir>/.worktrees/',
    '<rootDir>/.claude/',
  ],

  // Keep local worktree clones out of root test discovery and coverage reports.
  modulePathIgnorePatterns: [
    '<rootDir>/.worktrees/',
    '<rootDir>/.claude/',
  ],

  watchPathIgnorePatterns: [
    '<rootDir>/.worktrees/',
    '<rootDir>/.claude/',
  ],

  // Transform ignore patterns for node_modules
  transformIgnorePatterns: [
    '/node_modules/',
    '^.+\\.module\\.(css|sass|scss)$',
  ],

  // Module paths
  modulePaths: ['<rootDir>/src'],

  // Verbose output
  verbose: true,
}

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = createJestConfig(customJestConfig)
