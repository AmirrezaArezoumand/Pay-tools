// Generates the PWA icons (blue rounded square + wallet glyph) with headless Chromium.
// Run: node scripts/make-icons.mjs   (needs Playwright's chromium or PW_CHROME)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const WALLET =
  '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>';

// glyph = fraction of the canvas the 24-unit glyph occupies; maskable keeps it inside the 80% safe zone.
const svg = ({ rounded, glyph }) => {
  const scale = (512 * glyph) / 24;
  const off = (512 - 24 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs>
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#g)"/>
  <g transform="translate(${off} ${off}) scale(${scale})" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${WALLET}</g>
</svg>`;
};

const targets = [
  ['icon-192.png', 192, { rounded: true, glyph: 0.56 }],
  ['icon-512.png', 512, { rounded: true, glyph: 0.56 }],
  ['icon-maskable-512.png', 512, { rounded: false, glyph: 0.46 }],
  ['apple-touch-icon.png', 180, { rounded: false, glyph: 0.56 }],
];

mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
for (const [file, size, opts] of targets) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:transparent">${svg(opts).replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body>`);
  await page.screenshot({ path: `public/icons/${file}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
}
await browser.close();
console.log('icons written to public/icons');
