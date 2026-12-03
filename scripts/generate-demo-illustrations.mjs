/**
 * Render the synthetic demo "photos" (one illustration per category) to
 * JPEG with the local headless Chrome used by the browser tests.
 *
 *   node scripts/generate-demo-illustrations.mjs
 *
 * Output: server/demo/illustrations/<category>.jpg (committed, so the demo
 * seed needs no browser). Re-run only after editing scenes.mjs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../client/scripts/browser-check.mjs';
import { scenes } from './demo-illustrations/scenes.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'server/demo/illustrations');
mkdirSync(outDir, { recursive: true });

const page = await launch(9510);
try {
  await page.viewport(1200, 900);
  for (const [name, markup] of Object.entries(scenes)) {
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#fff">${markup}</body></html>`;
    await page.goto(`data:text/html;base64,${Buffer.from(html).toString('base64')}`);
    const { data } = await page.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 82,
      clip: { x: 0, y: 0, width: 1200, height: 900, scale: 1 },
    });
    const file = path.join(outDir, `${name}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`${name.padEnd(14)} ${(Buffer.from(data, 'base64').length / 1024).toFixed(0)} KB`);
  }
} finally {
  await page.close();
}
