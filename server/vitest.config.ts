import { defineConfig } from 'vitest/config';

/**
 * Server tests (Vitest + Supertest).
 *
 *   npm test -w server            unit + integration
 *   npm run test:unit -w server   no database or network needed
 *
 * - tests/support/testEnv.ts runs before every test file, before any src/
 *   module is imported, and points the process at civictrack_smoke and the
 *   civictrack-smoke Cloudinary folder. Destructive helpers in
 *   tests/support/isolation.ts re-check both before acting.
 * - Files run one at a time (they share the test database), each in a
 *   fresh module context, so in-memory rate-limit counters start at zero
 *   in every file.
 */
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    setupFiles: ['tests/support/testEnv.ts'],
    environment: 'node',
    // Worker threads, not child-process forks: on Windows, forked workers
    // intermittently died at exit with a native fail-fast (0xC0000409) in
    // about 1 of 3 full runs; threads passed 10 of 10. Each file still gets
    // fresh modules (isolate), so rate-limit counters don't leak.
    pool: 'threads',
    env: { NODE_ENV: 'test' },
    fileParallelism: false,
    isolate: true,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
