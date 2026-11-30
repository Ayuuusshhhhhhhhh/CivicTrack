/**
 * Phase 2 end-to-end auth smoke test against a running API and the real
 * database. Phase 7 replaces this with a Vitest + Supertest suite.
 *
 *   1. npm run dev:server         (in one terminal)
 *   2. npm run test:smoke:auth -w server
 *
 * It creates throwaway users (smoke-<runId>-*@example.test) and deletes them
 * at the end. Tokens, passwords and secrets are never printed.
 * Restart the API before re-running: the in-memory rate-limit counters
 * remember previous runs.
 */
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import jwt from 'jsonwebtoken';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { env } from '../../src/config/env.js';
import { authenticate, authorize } from '../../src/middleware/auth.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { User } from '../../src/models/User.js';
import { signAccessToken } from '../../src/utils/jwt.js';

const API = process.env.SMOKE_API_URL ?? `http://localhost:${env.PORT}/api`;
const runId = Date.now().toString(36);
const email = (tag: string) => `smoke-${runId}-${tag}@example.test`;
const PASSWORD = 'Sm0ke-test-pass';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, info?: unknown) {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`, info === undefined ? '' : JSON.stringify(info));
  }
}

/** Union of the response fields the checks read (auth payloads and /health). */
interface SmokeData {
  token: string;
  user: { id: string; email: string; role: string; createdAt: string };
  database: string;
}

interface ApiResult {
  status: number;
  body: {
    success: boolean;
    data?: SmokeData;
    error?: { code: string; message: string; details?: { field: string }[] };
  };
  raw: string;
}

async function call(
  method: string,
  path: string,
  options: { body?: unknown; token?: string; headers?: Record<string, string>; base?: string } = {},
): Promise<ApiResult> {
  const headers: Record<string, string> = { ...options.headers };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${options.base ?? API}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const raw = await res.text();
  return { status: res.status, body: JSON.parse(raw), raw };
}

/** No response may contain a password hash or the JWT secret. */
function assertNoSecrets(label: string, raw: string) {
  const leaks = [
    /\$2[aby]\$\d{2}\$/.test(raw),
    raw.includes(env.JWT_SECRET),
    /"password"/.test(raw),
  ];
  check(`${label}: response contains no password/hash/secret`, !leaks.some(Boolean));
}

async function main() {
  await connectDatabase();

  console.log('\nHealth');
  const health = await call('GET', '/health');
  check(
    'GET /health -> 200, database connected',
    health.status === 200 && health.body.data?.database === 'connected',
    health.body,
  );

  console.log('\nRegistration');
  const reg = await call('POST', '/auth/register', {
    body: {
      name: 'Smoke Citizen',
      email: `  ${email('citizen').toUpperCase()}  `,
      password: PASSWORD,
    },
  });
  check('register -> 201', reg.status === 201, reg.body);
  check('register returns a token', typeof reg.body.data?.token === 'string');
  check(
    'register normalises email (trim + lowercase)',
    reg.body.data?.user.email === email('citizen'),
  );
  check('register creates role citizen', reg.body.data?.user.role === 'citizen');
  assertNoSecrets('register', reg.raw);

  const stored = await User.findOne({ email: email('citizen') })
    .select('+password')
    .lean();
  check(
    'DB: password stored as bcrypt hash',
    !!stored && /^\$2b\$12\$/.test(stored.password) && stored.password !== PASSWORD,
  );

  const dup = await call('POST', '/auth/register', {
    body: { name: 'Dup', email: email('citizen').toUpperCase(), password: PASSWORD },
  });
  check(
    'duplicate email (different case) -> 409 CONFLICT',
    dup.status === 409 && dup.body.error?.code === 'CONFLICT',
    dup.body,
  );

  const sneaky = await call('POST', '/auth/register', {
    body: {
      name: 'Wannabe Admin',
      email: email('sneaky'),
      password: PASSWORD,
      role: 'admin',
      isAdmin: true,
    },
  });
  check(
    'register with role:"admin" -> 201 but response role is citizen',
    sneaky.status === 201 && sneaky.body.data?.user.role === 'citizen',
    sneaky.body,
  );
  const sneakyDb = await User.findOne({ email: email('sneaky') }).lean();
  check('DB: role:"admin" registration stored as citizen', sneakyDb?.role === 'citizen');

  const mass = await call('POST', '/auth/register', {
    body: {
      name: 'Mass Assign',
      email: email('mass'),
      password: PASSWORD,
      _id: '000000000000000000000001',
      createdAt: '2000-01-01T00:00:00Z',
    },
  });
  check(
    'mass assignment: _id ignored',
    mass.status === 201 && mass.body.data?.user.id !== '000000000000000000000001',
    mass.body,
  );
  check(
    'mass assignment: createdAt ignored',
    new Date(mass.body.data?.user.createdAt ?? 0).getFullYear() > 2000,
  );

  const weak = await call('POST', '/auth/register', {
    body: { name: 'W', email: 'not-an-email', password: 'short' },
  });
  const fields = (weak.body.error?.details ?? []).map((d: { field: string }) => d.field);
  check(
    'invalid input -> 422 VALIDATION_ERROR',
    weak.status === 422 && weak.body.error?.code === 'VALIDATION_ERROR',
    weak.body,
  );
  check(
    '422 lists name, email and password fields',
    ['body.name', 'body.email', 'body.password'].every((f) => fields.includes(f)),
    fields,
  );

  const noNumber = await call('POST', '/auth/register', {
    body: { name: 'NoNum', email: email('nonum'), password: 'onlyletters' },
  });
  check('password without a number -> 422', noNumber.status === 422, noNumber.body);

  const badJson = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad',
  });
  check('malformed JSON -> 400', badJson.status === 400);

  console.log('\nLogin');
  const login = await call('POST', '/auth/login', {
    body: { email: email('citizen'), password: PASSWORD },
  });
  check(
    'correct credentials -> 200 with token',
    login.status === 200 && typeof login.body.data?.token === 'string',
    login.body,
  );
  assertNoSecrets('login', login.raw);
  const citizenToken = login.body.data?.token ?? '';

  const decoded = jwt.decode(citizenToken, { complete: true });
  const payload = decoded?.payload as jwt.JwtPayload | undefined;
  check('JWT header alg is HS256', decoded?.header.alg === 'HS256');
  check(
    'JWT has sub, role, iss, aud, exp',
    !!payload?.sub &&
      payload.role === 'citizen' &&
      payload.iss === 'civictrack-api' &&
      payload.aud === 'civictrack-client' &&
      typeof payload.exp === 'number',
  );
  check(
    'JWT expires in ~1 day',
    !!payload?.exp && !!payload.iat && payload.exp - payload.iat === 86400,
  );
  check(
    'JWT payload has no email/password',
    !!payload && !('password' in payload) && !('email' in payload),
  );

  const wrongPw = await call('POST', '/auth/login', {
    body: { email: email('citizen'), password: 'Wrong-pass-1' },
  });
  check(
    'wrong password -> 401 INVALID_CREDENTIALS',
    wrongPw.status === 401 && wrongPw.body.error?.code === 'INVALID_CREDENTIALS',
    wrongPw.body,
  );
  const unknown = await call('POST', '/auth/login', {
    body: { email: email('nobody'), password: PASSWORD },
  });
  check(
    'unknown email -> same 401 and message as wrong password',
    unknown.status === 401 && unknown.body.error?.message === wrongPw.body.error?.message,
    unknown.body,
  );
  const missing = await call('POST', '/auth/login', { body: {} });
  check('login with empty body -> 422', missing.status === 422, missing.body);

  console.log('\nGET /auth/me');
  const me = await call('GET', '/auth/me', { token: citizenToken });
  check(
    'valid token -> 200 with own user',
    me.status === 200 && me.body.data?.user.email === email('citizen'),
    me.body,
  );
  assertNoSecrets('me', me.raw);

  const noToken = await call('GET', '/auth/me');
  check(
    'missing token -> 401 MISSING_TOKEN',
    noToken.status === 401 && noToken.body.error?.code === 'MISSING_TOKEN',
    noToken.body,
  );
  const wrongScheme = await call('GET', '/auth/me', {
    headers: { Authorization: `Token ${citizenToken}` },
  });
  check(
    'non-Bearer scheme -> 401 MISSING_TOKEN',
    wrongScheme.status === 401 && wrongScheme.body.error?.code === 'MISSING_TOKEN',
    wrongScheme.body,
  );
  const garbage = await call('GET', '/auth/me', { token: 'not.a.jwt' });
  check(
    'garbage token -> 401 INVALID_TOKEN',
    garbage.status === 401 && garbage.body.error?.code === 'INVALID_TOKEN',
    garbage.body,
  );

  const forged = jwt.sign({ role: 'admin' }, 'some-other-secret-that-is-long-enough-123', {
    algorithm: 'HS256',
    subject: stored!._id.toString(),
    issuer: 'civictrack-api',
    audience: 'civictrack-client',
    expiresIn: '1h',
  });
  const forgedRes = await call('GET', '/auth/me', { token: forged });
  check(
    'token signed with wrong secret -> 401 INVALID_TOKEN',
    forgedRes.status === 401 && forgedRes.body.error?.code === 'INVALID_TOKEN',
    forgedRes.body,
  );

  const [h, ,] = citizenToken.split('.');
  const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const nonePayload = Buffer.from(JSON.stringify({ ...payload, role: 'admin' })).toString(
    'base64url',
  );
  const noneRes = await call('GET', '/auth/me', { token: `${noneHeader}.${nonePayload}.` });
  check(
    'alg:"none" token -> 401 INVALID_TOKEN',
    noneRes.status === 401 && noneRes.body.error?.code === 'INVALID_TOKEN',
    noneRes.body,
  );
  check(
    '(sanity) real token header was HS256',
    JSON.parse(Buffer.from(h!, 'base64url').toString()).alg === 'HS256',
  );

  const expired = jwt.sign({ role: 'citizen' }, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: stored!._id.toString(),
    issuer: 'civictrack-api',
    audience: 'civictrack-client',
    expiresIn: -10,
  });
  const expiredRes = await call('GET', '/auth/me', { token: expired });
  check(
    'expired token -> 401 TOKEN_EXPIRED',
    expiredRes.status === 401 && expiredRes.body.error?.code === 'TOKEN_EXPIRED',
    expiredRes.body,
  );

  const wrongAud = jwt.sign({ role: 'citizen' }, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: stored!._id.toString(),
    issuer: 'civictrack-api',
    audience: 'some-other-app',
    expiresIn: '1h',
  });
  const wrongAudRes = await call('GET', '/auth/me', { token: wrongAud });
  check(
    'wrong audience -> 401 INVALID_TOKEN',
    wrongAudRes.status === 401 && wrongAudRes.body.error?.code === 'INVALID_TOKEN',
    wrongAudRes.body,
  );

  const doomed = await call('POST', '/auth/register', {
    body: { name: 'Deleted User', email: email('deleted'), password: PASSWORD },
  });
  await User.deleteOne({ email: email('deleted') });
  const ghost = await call('GET', '/auth/me', { token: doomed.body.data?.token });
  check(
    'token of deleted user -> 401 USER_NOT_FOUND',
    ghost.status === 401 && ghost.body.error?.code === 'USER_NOT_FOUND',
    ghost.body,
  );

  console.log('\nRole authorization (real middleware on a test-only route)');
  const probe = express();
  probe.get('/admin-only', authenticate, authorize('admin'), (_req, res) => {
    res.json({ success: true, data: { ok: true } });
  });
  probe.use(errorHandler);
  const server = probe.listen(0);
  await once(server, 'listening');
  const probeBase = `http://localhost:${(server.address() as AddressInfo).port}`;

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminLogin = await call('POST', '/auth/login', {
    body: { email: adminEmail, password: process.env.ADMIN_PASSWORD },
  });
  check(
    'seeded admin can log in, role admin',
    adminLogin.status === 200 && adminLogin.body.data?.user.role === 'admin',
    adminLogin.body.error,
  );
  const adminToken = adminLogin.body.data?.token ?? '';

  const asCitizen = await call('GET', '/admin-only', { token: citizenToken, base: probeBase });
  check(
    'citizen on admin route -> 403 FORBIDDEN',
    asCitizen.status === 403 && asCitizen.body.error?.code === 'FORBIDDEN',
    asCitizen.body,
  );
  const asAnon = await call('GET', '/admin-only', { base: probeBase });
  check('anonymous on admin route -> 401', asAnon.status === 401, asAnon.body);
  const asAdmin = await call('GET', '/admin-only', { token: adminToken, base: probeBase });
  check('admin on admin route -> 200', asAdmin.status === 200, asAdmin.body);

  // A token whose payload claims admin is not enough: role comes from the DB.
  const claimsAdmin = signAccessToken({ sub: stored!._id.toString(), role: 'admin' });
  const claimsRes = await call('GET', '/admin-only', { token: claimsAdmin, base: probeBase });
  check(
    'validly signed token claiming admin for a citizen -> 403 (role read from DB)',
    claimsRes.status === 403,
    claimsRes.body,
  );
  server.close();

  console.log('\nLogin rate limiting');
  const target = email('ratelimit');
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) {
    statuses.push(
      (await call('POST', '/auth/login', { body: { email: target, password: 'Wrong-pass-1' } }))
        .status,
    );
  }
  check(
    'first 10 failed logins -> 401',
    statuses.slice(0, 10).every((s) => s === 401),
    statuses,
  );
  check('11th failed login -> 429', statuses[10] === 429, statuses);
  const otherAccount = await call('POST', '/auth/login', {
    body: { email: email('citizen'), password: PASSWORD },
  });
  check(
    'other accounts on same IP are not locked out',
    otherAccount.status === 200,
    otherAccount.status,
  );

  const cleanup = await User.deleteMany({ email: { $regex: `^smoke-${runId}-` } });
  console.log(`\nCleaned up ${cleanup.deletedCount} smoke-test users.`);
}

main()
  .catch((err: unknown) => {
    failed++;
    console.error('Smoke test crashed:', err instanceof Error ? err.message : err);
  })
  .finally(async () => {
    await disconnectDatabase().catch(() => undefined);
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed === 0 ? 0 : 1);
  });
