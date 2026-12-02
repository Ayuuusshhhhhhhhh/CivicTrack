/**
 * Shared setup for the browser test suites.
 *
 * - BASE: the frontend URL. scripts/run-e2e.mjs starts dedicated servers
 *   and sets E2E_BASE_URL; run by hand, it defaults to the dev server.
 * - fixtures(): runs server/tests/smoke/citizenFixtures.ts, which can only
 *   touch the civictrack_smoke database and civictrack-smoke/ images.
 * - assertApiIsIsolated(): proves, BEFORE a suite writes anything through
 *   the API, that the running API uses the test database. It creates an
 *   account directly in civictrack_smoke and logs in with it through the
 *   API. An API on any other database doesn't have that account, the login
 *   fails, and the suite stops. (A failed login writes nothing.)
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASE = (process.env.E2E_BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../server');

export function fixtures(...args) {
  return execFileSync(
    process.execPath,
    ['--import', 'tsx', 'tests/smoke/citizenFixtures.ts', ...args],
    { cwd: serverDir, encoding: 'utf8' },
  )
    .split('\n')
    .filter((line) => line.startsWith('[fixtures]'))
    .join('\n');
}

export async function assertApiIsIsolated() {
  const email = `isolation-probe-${Date.now().toString(36)}@example.test`;
  const password = 'Probe-pass-123';
  fixtures('create-citizen', email, password, 'Isolation Probe');
  let status;
  try {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    status = res.status;
  } catch (err) {
    throw new Error(`[isolation] API at ${BASE} is not reachable: ${err.message}`, { cause: err });
  }
  if (status !== 200) {
    throw new Error(
      `[isolation] The API at ${BASE} does not see the test database (probe login -> ${status}). ` +
        'Start it with MONGODB_DB_NAME=civictrack_smoke and CLOUDINARY_FOLDER=civictrack-smoke, ' +
        'or use `npm run test:e2e`. Nothing was written.',
    );
  }
  console.log('  [isolation] API confirmed on civictrack_smoke');
}
