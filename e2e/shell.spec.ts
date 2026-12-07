import { test, expect, type Page } from '@playwright/test';

const pages: [string, string][] = [
  ['تاریخچه تراکنش‌ها', '/transactions'],
  ['گزارش ماهانه', '/reports/monthly'],
  ['گزارش سالانه', '/reports/yearly'],
  ['گزارش بازه دلخواه', '/reports/range'],
  ['بودجه', '/budget'],
  ['پشتیبان‌گیری', '/backup'],
  ['تنظیمات', '/settings'],
  ['داشبورد', '/'],
];

const REPORT_TITLES: Record<string, RegExp> = {
  '/reports/monthly': /^گزارش مالی ماهانه — /,
  '/reports/yearly': /^گزارش مالی سالانه — /,
  '/reports/range': /^گزارش بازه — /,
};

/** On narrow screens the sidebar is a drawer behind a menu button. */
async function openNav(page: Page) {
  const menu = page.getByRole('button', { name: 'باز کردن منو' });
  if (await menu.isVisible()) await menu.click();
}

test('rtl shell and navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
  for (const [label, path] of pages) {
    await openNav(page);
    await page.getByRole('navigation').getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(path.replace(/\//g, '\\/') + '$'));
    // The report pages have real titles (with the period); every other page is titled exactly like its menu entry.
    await expect(page.getByRole('heading', { level: 1, name: REPORT_TITLES[path] ?? label })).toBeVisible();
  }
});

test('theme persists across reload', async ({ page }) => {
  await page.goto('/');
  await openNav(page);
  await page.getByRole('button', { name: 'حالت تاریک' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('add-transaction button is present in the top bar', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'ثبت تراکنش' })).toBeVisible();
});
