/**
 * Authentication and authorization (migrated from tests/smoke/auth.smoke.ts,
 * which ran against the real database). Runs on civictrack_smoke only.
 */
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../../src/config/env.js';
import { authenticate, authorize } from '../../src/middleware/auth.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { User } from '../../src/models/User.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import {
  PASSWORD,
  api,
  createUser,
  setUpTestDatabase,
  tearDownTestDatabase,
  testEmail,
} from '../support/testApp.js';

/** No response may contain a password hash, the word "password" or the JWT secret. */
function expectNoSecrets(raw: string) {
  expect(raw).not.toMatch(/\$2[aby]\$\d{2}\$/);
  expect(raw.includes(env.JWT_SECRET)).toBe(false);
  expect(raw).not.toMatch(/"password"/);
}

const citizenEmail = testEmail('auth-citizen');
let citizenToken = '';
let citizenId = '';

beforeAll(async () => {
  await setUpTestDatabase();
});
afterAll(async () => {
  await tearDownTestDatabase();
});

describe('health', () => {
  it('reports the database as connected', async () => {
    const res = await api().get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('connected');
  });
});

describe('registration', () => {
  it('creates a citizen, normalises the email and returns a token', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({
        name: 'Auth Citizen',
        email: `  ${citizenEmail.toUpperCase()}  `,
        password: PASSWORD,
      });
    expect(res.status).toBe(201);
    expect(typeof res.body.data.token).toBe('string');
    expect(res.body.data.user.email).toBe(citizenEmail);
    expect(res.body.data.user.role).toBe('citizen');
    expectNoSecrets(res.text);
    citizenId = res.body.data.user.id;
  });

  it('stores the password as a bcrypt hash', async () => {
    const stored = await User.findOne({ email: citizenEmail }).select('+password').lean();
    expect(stored?.password).toMatch(/^\$2b\$12\$/);
    expect(stored?.password).not.toBe(PASSWORD);
  });

  it('rejects a duplicate email in a different case with 409', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Dup', email: citizenEmail.toUpperCase(), password: PASSWORD });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('ignores role:"admin" in the body (stored as citizen)', async () => {
    const email = testEmail('sneaky');
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'Wannabe Admin', email, password: PASSWORD, role: 'admin', isAdmin: true });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('citizen');
    expect((await User.findOne({ email }).lean())?.role).toBe('citizen');
  });

  it('ignores _id and createdAt in the body (mass assignment)', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({
        name: 'Mass Assign',
        email: testEmail('mass'),
        password: PASSWORD,
        _id: '000000000000000000000001',
        createdAt: '2000-01-01T00:00:00Z',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.user.id).not.toBe('000000000000000000000001');
    expect(new Date(res.body.data.user.createdAt).getFullYear()).toBeGreaterThan(2000);
  });

  it('returns 422 listing every invalid field', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'W', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['body.name', 'body.email', 'body.password']));
  });

  it('rejects a password without a number', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ name: 'NoNum', email: testEmail('nonum'), password: 'onlyletters' });
    expect(res.status).toBe(422);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await api()
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('login', () => {
  it('returns a token for correct credentials, with no secrets in the response', async () => {
    const res = await api()
      .post('/api/auth/login')
      .send({ email: citizenEmail, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(typeof res.body.data.token).toBe('string');
    expectNoSecrets(res.text);
    citizenToken = res.body.data.token;
  });

  it('issues an HS256 JWT with sub, role, iss, aud and a 1-day expiry, without PII', () => {
    const decoded = jwt.decode(citizenToken, { complete: true });
    const payload = decoded?.payload as jwt.JwtPayload;
    expect(decoded?.header.alg).toBe('HS256');
    expect(payload).toMatchObject({
      sub: citizenId,
      role: 'citizen',
      iss: 'civictrack-api',
      aud: 'civictrack-client',
    });
    expect(payload.exp! - payload.iat!).toBe(86400);
    expect(payload).not.toHaveProperty('password');
    expect(payload).not.toHaveProperty('email');
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const wrong = await api()
      .post('/api/auth/login')
      .send({ email: citizenEmail, password: 'Wrong-pass-1' });
    const unknown = await api()
      .post('/api/auth/login')
      .send({ email: testEmail('nobody'), password: PASSWORD });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  it('returns 422 for an empty body', async () => {
    expect((await api().post('/api/auth/login').send({})).status).toBe(422);
  });
});

describe('GET /auth/me and token checks', () => {
  const tokenFor = (options: jwt.SignOptions, secret = env.JWT_SECRET, role = 'citizen') =>
    jwt.sign({ role }, secret, {
      algorithm: 'HS256',
      subject: citizenId,
      issuer: 'civictrack-api',
      audience: 'civictrack-client',
      expiresIn: '1h',
      ...options,
    });

  it('returns the caller for a valid token', async () => {
    const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${citizenToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(citizenEmail);
    expectNoSecrets(res.text);
  });

  it.each([
    ['no header', undefined, 'MISSING_TOKEN'],
    ['non-Bearer scheme', () => `Token ${citizenToken}`, 'MISSING_TOKEN'],
    ['garbage token', () => 'Bearer not.a.jwt', 'INVALID_TOKEN'],
    [
      'wrong secret',
      () => `Bearer ${tokenFor({}, 'some-other-secret-that-is-long-enough-123', 'admin')}`,
      'INVALID_TOKEN',
    ],
    ['expired', () => `Bearer ${tokenFor({ expiresIn: -10 })}`, 'TOKEN_EXPIRED'],
    ['wrong audience', () => `Bearer ${tokenFor({ audience: 'some-other-app' })}`, 'INVALID_TOKEN'],
    [
      'alg:"none"',
      () => {
        const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString(
          'base64url',
        );
        const body = Buffer.from(
          JSON.stringify({ ...(jwt.decode(citizenToken) as object), role: 'admin' }),
        ).toString('base64url');
        return `Bearer ${header}.${body}.`;
      },
      'INVALID_TOKEN',
    ],
  ])('rejects %s with 401 %s', async (_label, header, code) => {
    const req = api().get('/api/auth/me');
    if (header) req.set('Authorization', header());
    const res = await req;
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(code);
  });

  it('rejects the token of a deleted user with USER_NOT_FOUND', async () => {
    const doomed = await createUser('citizen');
    await User.deleteOne({ _id: doomed.user._id });
    const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${doomed.token}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('USER_NOT_FOUND');
  });
});

describe('role authorization (real middleware on a test-only route)', () => {
  const probe = express();
  probe.get('/admin-only', authenticate, authorize('admin'), (_req, res) => {
    res.json({ success: true });
  });
  probe.use(errorHandler);

  it('lets an admin through and blocks citizens (403) and anonymous callers (401)', async () => {
    const admin = await createUser('admin');
    const login = await api()
      .post('/api/auth/login')
      .send({ email: admin.email, password: PASSWORD });
    expect(login.body.data.user.role).toBe('admin');

    const asAdmin = await request(probe)
      .get('/admin-only')
      .set('Authorization', `Bearer ${login.body.data.token}`);
    const asCitizen = await request(probe)
      .get('/admin-only')
      .set('Authorization', `Bearer ${citizenToken}`);
    const asAnon = await request(probe).get('/admin-only');
    expect(asAdmin.status).toBe(200);
    expect(asCitizen.status).toBe(403);
    expect(asCitizen.body.error.code).toBe('FORBIDDEN');
    expect(asAnon.status).toBe(401);
  });

  it('reads the role from the database, not the token (citizen token claiming admin -> 403)', async () => {
    const claimsAdmin = signAccessToken({ sub: citizenId, role: 'admin' });
    const res = await request(probe)
      .get('/admin-only')
      .set('Authorization', `Bearer ${claimsAdmin}`);
    expect(res.status).toBe(403);
  });
});

describe('login rate limiting (per IP + email)', () => {
  it('locks one email after 10 failures without locking other accounts', async () => {
    const target = testEmail('ratelimit');
    const app = api();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push(
        (await app.post('/api/auth/login').send({ email: target, password: 'Wrong-pass-1' }))
          .status,
      );
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
    expect(statuses[10]).toBe(429);
    const other = await app
      .post('/api/auth/login')
      .send({ email: citizenEmail, password: PASSWORD });
    expect(other.status).toBe(200);
  });
});
