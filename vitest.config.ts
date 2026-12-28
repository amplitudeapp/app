import { defineConfig } from 'vitest/config';

/**
 * Unit tests target the pure business logic in src/lib and the pure Edge Function
 * modules in supabase/functions — no React Native or Deno runtime.
 * Anything importing native modules must be mocked explicitly in the test file.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'supabase/functions/**/*.test.ts'],
    globals: false,
  },
});
