/**
 * Shared helpers for smoke scripts: a tiny check/report harness, a JSON +
 * multipart HTTP client, test images, and a way to start an API server in a
 * child process with custom environment variables.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/* ------------------------------- reporting ------------------------------- */

let passed = 0;
let failed = 0;

export function check(name: string, condition: boolean, info?: unknown) {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`, info === undefined ? '' : JSON.stringify(info).slice(0, 600));
  }
}

export function section(title: string) {
  console.log(`\n${title}`);
}

export function recordCrash(err: unknown) {
  failed++;
  console.error('Smoke test crashed:', err instanceof Error ? (err.stack ?? err.message) : err);
}

export function summary(): number {
  console.log(`\n${passed} passed, ${failed} failed`);
  return failed === 0 ? 0 : 1;
}

/* --------------------------------- http ---------------------------------- */

export interface ApiBody {
  success: boolean;
  data?: Record<string, unknown> & {
    token?: string;
    complaint?: Record<string, unknown>;
    complaints?: Record<string, unknown>[];
  };
  meta?: { page: number; limit: number; total: number; totalPages: number };
  message?: string;
  error?: { code: string; message: string; details?: unknown };
}

export interface ApiResult {
  status: number;
  body: ApiBody;
  raw: string;
}

export async function request(
  base: string,
  method: string,
  urlPath: string,
  options: { json?: unknown; form?: FormData; token?: string } = {},
): Promise<ApiResult> {
  const headers: Record<string, string> = {};
  let body: string | FormData | undefined;
  if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.json);
  } else if (options.form) {
    body = options.form; // fetch sets the multipart boundary itself
  }
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const res = await fetch(`${base}${urlPath}`, { method, headers, body });
  const raw = await res.text();
  let parsed: ApiBody;
  try {
    parsed = JSON.parse(raw) as ApiBody;
  } catch {
    parsed = { success: false, error: { code: 'NON_JSON', message: raw.slice(0, 200) } };
  }
  return { status: res.status, body: parsed, raw };
}

/* -------------------------------- images --------------------------------- */

/** A valid 1x1 PNG. */
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export function imageBlob(buffer: Buffer, type: string) {
  return new Blob([new Uint8Array(buffer)], { type });
}

/* ---------------------------- child API server ---------------------------- */

export interface ChildServer {
  base: string;
  logs: () => string;
  stop: () => Promise<void>;
}

/**
 * Start `src/server.ts` in a child process with extra env vars, wait until
 * /api/health answers, and capture its output (so tests can assert that no
 * secrets were logged).
 *
 * Avoid ports on the Fetch spec's blocked list (e.g. 5060/5061 SIP):
 * Node's fetch refuses them with "bad port".
 */
export async function startServer(port: number, extraEnv: Record<string, string>) {
  let output = '';
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: SERVER_DIR,
    env: { ...process.env, PORT: String(port), ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout?.on('data', (chunk: Buffer) => (output += chunk.toString()));
  child.stderr?.on('data', (chunk: Buffer) => (output += chunk.toString()));

  const base = `http://localhost:${port}/api`;
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (child.exitCode !== null) {
      throw new Error(`Server on :${port} exited early:\n${output}`);
    }
    try {
      const res = await fetch(`${base}/health`);
      if (res.ok) break;
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) {
      child.kill();
      throw new Error(`Server on :${port} did not become healthy:\n${output}`);
    }
    await new Promise((r) => setTimeout(r, 300));
  }

  const server: ChildServer = {
    base,
    logs: () => output,
    stop: () =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once('exit', () => resolve());
        child.kill();
      }),
  };
  return server;
}
