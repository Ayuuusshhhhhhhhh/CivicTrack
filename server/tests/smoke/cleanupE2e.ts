/**
 * Deletes the throwaway citizen created by client/scripts/e2e-check.mjs.
 * Only matches e2e-*@example.test citizens, never admins or real users.
 *   tsx tests/smoke/cleanupE2e.ts <email>
 */
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { User } from '../../src/models/User.js';

const email = process.argv[2]?.toLowerCase() ?? '';
if (!/^e2e-[a-z0-9]+@example\.test$/.test(email)) {
  console.log('[cleanup] refusing: not an e2e test address');
  process.exit(1);
}
await connectDatabase();
const { deletedCount } = await User.deleteMany({ email, role: 'citizen' });
console.log(`[cleanup] removed ${deletedCount} e2e user(s)`);
await disconnectDatabase();
