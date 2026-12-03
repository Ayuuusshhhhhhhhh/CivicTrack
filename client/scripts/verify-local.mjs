/**
 * Runs scripts/verify-production.mjs (including --write) against the local
 * production-mode stack, so the live-site checks are proven before deploy:
 *
 *   npm run test:e2e -- verify --prod
 *
 * ISOLATED data only: wipes and seeds civictrack_smoke first.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, assertApiIsIsolated, fixtures } from './lib/e2e-env.mjs';

if (!process.env.E2E_PROD) {
  console.error('verify-local needs production mode: npm run test:e2e -- verify --prod');
  process.exit(1);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const demo = {
  DEMO_ADMIN_EMAIL: 'reviewer@demo.civictrack.example',
  DEMO_ADMIN_PASSWORD: 'Demo-review-2026',
  DEMO_CITIZEN_EMAIL: 'citizen@demo.civictrack.example',
  DEMO_CITIZEN_PASSWORD: 'Demo-citizen-2026',
};
let code = 1;
try {
  console.log(fixtures('wipe'));
  await assertApiIsIsolated();
  console.log(
    fixtures('seed-demo', demo.DEMO_ADMIN_EMAIL, demo.DEMO_ADMIN_PASSWORD, demo.DEMO_CITIZEN_EMAIL),
  );
  for (const pass of [1, 2]) {
    console.log(`\n===== verify-production pass ${pass} (pass 2 must create nothing new) =====`);
    const run = spawnSync(
      process.execPath,
      [
        path.join(root, 'scripts/verify-production.mjs'),
        '--web',
        BASE,
        '--api',
        'http://localhost:5090/api',
        '--write',
      ],
      { stdio: 'inherit', env: { ...process.env, ...demo, VERIFY_PASSWORD: 'Verify-pass-2026' } },
    );
    code = run.status ?? 1;
    if (code !== 0) break;
  }
  const count = fixtures('count');
  console.log(count);
  if (code === 0 && !count.includes('complaints 26')) {
    console.error('Expected exactly 25 demo complaints + 1 verification complaint.');
    code = 1;
  }
} finally {
  console.log(fixtures('wipe'));
}
process.exit(code);
