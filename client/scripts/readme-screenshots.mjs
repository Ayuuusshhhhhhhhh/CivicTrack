/**
 * README screenshots from the synthetic demo dataset, on ISOLATED data:
 *
 *   npm run test:e2e -- screenshots --prod
 *
 * Seeds civictrack_smoke with the demo data, signs in as the shared demo
 * citizen and as a normal (fixture) admin, captures the main pages and
 * writes them to docs/screenshots/. Everything shown is synthetic.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser-check.mjs';
import { BASE, assertApiIsIsolated, fixtures } from './lib/e2e-env.mjs';
import { createHelpers, sleep } from './lib/page-helpers.mjs';

const docsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../docs/screenshots',
);
mkdirSync(docsDir, { recursive: true });

const citizen = { email: 'citizen@demo.civictrack.example', password: 'Demo-citizen-2026' };
const reviewer = { email: 'reviewer@demo.civictrack.example', password: 'Demo-review-2026' };
const admin = {
  email: `screens-admin-${Date.now().toString(36)}@example.test`,
  password: 'Screens-pass-123',
};

const page = await launch(9530);
const { js, waitFor, type, click, clickText, apiGet } = createHelpers(page);

async function settle(extra = 600) {
  await waitFor(`!document.querySelector('[aria-busy="true"], .animate-pulse')`, 15000);
  await sleep(extra);
}
async function capture(name) {
  // Dismiss toasts (e.g. "Welcome back") so they don't cover the page.
  await js(
    `[...document.querySelectorAll('button[aria-label="Dismiss notification"], button[aria-label="Dismiss"], button[aria-label="Close notification"]')].forEach(b => b.click())`,
  );
  await sleep(400);
  const file = await page.screenshot(`${name}.png`);
  copyFileSync(file, path.join(docsDir, `${name}.png`));
  console.log(`  saved docs/screenshots/${name}.png`);
}
async function login(user, expectPath) {
  await page.goto(`${BASE}/login`);
  await type('input[name="email"]', user.email);
  await type('input[name="password"]', user.password);
  await click('button[type="submit"]');
  if (!(await waitFor(`location.pathname === '${expectPath}'`, 20000)))
    throw new Error('login failed');
}
async function logout() {
  await waitFor(
    `[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Log out')`,
  );
  await clickText('button', 'Log out');
  await waitFor(`location.pathname === '/login'`);
}

let failed = 0;
try {
  console.log(fixtures('wipe'));
  await assertApiIsIsolated();
  console.log(fixtures('seed-demo', reviewer.email, reviewer.password, citizen.email));
  console.log(fixtures('create-admin', admin.email, admin.password));

  await page.viewport(1440, 900);
  await page.goto(`${BASE}/`);
  await sleep(2600); // hero entrance animation
  await capture('landing');

  await login(citizen, '/dashboard');
  await settle(1200);
  await capture('citizen-dashboard');
  await page.goto(`${BASE}/dashboard/report`);
  await settle();
  await capture('report-form');
  const mine = await apiGet('/complaints/my?limit=20');
  const withPhoto = mine.body.data.complaints.find((c) => c.status === 'resolved' && c.imageUrl);
  await page.goto(`${BASE}/dashboard/complaints/${withPhoto.complaintId}`);
  await settle(1500);
  await capture('citizen-complaint-detail');
  await js(
    `document.querySelector('img[src*="res.cloudinary.com"]')?.scrollIntoView({ block: 'center' })`,
  );
  await sleep(1200);
  await capture('citizen-complaint-photo');
  await page.viewport(390, 844);
  await page.goto(`${BASE}/dashboard`);
  await settle(1200);
  await capture('mobile-citizen-dashboard');
  await page.viewport(1440, 900);
  await logout();

  await login(admin, '/admin');
  await settle(1200);
  await capture('admin-overview');
  await page.goto(`${BASE}/admin/complaints`);
  await settle();
  await capture('admin-complaints');
  const all = await apiGet('/complaints?limit=50');
  const inProgress = all.body.data.complaints.find((c) => c.status === 'in_progress' && c.imageUrl);
  await page.goto(`${BASE}/admin/complaints/${inProgress.complaintId}`);
  await settle(1500);
  await capture('admin-complaint-detail');
  await page.goto(`${BASE}/admin/analytics`);
  await settle(800);
  // 90 days covers the whole synthetic dataset (all statuses).
  await clickText('button', '90 days');
  await settle(1800);
  await capture('admin-analytics');
  await js(
    `document.querySelector('section[aria-label="By category"]')?.scrollIntoView({ block: 'start' })`,
  );
  await sleep(1500);
  await capture('admin-analytics-breakdowns');
  await page.viewport(390, 844);
  await page.goto(`${BASE}/admin/complaints`);
  await settle();
  await capture('mobile-admin-complaints');
  await page.viewport(1440, 900);
  await logout();

  await login(reviewer, '/admin');
  await page.goto(`${BASE}/admin/complaints/${inProgress.complaintId}`);
  await settle(1200);
  await capture('demo-admin-read-only');
  await js('1');
} catch (err) {
  failed = 1;
  console.error('screenshots failed:', err);
} finally {
  await page.close();
  try {
    console.log(fixtures('wipe'));
  } catch (err) {
    console.error('cleanup failed', err.message);
  }
  process.exit(failed);
}
