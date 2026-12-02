/**
 * Dev-only visual + behaviour checker. Drives a local headless Chrome over
 * the DevTools Protocol using Node's built-in WebSocket (no dependencies).
 *
 *   node client/scripts/browser-check.mjs <outDir> [baseUrl]
 *
 * Takes screenshots of each page at several breakpoints and reports every
 * console error / uncaught exception. Screenshots go to <outDir>, outside
 * the repo.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const outDir = process.argv[2] ?? path.join(tmpdir(), 'civictrack-shots');
const base = process.argv[3] ?? 'http://localhost:5173';
mkdirSync(outDir, { recursive: true });

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
if (!CHROME) throw new Error('No Chrome/Edge found');

/** Chrome processes started by this script, closed when the process exits. */
const launched = new Set();
process.on('exit', () => {
  for (const proc of launched) if (proc.exitCode === null) proc.kill();
});

export async function launch(port = Number(process.env.E2E_DEVTOOLS_PORT) || 9333) {
  // The profile directory carries a run tag (set by scripts/run-e2e.mjs), so
  // the runner can find and close exactly the browsers this run started,
  // and nothing else, if a suite crashes before page.close().
  const tag = process.env.E2E_RUN_TAG ?? 'manual';
  const profile = path.join(tmpdir(), `ct-chrome-${tag}-${port}-${Date.now()}`);
  const proc = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  launched.add(proc);
  proc.once('exit', () => launched.delete(proc));
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await new Promise((r) => setTimeout(r, 200));
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch {
      /* not up yet */
    }
  }
  if (!target) throw new Error('Chrome did not start');

  console.error('[check] chrome up');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners) fn(msg);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const msgId = ++id;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });

  const problems = [];
  listeners.push((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      problems.push(
        `exception: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`,
      );
    }
    if (
      msg.method === 'Runtime.consoleAPICalled' &&
      ['error', 'warning'].includes(msg.params.type)
    ) {
      problems.push(
        `console.${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`,
      );
    }
    if (msg.method === 'Log.entryAdded' && ['error', 'warning'].includes(msg.params.entry.level)) {
      problems.push(
        `log.${msg.params.entry.level}: ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`,
      );
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');

  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails)
      throw new Error(res.exceptionDetails.exception?.description ?? 'eval failed');
    return res.result.value;
  };

  const page = {
    send,
    evaluate,
    problems,
    on: (fn) => listeners.push(fn),
    async viewport(width, height, mobile = false, reducedMotion = false) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: mobile ? 2 : 1,
        mobile,
      });
      await send('Emulation.setEmulatedMedia', {
        features: [
          { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' },
        ],
      });
    },
    async goto(url) {
      const loaded = new Promise((resolve) => {
        const fn = (msg) => msg.method === 'Page.loadEventFired' && resolve();
        listeners.push(fn);
      });
      await send('Page.navigate', { url });
      // Don't hang forever if the load event never arrives.
      await Promise.race([loaded, new Promise((r) => setTimeout(r, 15000))]);
      await new Promise((r) => setTimeout(r, 600));
    },
    /** Scroll through the page so scroll-triggered reveals fire, then return to top. */
    async revealAll() {
      await evaluate(`(async () => {
        document.documentElement.style.scrollBehavior = 'auto';
        const h = document.documentElement.scrollHeight;
        for (let y = 0; y <= h; y += Math.round(innerHeight * 0.6)) {
          scrollTo(0, y); await new Promise(r => setTimeout(r, 120));
        }
        scrollTo(0, 0); await new Promise(r => setTimeout(r, 300));
      })()`);
      await new Promise((r) => setTimeout(r, 1800));
    },
    async screenshot(file, { fullPage = false } = {}) {
      const params = { format: 'png' };
      if (fullPage) {
        const { cssContentSize } = await send('Page.getLayoutMetrics');
        params.captureBeyondViewport = true;
        params.clip = {
          x: 0,
          y: 0,
          width: cssContentSize.width,
          height: Math.min(cssContentSize.height, 16000),
          scale: 1,
        };
      }
      const { data } = await send('Page.captureScreenshot', params);
      writeFileSync(path.join(outDir, file), Buffer.from(data, 'base64'));
      return path.join(outDir, file);
    },
    async close() {
      ws.close();
      proc.kill();
    },
  };
  return page;
}

// Run directly: screenshot set. A fresh browser per breakpoint keeps
// captures independent; long pages are captured as viewport-sized
// segments while scrolling (more reliable than one giant capture).
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const only = process.argv[4]?.split(',');
  const breakpoints = [
    { name: '1440', w: 1440, h: 900 },
    { name: '1024', w: 1024, h: 768 },
    { name: '768', w: 768, h: 1024, mobile: true },
    { name: '390', w: 390, h: 844, mobile: true },
  ].filter((bp) => !only || only.includes(bp.name));
  const pagesToShoot = (process.env.PAGES ?? 'landing,login,register').split(',');
  const allProblems = [];
  let port = 9333;
  for (const bp of breakpoints) {
    console.error(`[check] ${bp.name}px`);
    const page = await launch(port++);
    await page.viewport(bp.w, bp.h, bp.mobile);
    if (pagesToShoot.includes('landing')) {
      await page.goto(`${base}/`);
      await new Promise((r) => setTimeout(r, 2400)); // hero entrance
      console.log(await page.screenshot(`${bp.name}-landing-00.png`));
      const height = await page.evaluate('document.documentElement.scrollHeight');
      await page.evaluate("document.documentElement.style.scrollBehavior='auto'");
      let n = 1;
      for (let y = bp.h; y < height; y += bp.h) {
        await page.evaluate(`scrollTo(0, ${y})`);
        await new Promise((r) => setTimeout(r, 1700)); // reveals + counters
        console.log(
          await page.screenshot(`${bp.name}-landing-${String(n++).padStart(2, '0')}.png`),
        );
      }
    }
    for (const p of ['login', 'register'].filter((x) => pagesToShoot.includes(x))) {
      await page.goto(`${base}/${p}`);
      await new Promise((r) => setTimeout(r, 1200));
      console.log(await page.screenshot(`${bp.name}-${p}.png`));
    }
    allProblems.push(...page.problems.map((p) => `[${bp.name}] ${p}`));
    await page.close();
  }
  console.log(`\nConsole problems: ${allProblems.length}`);
  for (const p of allProblems) console.log('  ' + p);
  process.exit(0);
}
