/**
 * Seed the public demo accounts and synthetic complaints.
 *
 *   npm run seed:demo -w server         (development, TypeScript source)
 *   npm run seed:demo:prod -w server    (production, compiled dist/ build)
 *
 * Reads DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD, DEMO_CITIZEN_EMAIL and
 * DEMO_CITIZEN_PASSWORD (plus the normal MONGODB_* and CLOUDINARY_*
 * variables). Safe to run repeatedly; see src/demo/seedDemo.ts.
 * Passwords are never printed.
 */
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env, reportEnvIssues } from '../config/env.js';
import { DemoSeedError, seedDemo } from '../demo/seedDemo.js';
import { emailSchema, newPasswordSchema } from '../validators/auth.validators.js';

const schema = z.object({
  DEMO_ADMIN_EMAIL: emailSchema,
  DEMO_ADMIN_PASSWORD: newPasswordSchema,
  DEMO_CITIZEN_EMAIL: emailSchema,
  DEMO_CITIZEN_PASSWORD: newPasswordSchema,
});

async function main(): Promise<number> {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    reportEnvIssues('Demo seed configuration is invalid:', parsed.error.issues);
    return 1;
  }
  const config = parsed.data;
  if (config.DEMO_ADMIN_EMAIL === config.DEMO_CITIZEN_EMAIL) {
    console.error('[demo] DEMO_ADMIN_EMAIL and DEMO_CITIZEN_EMAIL must differ.');
    return 1;
  }
  console.log(
    `[demo] Seeding database "${env.MONGODB_DB_NAME}", Cloudinary folder "${env.CLOUDINARY_FOLDER}".`,
  );
  await connectDatabase();
  try {
    await seedDemo({
      adminEmail: config.DEMO_ADMIN_EMAIL,
      adminPassword: config.DEMO_ADMIN_PASSWORD,
      citizenEmail: config.DEMO_CITIZEN_EMAIL,
      citizenPassword: config.DEMO_CITIZEN_PASSWORD,
    });
    return 0;
  } catch (err) {
    if (err instanceof DemoSeedError) {
      console.error(`[demo] ${err.message}`);
      return 1;
    }
    throw err;
  } finally {
    await disconnectDatabase();
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    console.error('[demo] Failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
