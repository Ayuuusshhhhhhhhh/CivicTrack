/**
 * Phase 5 citizen end-to-end test in headless Chrome.
 *
 * Runs against the real dev servers, which must be started with the
 * ISOLATED test data settings:
 *   $env:MONGODB_DB_NAME='civictrack_smoke'; $env:CLOUDINARY_FOLDER='civictrack-smoke'; npm run dev
 *   node client/scripts/citizen-e2e.mjs [screenshotDir]
 *
 * Before doing anything it checks (via a test complaint's image public ID)
 * that the API really writes to the civictrack-smoke folder, and it wipes
 * only the civictrack_smoke database and civictrack-smoke/ folder through
 * server/tests/smoke/citizenFixtures.ts, which refuses any other database.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch } from './browser-check.mjs';
import { BASE, assertApiIsIsolated, fixtures } from './lib/e2e-env.mjs';
import { createHelpers, sleep } from './lib/page-helpers.mjs';

const shotsDir = process.argv[2] ?? path.join(tmpdir(), 'ct-phase5');
const filesDir = path.join(tmpdir(), 'ct-phase5-files');
mkdirSync(shotsDir, { recursive: true });
mkdirSync(filesDir, { recursive: true });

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

/* ----------------------------- test files ----------------------------- */
// A real PNG photo: one of the Phase 4 screenshots, written by Chrome itself.
const realPng = path.join(filesDir, 'street-photo.png');
const realPng2 = path.join(filesDir, 'street-photo-2.png');
const fakePng = path.join(filesDir, 'not-really.png');
const hugePng = path.join(filesDir, 'huge.png');
const textFile = path.join(filesDir, 'notes.txt');

const run = Date.now().toString(36);
const citizenA = {
  name: 'Asha E2E',
  email: `citizen-a-${run}@example.test`,
  password: 'Citizen-pass-1',
};
const citizenB = {
  name: 'Bilal E2E',
  email: `citizen-b-${run}@example.test`,
  password: 'Citizen-pass-2',
};

const page = await launch(9450);
const h = createHelpers(page);
const { js, waitFor, type, click, clickText, setFile, apiGet, text, path: here_ } = h;
const shots = [];
const shot = async (name) => shots.push(await page.screenshot(`${name}.png`));

/* Network interception (CDP Fetch): lets a test answer a request itself. */
let interceptRule = null;
let blob1;
let blob2;
page.on(async (msg) => {
  if (msg.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = msg.params;
  // CORS preflights (production mode is cross-origin) always pass through.
  const decision =
    interceptRule && request.method !== 'OPTIONS' ? await interceptRule(request) : null;
  if (decision?.hold) {
    decision.hold(() => page.send('Fetch.continueRequest', { requestId }).catch(() => {}));
  } else if (decision?.status) {
    await page
      .send('Fetch.fulfillRequest', {
        requestId,
        responseCode: decision.status,
        // In production mode the app calls the API cross-origin, so a faked
        // response needs CORS headers like the real API sends.
        responseHeaders: [
          { name: 'Content-Type', value: 'application/json' },
          { name: 'Access-Control-Allow-Origin', value: new URL(BASE).origin },
        ],
        body: Buffer.from(JSON.stringify(decision.body)).toString('base64'),
      })
      .catch(() => {});
  } else {
    await page.send('Fetch.continueRequest', { requestId }).catch(() => {});
  }
});
async function intercept(rule) {
  interceptRule = rule;
  await page.send('Fetch.enable', {
    patterns: [{ urlPattern: '*/api/*', requestStage: 'Request' }],
  });
}
async function stopIntercept() {
  interceptRule = null;
  await page.send('Fetch.disable');
}

async function fillReport({ category, title, description, address, location }) {
  await click(`input[type=radio][value="${category}"]`);
  await type('input[name="title"]', title);
  await type('textarea[name="description"]', description);
  await type('input[name="address"]', address);
  if (location) await type('input[name="locationDetails"]', location);
}

async function register(user) {
  await page.goto(`${BASE}/register`);
  await type('input[name="name"]', user.name);
  await type('input[name="email"]', user.email);
  await type('input[name="new-password"]', user.password);
  await type('input[name="confirm-password"]', user.password);
  await click('button[type="submit"]');
  return waitFor(`location.pathname === '/dashboard'`, 15000);
}

async function logout() {
  await clickText('button', 'Log out');
  return waitFor(`location.pathname === '/login'`);
}

try {
  /* ---------------------------------------------------------------- */
  section('Isolation');
  console.log('  ' + fixtures('wipe'));
  await assertApiIsIsolated();
  // Real PNG photos, captured by Chrome itself so the test is self-contained.
  for (const [file, w, hgt] of [
    [realPng, 1200, 800],
    [realPng2, 800, 600],
  ]) {
    await page.viewport(w, hgt);
    await page.goto(`${BASE}/`);
    await sleep(1800);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(file, Buffer.from(data, 'base64'));
  }
  writeFileSync(fakePng, 'This is plain text pretending to be a PNG image.');
  const huge = Buffer.alloc(6 * 1024 * 1024);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(huge);
  writeFileSync(hugePng, huge);
  writeFileSync(textFile, 'notes');

  await page.viewport(1440, 900);
  check('register citizen A -> /dashboard', await register(citizenA));

  /* ---------------------------------------------------------------- */
  section('Dashboard for a brand-new citizen');
  check(
    'greets with the real first name',
    await waitFor(`document.body.innerText.includes('Welcome back, Asha')`),
  );
  check(
    'first-report guide shown (server says 0 complaints)',
    await waitFor(`document.body.innerText.includes("You haven't reported anything yet")`),
  );
  const zeroCards = await js(
    `[...document.querySelectorAll('a[data-stat]')].map(a => a.dataset.value)`,
  );
  check(
    'four stat cards show real 0 counts',
    zeroCards.length === 4 && zeroCards.every((v) => v === '0'),
    zeroCards,
  );
  await shot('1440-dashboard-new');

  /* ---------------------------------------------------------------- */
  section('Report form: validation and unsaved-changes guard');
  await click('a[href="/dashboard/report"]');
  await waitFor(`location.pathname === '/dashboard/report'`);
  await click('button[type="submit"]');
  await sleep(200);
  const errorCount = await js(`document.querySelectorAll('form [role=alert]').length`);
  check(
    'empty submit shows field errors (category, title, description, address)',
    errorCount >= 4,
    errorCount,
  );
  check(
    'focus moves to the first invalid field (category radio)',
    (await js(`document.activeElement?.type`)) === 'radio',
  );
  await type('input[name="title"]', 'abc');
  check(
    'title too short -> server-identical message',
    await waitFor(`document.body.innerText.includes('Title must be at least 5 characters')`),
  );

  await clickText('nav[aria-label="Citizen"] a', 'Overview');
  check(
    'leaving a dirty form opens the confirm dialog',
    await waitFor(
      `document.querySelector('dialog[open]')?.innerText.includes('Leave without submitting?')`,
    ),
  );
  await clickText('dialog[open] button', 'Keep editing');
  check(
    '"Keep editing" stays on the form with input intact',
    (await here_()) === '/dashboard/report' &&
      (await js(`document.querySelector('input[name="title"]').value`)) === 'abc',
  );
  // Reload/close: the browser shows its own prompt when "beforeunload" is
  // cancelled. Headless Chrome can't display it, so check the handler cancels it.
  const beforeUnloadCancelled = () =>
    js(
      `(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()`,
    );
  check(
    'reload/close is guarded while the form is dirty',
    (await beforeUnloadCancelled()) === true,
  );

  /* ---------------------------------------------------------------- */
  section('Submit without an image (JSON)');
  const requests = [];
  page.on((msg) => {
    if (
      msg.method === 'Network.requestWillBeSent' &&
      msg.params.request.url.includes('/api/complaints')
    ) {
      requests.push(msg.params.request);
    }
  });
  await page.send('Network.enable');
  await fillReport({
    category: 'pothole',
    title: 'Deep pothole near Bus Stop 14',
    description:
      'A large pothole in the left lane is filling with water and forcing buses to swerve.',
    address: 'MG Road, Sector 4, Bhubaneswar',
    location: 'Opposite the pharmacy',
  });
  await shot('1440-report-filled');
  await click('button[type="submit"]');
  check(
    'success panel appears',
    await waitFor(`document.querySelector('[data-testid="new-complaint-id"]')`, 15000),
  );
  const id1 = await js(
    `document.querySelector('[data-testid="new-complaint-id"]').textContent.trim()`,
  );
  const post1 = requests.find((r) => r.method === 'POST');
  check(
    'request was JSON',
    post1?.headers['Content-Type']?.includes('application/json'),
    post1?.headers,
  );
  check(
    'JSON body has only the five form fields',
    JSON.stringify(Object.keys(JSON.parse(post1.postData)).sort()) ===
      '["address","category","description","locationDetails","title"]',
    post1?.postData,
  );
  const mine1 = await apiGet('/complaints/my?limit=1');
  check(
    'displayed ID is the one the API created',
    mine1.body.data.complaints[0].complaintId === id1 && /^CIV-\d{4}-\d{6}$/.test(id1),
    { id1, api: mine1.body.data.complaints[0]?.complaintId },
  );
  check('success toast with the ID', (await text()).includes(`Your tracking ID is ${id1}`));
  check(
    '"View complaint" links to the new complaint',
    (await js(
      `[...document.querySelectorAll('a')].find(a => a.textContent.includes('View complaint')).getAttribute('href')`,
    )) === `/dashboard/complaints/${id1}`,
  );
  await shot('1440-report-success');
  await clickText('a', 'Back to overview');
  check(
    'no unsaved-changes prompt after a successful submission',
    await waitFor(`location.pathname === '/dashboard' && !document.querySelector('dialog[open]')`),
  );
  check('reload guard removed after submission', (await beforeUnloadCancelled()) === false);
  await page.goto(`${BASE}/dashboard/report`);
  await waitFor(`document.querySelector('form')`);
  check('pristine form has no reload guard', (await beforeUnloadCancelled()) === false);

  /* ---------------------------------------------------------------- */
  section('Image picker: validation, preview, replace, remove');
  await page.goto(`${BASE}/dashboard/report`);
  await setFile('input[type=file]', textFile);
  check(
    'text file rejected before upload',
    await waitFor(`document.body.innerText.includes('Only JPEG, PNG or WebP images are allowed.')`),
  );
  await setFile('input[type=file]', fakePng);
  check(
    'fake .png (wrong bytes) rejected by signature check',
    await waitFor(
      `document.body.innerText.includes("doesn't look like a valid JPEG, PNG or WebP")`,
    ),
  );
  await setFile('input[type=file]', hugePng);
  check(
    '6 MB image rejected (5 MB limit)',
    await waitFor(`document.body.innerText.includes('larger than 5 MB')`),
  );
  await setFile('input[type=file]', realPng);
  check(
    'valid PNG shows a blob: preview',
    await waitFor(
      `document.querySelector('img[alt="Preview of the selected photo"]')?.src.startsWith('blob:')`,
    ),
  );
  blob1 = await js(`document.querySelector('img[alt="Preview of the selected photo"]').src`);
  await setFile('input[type=file]', realPng2);
  await waitFor(
    `document.querySelector('img[alt="Preview of the selected photo"]')?.src !== ${JSON.stringify(blob1)}`,
  );
  blob2 = await js(`document.querySelector('img[alt="Preview of the selected photo"]').src`);
  const blob1Alive = await js(`fetch(${JSON.stringify(blob1)}).then(() => true, () => false)`);
  check(
    'replacing the photo revokes the previous object URL',
    blob2 !== blob1 && blob1Alive === false,
    { blob1Alive },
  );
  await clickText('button', 'Remove');
  await sleep(150);
  const blob2Alive = await js(`fetch(${JSON.stringify(blob2)}).then(() => true, () => false)`);
  check(
    'removing the photo revokes its object URL and clears the preview',
    blob2Alive === false &&
      !(await js(`!!document.querySelector('img[alt="Preview of the selected photo"]')`)),
  );

  /* ---------------------------------------------------------------- */
  section('Failure handling keeps the form intact');
  await fillReport({
    category: 'streetlight',
    title: 'Streetlight out on Park Lane',
    description:
      'The streetlight outside house 22 has been dark for a week; the lane is unlit at night.',
    address: 'Park Lane, Sector 7, Bhubaneswar',
  });
  await setFile('input[type=file]', realPng);
  await waitFor(`document.querySelector('img[alt="Preview of the selected photo"]')`);

  await intercept((req) =>
    req.method === 'POST' && req.url.endsWith('/api/complaints')
      ? {
          status: 502,
          body: {
            success: false,
            error: {
              code: 'IMAGE_UPLOAD_FAILED',
              message:
                'We could not upload your photo. Please try again, or submit without a photo.',
            },
          },
        }
      : null,
  );
  await click('button[type="submit"]');
  check(
    'upload failure (502) shows the server message',
    await waitFor(`document.body.innerText.includes('We could not upload your photo')`),
  );
  check('offers to remove the photo', (await text()).includes('Remove the photo and try again'));
  check(
    'values and photo preserved after the failure',
    (await js(`document.querySelector('input[name="title"]').value`)) ===
      'Streetlight out on Park Lane' &&
      (await js(`!!document.querySelector('img[alt="Preview of the selected photo"]')`)),
  );

  await intercept((req) =>
    req.method === 'POST' && req.url.endsWith('/api/complaints')
      ? {
          status: 422,
          body: {
            success: false,
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Validation failed',
              details: [
                { field: 'body.address', message: 'Address rejected by the server (test)' },
              ],
            },
          },
        }
      : null,
  );
  await click('button[type="submit"]');
  check(
    'server 422 field error appears under the matching field',
    await waitFor(`document.body.innerText.includes('Address rejected by the server (test)')`),
  );
  check('focus moves to that field', (await js('document.activeElement?.name')) === 'address');
  await stopIntercept();

  await page.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await click('button[type="submit"]');
  check(
    'network failure: warns it may have been received and links to My complaints',
    await waitFor(`document.body.innerText.includes("We couldn't confirm your submission")`),
  );
  check(
    'no automatic retry: still exactly 1 complaint on the server',
    (await page.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    }),
    (await apiGet('/complaints/my?limit=1')).body.meta.total === 1),
  );
  check(
    'values and photo still preserved',
    (await js(`document.querySelector('input[name="address"]').value`)) ===
      'Park Lane, Sector 7, Bhubaneswar' &&
      (await js(`!!document.querySelector('img[alt="Preview of the selected photo"]')`)),
  );

  /* ---------------------------------------------------------------- */
  section('Submit with a real image (multipart -> Cloudinary)');
  requests.length = 0;
  await click('button[type="submit"]');
  check(
    'success panel appears',
    await waitFor(`document.querySelector('[data-testid="new-complaint-id"]')`, 60000),
  );
  const id2 = await js(
    `document.querySelector('[data-testid="new-complaint-id"]').textContent.trim()`,
  );
  const post2 = requests.find((r) => r.method === 'POST');
  check(
    'request was multipart/form-data with a boundary',
    /^multipart\/form-data; boundary=/.test(post2?.headers['Content-Type'] ?? ''),
    post2?.headers['Content-Type'],
  );
  check('success panel says photo attached', (await text()).includes('Attached'));
  const detail2 = await apiGet(`/complaints/my/${id2}`);
  const imageUrl = detail2.body.data.complaint.imageUrl;
  check(
    'API returns a Cloudinary https URL',
    typeof imageUrl === 'string' && imageUrl.startsWith('https://res.cloudinary.com/'),
    imageUrl,
  );
  check(
    'citizen API response has no imagePublicId or internal ids',
    !('imagePublicId' in detail2.body.data.complaint) &&
      !('id' in detail2.body.data.complaint) &&
      !('citizen' in detail2.body.data.complaint),
  );
  const imgRes = await fetch(imageUrl);
  check(
    'image downloads from Cloudinary',
    imgRes.status === 200 && (imgRes.headers.get('content-type') ?? '').startsWith('image/'),
  );
  check(
    'stored in the isolated civictrack-smoke folder',
    fixtures('image-exists', id2).includes('yes'),
  );

  /* ---------------------------------------------------------------- */
  section('Seed extra data in the isolated DB (pagination, statuses)');
  console.log('  ' + fixtures('seed', citizenA.email, '11'));
  console.log('  ' + fixtures('advance', id1));
  const seeded = await apiGet('/complaints/my?limit=50&sort=createdAt&order=asc');
  const rejectId = seeded.body.data.complaints.find(
    (c) => c.title === 'Seeded test complaint 05',
  ).complaintId;
  console.log('  ' + fixtures('reject', rejectId));

  /* ---------------------------------------------------------------- */
  section('Dashboard statistics (real counts)');
  await page.goto(`${BASE}/dashboard`);
  await waitFor(
    `[...document.querySelectorAll('a[data-stat]')].filter(a => /^\\d+$/.test(a.dataset.value)).length === 4`,
  );
  const cards = await js(
    `Object.fromEntries([...document.querySelectorAll('a[data-stat]')].map(a => [a.getAttribute('href'), Number(a.dataset.value)]))`,
  );
  const count = async (q) => (await apiGet(`/complaints/my?limit=1${q}`)).body.meta.total;
  const expected = {
    '/dashboard/complaints': await count(''),
    '/dashboard/complaints?status=pending': await count('&status=pending'),
    '/dashboard/complaints?status=in_progress': await count('&status=in_progress'),
    '/dashboard/complaints?status=resolved': await count('&status=resolved'),
  };
  check(
    'cards match server counts (total includes the rejected one)',
    JSON.stringify(cards) === JSON.stringify(expected) && expected['/dashboard/complaints'] === 13,
    { cards, expected },
  );
  check(
    'recent list shows the 5 newest',
    (await js(
      `document.querySelectorAll('#recent-title ~ * li, section[aria-labelledby="recent-title"] li').length`,
    )) === 5,
  );
  await shot('1440-dashboard');
  await click('a[href="/dashboard/complaints?status=pending"]');
  const pendingTotal = expected['/dashboard/complaints?status=pending'];
  check(
    `clicking the Pending card opens My Complaints filtered to pending (${pendingTotal})`,
    await waitFor(
      `location.search === '?status=pending' && document.body.innerText.includes('of ${pendingTotal}')`,
    ),
  );

  section('Statistics failure (single stats request)');
  let statsRequests = 0;
  let countRequests = 0;
  await intercept((req) => {
    if (/\/api\/complaints\/my\?.*limit=1(&|$)/.test(req.url)) countRequests++;
    if (!req.url.includes('/api/complaints/my/stats')) return null;
    statsRequests++;
    return {
      status: 500,
      body: { success: false, error: { code: 'INTERNAL_ERROR', message: 'boom' } },
    };
  });
  await page.goto(`${BASE}/dashboard`);
  check(
    'every count shows as unavailable (dash), never 0',
    await waitFor(
      `document.querySelectorAll('a[data-stat][data-value="unavailable"]').length === 4`,
    ),
  );
  // Dev StrictMode mounts effects twice (the first request is aborted), so up to 2.
  check(
    'overview asks one stats endpoint, not four list counts',
    statsRequests >= 1 && statsRequests <= 2 && countRequests === 0,
    { statsRequests, countRequests },
  );
  check(
    'explains and offers retry',
    (await text()).includes("Couldn't load your counts") &&
      (await js(
        `!![...document.querySelectorAll('button')].find(b => b.textContent.includes('Retry'))`,
      )),
  );
  await stopIntercept();
  await clickText('button', 'Retry');
  check(
    'retry recovers the counts',
    await waitFor(
      `document.querySelector('a[data-stat="in_progress"][data-value="1"]') && document.querySelector('a[data-stat="total"][data-value="13"]')`,
    ),
  ); /* ---------------------------------------------------------------- */
  section('My Complaints: pagination, filters, search, sort, URL state');
  await page.goto(`${BASE}/dashboard/complaints`);
  check(
    'page 1 shows 10 of 13',
    await waitFor(`document.body.innerText.includes('Showing 1–10 of 13')`),
  );
  await click('button[aria-label="Page 2"]');
  check(
    'page 2 shows 11–13 and ?page=2',
    await waitFor(
      `location.search === '?page=2' && document.body.innerText.includes('Showing 11–13 of 13')`,
    ),
  );
  await page.goto(`${BASE}/dashboard/complaints?page=9`);
  check(
    'out-of-range ?page=9 jumps to the last page',
    await waitFor(
      `location.search === '?page=2' && document.body.innerText.includes('Showing 11–13 of 13')`,
    ),
  );
  await page.goto(`${BASE}/dashboard/complaints?status=bogus&sort=nope&page=-3`);
  check(
    'invalid URL params fall back to defaults (no error)',
    await waitFor(`document.body.innerText.includes('Showing 1–10 of 13')`),
  );

  await page.goto(`${BASE}/dashboard/complaints`);
  await waitFor(`document.body.innerText.includes('Showing 1–10 of 13')`);
  await js(
    `(() => { const s = document.querySelector('select[aria-label="Filter by status"]'); s.value = 'rejected'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`,
  );
  check(
    'status filter includes Rejected and finds 1',
    await waitFor(
      `location.search === '?status=rejected' && document.body.innerText.includes('Showing 1–1 of 1')`,
    ),
  );
  check('active filter chip + Clear all shown', (await text()).includes('Clear all'));
  await js(
    `(() => { const s = document.querySelector('select[aria-label="Filter by category"]'); s.value = 'drainage'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`,
  );
  await waitFor(`location.search.includes('category=drainage')`);
  check(
    'status + category combined',
    await waitFor(
      `document.body.innerText.includes('No complaints match these filters') || document.body.innerText.includes('of 1')`,
    ),
  );
  await js('history.back()');
  check(
    'browser Back restores the previous filter (status only)',
    await waitFor(
      `location.search === '?status=rejected' && document.body.innerText.includes('Showing 1–1 of 1')`,
    ),
  );
  await js('history.forward()');
  check(
    'browser Forward re-applies the category',
    await waitFor(`location.search.includes('category=drainage')`),
  );
  await clickText('button', 'Clear all');
  check(
    'Clear all resets to every complaint',
    await waitFor(`location.search === '' && document.body.innerText.includes('of 13')`),
  );

  await type('input[type=search]', id2.toLowerCase(), { blur: false });
  check(
    'search by complaint ID (case-insensitive) finds it',
    await waitFor(
      `location.search.includes('q=') && document.body.innerText.includes('Showing 1–1 of 1') && document.body.innerText.includes(${JSON.stringify(id2)})`,
    ),
  );
  await page.goto(`${BASE}/dashboard/complaints?q=Park%20Lane`);
  check(
    'search by address (from URL) finds it; box shows the term',
    (await waitFor(`document.body.innerText.includes('Showing 1–1 of 1')`)) &&
      (await js(`document.querySelector('input[type=search]').value`)) === 'Park Lane',
  );

  await page.goto(`${BASE}/dashboard/complaints?sort=oldest`);
  await waitFor(`document.body.innerText.includes('of 13')`);
  const firstOldest = await js(`document.querySelector('table tbody tr a').textContent.trim()`);
  check(
    'sort Oldest first puts the first report on top',
    firstOldest === 'Deep pothole near Bus Stop 14',
    firstOldest,
  );
  await page.goto(`${BASE}/dashboard/complaints?sort=updated`);
  await waitFor(`document.body.innerText.includes('of 13')`);
  const firstUpdated = await js(`document.querySelector('table tbody tr a').textContent.trim()`);
  check(
    'sort Recently updated puts the just-rejected complaint on top',
    firstUpdated === 'Seeded test complaint 05',
    firstUpdated,
  );

  section('Stale search results cannot win');
  await page.goto(`${BASE}/dashboard/complaints`);
  await waitFor(`document.body.innerText.includes('of 13')`);
  let releaseSlow;
  await intercept((req) =>
    req.url.includes('q=complaint+01') || req.url.includes('q=complaint%2001')
      ? {
          hold: (go) => {
            releaseSlow = go;
          },
        }
      : null,
  );
  await type('input[type=search]', 'complaint 01', { blur: false });
  await waitFor('false', 700); // let the debounce fire the (held) request
  await type('input[type=search]', 'complaint 02', { blur: false });
  check(
    'newer search shows its own result',
    await waitFor(
      `document.body.innerText.includes('Seeded test complaint 02') && document.body.innerText.includes('Showing 1–1 of 1')`,
    ),
  );
  releaseSlow?.();
  await sleep(1200);
  check(
    'older (slower) response did not overwrite it',
    (await text()).includes('Seeded test complaint 02') &&
      !(await text()).includes('Seeded test complaint 01'),
  );
  await stopIntercept();

  /* ---------------------------------------------------------------- */
  section('Details, timeline and back navigation');
  await page.goto(`${BASE}/dashboard/complaints?status=in_progress`);
  await waitFor(`document.body.innerText.includes('Showing 1–1 of 1')`);
  await click('table tbody tr a');
  check(
    'row opens the detail page',
    await waitFor(`location.pathname === '/dashboard/complaints/${id1}'`),
  );
  await waitFor(`document.querySelector('ol[aria-label="Complaint history"]')`);
  const t = await text();
  check(
    'shows ID, title, category, address, location details',
    [
      id1,
      'Deep pothole near Bus Stop 14',
      'Pothole',
      'MG Road, Sector 4, Bhubaneswar',
      'Opposite the pharmacy',
    ].every((s) => t.includes(s)),
  );
  check(
    'current remarks panel shows the real remark',
    t.includes('Latest update from the municipal team') &&
      t.includes('Crew scheduled to inspect the site this week.'),
  );
  const events = await js(
    `[...document.querySelectorAll('ol[aria-label="Complaint history"] > li')].map(li => li.innerText.split('\\n')[0])`,
  );
  check(
    'timeline: submitted, in progress, assignment (as its own event)',
    JSON.stringify(events) ===
      JSON.stringify([
        'Complaint submitted',
        'Marked In Progress',
        'Assigned to Roads and Infrastructure',
      ]),
    events,
  );
  check(
    'actors: "You" for submission, "Municipal team" for staff',
    t.includes('· You') && t.includes('· Municipal team'),
  );
  const future = await js(
    `[...document.querySelectorAll('ol[aria-label="Possible next steps"] > li')].map(li => li.innerText.split('\\n')[0])`,
  );
  check(
    'future stages: only Resolved, labelled not yet reached',
    JSON.stringify(future) === '["Resolved"]' && t.toLowerCase().includes('not yet reached'),
    future,
  );
  check(
    'no admin identity in the page',
    !t.includes('Fixture Admin') && !t.includes('fixture-admin'),
  );
  await shot('1440-detail-in-progress');
  await clickText('a', 'Back to my complaints');
  check(
    'back link returns to the filtered list',
    await waitFor(
      `location.pathname === '/dashboard/complaints' && location.search === '?status=in_progress'`,
    ),
  );

  await page.goto(`${BASE}/dashboard/complaints/${rejectId}`);
  await waitFor(`document.querySelector('ol[aria-label="Complaint history"]')`);
  const rejectedEvents = await js(
    `[...document.querySelectorAll('ol[aria-label="Complaint history"] > li')].map(li => li.innerText.split('\\n')[0])`,
  );
  check(
    'rejected: history ends with Rejected and its reason',
    JSON.stringify(rejectedEvents) === '["Complaint submitted","Rejected"]' &&
      (await text()).includes('Duplicate of an existing report'),
    rejectedEvents,
  );
  check(
    'rejected: no future stages, no Resolved step',
    !(await js(`!!document.querySelector('ol[aria-label="Possible next steps"]')`)) &&
      !(await js(
        `[...document.querySelectorAll('ol li')].some(li => li.innerText.startsWith('Resolved'))`,
      )),
  );
  await shot('1440-detail-rejected');

  await page.goto(`${BASE}/dashboard/complaints/${id2}`);
  check(
    'photo shown from Cloudinary (resized variant)',
    await waitFor(
      `document.querySelector('img[alt^="Photo submitted with complaint"]')?.src.includes('/image/upload/c_limit,w_1200')`,
    ),
  );
  await click('button[aria-label="View photo full size"]');
  check(
    'full-size viewer opens (modal dialog) with alt text',
    await waitFor(`document.querySelector('dialog[open] img[alt^="Photo submitted"]')?.complete`),
  );
  await h.key('Escape');
  check('Escape closes the viewer', await waitFor(`!document.querySelector('dialog[open]')`));
  await shot('1440-detail-photo');
  await page.goto(`${BASE}/dashboard/complaints/${id2.toLowerCase()}`);
  check(
    'lowercase ID URL works',
    await waitFor(`document.body.innerText.includes('Streetlight out on Park Lane')`),
  );
  await page.goto(`${BASE}/dashboard/complaints/CIV-2026-999999`);
  check(
    'unknown ID -> not-found state',
    await waitFor(`document.body.innerText.includes("We couldn't find this complaint")`),
  );
  await page.goto(`${BASE}/dashboard/complaints/not-an-id`);
  check(
    'malformed ID -> not-found state',
    await waitFor(`document.body.innerText.includes("We couldn't find this complaint")`),
  );

  /* ---------------------------------------------------------------- */
  section('Screenshots of citizen pages at every breakpoint');
  for (const [w, hgt, mobile] of [
    [1440, 900, false],
    [1024, 768, false],
    [768, 1024, true],
    [390, 844, true],
  ]) {
    await page.viewport(w, hgt, mobile);
    for (const [name, url, ready] of [
      [
        'dashboard',
        '/dashboard',
        `[...document.querySelectorAll('a[data-stat]')].filter(a => /^\\d+$/.test(a.dataset.value)).length === 4`,
      ],
      ['complaints', '/dashboard/complaints', `document.body.innerText.includes('of 13')`],
      [
        'detail',
        `/dashboard/complaints/${id1}`,
        `document.querySelector('ol[aria-label="Complaint history"]')`,
      ],
      ['report', '/dashboard/report', `document.querySelector('form')`],
    ]) {
      await page.goto(`${BASE}${url}`);
      await waitFor(ready);
      await sleep(700);
      await shot(`${w}-${name}`);
      if (name === 'detail' || name === 'complaints') {
        await js('scrollTo(0, document.documentElement.scrollHeight)');
        await sleep(500);
        await shot(`${w}-${name}-bottom`);
      }
    }
    const overflow = await js('document.documentElement.scrollWidth - innerWidth');
    check(`no horizontal overflow at ${w}px`, overflow <= 0, overflow);
  }

  section('Mobile navigation drawer (390px)');
  await page.viewport(390, 844, true);
  await page.goto(`${BASE}/dashboard`);
  if (!(await waitFor(`document.querySelector('[data-app-menu-toggle]')`, 20000))) {
    console.log('  (debug) page state:', await here_(), (await text()).slice(0, 200));
  }
  await click('[data-app-menu-toggle]');
  check(
    'drawer opens as a modal dialog',
    await waitFor(`document.getElementById('app-drawer').open`),
  );
  await sleep(500); // let the slide-in animation finish
  await shot('390-drawer');
  await h.key('Escape');
  check(
    'Escape closes it and focus returns to the menu button',
    (await waitFor(`!document.getElementById('app-drawer').open`)) &&
      (await js(`document.activeElement.hasAttribute('data-app-menu-toggle')`)),
  );
  await click('[data-app-menu-toggle]');
  await waitFor(`document.getElementById('app-drawer').open`);
  await clickText('#app-drawer nav a', 'My complaints');
  check(
    'tapping a drawer link navigates and closes the drawer',
    await waitFor(
      `location.pathname === '/dashboard/complaints' && !document.getElementById('app-drawer').open`,
    ),
  );
  await waitFor(`document.querySelector('table')`);
  check(
    'mobile list uses cards (table hidden)',
    await js(
      `getComputedStyle(document.querySelector('table')).display === 'none' && !!document.querySelector('ul a[href^="/dashboard/complaints/CIV-"]')`,
    ),
  );
  await page.viewport(1440, 900);

  /* ---------------------------------------------------------------- */
  section('Ownership: another citizen');
  check('logout via sidebar -> /login', await logout());
  console.log('  ' + fixtures('create-citizen', citizenB.email, citizenB.password));
  await type('input[name="email"]', citizenB.email);
  await type('input[name="password"]', citizenB.password);
  await click('button[type="submit"]');
  check(
    'citizen B logs in -> /dashboard',
    await waitFor(`location.pathname === '/dashboard'`, 15000),
  );
  await page.goto(`${BASE}/dashboard/complaints/${id1}`);
  check(
    "B opening A's complaint URL gets the not-found state",
    await waitFor(`document.body.innerText.includes("We couldn't find this complaint")`),
  );
  check(
    "no part of A's complaint is shown",
    !(await text()).includes('Deep pothole near Bus Stop 14'),
  );
  const direct = await apiGet(`/complaints/my/${id1}`);
  check(
    "API returns 404 for A's complaint to B",
    direct.status === 404 && direct.body.error.code === 'NOT_FOUND',
    direct,
  );
  const bList = await apiGet('/complaints/my?search=' + encodeURIComponent(id1));
  check("B's list never includes A's complaints", bList.body.meta.total === 0);
  await shot('1440-detail-not-found');

  section('Session expiry');
  await js(`localStorage.setItem('civictrack.token', 'expired.or.tampered.token')`);
  await page.goto(`${BASE}/dashboard/complaints`);
  check(
    'invalid token -> /login with explanation',
    (await waitFor(`location.pathname === '/login'`)) &&
      (await waitFor(`document.body.innerText.includes('You have been signed out')`)),
  );

  section('Console');
  // Expected: deliberate error responses, the offline test, and the test's
  // own fetches of the two revoked blob: URLs (that's how it proves revocation).
  const revoked = [blob1, blob2];
  const relevant = page.problems.filter(
    (p) =>
      !/status of (40[0-9]|413|422|500|502)|ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/.test(p) &&
      !revoked.some((url) => p.includes(url)),
  );
  check('no unexpected console errors or exceptions', relevant.length === 0, relevant);
  console.log(
    `  (ignored ${page.problems.length - relevant.length} expected logs from deliberate error responses)`,
  );
} catch (err) {
  failed++;
  console.error('Citizen E2E crashed:', err);
} finally {
  await page.close();
  try {
    console.log('\n' + fixtures('wipe'));
  } catch (err) {
    console.error('cleanup failed', err.message);
  }
  console.log(`\nScreenshots: ${shotsDir}`);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
