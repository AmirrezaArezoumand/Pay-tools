import { test, expect, type Page } from '@playwright/test';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'ثبت تراکنش' });
const group = (page: Page, name: string) => page.getByRole('group', { name });

async function add(page: Page, o: { type?: 'income'; amount: string; reason: string; usdRate?: string; date?: string }) {
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  await expect(dialog(page)).toBeVisible();
  if (o.type === 'income') await dialog(page).getByRole('radio', { name: 'درآمد' }).click();
  if (o.usdRate) {
    await dialog(page).getByLabel('ارز').selectOption('USD');
    await dialog(page).getByLabel('نرخ هر ۱ دلار آمریکا به تومان').fill(o.usdRate);
  }
  await dialog(page).getByLabel('مبلغ').fill(o.amount);
  await dialog(page).getByLabel('دلیل').fill(o.reason);
  if (o.date) {
    await dialog(page).getByLabel('تاریخ', { exact: true }).fill(o.date);
    await dialog(page).getByLabel('تاریخ', { exact: true }).blur();
  }
  await dialog(page).getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(page.getByText('ثبت شد').first()).toBeVisible();
  await expect(dialog(page)).toBeHidden();
}

// Fixed past dates (the e2e clock is the real one): 15 Farvardin 1400 = 2021-04-04.
const PAST = '۱۴۰۰/۰۱/۱۵';
const PAST_ISO = '2021-04-04';

test.beforeEach(async ({ page }) => { await page.goto('/'); });

test('monthly report = history totals = dashboard, including an odd-rial amount', async ({ page }) => {
  await add(page, { type: 'income', amount: '35000000', reason: 'حقوق' });
  await add(page, { amount: '1200000', reason: 'خرید' });
  await add(page, { amount: '0.05', reason: 'ریال فرد', usdRate: '95001' }); // 5 × 950,010 ÷ 100 = 47,500.5 → 47,501 rial = 4,750.1 toman
  await expect(group(page, 'هزینه ماه')).toContainText('۱٬۲۰۴٬۷۵۰٫۱');

  await page.goto('/reports/monthly');
  await expect(group(page, 'درآمد')).toContainText('۳۵٬۰۰۰٬۰۰۰');
  await expect(group(page, 'هزینه')).toContainText('۱٬۲۰۴٬۷۵۰٫۱');
  await expect(group(page, 'خالص')).toContainText('۳۳٬۷۹۵٬۲۴۹٫۹');

  await page.goto('/transactions');
  await expect(page.getByRole('status', { name: 'جمع نتایج' })).toContainText('۱٬۲۰۴٬۷۵۰٫۱');
});

test('charts render and have text tables; no sideways scroll on any report page', async ({ page }) => {
  await add(page, { type: 'income', amount: '3000000', reason: 'الف' });
  await add(page, { amount: '1000000', reason: 'ب' });
  for (const path of ['/reports/monthly', '/reports/yearly', '/reports/range']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible();
    await expect(page.locator('[aria-hidden="true"] svg[tabindex]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), path).toBe(false);
  }
  await page.goto('/reports/yearly');
  await expect(page.getByRole('table', { name: /روند درآمد و هزینه/ }).getByRole('row')).toHaveCount(13);
});

test('a past period comes from the URL, survives a reload, and keeps other periods out', async ({ page }) => {
  await add(page, { amount: '777000', reason: 'قدیمی', date: PAST });
  await add(page, { amount: '5000', reason: 'امروز' });

  await page.goto(`/reports/monthly?d=${PAST_ISO}`);
  await expect(page.getByRole('heading', { level: 1, name: 'گزارش مالی ماهانه — فروردین ۱۴۰۰' })).toBeVisible();
  await expect(group(page, 'هزینه')).toContainText('۷۷۷٬۰۰۰');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: /فروردین ۱۴۰۰/ })).toBeVisible();
  await expect(page.getByText('قدیمی')).toBeVisible();
  await expect(page.getByText('امروز', { exact: true })).toHaveCount(0);

  await page.goto(`/reports/yearly?d=${PAST_ISO}`);
  await expect(page.getByRole('heading', { level: 1, name: 'گزارش مالی سالانه — ۱۴۰۰' })).toBeVisible();
  await expect(group(page, 'هزینه')).toContainText('۷۷۷٬۰۰۰');
  await page.getByRole('link', { name: 'گزارش فروردین' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /فروردین ۱۴۰۰/ })).toBeVisible();
});

test('range report counts exactly its days; a broken URL falls back with a notice', async ({ page }) => {
  await add(page, { amount: '1000', reason: 'قبل', date: '۱۴۰۰/۰۱/۱۴' });
  await add(page, { amount: '20000', reason: 'اول', date: PAST });
  await add(page, { amount: '300000', reason: 'آخر', date: '۱۴۰۰/۰۱/۱۷' });
  await add(page, { amount: '4000000', reason: 'بعد', date: '۱۴۰۰/۰۱/۱۸' });
  await page.goto('/reports/range?from=2021-04-04&to=2021-04-06'); // 15..17 Farvardin 1400
  await expect(group(page, 'هزینه')).toContainText('۳۲۰٬۰۰۰');
  await page.goto('/reports/range?from=oops&to=2021-04-06');
  await expect(page.getByRole('status', { name: 'پیام بازه' })).toBeVisible();
});

test('clicking a category opens the history filtered by it and by the period', async ({ page }) => {
  await add(page, { amount: '111000', reason: 'خوراکی', date: PAST });
  await page.goto(`/reports/monthly?d=${PAST_ISO}`);
  await page.getByRole('button', { name: /^نمایش تراکنش‌های / }).first().click();
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(page.getByText('خوراکی')).toBeVisible();
  await expect(page.getByRole('status', { name: 'جمع نتایج' })).toContainText('۱۱۱٬۰۰۰');
});

test('the dashboard quick report opens the report for the period it shows', async ({ page }) => {
  await add(page, { amount: '250000', reason: 'امسال' });
  const box = group(page, 'گزارش سریع');
  await box.getByLabel('بازه').selectOption('year');
  await box.getByRole('link', { name: 'مشاهده گزارش' }).click();
  await expect(page).toHaveURL(/\/reports\/yearly\?d=\d{4}-\d{2}-\d{2}$/);
  await expect(group(page, 'هزینه')).toContainText('۲۵۰٬۰۰۰');
});

test('no request leaves the origin while reading reports', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['data:', 'blob:'].includes(u.protocol) && u.origin !== 'http://localhost:4173') external.push(r.url());
  });
  await add(page, { amount: '1000', reason: 'بدون شبکه' });
  for (const p of ['/reports/monthly', '/reports/yearly', '/reports/range']) await page.goto(p);
  expect(external).toEqual([]);
});
