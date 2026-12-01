module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: [
    '<rootDir>/test',
    '<rootDir>/src/core/module-tracker',
    '<rootDir>/src/core/module-test-management',
    '<rootDir>/src/core/module-ai'
  ],
  testMatch: ['**/*.spec.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  clearMocks: true,
  collectCoverage: false,
  verbose: true,
  setupFiles: ['<rootDir>/test/setup-env/setup-env.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }]
  }
};
