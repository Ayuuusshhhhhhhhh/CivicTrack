/**
 * Side-effect module: points this process at the ISOLATED test data before
 * any src/ module reads the environment.
 *
 * Import it first, before anything from src/:
 *
 *   import '../support/testEnv.js';
 *   import { env } from '../../src/config/env.js';
 *
 * ES modules are evaluated in import order, so these assignments happen
 * before src/config/env.ts parses process.env. `process.loadEnvFile` never
 * overrides variables that are already set, so server/.env can't switch the
 * database back to the real one.
 *
 * This module must not import anything from src/ itself.
 */
export const TEST_DB_NAME = 'civictrack_smoke';
export const TEST_CLOUDINARY_FOLDER = 'civictrack-smoke';

process.env.MONGODB_DB_NAME = TEST_DB_NAME;
process.env.CLOUDINARY_FOLDER = TEST_CLOUDINARY_FOLDER;
