/**
 * Phase 6 admin end-to-end test in headless Chrome: the full
 * citizen -> admin -> citizen lifecycle, against the real API, Atlas and
 * Cloudinary, using ISOLATED data only:
 *
 *   $env:MONGODB_DB_NAME='civictrack_smoke'; $env:CLOUDINARY_FOLDER='civictrack-smoke'; npm run dev
 *   node client/scripts/admin-e2e.mjs [screenshotDir]
 *
 * server/tests/smoke/citizenFixtures.ts wipes and seeds only the
 * civictrack_smoke database (it refuses any other) and civictrack-smoke/.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser-check.mjs';
import { createHelpers, sleep } from './lib/page-helpers.mjs';

const BASE = 'http://localhost:5173';
const here = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.join(here, '../../server');
const shotsDir = process.argv[2] ?? path.join(tmpdir(), 'ct-phase6');
mkdirSync(shotsDir, { recursive: true });

const fixtures = (...args) =>
  execFileSync(process.execPath, ['--import', 'tsx', 'tests/smoke/citizenFixtures.ts', ...args], {
    cwd: serverDir,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((l) => l.startsWith('[fixtures]'))
    .join('\n');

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

const run = Date.now().toString(36);
const admin = { email: `admin-${run}@example.test`, password: 'Admin-pass-123' };
const citizen = {
  name: 'Asha Citizen',
  email: `asha-${run}@example.test`,
  password: 'Citizen-pass-1',
};
const citizen2 = {
  name: 'Ravi Citizen',
  email: `ravi-${run}@example.test`,
  password: 'Citizen-pass-2',
};

const page = await launch(9470);
const h = createHelpers(page);
const { js, waitFor, type, click, clickText, setFile, apiGet, text } = h;
const shot = async (name) => page.screenshot(`${name}.png`);
const photo = path.join(tmpdir(), 'ct-phase6-photo.png');

let interceptRule = null;
page.on(async (msg) => {
  if (msg.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = msg.params;
  const decision = interceptRule ? await interceptRule(request) : null;
  if (decision?.hold)
    decision.hold(() => page.send('Fetch.continueRequest', { requestId }).catch(() => {}));
  else await page.send('Fetch.continueRequest', { requestId }).catch(() => {});
});
const intercept = async (rule) => {
  interceptRule = rule;
  await page.send('Fetch.enable', {
    patterns: [{ urlPattern: '*/api/*', requestStage: 'Request' }],
  });
};
const stopIntercept = async () => {
  interceptRule = null;
  await page.send('Fetch.disable');
};

async function login(user, expectPath) {
  await page.goto(`${BASE}/login`);
  await type('input[name="email"]', user.email);
  await type('input[name="password"]', user.password);
  await click('button[type="submit"]');
  return waitFor(`location.pathname === '${expectPath}'`, 15000);
}
async function logout() {
  await clickText('button', 'Log out');
  return waitFor(`location.pathname === '/login'`);
}
async function submitComplaint({ category, title, description, address, image }) {
  await page.goto(`${BASE}/dashboard/report`);
  await click(`input[type=radio][value="${category}"]`);
  await type('input[name="title"]', title);
  await type('textarea[name="description"]', description);
  await type('input[name="address"]', address);
  if (image) {
    await setFile('input[type=file]', image);
    await waitFor(`document.querySelector('img[alt="Preview of the selected photo"]')`);
  }
  await click('button[type="submit"]');
  await waitFor(`document.querySelector('[data-testid="new-complaint-id"]')`, 60000);
  return js(`document.querySelector('[data-testid="new-complaint-id"]').textContent.trim()`);
}
const kpi = (key) => js(`document.querySelector('[data-kpi="${key}"]')?.textContent.trim()`);
const panelText = () =>
  js(`document.querySelector('section[aria-labelledby="manage-title"]')?.innerText ?? ''`);
const selectValue = (selector, value) =>
  js(
    `(() => { const s = document.querySelector(${JSON.stringify(selector)}); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`,
  );

try {
  section('Isolation and fixtures');
  console.log('  ' + fixtures('wipe'));
  console.log('  ' + fixtures('create-admin', admin.email, admin.password));
  console.log('  ' + fixtures('create-citizen', citizen.email, citizen.password, citizen.name));
  console.log('  ' + fixtures('create-citizen', citizen2.email, citizen2.password, citizen2.name));
  await page.viewport(1000, 700);
  await page.goto(`${BASE}/`);
  await sleep(1500);
  writeFileSync(
    photo,
    Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
  );
  await page.viewport(1440, 900);

  /* ---------------------------------------------------------------- */
  section('Citizen submits complaints (UI)');
  check('citizen logs in -> /dashboard', await login(citizen, '/dashboard'));
  const idPhoto = await submitComplaint({
    category: 'pothole',
    title: 'Crater outside Ward 12 school',
    description: 'A deep pothole right at the school gate; children walk around it into traffic.',
    address: 'School Road, Ward 12',
    image: photo,
  });
  const idReject = await submitComplaint({
    category: 'garbage',
    title: 'Bins overflowing at market',
    description: 'The market bins have not been emptied for four days and are overflowing.',
    address: 'Old Market, Sector 2',
  });
  const idRace = await submitComplaint({
    category: 'streetlight',
    title: 'Streetlight dead on Lake Road',
    description: 'Three streetlights in a row are out along Lake Road near the bus depot.',
    address: 'Lake Road, Sector 9',
  });
  check(
    'three complaint IDs come from the API',
    [idPhoto, idReject, idRace].every((id) => /^CIV-\d{4}-\d{6}$/.test(id)),
    [idPhoto, idReject, idRace],
  );
  check(
    'citizen cannot reach the admin API (403)',
    (await apiGet('/admin/stats')).status === 403 && (await apiGet('/complaints')).status === 403,
  );
  await page.goto(`${BASE}/admin`);
  check(
    'citizen opening /admin is redirected to /dashboard',
    await waitFor(`location.pathname === '/dashboard'`),
  );
  check('citizen logs out', await logout());

  section('Second citizen (data from more than one account)');
  check('citizen 2 logs in', await login(citizen2, '/dashboard'));
  const idOther = await submitComplaint({
    category: 'drainage',
    title: 'Drain blocked near temple',
    description: 'The roadside drain is completely blocked and water floods the lane after rain.',
    address: 'Temple Street, Ward 4',
  });
  check('citizen 2 logs out', await logout());

  /* ---------------------------------------------------------------- */
  section('Admin overview (real counts)');
  check('admin logs in -> /admin', await login(admin, '/admin'));
  await waitFor(`document.querySelector('[data-kpi="total"]')`);
  const stats = (await apiGet('/admin/stats')).body.data.stats;
  const listTotal = async (q) => (await apiGet(`/complaints?limit=1${q}`)).body.meta.total;
  check(
    '/admin/stats agrees with independent list counts',
    stats.total === (await listTotal('')) &&
      stats.byStatus.pending === (await listTotal('&status=pending')) &&
      stats.total === 4,
    stats,
  );
  check(
    'KPI cards show the server numbers',
    (await kpi('total')) === '4' &&
      (await kpi('pending')) === '4' &&
      (await kpi('resolved')) === '0' &&
      (await kpi('rejected')) === '0',
    { total: await kpi('total'), pending: await kpi('pending') },
  );
  check('resolution rate 0% (0 resolved of 4)', (await kpi('rate')) === '0%', await kpi('rate'));
  check(
    'resolution rate card is not a link',
    await js(`!document.querySelector('[data-kpi="rate"]').closest('a')`),
  );
  check(
    '"Waiting longest" lists the oldest pending first',
    await waitFor(
      `document.querySelector('section[aria-labelledby="panel-waiting-longest"] li a')?.getAttribute('href') === '/admin/complaints/${idPhoto}'`,
    ),
  );
  check(
    '14-day sparkline rendered',
    await waitFor(`document.querySelector('section[aria-labelledby="trend-title"] svg')`),
  );
  await shot('1440-admin-overview-before');
  await click('a[href="/admin/complaints?status=pending&sort=oldest"][aria-label]');
  check(
    'Pending KPI card opens the filtered list',
    await waitFor(
      `location.search === '?status=pending&sort=oldest' && document.body.innerText.includes('of 4')`,
    ),
  );

  /* ---------------------------------------------------------------- */
  section('Complaint list: filters, URL state, citizen column');
  await page.goto(`${BASE}/admin/complaints`);
  check(
    'all 4 complaints from both citizens',
    await waitFor(`document.body.innerText.includes('Showing 1–4 of 4')`),
  );
  const listText = await text();
  check(
    'citizen names and emails are shown',
    listText.includes('Asha Citizen') &&
      listText.includes(citizen.email) &&
      listText.includes(citizen2.email),
  );
  await selectValue('select[aria-label="Filter by category"]', 'garbage');
  check(
    'category filter',
    await waitFor(
      `location.search === '?category=garbage' && document.body.innerText.includes('of 1')`,
    ),
  );
  await js('history.back()');
  check(
    'Back removes the filter',
    await waitFor(`location.search === '' && document.body.innerText.includes('of 4')`),
  );
  await type('input[type=search]', idRace.toLowerCase(), { blur: false });
  check(
    'search by complaint ID',
    await waitFor(
      `document.body.innerText.includes('Showing 1–1 of 1') && document.body.innerText.includes('Streetlight dead on Lake Road')`,
    ),
  );

  /* ---------------------------------------------------------------- */
  section('Manage: assign, progress with remarks, resolve with confirmation');
  await page.goto(`${BASE}/admin/complaints/${idPhoto}`);
  await waitFor(`document.querySelector('section[aria-labelledby="manage-title"]')`);
  const d = await text();
  check(
    'detail shows citizen, photo, history',
    d.includes('Asha Citizen') &&
      d.includes(citizen.email) &&
      (await waitFor(
        `document.querySelector('img[alt^="Photo submitted"]')?.src.includes('res.cloudinary.com')`,
      )) &&
      d.includes('Complaint submitted'),
  );
  check('history names the citizen actor (admin view)', d.includes('Asha Citizen (citizen)'));
  check(
    'pending offers exactly Start work + Reject',
    JSON.stringify(
      await js(
        `[...document.querySelectorAll('[aria-label="Next status"] input')].map(i => i.value)`,
      ),
    ) === '["in_progress","rejected"]',
  );

  await selectValue('select[aria-label="Department"]', 'roads_infrastructure');
  await clickText('section[aria-labelledby="manage-title"] button', 'Assign');
  check(
    'assign department -> saved, shows who assigned it',
    await waitFor(`document.body.innerText.includes('Assigned by Priya Admin')`, 15000),
  );

  await click('[aria-label="Next status"] input[value="in_progress"]');
  await type('textarea[name="statusRemarks"]', 'Crew booked for Thursday morning.');
  await clickText('section[aria-labelledby="manage-title"] button', 'Start work');
  check(
    'pending -> in progress (no confirmation needed)',
    await waitFor(
      `document.querySelector('section[aria-labelledby="manage-title"]')?.innerText.includes('Mark resolved')`,
      15000,
    ),
  );
  check(
    'status change with remarks is in history with admin name',
    await waitFor(
      `document.body.innerText.includes('Crew booked for Thursday morning.') && document.body.innerText.includes('Priya Admin (admin)')`,
    ),
  );
  check(
    'in progress offers exactly Mark resolved + Reject',
    JSON.stringify(
      await js(
        `[...document.querySelectorAll('[aria-label="Next status"] input')].map(i => i.value)`,
      ),
    ) === '["resolved","rejected"]',
  );

  await click('[aria-label="Next status"] input[value="resolved"]');
  await type('textarea[name="statusRemarks"]', 'Pothole filled and road resurfaced.');
  await clickText('section[aria-labelledby="manage-title"] button', 'Mark resolved');
  check(
    'resolving asks for confirmation first',
    await waitFor(
      `document.querySelector('dialog[open]')?.innerText.includes('Mark this complaint as resolved?')`,
    ),
  );
  check(
    'no request sent before confirming',
    (await apiGet(`/complaints/${idPhoto}`)).body.data.complaint.status === 'in_progress',
  );
  await clickText('dialog[open] button', 'Go back');
  check(
    '"Go back" cancels',
    (await waitFor(`!document.querySelector('dialog[open]')`)) &&
      (await apiGet(`/complaints/${idPhoto}`)).body.data.complaint.status === 'in_progress',
  );
  await clickText('section[aria-labelledby="manage-title"] button', 'Mark resolved');
  await waitFor(`document.querySelector('dialog[open]')`);
  await clickText('dialog[open] button', 'Mark resolved');
  check(
    'confirmed -> resolved, panel shows closed state',
    await waitFor(
      `document.querySelector('section[aria-labelledby="manage-title"]')?.innerText.includes('This complaint is closed')`,
      15000,
    ),
  );
  check(
    'closed complaint cannot be reassigned',
    (await panelText()).includes("Closed complaints can't be reassigned."),
  );
  await shot('1440-admin-detail-resolved');

  section('Reject requires remarks + confirmation');
  await page.goto(`${BASE}/admin/complaints/${idReject}`);
  await waitFor(`document.querySelector('[aria-label="Next status"]')`);
  await click('[aria-label="Next status"] input[value="rejected"]');
  await clickText('section[aria-labelledby="manage-title"] button', 'Reject');
  check(
    'reject without remarks is blocked in the UI',
    (await waitFor(`document.body.innerText.includes('Remarks are required when rejecting')`)) &&
      !(await js(`!!document.querySelector('dialog[open]')`)),
  );
  await type(
    'textarea[name="statusRemarks"]',
    'Duplicate of an existing market report, already scheduled.',
  );
  await clickText('section[aria-labelledby="manage-title"] button', 'Reject');
  check(
    'confirmation dialog shows the remarks',
    await waitFor(
      `document.querySelector('dialog[open]')?.innerText.includes('Duplicate of an existing market report')`,
    ),
  );
  await shot('1440-admin-reject-confirm');
  await clickText('dialog[open] button', 'Reject complaint');
  check(
    'rejected',
    await waitFor(
      `document.querySelector('section[aria-labelledby="manage-title"]')?.innerText.includes('This complaint is closed')`,
      15000,
    ),
  );

  section('Remarks editor');
  await page.goto(`${BASE}/admin/complaints/${idOther}`);
  await waitFor(`document.querySelector('textarea[name="adminRemarks"]')`);
  await type('textarea[name="adminRemarks"]', 'Inspection team visiting this week.');
  await clickText('section[aria-labelledby="manage-title"] button', 'Save remarks');
  check(
    'remarks saved with who/when',
    await waitFor(`document.body.innerText.includes('Updated by Priya Admin')`, 15000),
  );

  /* ---------------------------------------------------------------- */
  section('Concurrent change by another admin (409 handling)');
  await page.goto(`${BASE}/admin/complaints/${idRace}`);
  await waitFor(`document.querySelector('[aria-label="Next status"]')`);
  console.log('  ' + fixtures('force-resolve', idRace));
  await click('[aria-label="Next status"] input[value="in_progress"]');
  await clickText('section[aria-labelledby="manage-title"] button', 'Start work');
  check(
    'stale action is rejected and explained',
    await waitFor(`document.body.innerText.includes('was changed by someone else')`, 15000),
  );
  check(
    'page reloads the latest version (resolved, closed)',
    await waitFor(
      `document.querySelector('section[aria-labelledby="manage-title"]')?.innerText.includes('This complaint is closed')`,
      15000,
    ),
  );
  check(
    'server state is the other admin\u2019s (resolved), not overwritten',
    (await apiGet(`/complaints/${idRace}`)).body.data.complaint.status === 'resolved',
  );
  await shot('1440-admin-conflict');

  section('Overlapping requests cannot overwrite newer state');
  // The server answers a reload with the *old* complaint, but the browser
  // receives that answer only after a newer remarks update has completed.
  let releaseStale;
  interceptRule = (req) =>
    req.method === 'GET'
      ? {
          hold: (go) => {
            releaseStale = go;
          },
        }
      : null;
  await page.send('Fetch.enable', {
    patterns: [{ urlPattern: `*/api/complaints/${idRace}`, requestStage: 'Response' }],
  });
  await clickText('button', 'Reload');
  for (let i = 0; i < 50 && !releaseStale; i++) await sleep(100);
  check('reload response (old data) is being held', typeof releaseStale === 'function');
  await type(
    'textarea[name="adminRemarks"]',
    'Newer remark saved while an old read was in flight.',
  );
  await clickText('section[aria-labelledby="manage-title"] button', 'Save remarks');
  check(
    'newer remark shown',
    await waitFor(
      `document.querySelector('textarea[name="adminRemarks"]')?.value === 'Newer remark saved while an old read was in flight.' && document.body.innerText.includes('Updated by Priya Admin')`,
      15000,
    ),
  );
  releaseStale?.();
  await sleep(1000);
  await stopIntercept();
  check(
    'the late, older response did not overwrite it',
    (await js(`document.querySelector('textarea[name="adminRemarks"]').value`)) ===
      'Newer remark saved while an old read was in flight.',
  );

  section('Single-flight lock: other actions disabled while one is saving');
  await page.goto(`${BASE}/admin/complaints/${idOther}`);
  await waitFor(`document.querySelector('[aria-label="Next status"]')`);
  let releasePatch;
  await intercept((req) =>
    req.method === 'PATCH'
      ? {
          hold: (go) => {
            releasePatch = go;
          },
        }
      : null,
  );
  await selectValue('select[aria-label="Department"]', 'drainage');
  await clickText('section[aria-labelledby="manage-title"] button', 'Assign');
  await sleep(300);
  const lockedWhileSaving = await js(`(() => {
    const panel = document.querySelector('section[aria-labelledby="manage-title"]');
    const remarks = panel.querySelector('textarea[name="adminRemarks"]');
    const radios = [...panel.querySelectorAll('[aria-label="Next status"] input')];
    return remarks.disabled && radios.every(r => r.disabled) && panel.innerText.includes('Saving');
  })()`);
  check(
    'while assigning: status + remarks controls are disabled, "Saving…" shown',
    lockedWhileSaving,
  );
  releasePatch?.();
  await stopIntercept();
  check(
    'assignment completes after release',
    await waitFor(`document.body.innerText.includes('Assigned by Priya Admin')`, 15000),
  );

  /* ---------------------------------------------------------------- */
  section('Overview + analytics after the lifecycle');
  await page.goto(`${BASE}/admin`);
  await waitFor(`document.querySelector('[data-kpi="total"]')?.textContent === '4'`);
  const after = (await apiGet('/admin/stats')).body.data.stats;
  check(
    'stats: 1 pending, 0 in progress, 2 resolved, 1 rejected',
    JSON.stringify(after.byStatus) ===
      JSON.stringify({ pending: 1, in_progress: 0, resolved: 2, rejected: 1 }),
    after.byStatus,
  );
  check(
    'KPI cards updated',
    (await kpi('resolved')) === '2' &&
      (await kpi('rejected')) === '1' &&
      (await kpi('pending')) === '1',
  );
  check(
    'resolution rate = 2/4 = 50%',
    (await kpi('rate')) === '50%' && after.resolutionRate === 0.5,
    await kpi('rate'),
  );
  await shot('1440-admin-overview');

  await page.send('Emulation.setTimezoneOverride', { timezoneId: 'America/New_York' });
  const analyticsRequests = [];
  page.on((msg) => {
    if (
      msg.method === 'Network.requestWillBeSent' &&
      msg.params.request.url.includes('/api/admin/analytics')
    )
      analyticsRequests.push(msg.params.request.url);
  });
  await page.send('Network.enable');
  await page.goto(`${BASE}/admin/analytics`);
  await waitFor(`document.querySelector('[data-analytics-kpi="Submitted"]')`);
  check(
    "browser's time zone is sent to the API",
    analyticsRequests.some((u) => u.includes('tz=America%2FNew_York')),
    analyticsRequests.at(-1),
  );
  check('range note shows the time zone', (await text()).includes('America/New_York'));
  const lastUrl = new URL(analyticsRequests.at(-1));
  const apiA = (await apiGet(`/admin/analytics${lastUrl.search}`)).body.data.analytics;
  const kpiA = async (label) =>
    js(`document.querySelector('[data-analytics-kpi="${label}"]').textContent.trim()`);
  check(
    'Submitted KPI matches the API (4)',
    (await kpiA('Submitted')) === String(apiA.totals.submitted) && apiA.totals.submitted === 4,
  );
  check('Open KPI = pending + in progress, rejected excluded (1)', (await kpiA('Open')) === '1');
  check(
    'resolution time is real (2 resolved)',
    apiA.resolution.count === 2 && (await kpiA('Avg. time to resolve')) !== 'N/A',
  );
  check(
    'category chart data sums to submitted',
    apiA.byCategory.reduce((s, r) => s + r.total, 0) === 4,
  );
  check(
    'department workload: roads 1 resolved, drainage 1 open, unassigned 2',
    (() => {
      const by = Object.fromEntries(apiA.byDepartment.map((r) => [r.department, r]));
      return (
        by.roads_infrastructure.resolved === 1 &&
        by.drainage.open === 1 &&
        by.unassigned.total === 2
      );
    })(),
    apiA.byDepartment,
  );
  check(
    'charts rendered (trend, donut, two bar charts)',
    (await js(`document.querySelectorAll('main svg.recharts-surface').length`)) >= 4,
  );
  await clickText('summary', 'View data');
  check(
    '"View data" reveals an accessible table',
    await js(`!!document.querySelector('details[open] table th[scope="row"]')`),
  );
  await clickText('button', '7 days');
  check(
    'preset updates URL and refetches',
    (await waitFor(`location.search === '?range=7d'`)) &&
      (await waitFor(`document.body.innerText.includes('Complaints submitted')`)),
  );
  await page.goto(`${BASE}/admin/analytics?range=custom&from=2020-01-01&to=2020-01-31`);
  check(
    'empty range shows an empty state, N/A resolution times',
    (await waitFor(`document.body.innerText.includes('No complaints in this range')`)) &&
      (await kpiA('Avg. time to resolve')) === 'N/A',
  );
  await page.send('Emulation.setTimezoneOverride', { timezoneId: '' }).catch(() => {});

  /* ---------------------------------------------------------------- */
  section('Citizen sees the outcome');
  check('admin logs out', await logout());
  check('citizen logs back in', await login(citizen, '/dashboard'));
  await page.goto(`${BASE}/dashboard/complaints/${idPhoto}`);
  await waitFor(`document.querySelector('ol[aria-label="Complaint history"]')`);
  const ct = await text();
  check(
    'citizen sees Resolved with the admin remarks',
    ct.includes('Resolved') &&
      ct.includes('Pothole filled and road resurfaced.') &&
      ct.includes('Crew booked for Thursday morning.'),
  );
  check(
    'citizen sees "Municipal team", never the admin name',
    ct.includes('Municipal team') && !ct.includes('Priya Admin'),
  );
  const citizenApi = (await apiGet(`/complaints/my/${idPhoto}`)).body.data.complaint;
  check(
    'citizen API still hides admin identities and internal fields',
    !('assignedBy' in citizenApi) &&
      !('imagePublicId' in citizenApi) &&
      citizenApi.statusHistory.every((e) => !('changedBy' in e)),
  );
  await page.goto(`${BASE}/dashboard/complaints/${idReject}`);
  check(
    'citizen sees the rejection reason',
    await waitFor(`document.body.innerText.includes('Duplicate of an existing market report')`),
  );
  check(
    "citizen still can't open citizen 2's complaint",
    (await apiGet(`/complaints/my/${idOther}`)).status === 404,
  );
  check('citizen logs out', await logout());

  /* ---------------------------------------------------------------- */
  section('Screenshots at every breakpoint');
  check('admin logs in again', await login(admin, '/admin'));
  for (const [w, hgt, mobile] of [
    [1440, 900, false],
    [1024, 768, false],
    [768, 1024, true],
    [390, 844, true],
  ]) {
    await page.viewport(w, hgt, mobile);
    for (const [name, url, ready] of [
      [
        'overview',
        '/admin',
        `document.querySelector('[data-kpi="total"]') && document.querySelector('section[aria-labelledby="trend-title"] svg')`,
      ],
      ['complaints', '/admin/complaints', `document.body.innerText.includes('of 4')`],
      [
        'detail',
        `/admin/complaints/${idOther}`,
        `document.querySelector('section[aria-labelledby="manage-title"]')`,
      ],
      [
        'analytics',
        '/admin/analytics',
        `document.querySelectorAll('main svg.recharts-surface').length >= 4`,
      ],
    ]) {
      await page.goto(`${BASE}${url}`);
      await waitFor(ready, 15000);
      await sleep(1200);
      await shot(`${w}-admin-${name}`);
      if (name === 'analytics' || name === 'detail') {
        await js('scrollTo(0, document.documentElement.scrollHeight)');
        await sleep(600);
        await shot(`${w}-admin-${name}-bottom`);
      }
    }
    const overflow = await js('document.documentElement.scrollWidth - innerWidth');
    check(`no horizontal overflow at ${w}px`, overflow <= 0, overflow);
  }
  await page.viewport(390, 844, true);
  await page.goto(`${BASE}/admin`);
  await click('[data-app-menu-toggle]');
  check(
    'mobile drawer has the admin navigation',
    await waitFor(
      `document.getElementById('app-drawer').open && document.querySelector('#app-drawer nav[aria-label="Admin"]')?.innerText.includes('Analytics')`,
    ),
  );
  await sleep(500);
  await shot('390-admin-drawer');
  await h.key('Escape');

  section('Console');
  const relevant = page.problems.filter((p) => !/status of (40[0-9]|409|422)/.test(p));
  check('no unexpected console errors or exceptions', relevant.length === 0, relevant);
  console.log(
    `  (ignored ${page.problems.length - relevant.length} expected logs from deliberate error responses)`,
  );
} catch (err) {
  failed++;
  console.error('Admin E2E crashed:', err);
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
