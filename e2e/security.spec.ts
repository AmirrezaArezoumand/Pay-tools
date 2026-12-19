import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { serializeBackup, type BackupData } from '../src/data/backup/serialize';

test.beforeEach(({}, ti) => {
  test.skip(ti.project.name !== 'desktop', 'security behaviour is not viewport-dependent');
});

const HOSTILE = [
  '<img src=x onerror="window.__pwned=1">',
  '<script>window.__pwned=1</script>',
  '"><svg onload=window.__pwned=1>',
  'javascript:window.__pwned=1',
  '\u202Eگنیتسا\u202C ‮ evil',
  '{{constructor.constructor("window.__pwned=1")()}}',
];

/** Guards: nothing may execute, no dialog may pop, nothing may leave the origin. */
async function armGuards(page: Page) {
  const dialogs: string[] = [];
  const foreign: string[] = [];
  const errors: string[] = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); void d.dismiss(); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['data:', 'blob:'].includes(u.protocol) && u.origin !== 'http://localhost:4173') foreign.push(r.url());
  });
  return async () => {
    expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
    expect(dialogs).toEqual([]);
    expect(foreign).toEqual([]);
    expect(errors).toEqual([]);
  };
}

async function add(page: Page, amount: string, reason: string, note?: string) {
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  const d = page.getByRole('dialog', { name: 'ثبت تراکنش' });
  await d.getByLabel('مبلغ').fill(amount);
  await d.getByLabel('دلیل').fill(reason);
  if (note) await d.getByLabel('یادداشت (اختیاری)').fill(note);
  await d.getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(d).toBeHidden();
}

test('hostile text in reason, note and category names is shown as plain text everywhere and never runs', async ({ page }) => {
  const verify = await armGuards(page);
  await page.goto('/');
  for (const [i, h] of HOSTILE.entries()) await add(page, String(1000 + i), h, h);

  // a hostile category name too
  await page.goto('/settings');
  await page.getByRole('group', { name: 'دسته‌ها' }).getByRole('button', { name: 'افزودن دسته' }).click();
  await page.getByRole('dialog').getByLabel('نام دسته').fill(HOSTILE[0]!);
  await page.getByRole('dialog').getByRole('button', { name: 'ذخیره' }).click();

  for (const route of ['/', '/transactions', '/reports/monthly', '/reports/yearly', '/reports/range', '/budget', '/backup', '/settings']) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // No element was created from the hostile markup.
    expect(await page.locator('img[src="x"], main script, main svg[onload], [onerror], [onload]').count(), route).toBe(0);
  }
  await page.goto('/transactions');
  await expect(page.locator('main')).toContainText('<img src=x onerror="window.__pwned=1">'); // literal text
  await verify();
});

test('a backup carrying hostile text and prototype-pollution keys restores as inert data', async ({ page }) => {
  const verify = await armGuards(page);
  await page.goto('/');
  await add(page, '1000', 'نمونه');
  await page.goto('/backup');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'دانلود فایل پشتیبان' }).click()]);
  const dir = mkdtempSync(join(tmpdir(), 'paytools-sec-'));
  const good = join(dir, 'good.json');
  await dl.saveAs(good);
  const base = (JSON.parse(readFileSync(good, 'utf8')) as { data: BackupData }).data;

  const evil = { ...base, transactions: base.transactions.map((t) => ({ ...t, reason: HOSTILE[0]!, note: HOSTILE[1]! })) };
  const { text } = await serializeBackup(evil, { now: new Date('2026-12-19T10:00:00Z'), appVersion: '1.0.0' });
  // inject __proto__ / constructor keys at several levels (checksum is computed over the parsed data, so re-seal it)
  const raw = JSON.parse(text) as { data: Record<string, unknown> };
  const polluted = JSON.stringify(raw).replace('"data":{', '"data":{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},');
  const file = join(dir, 'evil.json');
  writeFileSync(file, polluted);

  await page.getByLabel('انتخاب فایل پشتیبان').setInputFiles(file);
  // Either refused (checksum covers the extra keys) or accepted as inert data: both are fine; pollution is not.
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => ({}) as Record<string, unknown>).then((o) => o.polluted)).toBeUndefined();
  expect(await page.evaluate(() => ({}).constructor.prototype === Object.prototype && !('polluted' in Object.prototype))).toBe(true);

  // the well-formed hostile file (no extra keys) restores and renders as text
  const clean = join(dir, 'clean.json');
  writeFileSync(clean, text);
  await page.goto('/backup');
  await page.getByLabel('انتخاب فایل پشتیبان').setInputFiles(clean);
  const preview = page.getByRole('dialog', { name: 'پیش‌نمایش بازیابی' });
  await preview.getByRole('button', { name: 'جایگزین کردن داده‌ها' }).click();
  await expect(preview).toBeHidden();
  await page.goto('/transactions');
  await expect(page.locator('main')).toContainText('<img src=x onerror="window.__pwned=1">');
  expect(await page.locator('img[src="x"], main script').count()).toBe(0);
  await verify();
});

test('the production page carries a strict Content-Security-Policy that forbids network access and inline script', async ({ page }) => {
  await page.goto('/');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("connect-src 'self' data:");
  expect(csp).toContain("object-src 'none'");
  expect(csp).not.toContain("'unsafe-eval'");
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  // an injected inline script is blocked by the browser, not just by our escaping
  const ran = await page.evaluate(() => {
    const s = document.createElement('script');
    s.textContent = 'window.__inline = 1';
    document.body.appendChild(s);
    return (window as unknown as { __inline?: number }).__inline ?? null;
  });
  expect(ran).toBeNull();
});
