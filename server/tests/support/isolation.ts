/**
 * The single gate for destructive test operations.
 *
 * Every test, fixture and cleanup script that writes or deletes data goes
 * through these helpers. Each one re-checks, immediately before acting,
 * that:
 *   - the parsed server config points at the test database and the test
 *     Cloudinary folder, and
 *   - the live MongoDB connection really is the test database.
 * If any check fails it throws, and nothing is written or deleted.
 *
 * The real `civictrack` database and the real Cloudinary folder can't be
 * reached through this module.
 */
import { TEST_CLOUDINARY_FOLDER, TEST_DB_NAME } from './testEnv.js';
import mongoose from 'mongoose';
import { COMPLAINT_IMAGE_FOLDER, getCloudinary } from '../../src/config/cloudinary.js';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { env } from '../../src/config/env.js';

export { TEST_CLOUDINARY_FOLDER, TEST_DB_NAME };

/** Cloudinary prefix that test uploads live under, e.g. "civictrack-smoke/". */
export const TEST_CLOUDINARY_PREFIX = `${TEST_CLOUDINARY_FOLDER}/`;

export class IsolationError extends Error {
  constructor(message: string) {
    super(`[isolation] ${message}. Refusing to continue.`);
    this.name = 'IsolationError';
  }
}

/** Config-level check: no database connection needed. */
export function assertIsolatedConfig(): void {
  if (env.MONGODB_DB_NAME !== TEST_DB_NAME) {
    throw new IsolationError(`MONGODB_DB_NAME is "${env.MONGODB_DB_NAME}", not "${TEST_DB_NAME}"`);
  }
  if (env.CLOUDINARY_FOLDER !== TEST_CLOUDINARY_FOLDER) {
    throw new IsolationError(
      `CLOUDINARY_FOLDER is "${env.CLOUDINARY_FOLDER}", not "${TEST_CLOUDINARY_FOLDER}"`,
    );
  }
  if (!COMPLAINT_IMAGE_FOLDER.startsWith(TEST_CLOUDINARY_PREFIX)) {
    throw new IsolationError(`image folder "${COMPLAINT_IMAGE_FOLDER}" is outside the test prefix`);
  }
}

/** Config check plus the live connection's database name. */
export function assertIsolated(): void {
  assertIsolatedConfig();
  const { readyState, name } = mongoose.connection;
  if (readyState !== mongoose.ConnectionStates.connected) {
    throw new IsolationError('MongoDB is not connected, so the database name cannot be verified');
  }
  if (name !== TEST_DB_NAME) {
    throw new IsolationError(`connected to database "${name}", not "${TEST_DB_NAME}"`);
  }
}

/**
 * Connect to the test database, retrying briefly. A single Atlas
 * server-selection timeout shouldn't fail a whole run.
 */
export async function connectTestDatabase(attempts = 3): Promise<void> {
  assertIsolatedConfig();
  for (let attempt = 1; ; attempt++) {
    try {
      await connectDatabase();
      break;
    } catch (err) {
      if (attempt >= attempts) throw err;
      console.warn(`[isolation] connect attempt ${attempt} failed, retrying...`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  assertIsolated();
}

export async function disconnectTestDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.disconnected) {
    await disconnectDatabase();
  }
}

/** Retry a test-data operation once or twice on transient network errors. */
async function withRetry<T>(label: string, fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= attempts) throw err;
      console.warn(`[isolation] ${label} attempt ${attempt} failed, retrying...`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

/**
 * Drop the test database and (optionally) every Cloudinary file under the
 * test prefix. Both are verified right before they happen.
 */
export async function wipeTestData(options: { cloudinary?: boolean } = {}): Promise<void> {
  assertIsolated();
  await withRetry('drop database', () => mongoose.connection.dropDatabase());
  if (options.cloudinary) await wipeTestImages();
}

/** Delete every Cloudinary image under the test prefix (and nothing else). */
export async function wipeTestImages(): Promise<void> {
  assertIsolatedConfig();
  const cloudinary = getCloudinary();
  if (!cloudinary) return;
  if (TEST_CLOUDINARY_PREFIX !== 'civictrack-smoke/') {
    throw new IsolationError(`unexpected Cloudinary prefix "${TEST_CLOUDINARY_PREFIX}"`);
  }
  await withRetry('delete test images', () =>
    cloudinary.api.delete_resources_by_prefix(TEST_CLOUDINARY_PREFIX),
  );
}

/**
 * Environment for a child API process started by a test. Test isolation
 * values always win over anything the caller passes, so a typo can't point
 * a child server at the real database.
 */
export function isolatedChildEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  if (
    (extra.MONGODB_DB_NAME && extra.MONGODB_DB_NAME !== TEST_DB_NAME) ||
    (extra.CLOUDINARY_FOLDER && extra.CLOUDINARY_FOLDER !== TEST_CLOUDINARY_FOLDER)
  ) {
    throw new IsolationError('a child server was asked to use non-test data settings');
  }
  return {
    ...process.env,
    ...extra,
    MONGODB_DB_NAME: TEST_DB_NAME,
    CLOUDINARY_FOLDER: TEST_CLOUDINARY_FOLDER,
  };
}
