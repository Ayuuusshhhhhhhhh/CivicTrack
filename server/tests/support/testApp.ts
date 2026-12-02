/**
 * Shared setup for Supertest integration tests: the real Express app
 * (createApp) against the isolated test database, plus helpers to create
 * users directly in that database without going through the sign-up rate
 * limiter.
 */
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { Complaint } from '../../src/models/Complaint.js';
import { Counter } from '../../src/models/Counter.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import {
  assertIsolated,
  connectTestDatabase,
  disconnectTestDatabase,
  wipeTestData,
} from './isolation.js';

export const PASSWORD = 'Test-pass-123';

export function api() {
  return request(createApp());
}

/** Connect, verify isolation, wipe, and build indexes the tests rely on. */
export async function setUpTestDatabase(options: { cloudinary?: boolean } = {}) {
  await connectTestDatabase();
  await wipeTestData(options);
  await Promise.all([User.init(), Complaint.init(), Counter.init()]);
}

export async function tearDownTestDatabase(options: { cloudinary?: boolean } = {}) {
  try {
    await wipeTestData(options);
  } finally {
    await disconnectTestDatabase();
  }
}

let seq = 0;
/** Unique test email for this process. */
export function testEmail(tag: string) {
  seq += 1;
  return `${tag}-${process.pid}-${seq}@example.test`;
}

/** Create a user straight in the test database and return a token for it. */
export async function createUser(role: 'citizen' | 'admin', name = `Test ${role}`) {
  assertIsolated();
  const user = await User.create({ name, email: testEmail(role), password: PASSWORD, role });
  const token = signAccessToken({ sub: user._id.toString(), role });
  return { user, token, id: user._id.toString(), email: user.email };
}
