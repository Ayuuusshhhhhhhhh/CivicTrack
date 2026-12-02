/**
 * Dev-only end-to-end checks in a real (headless) Chrome against the
 * running dev servers and the real API:
 *
 *   node client/scripts/e2e-check.mjs
 *
 * Creates one throwaway citizen (e2e-<run>@example.test) and deletes it
 * afterwards via a server-side helper. Uses the seeded admin from
 * server/.env for the admin checks (password is read, never printed).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser-check.mjs';

const BASE = 'http://localhost:5173';
const here = path.dirname(fileURLToPath(import.meta.url));
const serverEnv = Object.fromEntries(
  readFileSync(path.join(here, '../../server/.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')];
    }),
);

const run = Date.now().toString(36);
const email = `e2e-${run}@example.test`;
const PASSWORD = 'E2e-test-pass1';
let passed = 0;
let failed = 0;
const check = (name, ok, info) => {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`, info === undefined ? '' : JSON.stringify(info).slice(0, 300));
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const page = await launch(9400);
const js = (expr) => page.evaluate(expr);
const path_ = () => js('location.pathname');
const text = () => js('document.body.innerText');
async function waitFor(expr, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await js(`Boolean(${expr})`)) return true;
    await sleep(100);
  }
  return false;
}
/** Set a React-controlled input's value and fire the events React listens to. */
async function type(selector, value) {
  // Pages are lazy-loaded: wait for the input to exist first.
  if (!(await waitFor(`document.querySelector(${JSON.stringify(selector)})`))) {
    throw new Error(`input not found: ${selector}`);
  }
  await js(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    el.focus(); setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true })); el.blur();
  })()`);
}
const click = (selector) => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
const clickText = (tag, label) =>
  js(
    `[...document.querySelectorAll(${JSON.stringify(tag)})].find(e => e.textContent.trim() === ${JSON.stringify(label)}).click()`,
  );
async function key(k, code = k) {
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: k,
    code,
    windowsVirtualKeyCode: k === 'Tab' ? 9 : k === 'Escape' ? 27 : 0,
  });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code });
}

try {
  /* ------------------------------------------------------------ */
  console.log('\nLanding page (1440px)');
  await page.viewport(1440, 900);
  await page.goto(`${BASE}/`);
  check('title set', (await js('document.title')).startsWith('CivicTrack'));
  check(
    'exactly one h1 with the hero headline',
    (await js("document.querySelectorAll('h1').length")) === 1 &&
      (await js("document.querySelector('h1').innerText")).includes('A smarter way forward.'),
  );
  const heroText = (await js(`document.getElementById('top').innerText`)).replace(/\s+/g, ' ');
  const heroCopy = [
    'INTRODUCING CIVICTRACK',
    'Old civic problems.',
    'A smarter way forward.',
    'A modern solution to age-old public problems.',
    'CivicTrack brings citizens and municipal authorities together through one transparent platform.',
    'Report an Issue',
    'Explore How It Works',
  ];
  const missingCopy = heroCopy.filter((s) => !heroText.toUpperCase().includes(s.toUpperCase()));
  check('all required hero copy present', missingCopy.length === 0, missingCopy);
  const ctaText = await text();
  check(
    'final CTA copy present',
    ctaText.includes('Better communities start with being heard.') &&
      ctaText.includes('Be part of a smarter, more transparent approach to civic problem-solving.'),
  );
  for (const id of ['how-it-works', 'features', 'about', 'top']) {
    check(`section #${id} exists`, await js(`!!document.getElementById('${id}')`));
  }
  const hrefs = await js(`[...document.querySelectorAll('a')].map(a => a.getAttribute('href'))`);
  const broken = hrefs.filter(
    (h) => !h || h === '#' || (h.startsWith('#') && !hrefs.includes(h) && false),
  );
  const anchors = hrefs.filter((h) => h.startsWith('#'));
  const missingTargets = await js(
    `${JSON.stringify(anchors)}.filter(h => !document.getElementById(h.slice(1)))`,
  );
  check(
    'every in-page anchor points at an existing section',
    missingTargets.length === 0,
    missingTargets,
  );
  check('no empty/placeholder hrefs', broken.length === 0, broken);
  const routes = [...new Set(hrefs.filter((h) => h.startsWith('/')))];
  check(
    'route links are only /, /login, /register',
    routes.every((r) => ['/', '/login', '/register'].includes(r)),
    routes,
  );
  check(
    'every <button> has an accessible name',
    await js(
      `[...document.querySelectorAll('button')].every(b => (b.innerText.trim() || b.getAttribute('aria-label')))`,
    ),
  );
  check(
    'sample-data labels present',
    (await text()).includes('Illustrative product preview') &&
      (await text()).includes('illustrative sample data'),
  );

  await click('nav[aria-label="Primary"] a[href="#features"]');
  await sleep(1500);
  const featTop = await js(
    `Math.round(document.getElementById('features').getBoundingClientRect().top)`,
  );
  check(
    'nav "Features" scrolls to the section, below the fixed bar',
    featTop >= 60 && featTop <= 120,
    featTop,
  );
  check(
    'navbar becomes frosted after scrolling',
    await js(`getComputedStyle(document.querySelector('header')).backdropFilter.includes('blur')`),
  );

  await clickText('a', 'Report an Issue');
  check(
    'guest "Report an Issue" -> /register',
    await waitFor(`location.pathname === '/register'`),
    await path_(),
  );

  /* ------------------------------------------------------------ */
  console.log('\nKeyboard');
  await page.goto(`${BASE}/`);
  await key('Tab');
  check(
    'first Tab focuses the skip link',
    (await js('document.activeElement.textContent')) === 'Skip to content',
  );

  /* ------------------------------------------------------------ */
  console.log('\nMobile menu (390px)');
  await page.viewport(390, 844, true);
  await page.goto(`${BASE}/`);
  check(
    'desktop nav hidden on mobile',
    await js(
      `getComputedStyle(document.querySelector('nav[aria-label="Primary"]')).display === 'none'`,
    ),
  );
  await click('[data-mobile-menu-toggle]');
  await sleep(200);
  check(
    'menu opens, aria-expanded=true',
    (await js(
      `document.querySelector('[data-mobile-menu-toggle]').getAttribute('aria-expanded')`,
    )) === 'true' && !(await js(`document.getElementById('mobile-menu').hidden`)),
  );
  check(
    'focus moves into the menu',
    await js(`document.getElementById('mobile-menu').contains(document.activeElement)`),
  );
  check('page scroll locked while open', (await js('document.body.style.overflow')) === 'hidden');
  await key('Escape');
  await sleep(150);
  check(
    'Escape closes the menu and returns focus to the button',
    (await js(`document.getElementById('mobile-menu').hidden`)) &&
      (await js(`document.activeElement.hasAttribute('data-mobile-menu-toggle')`)),
  );
  await click('[data-mobile-menu-toggle]');
  await sleep(150);
  await click('#mobile-menu a[href="#about"]');
  await sleep(1500);
  check(
    'tapping a menu link closes it and scrolls to the section',
    (await js(`document.getElementById('mobile-menu').hidden`)) &&
      (await js(`Math.abs(document.getElementById('about').getBoundingClientRect().top) < 140`)),
  );
  const overflowX = await js('document.documentElement.scrollWidth - innerWidth');
  check('no horizontal overflow at 390px', overflowX <= 0, overflowX);
  await page.viewport(768, 1024, true);
  await page.goto(`${BASE}/`);
  check(
    'no horizontal overflow at 768px',
    (await js('document.documentElement.scrollWidth - innerWidth')) <= 0,
  );
  await page.viewport(1440, 900);

  /* ------------------------------------------------------------ */
  console.log('\nProtected routes while signed out');
  await page.goto(`${BASE}/dashboard`);
  check('/dashboard -> /login', await waitFor(`location.pathname === '/login'`), await path_());
  check(
    'login shows "Please log in to continue."',
    await waitFor(`document.body.innerText.includes('Please log in to continue.')`),
  );
  await page.goto(`${BASE}/admin`);
  check('/admin -> /login', await waitFor(`location.pathname === '/login'`));
  await page.goto(`${BASE}/no-such-page`);
  check(
    'unknown path shows the 404 page',
    await waitFor(`document.body.innerText.includes("This street isn't on our map.")`),
  );

  /* ------------------------------------------------------------ */
  console.log('\nRegistration form');
  await page.goto(`${BASE}/register`);
  await waitFor(`document.querySelector('form')`);
  await click('button[type="submit"]');
  await sleep(200);
  check(
    'empty submit shows 4 field errors',
    (await js(`document.querySelectorAll('[role=alert]').length`)) === 4,
  );
  check(
    'fields marked aria-invalid',
    (await js(`document.querySelectorAll('input[aria-invalid="true"]').length`)) === 4,
  );
  check(
    'focus moved to the first invalid field (name)',
    (await js('document.activeElement.name')) === 'name',
  );
  await type('input[name="new-password"]', 'abcdefgh');
  check(
    'checklist: length + letter met, number not',
    (await js(
      `[...document.querySelectorAll('[aria-label="Password requirements"] li')].map(li => li.textContent.includes('(met)') ? 1 : 0).join('')`,
    )) === '110',
  );
  await type('input[name="name"]', 'E2E Citizen');
  await type('input[name="email"]', email);
  await type('input[name="new-password"]', PASSWORD);
  await type('input[name="confirm-password"]', 'different-pass1');
  check(
    'mismatched confirm password -> error',
    await waitFor(`document.body.innerText.includes('Passwords do not match')`),
  );
  await click('button[aria-label="Show password"]');
  check(
    'password visibility toggle shows text',
    (await js(`document.querySelector('input[name="new-password"]').type`)) === 'text',
  );
  await click('button[aria-label="Hide password"]');
  await type('input[name="confirm-password"]', PASSWORD);

  const requests = [];
  page.on((msg) => {
    if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.includes('/api/'))
      requests.push(msg.params.request);
  });
  await page.send('Network.enable');
  await click('button[type="submit"]');
  check(
    'register succeeds and lands on /dashboard',
    await waitFor(`location.pathname === '/dashboard'`, 15000),
    await path_(),
  );
  const regReq = requests.find((r) => r.url.endsWith('/api/auth/register'));
  check(
    'register body is exactly {name,email,password}',
    regReq &&
      JSON.stringify(Object.keys(JSON.parse(regReq.postData)).sort()) ===
        '["email","name","password"]',
    regReq?.postData && Object.keys(JSON.parse(regReq.postData)),
  );
  check(
    'workspace shows real account data (email, Citizen)',
    await waitFor(
      `document.body.innerText.includes(${JSON.stringify(email)}) && document.body.innerText.includes('Citizen')`,
    ),
  );
  check(
    'success toast shown',
    await waitFor(`document.body.innerText.includes('Welcome to CivicTrack')`),
  );
  check('token stored', !!(await js(`localStorage.getItem('civictrack.token')`)));

  console.log('\nSession persistence');
  await page.goto(`${BASE}/dashboard`);
  check(
    'reload keeps the session (still on /dashboard)',
    await waitFor(
      `location.pathname === '/dashboard' && document.body.innerText.includes(${JSON.stringify(email)})`,
    ),
  );
  const meReq = requests.filter((r) => r.url.endsWith('/api/auth/me')).at(-1);
  check(
    'session restored via GET /auth/me with Bearer token',
    !!meReq &&
      /^Bearer \S+$/.test(meReq.headers.Authorization ?? meReq.headers.authorization ?? ''),
  );
  await page.goto(`${BASE}/dashboard/complaints/CIV-2026-000001`);
  check(
    "/dashboard/complaints/:id renders for citizen (a complaint they don't own -> not-found)",
    await waitFor(`document.body.innerText.includes("We couldn't find this complaint")`),
  );
  await page.goto(`${BASE}/admin`);
  check(
    'citizen opening /admin is sent to /dashboard',
    await waitFor(`location.pathname === '/dashboard'`),
  );
  await page.goto(`${BASE}/login`);
  check(
    'signed-in user opening /login is sent to /dashboard',
    await waitFor(`location.pathname === '/dashboard'`),
  );
  await page.goto(`${BASE}/`);
  check(
    'landing nav shows "Open my dashboard" when signed in',
    await waitFor(`document.body.innerText.includes('Open my dashboard')`),
  );
  check(
    '"Report an Issue" points to /dashboard when signed in',
    (await js(
      `[...document.querySelectorAll('a')].find(a => a.textContent.trim() === 'Report an Issue').getAttribute('href')`,
    )) === '/dashboard',
  );

  console.log('\nLogout');
  await page.goto(`${BASE}/dashboard`);
  await waitFor(`document.body.innerText.includes('Log out')`);
  await clickText('button', 'Log out');
  check(
    'logout -> /login, token cleared',
    (await waitFor(`location.pathname === '/login'`)) &&
      !(await js(`localStorage.getItem('civictrack.token')`)),
  );

  console.log('\nLogin form');
  await type('input[name="email"]', email);
  await type('input[name="password"]', 'Wrong-pass-123');
  await click('button[type="submit"]');
  check(
    'wrong password -> form error, stays on /login',
    (await waitFor(`document.body.innerText.includes('Incorrect email or password')`)) &&
      (await path_()) === '/login',
  );
  check(
    'wrong password did not clear/emit session (no token)',
    !(await js(`localStorage.getItem('civictrack.token')`)),
  );
  await page.goto(`${BASE}/register`);
  await type('input[name="name"]', 'Dup User');
  await type('input[name="email"]', email.toUpperCase());
  await type('input[name="new-password"]', PASSWORD);
  await type('input[name="confirm-password"]', PASSWORD);
  await click('button[type="submit"]');
  check(
    'duplicate email -> "already exists" on the email field',
    await waitFor(`document.body.innerText.includes('An account with this email already exists.')`),
  );
  await page.goto(`${BASE}/admin`);
  await waitFor(`location.pathname === '/login'`);
  await type('input[name="email"]', email);
  await type('input[name="password"]', PASSWORD);
  await click('button[type="submit"]');
  check(
    'login after redirect from /admin: citizen lands on /dashboard (not /admin)',
    await waitFor(`location.pathname === '/dashboard'`, 15000),
    await path_(),
  );

  console.log('\nExpired / invalid token');
  await js(`localStorage.setItem('civictrack.token', 'not.a.valid.token')`);
  await page.goto(`${BASE}/dashboard`);
  check(
    'invalid stored token -> /login, token cleared',
    (await waitFor(`location.pathname === '/login'`)) &&
      !(await js(`localStorage.getItem('civictrack.token')`)),
  );
  check(
    '"signed out" toast explains why',
    await waitFor(`document.body.innerText.includes('You have been signed out')`),
  );

  console.log('\nAdmin');
  await page.goto(`${BASE}/login`);
  await type('input[name="email"]', serverEnv.ADMIN_EMAIL);
  await type('input[name="password"]', serverEnv.ADMIN_PASSWORD);
  await click('button[type="submit"]');
  check(
    'admin login lands on /admin',
    await waitFor(`location.pathname === '/admin'`, 15000),
    await path_(),
  );
  check(
    'admin workspace shows the Administration overview',
    await waitFor(
      `document.body.innerText.includes('Administration') && !!document.querySelector('a[href="/admin/analytics"]')`,
    ),
  );
  await page.goto(`${BASE}/dashboard`);
  check(
    'admin opening /dashboard is sent to /admin',
    await waitFor(`location.pathname === '/admin'`),
  );
  await clickText('button', 'Log out');
  await waitFor(`location.pathname === '/login'`);

  console.log('\nReduced motion');
  await page.viewport(1440, 900, false, true);
  await page.goto(`${BASE}/`);
  await sleep(300);
  check(
    'hero content fully visible immediately',
    (await js(`getComputedStyle(document.querySelector('h1 span')).opacity`)) === '1',
  );
  check(
    'scroll-reveal content visible without scrolling',
    (await js(`getComputedStyle(document.querySelector('#features .reveal')).opacity`)) === '1',
  );

  console.log('\nConsole');
  const relevant = page.problems.filter((p) => !/status of 40[149]|status of 422/.test(p));
  check('no console errors or uncaught exceptions', relevant.length === 0, relevant);
  const expected = page.problems.length - relevant.length;
  console.log(
    `  (ignored ${expected} expected network-error logs from deliberate 401/409/422 requests)`,
  );
} catch (err) {
  failed++;
  console.error('E2E crashed:', err);
} finally {
  await page.close();
  try {
    const out = execFileSync(
      process.execPath,
      ['--import', 'tsx', 'tests/smoke/cleanupE2e.ts', email],
      {
        cwd: path.join(here, '../../server'),
        encoding: 'utf8',
      },
    );
    console.log(
      '\n' +
        out
          .split('\n')
          .filter((l) => l.startsWith('[cleanup]'))
          .join('\n'),
    );
  } catch (err) {
    console.error('cleanup failed', err.message);
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
