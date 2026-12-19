import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { serializeBackup, type BackupData } from '../src/data/backup/serialize';
import { formatMoney } from '../src/domain/money';
import { pdfPages } from '../src/pdf/pdf-text';

// 10,000 transactions (1,000 of them in the current Jalali month): everything must stay usable and exact.
test.beforeEach(({}, ti) => {
  test.skip(ti.project.name !== 'desktop', 'volume is not viewport-dependent');
});
test.setTimeout(180_000);

const MONTH_START = '2026-11-22'; // 1 Azar 1405
const TODAY = '2026-12-19';

/** Deterministic pseudo-random so the test always builds the same data. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
const day = (iso: string, plus: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + plus * 86400000).toISOString().slice(0, 10);

function makeData(base: BackupData) {
  const r = rng(42);
  const expenseCats = base.categories.filter((c) => c.type === 'expense').map((c) => c.id);
  const incomeCats = base.categories.filter((c) => c.type === 'income').map((c) => c.id);
  const txs: BackupData['transactions'] = [];
  let monthIncome = 0;
  let monthExpense = 0;
  for (let i = 0; i < 10_000; i++) {
    const current = i < 1000;
    const date = current ? day(MONTH_START, Math.floor(r() * 28)) : day('2025-12-23', Math.floor(r() * 333));
    const income = r() < 0.15;
    const toman = (Math.floor(r() * 5000) + 1) * 1000;
    const rial = toman * 10;
    if (current) (income ? (monthIncome += rial) : (monthExpense += rial));
    txs.push({
      id: `vol-${i}`, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', rev: 1, deleted: 0,
      type: income ? 'income' : 'expense', amount: rial, currency: 'IRR', rate: null, baseAmount: rial,
      reason: `تراکنش ${i}`, categoryId: (income ? incomeCats : expenseCats)[Math.floor(r() * (income ? incomeCats : expenseCats).length)]!,
      date: date > TODAY ? TODAY : date,
    });
  }
  return { data: { ...base, transactions: txs }, monthIncome, monthExpense };
}

async function restoreFile(page: Page, path: string) {
  await page.goto('/backup');
  await page.getByLabel('انتخاب فایل پشتیبان').setInputFiles(path);
  const preview = page.getByRole('dialog', { name: 'پیش‌نمایش بازیابی' });
  await expect(preview.getByTestId('preview-file-transactions')).toHaveText('۱۰٬۰۰۰');
  await preview.getByRole('button', { name: 'جایگزین کردن داده‌ها' }).click();
  await expect(preview).toBeHidden({ timeout: 60_000 });
}

test('10,000 transactions: restore, dashboard totals, history, reports and a 1,000-row PDF stay fast and exact', async ({ page }) => {
  await page.goto('/backup');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'دانلود فایل پشتیبان' }).click()]);
  const dir = mkdtempSync(join(tmpdir(), 'paytools-vol-'));
  const empty = join(dir, 'empty.json');
  await dl.saveAs(empty);
  const base = (JSON.parse(readFileSync(empty, 'utf8')) as { data: BackupData }).data;

  const { data, monthIncome, monthExpense } = makeData(base);
  const { text } = await serializeBackup(data, { now: new Date('2026-12-19T10:00:00Z'), appVersion: '1.0.0' });
  const big = join(dir, 'big.json');
  writeFileSync(big, text);
  expect(text.length).toBeLessThan(25 * 1024 * 1024); // inside the app's 25 MB limit

  let t = Date.now();
  await restoreFile(page, big);
  const restoreMs = Date.now() - t;

  t = Date.now();
  await page.goto('/');
  await expect(page.getByRole('group', { name: 'درآمد ماه' })).toContainText(formatMoney(monthIncome, 'toman').replace(/[^\d۰-۹٬٫]/g, ''), { timeout: 15_000 });
  await expect(page.getByRole('group', { name: 'هزینه ماه' })).toContainText(formatMoney(monthExpense, 'toman').replace(/[^\d۰-۹٬٫]/g, ''));
  const dashMs = Date.now() - t;

  t = Date.now();
  await page.goto('/transactions');
  await expect(page.locator('main li').first()).toBeVisible({ timeout: 15_000 });
  const histMs = Date.now() - t;
  await page.getByRole('searchbox').or(page.getByPlaceholder(/جستجو/)).first().fill('تراکنش 9999');
  await expect(page.locator('main')).toContainText('تراکنش 9999', { timeout: 10_000 });

  await page.goto('/reports/yearly');
  await expect(page.getByRole('heading', { level: 1, name: /^گزارش مالی سالانه/ })).toBeVisible();

  await page.goto('/reports/monthly');
  await expect(page.locator('main')).toContainText(formatMoney(monthIncome, 'toman').replace(/[^\d۰-۹٬٫]/g, ''), { timeout: 15_000 });
  t = Date.now();
  const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'خروجی PDF' }).click()]);
  const pdfMs = Date.now() - t;
  const pages = await pdfPages(new Uint8Array(readFileSync((await pdf.path())!)));
  expect(pages.length).toBeGreaterThan(10); // 1,000 rows really are in the file
  expect(pages.join(' ')).toContain(formatMoney(monthExpense, 'toman').replace(/[^\d۰-۹٬٫]/g, ''));

  console.log(`volume: restore ${restoreMs} ms, dashboard ${dashMs} ms, history ${histMs} ms, PDF(1000 rows, ${pages.length} pages) ${pdfMs} ms`);
  expect(pdfMs).toBeLessThan(5000);
  expect(dashMs).toBeLessThan(5000);
  expect(histMs).toBeLessThan(5000);
});
