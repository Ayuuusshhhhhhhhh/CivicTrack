/**
 * Production bundle measurement.
 *
 *   node client/scripts/measure-bundle.mjs [outFile.json]
 *
 * Builds the client into a temporary directory (the repo's dist/ is left
 * alone) and reports every JS/CSS asset's raw, gzip (level 9) and brotli
 * size, plus which chunks each route group needs on first load, derived
 * from Vite's manifest (static imports of the route's own chunk).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const clientDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = process.argv[2];
const outDir = mkdtempSync(path.join(tmpdir(), 'ct-bundle-'));

try {
  execFileSync(
    process.execPath,
    [
      path.join(clientDir, '../node_modules/vite/bin/vite.js'),
      'build',
      '--outDir',
      outDir,
      '--emptyOutDir',
      '--manifest',
      '--logLevel',
      'warn',
    ],
    { cwd: clientDir, stdio: 'inherit' },
  );

  const assetsDir = path.join(outDir, 'assets');
  const sizes = {};
  for (const file of readdirSync(assetsDir).filter((f) => /\.(js|css)$/.test(f))) {
    const buf = readFileSync(path.join(assetsDir, file));
    sizes[`assets/${file}`] = {
      raw: buf.length,
      gzip: gzipSync(buf, { level: 9 }).length,
      brotli: brotliCompressSync(buf, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
      }).length,
    };
  }

  // Vite manifest: entry + statically imported chunks for each source module.
  const manifest = JSON.parse(readFileSync(path.join(outDir, '.vite/manifest.json'), 'utf8'));
  const closure = (key, seen = new Set()) => {
    const entry = manifest[key];
    if (!entry || seen.has(entry.file)) return seen;
    seen.add(entry.file);
    for (const css of entry.css ?? []) seen.add(css);
    for (const dep of entry.imports ?? []) closure(dep, seen);
    return seen;
  };
  const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry);
  const entryFiles = closure(entryKey);
  const routeModules = {
    landing: [],
    login: ['src/pages/LoginPage.tsx'],
    'citizen overview': ['src/components/app/AppShell.tsx', 'src/pages/citizen/DashboardHome.tsx'],
    'citizen report': ['src/components/app/AppShell.tsx', 'src/pages/citizen/ReportIssuePage.tsx'],
    'admin overview': ['src/components/app/AppShell.tsx', 'src/pages/admin/AdminOverview.tsx'],
    'admin complaints': [
      'src/components/app/AppShell.tsx',
      'src/pages/admin/AdminComplaintsPage.tsx',
    ],
    'admin analytics': [
      'src/components/app/AppShell.tsx',
      'src/pages/admin/AdminAnalyticsPage.tsx',
    ],
  };
  const sum = (files, kind) => [...files].reduce((total, f) => total + (sizes[f]?.[kind] ?? 0), 0);
  const routes = {};
  for (const [route, modules] of Object.entries(routeModules)) {
    const files = new Set(entryFiles);
    for (const m of modules) {
      if (!manifest[m]) throw new Error(`module not in manifest: ${m}`);
      for (const f of closure(m)) files.add(f);
    }
    // Lazy chunks reached through dynamic import() at runtime (e.g. charts).
    for (const m of modules) {
      for (const dyn of manifest[m].dynamicImports ?? []) {
        if (/charts/.test(dyn)) for (const f of closure(dyn)) files.add(f);
      }
    }
    routes[route] = {
      files: [...files].filter((f) => f.endsWith('.js')).map((f) => path.basename(f)),
      jsRaw: sum(
        [...files].filter((f) => f.endsWith('.js')),
        'raw',
      ),
      jsGzip: sum(
        [...files].filter((f) => f.endsWith('.js')),
        'gzip',
      ),
      cssGzip: sum(
        [...files].filter((f) => f.endsWith('.css')),
        'gzip',
      ),
    };
  }

  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log('Largest assets (raw / gzip / brotli):');
  for (const [file, s] of Object.entries(sizes)
    .sort((a, b) => b[1].raw - a[1].raw)
    .slice(0, 12)) {
    console.log(
      `  ${path.basename(file).padEnd(44)} ${kb(s.raw).padStart(10)} ${kb(s.gzip).padStart(10)} ${kb(s.brotli).padStart(10)}`,
    );
  }
  console.log('\nFirst-load JavaScript per route (raw / gzip):');
  for (const [route, r] of Object.entries(routes)) {
    console.log(`  ${route.padEnd(18)} ${kb(r.jsRaw).padStart(10)} ${kb(r.jsGzip).padStart(10)}`);
  }
  if (outFile) {
    writeFileSync(outFile, JSON.stringify({ sizes, routes }, null, 2));
    console.log(`\nWrote ${outFile}`);
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
