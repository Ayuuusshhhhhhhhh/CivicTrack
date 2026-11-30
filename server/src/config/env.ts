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
 * Database, JWT and Cloudinary variables are added in Phases 2 and 3.
 */
const envSchema = z.object({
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
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
  /** Allowed CORS origins (parsed from comma-separated CLIENT_URL). */
  corsOrigins: parsed.data.CLIENT_URL,
} as const;
