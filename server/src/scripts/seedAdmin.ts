/**
 * Create the first administrator account.
 *
 *   npm run seed:admin                 (development, runs the TypeScript source)
 *   npm run seed:admin:prod -w server  (production, runs the compiled dist/ build)
 *
 * Reads ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD from the environment
 * (server/.env locally). Running it more than once is safe:
 *
 * - No user with that email: create an admin.
 * - An admin with that email already exists: do nothing. The password is
 *   not overwritten.
 * - A citizen with that email exists: refuse and exit 1. Promoting it
 *   automatically would be dangerous. Anyone could register the intended
 *   admin email as a citizen with a password they choose, then wait for the
 *   seed to promote them.
 *
 * The password is never printed.
 */
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { reportEnvIssues } from '../config/env.js';
import { User } from '../models/User.js';
import { emailSchema, nameSchema, newPasswordSchema } from '../validators/auth.validators.js';

const adminEnvSchema = z.object({
  ADMIN_NAME: nameSchema,
  ADMIN_EMAIL: emailSchema,
  ADMIN_PASSWORD: newPasswordSchema.refine(
    (value) => value.length >= 12,
    'Admin password must be at least 12 characters',
  ),
});

async function seedAdmin(): Promise<number> {
  const parsed = adminEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    reportEnvIssues('Admin seed configuration is invalid:', parsed.error.issues);
    return 1;
  }
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = parsed.data;

  await connectDatabase();
  try {
    const existing = await User.findOne({ email: ADMIN_EMAIL }).select('role').lean();

    if (existing?.role === 'admin') {
      console.log(`[seed] Admin ${ADMIN_EMAIL} already exists, nothing changed.`);
      return 0;
    }
    if (existing) {
      console.error(
        `[seed] ${ADMIN_EMAIL} is already registered as a ${existing.role}. Refusing to promote ` +
          'an existing account. Choose a different ADMIN_EMAIL.',
      );
      return 1;
    }

    // Password is hashed by the User model's pre-save hook.
    await User.create({
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      role: 'admin',
    });
    console.log(`[seed] Admin ${ADMIN_EMAIL} created.`);
    return 0;
  } catch (err) {
    // Another seed run created it between findOne and create.
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === 11000) {
      console.log(`[seed] Admin ${ADMIN_EMAIL} already exists, nothing changed.`);
      return 0;
    }
    throw err;
  } finally {
    await disconnectDatabase();
  }
}

seedAdmin()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    console.error('[seed] Failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
