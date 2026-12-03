import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Production Content-Security-Policy, injected into the built index.html as
 * a <meta> tag. It's generated here (not written by hand in vercel.json) so
 * `connect-src` always names exactly the API origin this build talks to,
 * taken from VITE_API_URL, rather than a wildcard.
 *
 * - script-src 'self': only our own bundles; no inline or third-party script.
 * - style-src 'unsafe-inline': React `style={...}` attributes (animation
 *   delays, progress widths). No user content is ever put into styles.
 * - img-src: our assets, Cloudinary photos, data: URIs from CSS, and blob:
 *   for the local preview of a photo before it's uploaded.
 *
 * frame-ancestors can't be set from a meta tag, so it's in vercel.json
 * together with the other response headers.
 */
function contentSecurityPolicy(): Plugin {
  let apiOrigin = '';
  return {
    name: 'civictrack-csp',
    apply: 'build',
    configResolved(config) {
      const url = config.env.VITE_API_URL as string | undefined;
      apiOrigin = url && /^https?:\/\//.test(url) ? new URL(url).origin : '';
      // A Vercel build without the API URL would ship a site that calls
      // itself for /api. Fail the build instead.
      if (process.env.VERCEL && !apiOrigin) {
        throw new Error('VITE_API_URL must be set to the API URL (e.g. https://…onrender.com/api)');
      }
    },
    transformIndexHtml() {
      const policy = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https://res.cloudinary.com",
        "font-src 'self' data:",
        `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ''}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ');
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // In development the browser calls /api on the Vite origin and Vite
    // forwards it to Express. No CORS round-trips, and the same relative
    // "/api" base URL works locally. Production sets VITE_API_URL instead.
    // The test runner (scripts/run-e2e.mjs) points this at its own API.
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
});
