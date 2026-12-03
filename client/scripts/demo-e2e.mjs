/**
 * Demo mode in the browser, on ISOLATED data only:
 *
 *   npm run test:e2e -- demo
 *
 * Seeds the synthetic dataset into civictrack_smoke, then checks what the
 * public demo accounts see and that changes are blocked in the UI and by
 * the API.
 */
import { launch } from './browser-check.mjs';
import { BASE, assertApiIsIsolated, fixtures } from './lib/e2e-env.mjs';
import { createHelpers, sleep } from './lib/page-helpers.mjs';

let passed = 0;
let failed = 0;
const check = (name, ok, info) => {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`, info === undefined ? '' : JSON.stringify(info).slice(0, 400));
  }
};
const section = (t) => console.log(`\n${t}`);

const reviewer = { email: 'reviewer@demo.civictrack.example', password: 'Demo-review-2026' };
const citizen = { email: 'citizen@demo.civictrack.example', password: 'Demo-citizen-2026' };

const page = await launch(9520);
const { js, waitFor, type, click, clickText, apiGet, text } = createHelpers(page);
async function login(user, expectPath) {
  await page.goto(`${BASE}/login`);
  await type('input[name="email"]', user.email);
  await type('input[name="password"]', user.password);
  await click('button[type="submit"]');
  return waitFor(`location.pathname === '${expectPath}'`, 20000);
}
async function logout() {
  await waitFor(
    `[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Log out')`,
  );
  await clickText('button', 'Log out');
  await waitFor(`location.pathname === '/login'`);
}
const apiSend = (method, urlPath, body) =>
  js(`fetch('/api${urlPath}', { method: '${method}', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('civictrack.token') }, body: ${JSON.stringify(JSON.stringify(body))} })
        .then(async r => ({ status: r.status, body: await r.json() }))`);

try {
  section('Isolation and synthetic data');
  console.log('  ' + fixtures('wipe'));
  await assertApiIsIsolated();
  console.log(fixtures('seed-demo', reviewer.email, reviewer.password, citizen.email));
  const realCitizen = {
    email: `real-${Date.now().toString(36)}@example.test`,
    password: 'Real-pass-123',
  };
  fixtures('create-citizen', realCitizen.email, realCitizen.password, 'Real Resident');
  fixtures('seed', realCitizen.email, '2');
  const counted = fixtures('count');
  check(
    'the database also holds real (non-demo) complaints',
    counted.includes('complaints 27'),
    counted,
  );

  section('Demo admin: read-only, synthetic data only');
  await page.viewport(1440, 900);
  check('demo admin can log in', await login(reviewer, '/admin'));
  check(
    'read-only demo banner is shown',
    await waitFor(`document.body.innerText.includes('Read-only demo.')`),
  );
  const list = await apiGet('/complaints?limit=50');
  check(
    'admin list holds only the 25 synthetic complaints',
    list.body.meta?.total === 25,
    list.body.meta,
  );
  check(
    'every listed resident is synthetic',
    list.body.data.complaints.every((c) =>
      /@demo\.civictrack\.example$/.test(c.citizen?.email ?? ''),
    ),
  );
  const stats = await apiGet('/admin/stats');
  check(
    'statistics count synthetic complaints only',
    stats.body.data?.stats.total === 25,
    stats.body.data,
  );

  const pending = list.body.data.complaints.find((c) => c.status === 'pending');
  await page.goto(`${BASE}/admin/complaints/${pending.complaintId}`);
  check(
    'detail page shows the read-only note',
    await waitFor(
      `document.body.innerText.includes('Read-only demo: you can explore every option')`,
    ),
  );
  check(
    'every management control is disabled',
    await js(`(() => {
      const panel = document.querySelector('section[aria-labelledby="manage-title"]');
      const controls = [...panel.querySelectorAll('input, select, textarea, button')];
      return controls.length > 3 && controls.every(c => c.matches(':disabled'));
    })()`),
  );
  const patch = await apiSend('PATCH', `/complaints/${pending.complaintId}/status`, {
    status: 'rejected',
    remarks: 'Trying anyway',
  });
  check(
    'API refuses changes with 403 DEMO_READ_ONLY',
    patch.status === 403 && patch.body.error?.code === 'DEMO_READ_ONLY',
    patch,
  );
  await page.goto(`${BASE}/admin/analytics`);
  check(
    'analytics page loads for the demo admin',
    await waitFor(`document.body.innerText.includes('Submissions over time')`, 15000),
  );
  await logout();

  section('Shared demo citizen');
  check('demo citizen can log in', await login(citizen, '/dashboard'));
  check(
    'shared-account banner warns about personal details',
    await waitFor(`document.body.innerText.includes("don't enter personal details")`),
  );
  check(
    'overview shows the seeded complaints',
    await waitFor(`document.querySelector('a[data-stat="total"]')?.dataset.value === '6'`, 15000),
    await js(`document.querySelector('a[data-stat="total"]')?.dataset.value`),
  );
  await page.goto(`${BASE}/dashboard/report`);
  await waitFor(`document.querySelector('input[name="title"]')`);
  check(
    'report form has no photo upload',
    (await js(`!document.querySelector('input[type=file]')`)) &&
      (await text()).includes('Photo uploads are turned off for the shared demo account'),
  );
  await click('input[type=radio][value="other"]');
  await type('input[name="title"]', 'Demo walkthrough complaint');
  await type(
    'textarea[name="description"]',
    'Filed from the shared demo account during a walkthrough.',
  );
  await type('input[name="address"]', '3 Demo Lane, Navapur');
  await click('button[type="submit"]');
  check(
    'a text-only complaint can be filed',
    await waitFor(`document.body.innerText.includes('Your tracking ID')`, 20000),
  );
  await logout();

  section('Console');
  const relevant = page.problems.filter((p) => !/status of 40[34]/.test(p));
  check('no console errors or uncaught exceptions', relevant.length === 0, relevant);
  await sleep(10);
} catch (err) {
  failed++;
  console.error('demo e2e crashed:', err);
} finally {
  await page.close();
  try {
    console.log('\n' + fixtures('wipe'));
  } catch (err) {
    console.error('cleanup failed', err.message);
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
