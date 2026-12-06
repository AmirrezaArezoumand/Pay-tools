import { test, expect, type Page } from '@playwright/test';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'ثبت تراکنش' });
const card = (page: Page, name: string) => page.getByRole('group', { name });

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
  await expect(page.getByText('ثبت شد').first()).toBeVisible();
  await expect(dialog(page)).toBeHidden();
}

test.beforeEach(async ({ page }) => { await page.goto('/'); });

test('empty state, then exact totals after three entries; a fourth updates the cards live', async ({ page }) => {
  await expect(page.getByText('هنوز تراکنشی ثبت نشده')).toBeVisible();
  await add(page, { type: 'income', amount: '35000000', reason: 'حقوق' });
  await add(page, { amount: '1200000', reason: 'خرید' });
  await add(page, { amount: '50', reason: 'اشتراک دلاری', usdRate: '95000' });

  await expect(card(page, 'درآمد ماه')).toContainText('۳۵٬۰۰۰٬۰۰۰');
  await expect(card(page, 'هزینه ماه')).toContainText('۵٬۹۵۰٬۰۰۰'); // 1.2M + 50 USD × 95,000
  await expect(card(page, 'موجودی کل')).toContainText('۲۹٬۰۵۰٬۰۰۰');
  await expect(card(page, 'امروز')).toContainText('۳۵٬۰۰۰٬۰۰۰');

  await add(page, { amount: '50000', reason: 'چهارمی' });
  await expect(card(page, 'هزینه ماه')).toContainText('۶٬۰۰۰٬۰۰۰');
  await expect(card(page, 'موجودی کل')).toContainText('۲۹٬۰۰۰٬۰۰۰');
  await expect(page.getByRole('list', { name: 'آخرین تراکنش‌ها' }).getByRole('listitem').first()).toContainText('چهارمی');
});

test('the dashboard totals equal the history page totals', async ({ page }) => {
  await add(page, { type: 'income', amount: '2000000', reason: 'درآمد تست' });
  await add(page, { amount: '700000', reason: 'هزینه تست' });
  await expect(card(page, 'هزینه ماه')).toContainText('۷۰۰٬۰۰۰');
  await page.goto('/transactions');
  await expect(page.getByRole('status', { name: 'جمع نتایج' })).toContainText('۲٬۰۰۰٬۰۰۰');
  await expect(page.getByRole('status', { name: 'جمع نتایج' })).toContainText('۷۰۰٬۰۰۰');
});

test('charts render, expose a text table, and the page does not scroll sideways', async ({ page }) => {
  await add(page, { type: 'income', amount: '3000000', reason: 'الف' });
  await add(page, { amount: '1000000', reason: 'ب' });
  await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible();
  await expect(page.locator('.recharts-pie-sector').first()).toBeVisible();
  await expect(page.getByRole('table', { name: /روند درآمد و هزینه/ })).toHaveCount(1);
  await expect(page.getByRole('list', { name: 'سهم دسته‌ها از هزینه' }).getByRole('listitem')).toHaveCount(1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  // the visual charts are aria-hidden, so they must not be keyboard stops either
  await expect(page.locator('[aria-hidden="true"] svg[tabindex]')).toHaveCount(0);
});

test('delete + undo from history is reflected on the dashboard', async ({ page }) => {
  await add(page, { amount: '400000', reason: 'موقت' });
  await expect(card(page, 'هزینه ماه')).toContainText('۴۰۰٬۰۰۰');
  await page.goto('/transactions');
  await page.getByRole('button', { name: 'حذف موقت' }).click();
  await page.getByRole('button', { name: 'حذف کن' }).click();
  await page.getByRole('button', { name: 'برگردان' }).click(); // undo
  await expect(page.getByRole('listitem').filter({ hasText: 'موقت' })).toHaveCount(1); // wait for the restore to land before navigating
  await page.goto('/');
  await expect(card(page, 'هزینه ماه')).toContainText('۴۰۰٬۰۰۰');
  await page.goto('/transactions');
  await page.getByRole('button', { name: 'حذف موقت' }).click();
  await page.getByRole('button', { name: 'حذف کن' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'موقت' })).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByText('هنوز تراکنشی ثبت نشده')).toBeVisible();
});

test('no request leaves the origin while the dashboard is used', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['data:', 'blob:'].includes(u.protocol) && u.origin !== 'http://localhost:4173') external.push(r.url());
  });
  await page.goto('/');
  await add(page, { amount: '1000', reason: 'بدون شبکه' });
  await expect(card(page, 'هزینه ماه')).toContainText('۱٬۰۰۰');
  expect(external).toEqual([]);
});
