import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { VitePWA } from 'vite-plugin-pwa';
import { buildManifest } from './src/pwa/manifest.ts';
import { fileURLToPath, URL } from 'node:url';

/**
 * Strict Content-Security-Policy, injected only into production builds
 * (Vite's dev server relies on inline scripts for HMR).
 * connect-src guarantees at the browser level that no data leaves the app.
 *
 * The PDF engine (react-pdf → yoga layout) ships its WebAssembly inline as a data: URL, so two narrow allowances exist:
 * 'wasm-unsafe-eval' lets the browser compile WebAssembly (it does NOT allow eval()/new Function of JavaScript), and
 * connect-src data: lets that module be read back (a data: URL is inline text, never a network request).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'", // Recharts sets inline styles
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const cspPlugin = (): Plugin => ({
  name: 'paytools-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

// VITE_BASE lets the app be served from a sub-path (GitHub Pages: /Pay-tools/). Default is the site root.
const base = process.env.VITE_BASE ?? '/';

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    tailwindcss(),
    cspPlugin(),
    VitePWA({
      registerType: 'prompt', // never activate a new version without the user's click
      injectRegister: false, // registration lives in src/pwa/register.ts
      manifest: buildManifest(base),
      manifestFilename: 'manifest.webmanifest',
      workbox: {
        // Everything the app needs offline, including the lazy PDF engine chunk and the PDF fonts.
        globPatterns: ['**/*.{js,css,html,woff2,ttf,png,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
