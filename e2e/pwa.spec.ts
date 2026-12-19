import { readFileSync } from 'node:fs';
import { chromium, test, expect, type Page } from '@playwright/test';
import { serveDist } from './helpers/static-server';
import { pdfPages } from '../src/pdf/pdf-text';

// Service workers are per browser context and viewport-independent: run once.
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'PWA behaviour does not depend on the viewport');
});

/** Registers the worker and waits until it controls the page and has finished precaching. */
async function installed(page: Page) {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload(); // from now on the worker controls the page
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await expect
    .poll(() => page.evaluate(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0]!)).keys()).length >= 15))
    .toBe(true);
}

test('the app is installable (manifest, icons and worker pass Chrome\'s installability check)', async ({}, testInfo) => {
  // Chrome reports «in-incognito» for Playwright's default throw-away context, so use a persistent profile.
  const ctx = await chromium.launchPersistentContext(testInfo.outputPath('profile'), {
    executablePath: process.env.PW_CHROME,
    baseURL: 'http://localhost:4173',
    locale: 'fa-IR',
  });
  const page = await ctx.newPage();
  await installed(page);
  const cdp = await ctx.newCDPSession(page);
  const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as { installabilityErrors: unknown[] };
  await ctx.close();
  expect(installabilityErrors).toEqual([]);
});

test('works fully offline: deep link, saved data and a Persian PDF, with no failed or foreign requests', async ({ page, context }) => {
  await installed(page);
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  const dlg = page.getByRole('dialog', { name: 'ثبت تراکنش' });
  await dlg.getByLabel('مبلغ').fill('1200000');
  await dlg.getByLabel('دلیل').fill('خرید آفلاین');
  await dlg.getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(dlg).toBeHidden();

  await context.setOffline(true);
  const failed: string[] = [];
  const foreign: string[] = [];
  page.on('requestfailed', (r) => failed.push(r.url()));
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:4173') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) foreign.push(r.url());
  });

  await page.goto('/reports/monthly'); // deep link, fresh navigation, no network
  await expect(page.getByRole('heading', { level: 1, name: /^گزارش مالی ماهانه — / })).toBeVisible();
  await expect(page.locator('main')).toContainText('۱٬۲۰۰٬۰۰۰');

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'خروجی PDF' }).click()]);
  const text = (await pdfPages(new Uint8Array(readFileSync((await download.path())!)))).join(' ');
  expect(text).toContain('خوراک'); // «آفلاین» itself is mangled by PDF text extraction (lam-alef ligature)
  expect(text).toContain('۱٬۲۰۰٬۰۰۰');

  expect(failed).toEqual([]);
  expect(foreign).toEqual([]);
});

test('a new version is only offered, never applied by itself; update reloads after the click', async ({ browser }) => {
  const srv = await serveDist(4174);
  const context = await browser.newContext({ baseURL: srv.url, locale: 'fa-IR' });
  const page = await context.newPage();
  try {
    await installed(page);
    // Typed text in an open form must survive the arrival of a new version.
    await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
    const dlg = page.getByRole('dialog', { name: 'ثبت تراکنش' });
    await dlg.getByLabel('مبلغ').fill('5000');
    await dlg.getByLabel('دلیل').fill('در حال تایپ');

    srv.setVersion('v2'); // a byte-different worker script = a new version
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r!.update()));

    const banner = page.getByRole('status').filter({ hasText: 'نسخهٔ جدید' });
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1000); // give a (wrong) automatic reload the chance to happen
    await expect(dlg.getByLabel('دلیل')).toHaveValue('در حال تایپ');
    await expect(dlg.getByLabel('مبلغ')).toHaveValue('۵٬۰۰۰');
    // The form is a modal dialog (the rest of the page is inert), so the user finishes it first, then answers the banner.
    await dlg.getByRole('button', { name: 'ثبت و بستن' }).click();
    await expect(dlg).toBeHidden();
    await expect(page.locator('main')).toContainText('در حال تایپ');

    await banner.getByRole('button', { name: 'بعداً' }).click();
    await expect(banner).toBeHidden();

    // A later check finds the same waiting worker; the prompt comes back and the click now reloads.
    srv.setVersion('v3');
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r!.update()));
    await expect(banner).toBeVisible({ timeout: 20_000 });
    const navigated = page.waitForEvent('load');
    await banner.getByRole('button', { name: 'به‌روزرسانی' }).click();
    await navigated;
    await expect(page.getByRole('heading', { level: 1, name: 'داشبورد' })).toBeVisible();
  } finally {
    await context.close();
    await srv.close();
  }
});
