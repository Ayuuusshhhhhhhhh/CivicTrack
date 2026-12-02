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

/** Text stored in the test EXIF "Make" tag, easy to search for in downloaded bytes. */
export const EXIF_PROBE = 'CivicTrackExifProbe';

/**
 * Insert an EXIF (APP1) block with a camera Make and GPS coordinates
 * (20°17'42"N 85°49'12"E) right after a JPEG's SOI marker, the way phone
 * cameras store location. Used to check that stored photos are stripped.
 */
export function withExifGps(jpeg: Buffer): Buffer {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('not a JPEG');
  const tiff = Buffer.alloc(160);
  let o = 0;
  const u16 = (v: number) => (tiff.writeUInt16LE(v, o), (o += 2));
  const u32 = (v: number) => (tiff.writeUInt32LE(v, o), (o += 4));
  const entry = (tag: number, type: number, count: number, value: number) => {
    u16(tag);
    u16(type);
    u32(count);
    u32(value);
  };
  tiff.write('II', 0, 'ascii');
  o = 2;
  u16(0x2a);
  u32(8); // IFD0 offset
  // IFD0 (offset 8): Make, GPSInfo pointer
  u16(2);
  entry(0x010f, 2, EXIF_PROBE.length + 1, 92); // Make -> ASCII at 92
  entry(0x8825, 4, 1, 38); // GPS IFD at 38
  u32(0);
  // GPS IFD (offset 38)
  u16(4);
  entry(0x0001, 2, 2, 0x4e); // LatitudeRef "N" (inline)
  entry(0x0002, 5, 3, 112); // Latitude rationals at 112
  entry(0x0003, 2, 2, 0x45); // LongitudeRef "E" (inline)
  entry(0x0004, 5, 3, 136); // Longitude rationals at 136
  u32(0);
  tiff.write(`${EXIF_PROBE}\0`, 92, 'ascii');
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

/** True if a downloaded image still carries EXIF or the probe text. */
export function hasExifMetadata(image: Buffer): boolean {
  return image.includes(Buffer.from('Exif\0\0', 'binary')) || image.includes(EXIF_PROBE);
}

/** Stored public ID for a complaint photo: <test folder>/complaints/<complaintId>-<16 random chars>. */
export function publicIdPattern(complaintId: string): RegExp {
  return new RegExp(`^civictrack-smoke/complaints/${complaintId}-[A-Za-z0-9_-]{16}$`);
}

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
  // Loaded lazily: this file must not pull in src/ before testEnv has run.
  const { isolatedChildEnv } = await import('../support/isolation.js');
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    cwd: SERVER_DIR,
    env: isolatedChildEnv({ ...extraEnv, PORT: String(port) }),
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
