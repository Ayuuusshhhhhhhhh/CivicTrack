/**
 * Helper for the seed-script check. Prints the role of PROMOTE_EMAIL, the
 * admin count, and how many accounts use the seeded admin email, then deletes
 * leftover test users (promote-test-* and smoke-*@example.test).
 * Prints no secrets.
 */
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { User } from '../../src/models/User.js';

await connectDatabase();
const target = process.env.PROMOTE_EMAIL;
if (target) {
  const user = await User.findOne({ email: target }).lean();
  console.log('role after seed attempt:', user?.role ?? '(not found)');
}
const cleanup = await User.deleteMany({
  email: { $regex: /^(promote-test-|smoke-).*@example\.test$/ },
  role: 'citizen',
});
console.log('test users removed:', cleanup.deletedCount);
console.log('total users in DB:', await User.countDocuments());
console.log('total admins in DB:', await User.countDocuments({ role: 'admin' }));
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
console.log('accounts with seeded admin email:', await User.countDocuments({ email: adminEmail }));
await disconnectDatabase();
