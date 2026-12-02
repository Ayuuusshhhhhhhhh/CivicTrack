/**
 * Per-IP cap on failed logins across many emails (credential stuffing).
 * Lower bcrypt cost for this file only, so ~100 failed logins stay fast;
 * vi.hoisted runs before the imports below read the environment.
 */
import { vi } from 'vitest';

vi.hoisted(() => {
  process.env.BCRYPT_SALT_ROUNDS = '10';
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PASSWORD,
  api,
  createUser,
  setUpTestDatabase,
  tearDownTestDatabase,
  testEmail,
} from '../support/testApp.js';

beforeAll(async () => {
  await setUpTestDatabase();
});
afterAll(async () => {
  await tearDownTestDatabase();
});

describe('login rate limiting (per IP, all emails)', () => {
  it('blocks the 101st failed login from one IP, even with a different email each time', async () => {
    const app = api();
    const statuses: number[] = [];
    for (let i = 0; i < 101; i++) {
      const res = await app
        .post('/api/auth/login')
        .send({ email: testEmail('stuffing'), password: 'Wrong-pass-1' });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 100).every((s) => s === 401)).toBe(true);
    expect(statuses[100]).toBe(429);

    // Correct credentials are blocked too while the IP is over the cap.
    const user = await createUser('citizen');
    const blocked = await app
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toMatch(/from this network/);
  });
});
