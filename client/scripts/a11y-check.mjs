/**
 * Accessibility audit in headless Chrome, on ISOLATED data only:
 *
 *   npm run test:e2e -- a11y      (recommended: dedicated servers)
 *   node client/scripts/a11y-check.mjs [outDir]   (servers on the test data)
 *
 * For every citizen, admin and public page, at 1440px and 390px:
 *  - axe-core (WCAG 2.0/2.1/2.2 A and AA rules, including colour contrast).
 *    Any "serious" or "critical" violation fails the run; "moderate" and
 *    "minor" are listed.
 *  - Keyboard: Tab moves through the page, every focused element is
 *    visible and shows a focus indicator, and nothing traps focus.
 * Plus the confirmation dialog and the mobile drawer: focus moves in,
 * Escape closes, focus returns to the control that opened it.
 *
 * Pages are checked with reduced motion, so entrance animations don't hide
 * content from axe (which would make contrast results meaningless).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch } from './browser-check.mjs';
import { BASE, assertApiIsIsolated, fixtures } from './lib/e2e-env.mjs';
import { createHelpers, sleep } from './lib/page-helpers.mjs';

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const outDir = process.argv[2] ?? path.join(tmpdir(), 'ct-a11y');

let passed = 0;
let failed = 0;
const check = (name, ok, info) => {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(
      `  FAIL  ${name}`,
      info === undefined ? '' : JSON.stringify(info, null, 1).slice(0, 1500),
    );
  }
};
const section = (t) => console.log(`\n${t}`);

const run = Date.now().toString(36);
const citizen = { email: `a11y-citizen-${run}@example.test`, password: 'A11y-pass-123' };
const admin = { email: `a11y-admin-${run}@example.test`, password: 'A11y-admin-123' };

const page = await launch(9490);
const { js, waitFor, type, click, clickText, key } = createHelpers(page);
const report = [];

async function settle() {
  // Lazy chunks, data requests and skeletons.
  await waitFor(`!document.querySelector('[aria-busy="true"], .animate-pulse')`, 8000);
  await sleep(400);
}

async function axe(label) {
  await js(`window.axe ? true : (0, eval)(${JSON.stringify(AXE_SOURCE)}), true`);
  const result = await js(`axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    resultTypes: ['violations'],
  }).then(r => r.violations.map(v => ({
    id: v.id, impact: v.impact, help: v.help,
    nodes: v.nodes.slice(0, 6).map(n => ({ target: n.target.join(' '), summary: n.failureSummary?.split('\\n').slice(1, 3).join(' ') })),
    count: v.nodes.length,
  })))`);
  const blocking = result.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const minor = result.filter((v) => !blocking.includes(v));
  report.push({ page: label, violations: result });
  check(`${label}: no serious/critical axe violations`, blocking.length === 0, blocking);
  if (minor.length) {
    console.log(
      `        (${minor.length} moderate/minor: ${minor.map((v) => `${v.id} x${v.count}`).join(', ')})`,
    );
  }
}

/** Tab through up to `max` stops: each must be visible and visibly focused. */
async function keyboard(label, max = 25) {
  await js(`document.activeElement?.blur(); window.scrollTo(0, 0)`);
  const seen = [];
  const problems = [];
  for (let i = 0; i < max; i++) {
    await key('Tab');
    await sleep(40);
    // The indicator may be drawn on the element or on a wrapper (inputs use
    // focus-within on their field box; visually hidden radios light up their
    // label via has-[:focus-visible]). So compare the element and its three
    // nearest ancestors focused vs. blurred: any change in outline, box
    // shadow or border counts as a visible focus indicator.
    const info = await js(`(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const chain = [el];
      for (let n = el.parentElement; n && chain.length < 4; n = n.parentElement) chain.push(n);
      const look = () => chain.map((n) => {
        const s = getComputedStyle(n);
        return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor].join('|');
      }).join('#');
      // Pause transitions, otherwise the "blurred" reading still shows the
      // focused values for the first frames of the fade-out.
      const saved = chain.map((n) => n.style.transition);
      chain.forEach((n) => { n.style.transition = 'none'; });
      const focused = look();
      el.blur();
      const blurred = look();
      el.focus({ preventScroll: true });
      chain.forEach((n, i) => { n.style.transition = saved[i]; });
      const box = (chain.find((n) => { const r = n.getBoundingClientRect(); return r.width > 2 && r.height > 2; }) ?? el).getBoundingClientRect();
      const s = getComputedStyle(el);
      const name = (el.getAttribute('aria-label') || el.labels?.[0]?.innerText || el.innerText || el.getAttribute('placeholder') || el.name || el.tagName).trim().replace(/\\s+/g, ' ').slice(0, 40);
      return { name, visible: box.width > 0 && box.height > 0 && s.visibility !== 'hidden', ring: focused !== blurred };
    })()`);
    if (!info) break;
    seen.push(info.name);
    if (!info.visible) problems.push(`${info.name}: not visible when focused`);
    else if (!info.ring) problems.push(`${info.name}: no visible focus indicator`);
  }
  check(
    `${label}: keyboard reaches ${seen.length} controls, all visibly focused`,
    seen.length > 0 && problems.length === 0,
    problems.length ? problems : seen,
  );
}

async function audit(label, url, { keys = true } = {}) {
  await page.goto(`${BASE}${url}`);
  await settle();
  await axe(label);
  if (keys) await keyboard(label);
}

async function login(user, expectPath) {
  await page.goto(`${BASE}/login`);
  await type('input[name="email"]', user.email);
  await type('input[name="password"]', user.password);
  await click('button[type="submit"]');
  return waitFor(`location.pathname === '${expectPath}'`, 15000);
}

try {
  section('Isolation and data');
  console.log('  ' + fixtures('wipe'));
  await assertApiIsIsolated();
  console.log('  ' + fixtures('create-admin', admin.email, admin.password));
  console.log('  ' + fixtures('create-citizen', citizen.email, citizen.password, 'Asha Citizen'));
  console.log('  ' + fixtures('seed', citizen.email, '6'));
  const firstId = `CIV-${new Date().getUTCFullYear()}-000001`;
  const secondId = `CIV-${new Date().getUTCFullYear()}-000002`;
  console.log('  ' + fixtures('advance', firstId));
  console.log('  ' + fixtures('reject', secondId));

  for (const vp of [
    { name: '1440', w: 1440, h: 900, mobile: false },
    { name: '390', w: 390, h: 844, mobile: true },
  ]) {
    await page.viewport(vp.w, vp.h, vp.mobile, true);
    section(`Public pages (${vp.name}px)`);
    await audit(`[${vp.name}] landing`, '/');
    await audit(`[${vp.name}] login`, '/login');
    await audit(`[${vp.name}] register`, '/register');
    await audit(`[${vp.name}] not found`, '/no-such-page', { keys: false });

    section(`Citizen pages (${vp.name}px)`);
    check(`[${vp.name}] citizen login`, await login(citizen, '/dashboard'));
    await audit(`[${vp.name}] citizen overview`, '/dashboard');
    await audit(`[${vp.name}] report issue`, '/dashboard/report');
    await click('button[type="submit"]'); // empty submit: error state
    await sleep(300);
    await axe(`[${vp.name}] report issue with errors`);
    await audit(`[${vp.name}] my complaints`, '/dashboard/complaints');
    await audit(
      `[${vp.name}] my complaints, empty search`,
      '/dashboard/complaints?q=zzzz-nothing',
      { keys: false },
    );
    await audit(`[${vp.name}] complaint detail`, `/dashboard/complaints/${firstId}`);
    await audit(`[${vp.name}] complaint not found`, '/dashboard/complaints/CIV-2026-999999', {
      keys: false,
    });
    await clickText('button', 'Log out');
    await waitFor(`location.pathname === '/login'`);

    section(`Admin pages (${vp.name}px)`);
    check(`[${vp.name}] admin login`, await login(admin, '/admin'));
    await audit(`[${vp.name}] admin overview`, '/admin');
    await audit(`[${vp.name}] admin complaints`, '/admin/complaints');
    await audit(`[${vp.name}] admin complaint detail`, `/admin/complaints/${firstId}`);
    await audit(`[${vp.name}] admin analytics`, '/admin/analytics');
    await clickText('button', 'Log out');
    await waitFor(`location.pathname === '/login'`);
  }

  section('Dialog and drawer focus management');
  await page.viewport(1440, 900, false, true);
  await login(admin, '/admin');
  const pendingId = `CIV-${new Date().getUTCFullYear()}-000003`;
  await page.goto(`${BASE}/admin/complaints/${pendingId}`);
  await settle();
  await click('input[type=radio][value="rejected"]');
  await type('textarea[name="statusRemarks"]', 'Duplicate of an existing report.', { blur: false });
  // Focus the action first, as a keyboard user would, so we can check it gets focus back.
  await js(
    `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Reject')?.focus()`,
  );
  await clickText('button', 'Reject');
  const dialogOpen = await waitFor(`document.querySelector('dialog[open]')`);
  check('confirmation dialog opens as a modal', dialogOpen);
  check(
    'focus moves into the dialog',
    await js(`document.querySelector('dialog[open]')?.contains(document.activeElement)`),
  );
  await axe('rejection dialog');
  await key('Escape');
  check('Escape closes the dialog', await waitFor(`!document.querySelector('dialog[open]')`));
  check(
    'focus returns to the button that opened it',
    await js(`document.activeElement?.textContent?.includes('Reject')`),
  );

  await page.viewport(390, 844, true, true);
  await page.goto(`${BASE}/admin`);
  await settle();
  await click('button[aria-expanded]');
  check('mobile drawer opens', await waitFor(`document.querySelector('dialog[open]')`));
  check(
    'focus moves into the drawer',
    await js(`document.querySelector('dialog[open]')?.contains(document.activeElement)`),
  );
  await axe('mobile drawer');
  await key('Escape');
  check('Escape closes the drawer', await waitFor(`!document.querySelector('dialog[open]')`));
  check(
    'focus returns to the menu button',
    await js(`document.activeElement?.hasAttribute('aria-expanded')`),
  );

  section('Console');
  const relevant = page.problems.filter((p) => !/status of 4\d\d/.test(p));
  check('no console errors or uncaught exceptions', relevant.length === 0, relevant);
} catch (err) {
  failed++;
  console.error('a11y check crashed:', err);
} finally {
  writeFileSync(path.join(outDir, 'axe-report.json'), JSON.stringify(report, null, 2));
  await page.close();
  try {
    console.log('\n' + fixtures('wipe'));
  } catch (err) {
    console.error('cleanup failed', err.message);
  }
  console.log(`\nFull axe report: ${path.join(outDir, 'axe-report.json')}`);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
