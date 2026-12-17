import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'ثبت تراکنش' });
const card = (page: Page, name: string) => page.getByRole('group', { name });
const main = (page: Page) => page.locator('main');

async function add(page: Page, o: { type?: 'income'; amount: string; reason: string }) {
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  await expect(dialog(page)).toBeVisible();
  if (o.type === 'income') await dialog(page).getByRole('radio', { name: 'درآمد' }).click();
  await dialog(page).getByLabel('مبلغ').fill(o.amount);
  await dialog(page).getByLabel('دلیل').fill(o.reason);
  await dialog(page).getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(page.getByText('ثبت شد').first()).toBeVisible();
  await expect(dialog(page)).toBeHidden();
}
const goto = async (page: Page, name: string) => {
  const menu = page.getByRole('button', { name: 'باز کردن منو' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('link', { name, exact: true }).click();
};
async function download(page: Page): Promise<string> {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'دانلود فایل پشتیبان' }).click()]);
  const path = join(mkdtempSync(join(tmpdir(), 'paytools-')), dl.suggestedFilename());
  await dl.saveAs(path);
  return path;
}
const choose = (page: Page, path: string) => page.getByLabel('انتخاب فایل پشتیبان').setInputFiles(path);
const dlg = (page: Page, name: string) => page.getByRole('dialog', { name });

test.beforeEach(async ({ page }) => { await page.goto('/'); });

test('export → wipe everything → restore from the file brings back identical numbers, with a safety snapshot', async ({ page }) => {
  await add(page, { type: 'income', amount: '35000000', reason: 'حقوق' });
  await add(page, { amount: '1200000', reason: 'خرید نان' });
  await expect(card(page, 'موجودی کل')).toContainText('۳۳٬۸۰۰٬۰۰۰');

  await goto(page, 'پشتیبان‌گیری');
  await expect(page.getByText('هنوز پشتیبان نگرفته‌اید')).toBeVisible();
  const file = await download(page);
  expect(file).toMatch(/paytools-backup-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(page.getByText(/آخرین پشتیبان:/)).toBeVisible();

  // wipe: needs the typed word
  await page.getByRole('button', { name: 'حذف همهٔ داده‌ها…' }).click();
  const wipe = dlg(page, 'حذف همهٔ داده‌ها');
  await expect(wipe.getByRole('button', { name: 'حذف همه' })).toBeDisabled();
  await wipe.getByRole('textbox').fill('حذف');
  await wipe.getByRole('button', { name: 'حذف همه' }).click();
  await expect(wipe).toBeHidden();
  await goto(page, 'داشبورد');
  await expect(card(page, 'موجودی کل')).toHaveCount(0); // first-run empty dashboard

  // restore with preview
  await goto(page, 'پشتیبان‌گیری');
  await choose(page, file);
  const preview = dlg(page, 'پیش‌نمایش بازیابی');
  await expect(preview.getByTestId('preview-file-transactions')).toHaveText('۲');
  await expect(preview.getByTestId('preview-current-transactions')).toHaveText('۰');
  await preview.getByRole('button', { name: 'جایگزین کردن داده‌ها' }).click();
  await expect(preview).toBeHidden();
  await goto(page, 'داشبورد');
  await expect(card(page, 'موجودی کل')).toContainText('۳۳٬۸۰۰٬۰۰۰');
  await goto(page, 'تاریخچه تراکنش‌ها');
  await expect(main(page)).toContainText('خرید نان');
  await expect(main(page)).toContainText('حقوق');

  // the safety snapshot taken before the restore holds the empty state; going back to it empties the data again
  await goto(page, 'پشتیبان‌گیری');
  await expect(page.getByText('قبل از بازیابی یا حذف').first()).toBeVisible();
  await page.getByRole('button', { name: /^بازیابی نسخهٔ/ }).first().click();
  const p2 = dlg(page, 'پیش‌نمایش بازیابی');
  await expect(p2.getByTestId('preview-current-transactions')).toHaveText('۲');
  await p2.getByRole('button', { name: 'انصراف' }).click();
  await expect(p2).toBeHidden();
  await goto(page, 'تاریخچه تراکنش‌ها');
  await expect(main(page)).toContainText('خرید نان'); // cancelling changed nothing
});

test('a tampered or broken file is refused and nothing changes', async ({ page }) => {
  await add(page, { amount: '500000', reason: 'قهوه' });
  await goto(page, 'پشتیبان‌گیری');
  const good = readFileSync(await download(page), 'utf8');
  const dir = mkdtempSync(join(tmpdir(), 'paytools-bad-'));

  const tampered = join(dir, 'tampered.json');
  writeFileSync(tampered, good.replace('قهوه', 'قهوه!'));
  await choose(page, tampered);
  await expect(page.getByRole('alert')).toContainText('خراب یا دست‌کاری');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const truncated = join(dir, 'truncated.json');
  writeFileSync(truncated, good.slice(0, good.length / 2));
  await choose(page, truncated);
  await expect(page.getByRole('alert')).toContainText('ناقص یا خراب');

  const newer = join(dir, 'newer.json');
  writeFileSync(newer, good.replace('"schemaVersion": 1', '"schemaVersion": 7'));
  await choose(page, newer);
  await expect(page.getByRole('alert')).toContainText('نسخه جدیدتر برنامه');

  await goto(page, 'تاریخچه تراکنش‌ها');
  await expect(main(page)).toContainText('قهوه');
  await expect(main(page)).not.toContainText('قهوه!');
});

test('auto-write rewrites the chosen file after a change (file picker stubbed)', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __writes: string[]; showSaveFilePicker: () => Promise<unknown> };
    w.__writes = [];
    w.showSaveFilePicker = async () => ({
      name: 'auto.json',
      queryPermission: async () => 'granted',
      requestPermission: async () => 'granted',
      createWritable: async () => ({ write: async (d: string) => { w.__writes.push(d); }, close: async () => {} }),
    });
  });
  await page.goto('/');
  await goto(page, 'پشتیبان‌گیری');
  await page.getByRole('button', { name: 'انتخاب فایل برای پشتیبان خودکار' }).click();
  await expect(page.getByText('پشتیبان خودکار فعال است')).toBeVisible();
  await expect(page.getByText(/auto\.json/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __writes: string[] }).__writes.length)).toBe(1);

  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  await dialog(page).getByLabel('مبلغ').fill('250000');
  await dialog(page).getByLabel('دلیل').fill('تاکسی خودکار');
  await dialog(page).getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __writes: string[] }).__writes.at(-1)?.includes('تاکسی خودکار')), { timeout: 15_000 }).toBe(true);
});

test('the dashboard reminds about a backup after a week and “later” hides it', async ({ page }) => {
  await page.clock.install({ time: new Date(Date.now() - 9 * 86_400_000) });
  await page.goto('/');
  await add(page, { amount: '100000', reason: 'قدیمی' });
  await page.clock.setSystemTime(new Date());
  await page.reload();
  const banner = page.getByRole('region', { name: 'یادآوری پشتیبان' });
  await expect(banner).toBeVisible();
  await banner.getByRole('button', { name: 'بعداً' }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(banner).toBeHidden();
});
