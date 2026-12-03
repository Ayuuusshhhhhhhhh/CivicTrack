import { existsSync } from 'node:fs';
import { z } from 'zod';

// Load server/.env in local development. In production the host injects real
// environment variables, so a missing file is expected and not an error.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

/**
 * Every environment variable the server reads is declared and validated here.
 * The app fails fast at startup with a readable message instead of crashing
 * later with "undefined" deep inside a request handler.
 *
 * Error messages name the variable but never echo its value, so secrets
 * cannot leak into logs. Cloudinary variables are added in Phase 3.
 */
/** Empty strings (e.g. `CLOUDINARY_API_KEY=` in .env) count as "not set". */
const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    CLIENT_URL: z
      .string()
      .default('http://localhost:5173')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),

    // Database
    MONGODB_URI: z
      .string({ error: 'is required' })
      .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
    // Used when the URI has no database name in its path; keeps data out of
    // MongoDB's default "test" database.
    MONGODB_DB_NAME: z.string().min(1).default('civictrack'),

    // Authentication
    JWT_SECRET: z
      .string({ error: 'is required' })
      .min(32, 'must be at least 32 characters (use a random 48+ byte hex string)'),
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^\d+[smhd]$/, 'must look like 15m, 12h or 1d')
      .default('1d'),
    // 12 rounds ≈ 200–300 ms per hash: slow for attackers, fine for one login.
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),

    // Reverse proxies in front of the API in production (Render: verify with
    // CLIENT_IP_CHECK, see docs/DEPLOYMENT.md). A hop count, never `true`:
    // trusting every hop would let clients spoof X-Forwarded-For and dodge
    // rate limits.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
    // Temporarily expose GET /api/health/client-ip, which echoes the IP the
    // API sees for the caller, to confirm TRUST_PROXY_HOPS after deploying.
    CLIENT_IP_CHECK: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    // Image storage (optional). All three or none: without them the API still
    // runs and accepts complaints without photos.
    CLOUDINARY_CLOUD_NAME: optionalString,
    CLOUDINARY_API_KEY: optionalString,
    CLOUDINARY_API_SECRET: optionalString,
    // Top-level Cloudinary folder; lets dev, smoke tests and production share
    // one account without mixing files.
    CLOUDINARY_FOLDER: z.string().trim().min(1).default('civictrack'),
  })
  .superRefine((value, ctx) => {
    const keys = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'] as const;
    const set = keys.filter((key) => value[key]);
    if (set.length > 0 && set.length < keys.length) {
      for (const key of keys.filter((k) => !value[k])) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: 'is required when any CLOUDINARY_* variable is set (set all three or none)',
        });
      }
    }
  });

/**
 * Print validation problems without values. Shared with standalone scripts
 * (e.g. the admin seeder) so they report config errors the same way.
 */
export function reportEnvIssues(title: string, issues: z.core.$ZodIssue[]) {
  console.error(title);
  for (const issue of issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
}

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  reportEnvIssues('Invalid environment configuration:', parsed.error.issues);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
  /** Allowed CORS origins (parsed from comma-separated CLIENT_URL). */
  corsOrigins: parsed.data.CLIENT_URL,
  /** True when all three Cloudinary credentials are present. */
  isCloudinaryConfigured: Boolean(parsed.data.CLOUDINARY_CLOUD_NAME),
} as const;
