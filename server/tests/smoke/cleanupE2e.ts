/**
 * Deletes the throwaway citizen created by client/scripts/e2e-check.mjs.
 * ISOLATED DATA ONLY: runs against civictrack_smoke (verified before the
 * delete) and only matches e2e-*@example.test citizens.
 *   tsx tests/smoke/cleanupE2e.ts <email>
 */
import '../support/testEnv.js';
import { User } from '../../src/models/User.js';
import {
  assertIsolated,
  connectTestDatabase,
  disconnectTestDatabase,
} from '../support/isolation.js';

const email = process.argv[2]?.toLowerCase() ?? '';
if (!/^e2e-[a-z0-9]+@example\.test$/.test(email)) {
  console.log('[cleanup] refusing: not an e2e test address');
  process.exit(1);
}

await connectTestDatabase();
assertIsolated();
const { deletedCount } = await User.deleteMany({ email, role: 'citizen' });
console.log(`[cleanup] removed ${deletedCount} e2e user(s)`);
await disconnectTestDatabase();
