import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';

// One realistic month of use, start to finish, on every viewport.
const card = (page: Page, name: string) => page.getByRole('group', { name });
const main = (page: Page) => page.locator('main');
async function goto(page: Page, name: string) {
  const menu = page.getByRole('button', { name: 'باز کردن منو' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('link', { name, exact: true }).click();
}
async function add(page: Page, o: { income?: boolean; amount: string; reason: string; category?: string }) {
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  const d = page.getByRole('dialog', { name: 'ثبت تراکنش' });
  if (o.income) await d.getByRole('radio', { name: 'درآمد' }).click();
  await d.getByLabel('مبلغ').fill(o.amount);
  await d.getByLabel('دلیل').fill(o.reason);
  if (o.category) await d.getByLabel('دسته').selectOption({ label: o.category });
  await d.getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(d).toBeHidden();
}

test('first run → record → budget → reports → PDF → backup → wipe → restore, numbers intact', async ({ page }) => {
  await page.goto('/');
  await expect(main(page)).toContainText('داشبورد');

  await add(page, { income: true, amount: '40000000', reason: 'حقوق آذر', category: 'حقوق' });
  await add(page, { amount: '9000000', reason: 'اجاره', category: 'مسکن و اجاره' });
  await add(page, { amount: '2500000', reason: 'خرید ماهانه', category: 'خوراک' });
  await expect(card(page, 'موجودی کل')).toContainText('۲۸٬۵۰۰٬۰۰۰');

  await goto(page, 'بودجه');
  await card(page, 'سقف کل ماه').getByRole('textbox', { name: 'سقف کل ماه' }).fill('10000000');
  await card(page, 'سقف کل ماه').getByRole('button', { name: /ذخیره/ }).click();
  await expect(card(page, 'سقف کل ماه')).toContainText('۱۱٬۵۰۰٬۰۰۰'); // 11.5M spent of a 10M cap → over by 1.5M

  await goto(page, 'گزارش ماهانه');
  await expect(card(page, 'خالص')).toContainText('۲۸٬۵۰۰٬۰۰۰');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'خروجی PDF' }).click()]);
  expect(await pdf.path()).toBeTruthy();

  await goto(page, 'تنظیمات');
  await page.getByRole('radiogroup', { name: 'تقویم' }).getByRole('radio', { name: 'میلادی' }).click();
  await expect(page.getByRole('radiogroup', { name: 'تقویم' }).getByRole('radio', { name: 'میلادی' })).toBeChecked();
  await goto(page, 'داشبورد');
  await expect(card(page, 'موجودی کل')).toContainText('۲۸٬۵۰۰٬۰۰۰'); // calendar is display-only

  await goto(page, 'پشتیبان‌گیری');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'دانلود فایل پشتیبان' }).click()]);
  const file = join(mkdtempSync(join(tmpdir(), 'paytools-j-')), 'backup.json');
  await dl.saveAs(file);

  await page.getByRole('button', { name: 'حذف همهٔ داده‌ها…' }).click();
  const wipe = page.getByRole('dialog', { name: 'حذف همهٔ داده‌ها' });
  await wipe.getByRole('textbox').fill('حذف');
  await wipe.getByRole('button', { name: 'حذف همه' }).click();
  await expect(wipe).toBeHidden();

  await page.getByLabel('انتخاب فایل پشتیبان').setInputFiles(file);
  const preview = page.getByRole('dialog', { name: 'پیش‌نمایش بازیابی' });
  await expect(preview.getByTestId('preview-file-transactions')).toHaveText('۳');
  await preview.getByRole('button', { name: 'جایگزین کردن داده‌ها' }).click();
  await expect(preview).toBeHidden();

  await goto(page, 'داشبورد');
  await expect(card(page, 'موجودی کل')).toContainText('۲۸٬۵۰۰٬۰۰۰');
  await goto(page, 'تاریخچه تراکنش‌ها');
  for (const r of ['حقوق آذر', 'اجاره', 'خرید ماهانه']) await expect(main(page)).toContainText(r);
  await page.reload(); // survives a reload (data is in IndexedDB)
  await expect(main(page)).toContainText('اجاره');
});
