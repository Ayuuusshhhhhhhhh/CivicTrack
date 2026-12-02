/**
 * Helper for checking the seed script against ISOLATED data:
 *
 *   $env:MONGODB_DB_NAME='civictrack_smoke'; npm run seed:admin -w server
 *   npx tsx tests/smoke/inspectUsers.ts
 *
 * Prints the role of PROMOTE_EMAIL, the admin count, and how many accounts
 * use the seeded admin email, then deletes leftover test users
 * (promote-test-* and smoke-*@example.test). Runs only against
 * civictrack_smoke, verified before any delete. Prints no secrets.
 */
import '../support/testEnv.js';
import { User } from '../../src/models/User.js';
import {
  assertIsolated,
  connectTestDatabase,
  disconnectTestDatabase,
} from '../support/isolation.js';

await connectTestDatabase();
const target = process.env.PROMOTE_EMAIL;
if (target) {
  const user = await User.findOne({ email: target }).lean();
  console.log('role after seed attempt:', user?.role ?? '(not found)');
}
assertIsolated();
const cleanup = await User.deleteMany({
  email: { $regex: /^(promote-test-|smoke-).*@example\.test$/ },
  role: 'citizen',
});
console.log('test users removed:', cleanup.deletedCount);
console.log('total users in DB:', await User.countDocuments());
console.log('total admins in DB:', await User.countDocuments({ role: 'admin' }));
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
console.log('accounts with seeded admin email:', await User.countDocuments({ email: adminEmail }));
await disconnectTestDatabase();
