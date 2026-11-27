// Test settings for the whole repo. `pnpm test` runs every *.test.ts file.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    // Server tests each start an in-memory PostgreSQL (PGlite). With many test files running
    // in parallel, starting one can take longer than the default 5 seconds.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
