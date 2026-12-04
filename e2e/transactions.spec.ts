import { test, expect, type Page } from '@playwright/test';

const openAdd = async (page: Page) => {
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  await expect(page.getByRole('dialog', { name: 'ثبت تراکنش' })).toBeVisible();
};
const dialog = (page: Page) => page.getByRole('dialog', { name: 'ثبت تراکنش' });

test.beforeEach(async ({ page }) => {
  await page.goto('/transactions');
});

test('add a transaction from the top bar, see it in history, delete and undo', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('مبلغ').fill('120000');
  await dialog(page).getByLabel('دلیل').fill('خرید کتاب');
  await dialog(page).getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(page.getByText('ثبت شد')).toBeVisible();
  const row = page.getByRole('listitem').filter({ hasText: 'خرید کتاب' });
  await expect(row).toContainText('۱۲۰٬۰۰۰');

  await row.getByRole('button', { name: 'حذف خرید کتاب' }).click();
  await page.getByRole('button', { name: 'حذف کن' }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('button', { name: 'برگردان' }).click();
  await expect(row).toHaveCount(1);
});

test('the data survives a reload (IndexedDB)', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('مبلغ').fill('5000');
  await dialog(page).getByLabel('دلیل').fill('ماندگار');
  await dialog(page).getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'ماندگار' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('listitem').filter({ hasText: 'ماندگار' })).toBeVisible();
});

test('N opens quick entry, but not while typing in a field', async ({ page }) => {
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().focus();
  await page.keyboard.press('Escape');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('n');
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByLabel('دلیل').focus();
  await page.keyboard.type('nnn');
  await expect(dialog(page).getByLabel('دلیل')).toHaveValue('nnn');
});

test('invalid input shows a Persian error and keeps the dialog open', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(dialog(page).getByText('مبلغ نامعتبر است')).toBeVisible();
  await expect(dialog(page).getByText('دلیل را وارد کنید')).toBeVisible();
});

test('Esc closes the dialog and focus returns to the button that opened it', async ({ page }) => {
  const btn = page.getByRole('button', { name: 'ثبت تراکنش' }).first();
  await btn.click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(btn).toBeFocused();
});

test('the page makes no request outside its own origin', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['data:', 'blob:'].includes(u.protocol) && u.origin !== 'http://localhost:4173') external.push(r.url());
  });
  await page.goto('/');
  await openAdd(page);
  await dialog(page).getByLabel('مبلغ').fill('1000');
  await dialog(page).getByLabel('دلیل').fill('بدون شبکه');
  await dialog(page).getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(page.getByText('ثبت شد')).toBeVisible(); // saved before we navigate away
  await page.goto('/transactions');
  await expect(page.getByRole('listitem').filter({ hasText: 'بدون شبکه' })).toBeVisible();
  expect(external).toEqual([]);
});

test('a strict Content-Security-Policy ships with the production build', async ({ page }) => {
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).not.toContain("'unsafe-eval'");
});

test('a newer version opened in another tab shows the refresh banner instead of a blank page', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1, name: 'تاریخچه تراکنش‌ها' })).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve) => {
    const req = indexedDB.open('paytools', 99);
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => resolve();
  }));
  await expect(page.getByText('برنامه در تب دیگری به‌روز شد. صفحه را تازه کنید.')).toBeVisible();
});

test('no horizontal scroll with the dialog open', async ({ page }) => {
  await openAdd(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
