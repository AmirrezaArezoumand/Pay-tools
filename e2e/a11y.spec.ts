import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

// WCAG 2.1 A/AA automated checks on every route, light and dark, with real data on screen.
test.beforeEach(({}, ti) => {
  test.skip(ti.project.name === 'tablet', 'desktop and mobile cover both layouts');
});

const ROUTES = ['/', '/transactions', '/reports/monthly', '/reports/yearly', '/reports/range', '/budget', '/backup', '/settings'];

async function add(page: Page, amount: string, reason: string, income = false) {
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  const d = page.getByRole('dialog', { name: 'ثبت تراکنش' });
  if (income) await d.getByRole('radio', { name: 'درآمد' }).click();
  await d.getByLabel('مبلغ').fill(amount);
  await d.getByLabel('دلیل').fill(reason);
  await d.getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(d).toBeHidden();
}

async function scan(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(
    violations.map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`),
  ).toEqual([]);
}

for (const theme of ['light', 'dark'] as const) {
  test(`no axe violations on any page — ${theme}`, async ({ page }) => {
    await page.goto('/');
    await add(page, '35000000', 'حقوق', true);
    await add(page, '1200000', 'خرید');
    if (theme === 'dark') {
      await page.evaluate(() => localStorage.setItem('paytools-ui', JSON.stringify({ state: { theme: 'dark' }, version: 0 })));
    }
    for (const route of ROUTES) {
      await page.goto(route);
      if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/dark/);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForTimeout(500); // charts finish animating
      await scan(page, `${theme} ${route}`);
    }
  });
}

test('the add-transaction dialog and the delete confirmation have no axe violations', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  await expect(page.getByRole('dialog', { name: 'ثبت تراکنش' })).toBeVisible();
  await scan(page, 'add dialog');
});

test('skip link is the first tab stop and moves focus to the main content', async ({ page }) => {
  await page.goto('/transactions');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); // app is mounted
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'پرش به محتوا' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});

test('keyboard only: open the form with N, save with Enter, then reach and confirm a delete', async ({ page }) => {
  await page.goto('/');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('n');
  const d = page.getByRole('dialog', { name: 'ثبت تراکنش' });
  await expect(d).toBeVisible();
  await expect(d.getByLabel('مبلغ')).toBeFocused();
  await page.keyboard.type('250000');
  await page.keyboard.press('Tab'); // currency
  await page.keyboard.press('Tab'); // reason
  await page.keyboard.type('کیبورد');
  await page.keyboard.press('Enter');
  await expect(d).toBeHidden();
  await page.goto('/transactions');
  await expect(page.locator('main')).toContainText('کیبورد');
  await page.getByRole('button', { name: /^حذف/ }).first().focus();
  await page.keyboard.press('Enter');
  const confirm = page.getByRole('dialog');
  await expect(confirm).toBeVisible();
  await scan(page, 'delete confirmation');
  await page.keyboard.press('Escape');
  await expect(confirm).toBeHidden();
  await expect(page.locator('main')).toContainText('کیبورد'); // Esc cancels, nothing was deleted
});

test('the mobile drawer has no axe violations and Escape closes it', async ({ page }, ti) => {
  test.skip(ti.project.name !== 'mobile');
  await page.goto('/');
  await page.getByRole('button', { name: 'باز کردن منو' }).click();
  await expect(page.getByRole('dialog', { name: 'منو' })).toBeVisible();
  await scan(page, 'drawer');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'منو' })).toBeHidden();
});
