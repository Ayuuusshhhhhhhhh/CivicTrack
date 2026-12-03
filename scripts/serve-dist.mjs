/**
 * Serve a production client build the way Vercel will, for local testing:
 * the same SPA rewrite and response headers, read from client/vercel.json.
 *
 *   node scripts/serve-dist.mjs --dir client/dist --port 5190 [--api http://localhost:5090]
 *
 * --api additionally proxies /api/* to the API. The app itself never uses
 * it (its VITE_API_URL is absolute, so it calls the API cross-origin with
 * CORS, as in production); it's only for test helpers that call /api from
 * inside the page.
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => {
    if (arg.startsWith('--')) pairs.push([arg.slice(2), all[i + 1]]);
    return pairs;
  }, []),
);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.resolve(args.dir ?? path.join(root, 'client/dist'));
const port = Number(args.port ?? 5190);
const api = args.api ? new URL(args.api) : null;
const vercel = JSON.parse(readFileSync(path.join(root, 'client/vercel.json'), 'utf8'));

/** Vercel source patterns used here are "/(.*)", "/assets/(.*)" and exact paths. */
const toRegex = (source) =>
  new RegExp(
    `^${source
      .split('(.*)')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('(.*)')}$`,
  );
const headerRules = vercel.headers.map((h) => ({ re: toRegex(h.source), headers: h.headers }));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (api && url.pathname.startsWith('/api/')) {
    const proxied = http.request(
      {
        host: api.hostname,
        port: api.port,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: api.host },
      },
      (upstream) => {
        res.writeHead(upstream.statusCode ?? 502, upstream.headers);
        upstream.pipe(res);
      },
    );
    proxied.on('error', () => {
      res.writeHead(502).end();
    });
    req.pipe(proxied);
    return;
  }
  // Filesystem first, then the SPA rewrite (Vercel's order).
  const requested = path.join(dir, decodeURIComponent(url.pathname));
  const isFile = requested.startsWith(dir) && existsSync(requested) && statSync(requested).isFile();
  const file = isFile ? requested : path.join(dir, 'index.html');
  const servedPath = isFile ? url.pathname : '/index.html';
  for (const rule of headerRules) {
    if (rule.re.test(url.pathname) || rule.re.test(servedPath)) {
      for (const { key, value } of rule.headers) res.setHeader(key, value);
    }
  }
  res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
  res.writeHead(200);
  createReadStream(file).pipe(res);
});

server.listen(port, () => console.log(`[serve-dist] ${dir} on http://localhost:${port}`));
