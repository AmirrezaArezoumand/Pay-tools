import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { pdfPages } from '../src/pdf/pdf-text';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'ثبت تراکنش' });
const group = (page: Page, name: string) => page.getByRole('group', { name });

async function add(page: Page, o: { type?: 'income'; amount: string; reason: string; usdRate?: string }) {
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  await expect(dialog(page)).toBeVisible();
  if (o.type === 'income') await dialog(page).getByRole('radio', { name: 'درآمد' }).click();
  if (o.usdRate) {
    await dialog(page).getByLabel('ارز').selectOption('USD');
    await dialog(page).getByLabel('نرخ هر ۱ دلار آمریکا به تومان').fill(o.usdRate);
  }
  await dialog(page).getByLabel('مبلغ').fill(o.amount);
  await dialog(page).getByLabel('دلیل').fill(o.reason);
  await dialog(page).getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(dialog(page)).toBeHidden();
}

/**
 * Clicks «خروجی PDF», waits for the download and returns the file name the app asked for and the text of every page.
 * The name is read from the link's `download` attribute: the headless Chrome used here reports every non-ASCII
 * download name as «download» through suggestedFilename(), which says nothing about the app.
 */
async function downloadPdf(page: Page) {
  await page.evaluate(() => { (window as unknown as { __names: string[] }).__names = []; });
  const t0 = Date.now();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'خروجی PDF' }).click()]);
  const buildMs = Date.now() - t0; // click → the browser starts the download; reading the PDF back below is not part of it
  const path = await download.path();
  const pages = (await pdfPages(new Uint8Array(readFileSync(path)))).map((p) => p.replace(/\s+/g, ' '));
  const names = await page.evaluate(() => (window as unknown as { __names: string[] }).__names);
  expect(names).toHaveLength(1);
  return { name: names[0]!, text: pages.join(' '), pages, buildMs };
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      if (this.download) ((window as unknown as { __names?: string[] }).__names ??= []).push(this.download);
      return click.call(this);
    };
  });
  await page.goto('/');
});

test('monthly, yearly, range and all-transactions PDFs carry exactly the numbers of the page', async ({ page }) => {
  await add(page, { type: 'income', amount: '35000000', reason: 'حقوق' });
  await add(page, { amount: '1200000', reason: 'خرید' });
  await add(page, { amount: '0.05', reason: 'ریال فرد', usdRate: '95001' }); // 47,501 rial = 4,750.1 toman

  await page.goto('/reports/monthly');
  await expect(group(page, 'خالص')).toContainText('۳۳٬۷۹۵٬۲۴۹٫۹');
  const month = await downloadPdf(page);
  expect(month.name).toMatch(/^گزارش-ماهانه-[۰-۹]{4}-[۰-۹]{2}\.pdf$/);
  for (const s of ['۳۵٬۰۰۰٬۰۰۰', '۱٬۲۰۴٬۷۵۰٫۱', '۳۳٬۷۹۵٬۲۴۹٫۹', 'حقوق', 'ریال فرد']) expect(month.text, s).toContain(s);

  await page.goto('/reports/yearly');
  const year = await downloadPdf(page);
  expect(year.name).toMatch(/^گزارش-سالانه-[۰-۹]{4}\.pdf$/);
  for (const s of ['۳۵٬۰۰۰٬۰۰۰', '۱٬۲۰۴٬۷۵۰٫۱', 'فروردین', 'اسفند']) expect(year.text, s).toContain(s);

  await page.goto('/reports/range');
  const range = await downloadPdf(page);
  expect(range.name).toMatch(/^گزارش-بازه-/);
  expect(range.text).toContain('۱٬۲۰۴٬۷۵۰٫۱');

  await page.goto('/');
  await group(page, 'گزارش سریع').getByLabel('بازه').selectOption('all');
  const all = await downloadPdf(page);
  expect(all.name).toBe('گزارش-کامل.pdf');
  expect(all.text).toContain('۳۳٬۷۹۵٬۲۴۹٫۹');
});

test('a one-day range downloads a daily report', async ({ page }) => {
  await add(page, { amount: '1000', reason: 'امروز' });
  await page.goto('/reports/range');
  const iso = new Date().toLocaleDateString('en-CA');
  await page.goto(`/reports/range?from=${iso}&to=${iso}`);
  const day = await downloadPdf(page);
  expect(day.name).toMatch(/^گزارش-روزانه-/);
  expect(day.text).toContain('امروز');
});

test('building a PDF makes no request outside the app origin', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['data:', 'blob:'].includes(u.protocol) && u.origin !== 'http://localhost:4173') external.push(r.url());
  });
  await add(page, { amount: '1000', reason: 'بدون شبکه' });
  await page.goto('/reports/monthly');
  await downloadPdf(page);
  expect(external).toEqual([]);
});

test('hostile text in a reason cannot break the PDF', async ({ page }) => {
  await add(page, { amount: '1000', reason: '<img src=x onerror=alert(1)> ‮evil' });
  await page.goto('/reports/monthly');
  const pdf = await downloadPdf(page);
  expect(pdf.text).toContain('img src=x onerror=alert(1)>'); // bidi moves the leading «<» of a Latin run
  expect(pdf.text).toContain('evil');
});

/** Writes `n` expense rows straight into IndexedDB (the real schema), all dated today so they fall in the current month. */
async function seedRows(page: Page, n: number) {
  await page.evaluate(async (count) => {
    const open = () => new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('paytools'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    // The app creates and seeds the database itself. Opening it first would create an empty one that the app can never seed,
    // so only look once the app's own (Dexie-versioned, >= 10) database is listed.
    for (let i = 0; i < 100; i++) {
      const list = await indexedDB.databases();
      if (list.some((d) => d.name === 'paytools' && (d.version ?? 0) >= 10)) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const db = await open();
    let cats: { id: string; type: string }[] = [];
    for (let i = 0; i < 100 && cats.length === 0; i++) {
      cats = await new Promise((res) => { const q = db.transaction('categories').objectStore('categories').getAll(); q.onsuccess = () => res(q.result); });
      if (cats.length === 0) await new Promise((r) => setTimeout(r, 100));
    }
    const cat = cats.find((c) => c.type === 'expense')!.id;
    const today = new Date().toLocaleDateString('en-CA');
    const now = new Date().toISOString();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('transactions', 'readwrite');
      const store = tx.objectStore('transactions');
      for (let i = 0; i < count; i++) {
        store.put({ id: `seed-${i}`, createdAt: now, updatedAt: now, rev: 1, deleted: 0, type: 'expense', amount: 1000 * (i + 1), currency: 'IRR', rate: null, baseAmount: 10_000 * (i + 1), reason: `ردیف آزمایشی ${i + 1}`, categoryId: cat, date: today });
      }
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, n);
  await page.reload();
}

for (const [n, limitMs] of [[1000, 5000], [5000, 60_000]] as const) {
  test(`a ${n}-row monthly report builds in time without freezing for good`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await seedRows(page, n);
    await page.goto('/reports/monthly');
    await expect(page.getByText(`ردیف آزمایشی 1`).first()).toBeVisible();
    const pdf = await downloadPdf(page);
    const ms = pdf.buildMs;
    info.annotations.push({ type: 'pdf-ms', description: `${n} rows: ${ms} ms, ${pdf.pages.length} pages` });
    console.log(`PDF ${n} rows: ${ms} ms, ${pdf.pages.length} pages`);
    expect(pdf.text).toContain(`ردیف آزمایشی ${n}`);
    expect(ms).toBeLessThan(limitMs);
    await expect(page.getByRole('button', { name: 'خروجی PDF' })).toBeEnabled(); // the page is alive again
  });
}
