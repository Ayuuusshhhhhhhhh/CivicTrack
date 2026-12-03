/**
 * Production verification against the live deployment.
 *
 *   node scripts/verify-production.mjs --web https://<app>.vercel.app --api https://<api>.onrender.com/api
 *   node scripts/verify-production.mjs ... --write
 *
 * Read-only by default. It checks health, CORS, security headers, error
 * handling, protected routes, SPA deep links and, if DEMO_* variables are
 * set, the demo restrictions.
 *
 * --write additionally exercises registration, login, complaint submission
 * and photo upload with ONE tagged synthetic account and complaint
 * (approved to remain in production). It's idempotent: a second run logs in
 * to the same account and gets the same complaint back (Idempotency-Key),
 * so nothing new is created. Needs VERIFY_PASSWORD (any strong password;
 * keep it for later runs).
 *
 * Optional environment: DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD,
 * DEMO_CITIZEN_EMAIL, DEMO_CITIZEN_PASSWORD, VERIFY_PASSWORD.
 * Secrets are never printed.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const WEB = arg('web')?.replace(/\/$/, '');
const API = arg('api')?.replace(/\/$/, '');
const WRITE = args.includes('--write');
if (!WEB || !API) {
  console.error('Usage: node scripts/verify-production.mjs --web <url> --api <url>/api [--write]');
  process.exit(2);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
let failed = 0;
function check(name, ok, info) {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`, info === undefined ? '' : JSON.stringify(info).slice(0, 300));
  }
}
const section = (t) => console.log(`\n${t}`);

async function call(method, url, { json, form, token, headers = {}, raw } = {}) {
  const init = { method, headers: { ...headers } };
  if (token) init.headers.Authorization = `Bearer ${token}`;
  if (json !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  } else if (form) init.body = form;
  else if (raw !== undefined) init.body = raw;
  const res = await fetch(url, init);
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, headers: res.headers, body, text };
}

const hasExif = (buf) =>
  buf.includes(Buffer.from('Exif\0\0', 'binary')) ||
  buf.includes(Buffer.from('CivicTrackExifProbe'));

/** Same EXIF/GPS block the server tests use (tests/smoke/helpers.ts). */
function withExifGps(jpeg) {
  const probe = 'CivicTrackExifProbe';
  const tiff = Buffer.alloc(160);
  let o = 0;
  const u16 = (v) => (tiff.writeUInt16LE(v, o), (o += 2));
  const u32 = (v) => (tiff.writeUInt32LE(v, o), (o += 4));
  const entry = (tag, type, count, value) => (u16(tag), u16(type), u32(count), u32(value));
  tiff.write('II', 0, 'ascii');
  o = 2;
  u16(0x2a);
  u32(8);
  u16(2);
  entry(0x010f, 2, probe.length + 1, 92);
  entry(0x8825, 4, 1, 38);
  u32(0);
  u16(4);
  entry(0x0001, 2, 2, 0x4e);
  entry(0x0002, 5, 3, 112);
  entry(0x0003, 2, 2, 0x45);
  entry(0x0004, 5, 3, 136);
  u32(0);
  tiff.write(`${probe}\0`, 92, 'ascii');
  o = 112;
  for (const n of [20, 17, 42, 85, 49, 12]) {
    u32(n);
    u32(1);
  }
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
  const header = Buffer.from([0xff, 0xe1, 0, 0]);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), header, payload, jpeg.subarray(2)]);
}

async function login(email, password) {
  const res = await call('POST', `${API}/auth/login`, { json: { email, password } });
  return res.status === 200 ? res.body.data.token : null;
}

try {
  section('API health (waits for a cold start)');
  const started = Date.now();
  let health;
  while (Date.now() - started < 120_000) {
    try {
      health = await call('GET', `${API}/health`);
      if (health.body?.success !== undefined) break;
    } catch {
      /* still starting */
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  console.log(`  (answered after ${((Date.now() - started) / 1000).toFixed(1)} s)`);
  check(
    'GET /health -> 200, database connected',
    health?.status === 200 && health.body?.data?.database === 'connected',
    health?.body,
  );
  check('image uploads enabled', health?.body?.data?.imageUploads === 'enabled');

  section('API security headers and CORS');
  check(
    'X-Content-Type-Options: nosniff',
    health.headers.get('x-content-type-options') === 'nosniff',
  );
  check('no X-Powered-By header', !health.headers.get('x-powered-by'));
  check(
    'Strict-Transport-Security set',
    API.startsWith('http://localhost') || Boolean(health.headers.get('strict-transport-security')),
  );
  const allowed = await call('OPTIONS', `${API}/auth/login`, {
    headers: {
      Origin: WEB,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  });
  check(
    'CORS allows the web app origin',
    allowed.headers.get('access-control-allow-origin') === WEB,
    allowed.status,
  );
  const evil = await call('OPTIONS', `${API}/auth/login`, {
    headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
  });
  check(
    'CORS rejects other origins',
    !evil.headers.get('access-control-allow-origin'),
    evil.status,
  );

  section('API errors and protected routes');
  const notFound = await call('GET', `${API}/no-such-route`);
  check(
    'unknown route -> 404 NOT_FOUND JSON',
    notFound.status === 404 && notFound.body?.error?.code === 'NOT_FOUND',
  );
  const badJson = await call('POST', `${API}/auth/login`, {
    raw: '{"email":',
    headers: { 'Content-Type': 'application/json' },
  });
  check('malformed JSON -> 400', badJson.status === 400);
  const big = await call('POST', `${API}/auth/login`, {
    json: { email: 'size-check@verification.civictrack.example', password: 'x'.repeat(200_000) },
  });
  check('oversized body -> 413', big.status === 413);
  check(
    'error responses carry no stack traces',
    ![notFound, badJson, big].some((r) => /stack|at \w+ \(/.test(r.text)),
  );
  check(
    'GET /complaints/my without a token -> 401',
    (await call('GET', `${API}/complaints/my`)).status === 401,
  );
  check(
    'GET /admin/stats without a token -> 401',
    (await call('GET', `${API}/admin/stats`)).status === 401,
  );
  check(
    'bad token -> 401 INVALID_TOKEN',
    (await call('GET', `${API}/auth/me`, { token: 'not.a.jwt' })).body?.error?.code ===
      'INVALID_TOKEN',
  );

  section('Web app: SPA routing and headers');
  const home = await fetch(`${WEB}/`);
  const html = await home.text();
  check('GET / -> 200 HTML', home.status === 200 && /<div id="root">/.test(html));
  const csp =
    /http-equiv="Content-Security-Policy" content="([^"]+)"/
      .exec(html)?.[1]
      ?.replace(/&#39;/g, "'") ?? '';
  check(
    "CSP: scripts only from 'self'",
    csp.includes("script-src 'self'") && !/script-src[^;]*unsafe/.test(csp),
    csp,
  );
  check('CSP: connect-src names the API origin', csp.includes(new URL(API).origin), csp);
  check(
    "frame-ancestors 'none' header",
    (home.headers.get('content-security-policy') ?? '').includes("frame-ancestors 'none'"),
  );
  check('X-Frame-Options: DENY', home.headers.get('x-frame-options') === 'DENY');
  check('Referrer-Policy set', Boolean(home.headers.get('referrer-policy')));
  for (const deep of [
    '/login',
    '/dashboard/complaints?status=pending',
    '/admin/complaints/CIV-2026-000001',
    '/admin/analytics',
    '/no/such/page',
  ]) {
    const res = await fetch(`${WEB}${deep}`);
    const body = await res.text();
    check(
      `deep link ${deep} -> 200 app shell (refresh-safe)`,
      res.status === 200 && /<div id="root">/.test(body),
    );
  }
  const asset = /src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1];
  if (asset) {
    const res = await fetch(`${WEB}${asset}`);
    check(
      'hashed assets cached as immutable',
      /immutable/.test(res.headers.get('cache-control') ?? ''),
      res.headers.get('cache-control'),
    );
  }

  const demo = {
    adminEmail: process.env.DEMO_ADMIN_EMAIL,
    adminPassword: process.env.DEMO_ADMIN_PASSWORD,
    citizenEmail: process.env.DEMO_CITIZEN_EMAIL,
    citizenPassword: process.env.DEMO_CITIZEN_PASSWORD,
  };
  if (demo.adminEmail && demo.adminPassword && demo.citizenEmail && demo.citizenPassword) {
    section('Demo accounts');
    const adminToken = await login(demo.adminEmail, demo.adminPassword);
    check('demo admin can log in', Boolean(adminToken));
    const list = await call('GET', `${API}/complaints?limit=50`, { token: adminToken });
    check('demo admin sees synthetic complaints', list.body?.meta?.total > 0, list.body?.meta);
    check(
      'every resident visible to the demo admin is synthetic',
      (list.body?.data?.complaints ?? []).every((c) =>
        /@demo\.civictrack\.example$/.test(c.citizen?.email ?? ''),
      ),
    );
    const first = list.body?.data?.complaints?.[0];
    if (first) {
      const patch = await call('PATCH', `${API}/complaints/${first.complaintId}/remarks`, {
        token: adminToken,
        json: { remarks: 'verification' },
      });
      check(
        'demo admin changes -> 403 DEMO_READ_ONLY',
        patch.status === 403 && patch.body?.error?.code === 'DEMO_READ_ONLY',
      );
    }
    const citizenToken = await login(demo.citizenEmail, demo.citizenPassword);
    check('demo citizen can log in', Boolean(citizenToken));
    check(
      'citizen on /admin/stats -> 403',
      (await call('GET', `${API}/admin/stats`, { token: citizenToken })).status === 403,
    );
    const form = new FormData();
    for (const [k, v] of Object.entries({
      title: 'Upload attempt',
      description: 'Checking that the demo account cannot upload photos.',
      category: 'other',
      address: 'Demo Lane',
    }))
      form.append(k, v);
    form.append(
      'image',
      new Blob([readFileSync(path.join(root, 'server/demo/illustrations/other.jpg'))], {
        type: 'image/jpeg',
      }),
      'x.jpg',
    );
    const upload = await call('POST', `${API}/complaints`, { token: citizenToken, form });
    check(
      'demo citizen photo upload -> 403 DEMO_UPLOADS_DISABLED',
      upload.body?.error?.code === 'DEMO_UPLOADS_DISABLED',
      upload.status,
    );
  } else {
    console.log('\n(Demo checks skipped: set DEMO_ADMIN_* and DEMO_CITIZEN_* to run them.)');
  }

  if (WRITE) {
    section('Write path (one tagged synthetic account and complaint)');
    const password = process.env.VERIFY_PASSWORD;
    if (!password) throw new Error('--write needs VERIFY_PASSWORD');
    const email = 'production-check@verification.civictrack.example';
    const reg = await call('POST', `${API}/auth/register`, {
      json: { name: 'CivicTrack Verification', email, password },
    });
    check(
      'registration works (201), or the account already exists (409)',
      reg.status === 201 || reg.status === 409,
      reg.body?.error,
    );
    const token = reg.status === 201 ? reg.body.data.token : await login(email, password);
    check('login works', Boolean(token));
    const me = await call('GET', `${API}/auth/me`, { token });
    check('session restore (/auth/me) works', me.body?.data?.user?.email === email);

    const jpeg = withExifGps(
      readFileSync(path.join(root, 'server/demo/illustrations/pothole.jpg')),
    );
    const send = async () => {
      const f = new FormData();
      f.append('title', '[Verification] Production check complaint');
      f.append(
        'description',
        'Synthetic complaint created by scripts/verify-production.mjs to check the live deployment.',
      );
      f.append('category', 'pothole');
      f.append('address', 'Verification Lane, Navapur (synthetic)');
      f.append('image', new Blob([jpeg], { type: 'image/jpeg' }), 'verification.jpg');
      return call('POST', `${API}/complaints`, {
        token,
        form: f,
        headers: { 'Idempotency-Key': 'production-verification-v1-complaint' },
      });
    };
    const first = await send();
    check(
      'complaint with photo submitted (201), or replayed (200)',
      first.status === 201 || first.status === 200,
      first.body?.error,
    );
    const again = await send();
    check(
      'retry with the same key returns the same complaint (no duplicate)',
      again.status === 200 &&
        again.body?.data?.complaint?.complaintId === first.body?.data?.complaint?.complaintId,
    );
    const complaint = first.body?.data?.complaint;
    check(
      'photo URL has an unguessable suffix',
      /\/CIV-\d{4}-\d{6}-[A-Za-z0-9_-]{16}\.\w+$/.test(complaint?.imageUrl ?? ''),
      complaint?.imageUrl,
    );
    if (complaint?.imageUrl) {
      const img = Buffer.from(await (await fetch(complaint.imageUrl)).arrayBuffer());
      check('delivered photo has no EXIF/GPS metadata', img.length > 1000 && !hasExif(img));
    }
    const detail = await call('GET', `${API}/complaints/my/${complaint?.complaintId}`, { token });
    check(
      'complaint detail and timeline load',
      detail.body?.data?.complaint?.statusHistory?.length >= 1,
    );
  }

  const ipCheck = await call('GET', `${API}/health/client-ip`);
  if (ipCheck.status === 200) {
    section('Proxy hops (CLIENT_IP_CHECK is on)');
    const mine = await (await fetch('https://api.ipify.org?format=json')).json();
    check(
      `API sees this machine's IP (TRUST_PROXY_HOPS=${ipCheck.body.data.trustProxyHops})`,
      ipCheck.body.data.ip === mine.ip,
      { api: ipCheck.body.data.ip, actual: mine.ip },
    );
    // A client-supplied X-Forwarded-For must not change the IP the API uses,
    // or rate limits could be dodged. It would win if TRUST_PROXY_HOPS were
    // higher than the real number of proxies.
    const spoofed = await call('GET', `${API}/health/client-ip`, {
      headers: { 'X-Forwarded-For': '203.0.113.77, 198.51.100.9' },
    });
    check(
      'a forged X-Forwarded-For header is ignored (no IP spoofing)',
      spoofed.body?.data?.ip === mine.ip,
      { api: spoofed.body?.data?.ip, actual: mine.ip },
    );
    console.log('  Now set CLIENT_IP_CHECK=false and redeploy (the diagnostic must not stay on).');
  }
} catch (err) {
  failed++;
  console.error('verification crashed:', err instanceof Error ? err.message : err);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
