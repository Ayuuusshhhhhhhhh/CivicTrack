/**
 * Browser end-to-end runner, on ISOLATED test data only.
 *
 *   npm run test:e2e                       all suites
 *   npm run test:e2e -- citizen admin      selected suites
 *   npm run test:e2e -- --shots <dir>      also choose the screenshot folder
 *   npm run test:e2e -- --prod             production mode (see below)
 *
 * Production mode builds both apps first, then runs the compiled API
 * (`node dist/server.js`, NODE_ENV=production, trust proxy on) and serves
 * the production client build with the same rewrite and headers as
 * client/vercel.json (scripts/serve-dist.mjs). The app calls the API
 * cross-origin through VITE_API_URL, so CORS and the CSP are exercised
 * exactly as on Vercel + Render.
 *
 * For every suite it:
 *   1. starts a fresh API (port 5090) on civictrack_smoke + civictrack-smoke
 *      (a fresh process also means fresh in-memory rate-limit counters),
 *   2. waits until /api/health reports the database as connected,
 *   3. runs the suite against a dedicated Vite server (port 5190) that
 *      proxies /api to that API,
 *   4. stops the API.
 * The suites themselves wipe the test database first and verify, before
 * writing anything, that the API really uses it (client/scripts/lib/e2e-env.mjs).
 *
 * Cleanup only touches what this run started: the process trees of the
 * API and Vite children it spawned (by PID), and Chrome instances whose
 * profile directory contains this run's unique tag. Your own dev servers,
 * browsers and other Node processes are never stopped. If the dedicated
 * ports are already in use, the run stops instead of killing anything.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverDir = path.join(root, 'server');
const clientDir = path.join(root, 'client');
const API_PORT = 5090;
const WEB_PORT = 5190;
const WEB = `http://localhost:${WEB_PORT}`;
const RUN_TAG = `e2e${Date.now().toString(36)}`;

const SUITES = {
  phase4: { file: 'e2e-check.mjs', devtools: 9400 },
  citizen: { file: 'citizen-e2e.mjs', devtools: 9450 },
  admin: { file: 'admin-e2e.mjs', devtools: 9470 },
  a11y: { file: 'a11y-check.mjs', devtools: 9490 },
  demo: { file: 'demo-e2e.mjs', devtools: 9520 },
  // Not part of the default run: regenerates the README screenshots.
  screenshots: { file: 'readme-screenshots.mjs', devtools: 9530, optional: true },
  // Production mode only: the live-site verification against the local stack.
  verify: { file: 'verify-local.mjs', devtools: 9540, optional: true },
};

const args = process.argv.slice(2);
const shotsIndex = args.indexOf('--shots');
const shotsRoot =
  shotsIndex >= 0 ? path.resolve(args[shotsIndex + 1]) : path.join(tmpdir(), `ct-e2e-${RUN_TAG}`);
const selected = args.filter(
  (a, i) => !a.startsWith('--') && (shotsIndex < 0 || i !== shotsIndex + 1),
);
const suites = selected.length
  ? selected
  : Object.keys(SUITES).filter((name) => !SUITES[name].optional);
const PROD = args.includes('--prod');
const prodClientDir = path.join(tmpdir(), `ct-prod-client-${RUN_TAG}`);
for (const name of suites) {
  if (!SUITES[name]) {
    console.error(`Unknown suite "${name}". Choose from: ${Object.keys(SUITES).join(', ')}`);
    process.exit(2);
  }
}

/* ------------------------------ process control ------------------------------ */

const children = new Set();

function start(label, command, commandArgs, options) {
  const child = spawn(command, commandArgs, {
    ...options,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let log = '';
  const keep = (chunk) => {
    log = (log + chunk.toString()).slice(-20_000);
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  children.add(child);
  child.once('exit', () => children.delete(child));
  return { child, label, log: () => log };
}

/** Stop a child we spawned, including any processes it started itself. */
async function stop(proc) {
  const { child } = proc;
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  if (process.platform === 'win32') {
    // /T: this PID and its descendants only.
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
  await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
}

/** Close Chrome instances started during this run (matched by the unique run tag). */
function closeTaggedBrowsers() {
  const marker = `ct-chrome-${RUN_TAG}-`;
  if (process.platform === 'win32') {
    spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | ` +
          `Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${marker}') } | ` +
          `ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
      ],
      { stdio: 'ignore' },
    );
  } else {
    spawnSync('pkill', ['-f', marker], { stdio: 'ignore' });
  }
}

let cleaningUp = false;
async function cleanupAll() {
  if (cleaningUp) return;
  cleaningUp = true;
  for (const child of [...children]) await stop({ child });
  closeTaggedBrowsers();
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    console.log(`\n${signal}: stopping test servers...`);
    await cleanupAll();
    process.exit(130);
  });
}

/* --------------------------------- helpers --------------------------------- */

async function isListening(url) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
}

async function waitFor(label, check, proc, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (proc && proc.child.exitCode !== null) {
      throw new Error(`${label} exited early:\n${proc.log()}`);
    }
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${label} not ready after ${timeoutMs / 1000}s:\n${proc?.log() ?? ''}`);
}

/** Ready = the API answers through the Vite proxy AND reports the test database connected. */
async function apiReady() {
  try {
    const res = await fetch(`${WEB}/api/health`, { signal: AbortSignal.timeout(3000) });
    const body = await res.json();
    return res.status === 200 && body?.data?.database === 'connected';
  } catch {
    return false;
  }
}

function startApi() {
  const entry = PROD ? ['dist/server.js'] : ['--import', 'tsx', 'src/server.ts'];
  return start('API', process.execPath, entry, {
    cwd: serverDir,
    env: {
      ...process.env,
      NODE_ENV: PROD ? 'production' : 'development',
      TRUST_PROXY_HOPS: '1',
      PORT: String(API_PORT),
      CLIENT_URL: WEB,
      // Isolation: these two always win over anything in server/.env.
      MONGODB_DB_NAME: 'civictrack_smoke',
      CLOUDINARY_FOLDER: 'civictrack-smoke',
    },
  });
}

function runSuite(name) {
  const { file, devtools } = SUITES[name];
  const shots = path.join(shotsRoot, name);
  mkdirSync(shots, { recursive: true });
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(clientDir, 'scripts', file), shots], {
      cwd: root,
      stdio: 'inherit',
      env: {
        ...process.env,
        E2E_BASE_URL: WEB,
        E2E_RUN_TAG: RUN_TAG,
        E2E_DEVTOOLS_PORT: String(devtools),
        E2E_PROD: PROD ? '1' : '',
      },
    });
    children.add(child);
    child.once('exit', (code) => {
      children.delete(child);
      resolve(code ?? 1);
    });
  });
}

/* ----------------------------------- main ----------------------------------- */

const results = [];
let vite;
try {
  for (const [label, port] of [
    ['API', API_PORT],
    ['Vite', WEB_PORT],
  ]) {
    if (await isListening(`http://localhost:${port}/`)) {
      throw new Error(
        `Port ${port} (${label}) is already in use. Stop whatever is using it; ` +
          'this runner never stops processes it did not start.',
      );
    }
  }

  console.log(
    `[e2e] run ${RUN_TAG}${PROD ? ' (production mode)' : ''}, screenshots in ${shotsRoot}`,
  );
  if (PROD) {
    console.log('[e2e] building the API and the client...');
    const build = (cmd, cmdArgs, options) => {
      const r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', shell: false, ...options });
      if (r.status !== 0) throw new Error(`build failed: ${cmdArgs.join(' ')}`);
    };
    build(
      process.execPath,
      [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.build.json'],
      {
        cwd: serverDir,
      },
    );
    build(
      process.execPath,
      [
        path.join(root, 'node_modules/vite/bin/vite.js'),
        'build',
        '--outDir',
        prodClientDir,
        '--emptyOutDir',
        '--logLevel',
        'warn',
      ],
      { cwd: clientDir, env: { ...process.env, VITE_API_URL: `http://localhost:${API_PORT}/api` } },
    );
    vite = start(
      'Web',
      process.execPath,
      [
        path.join(root, 'scripts/serve-dist.mjs'),
        '--dir',
        prodClientDir,
        '--port',
        String(WEB_PORT),
        '--api',
        `http://localhost:${API_PORT}`,
      ],
      { cwd: root },
    );
  } else {
    vite = start(
      'Vite',
      process.execPath,
      [
        path.join(root, 'node_modules/vite/bin/vite.js'),
        '--port',
        String(WEB_PORT),
        '--strictPort',
      ],
      {
        cwd: clientDir,
        env: { ...process.env, VITE_API_PROXY_TARGET: `http://localhost:${API_PORT}` },
      },
    );
  }
  await waitFor('Vite', () => isListening(WEB), vite);

  for (const name of suites) {
    console.log(`\n[e2e] ===== ${name}: starting a fresh API on civictrack_smoke =====`);
    const api = startApi();
    const t0 = Date.now();
    try {
      await waitFor('API', apiReady, api);
      console.log(`[e2e] API ready in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      const code = await runSuite(name);
      results.push({ name, ok: code === 0 });
    } catch (err) {
      console.error(`[e2e] ${name} could not run: ${err.message}`);
      results.push({ name, ok: false });
    } finally {
      await stop(api);
      closeTaggedBrowsers();
    }
  }
} catch (err) {
  console.error(`[e2e] ${err.message}`);
  results.push({ name: 'setup', ok: false });
} finally {
  if (vite) await stop(vite);
  await cleanupAll();
  if (PROD) rmSync(prodClientDir, { recursive: true, force: true });
}

console.log('\n[e2e] Summary');
for (const r of results) console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
process.exit(results.length > 0 && results.every((r) => r.ok) ? 0 : 1);
