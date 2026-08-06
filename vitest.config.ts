import { defineConfig } from 'vitest/config';

/**
 * Unit tests target the pure business logic in src/lib — no React Native runtime.
 * Anything importing native modules must be mocked explicitly in the test file.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globals: false,
  },
});
