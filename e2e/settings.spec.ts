import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { pdfPages } from '../src/pdf/pdf-text';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'ثبت تراکنش' });
const card = (page: Page, name: string) => page.getByRole('group', { name });

async function add(page: Page, o: { type?: 'income'; amount: string; reason: string; category?: string }) {
  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  await expect(dialog(page)).toBeVisible();
  if (o.type === 'income') await dialog(page).getByRole('radio', { name: 'درآمد' }).click();
  if (o.category) await dialog(page).getByLabel('دسته').selectOption({ label: o.category });
  await dialog(page).getByLabel('مبلغ').fill(o.amount);
  await dialog(page).getByLabel('دلیل').fill(o.reason);
  await dialog(page).getByRole('button', { name: 'ثبت و بستن' }).click();
  await expect(page.getByText('ثبت شد').first()).toBeVisible();
  await expect(dialog(page)).toBeHidden();
}

/** On narrow screens the sidebar is a drawer behind a menu button. */
const goto = async (page: Page, name: string) => {
  const menu = page.getByRole('button', { name: 'باز کردن منو' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('link', { name, exact: true }).click();
};

test.beforeEach(async ({ page }) => { await page.goto('/'); });

test('switching calendar and unit changes only the display, never a total', async ({ page }) => {
  await add(page, { type: 'income', amount: '35000000', reason: 'حقوق' });
  await add(page, { amount: '1200000', reason: 'خرید' });
  await expect(card(page, 'موجودی کل')).toContainText('۳۳٬۸۰۰٬۰۰۰');

  await goto(page, 'تنظیمات');
  await page.getByRole('radiogroup', { name: 'تقویم' }).getByRole('radio', { name: 'میلادی' }).click();
  await goto(page, 'تاریخچه تراکنش‌ها');
  await expect(page.locator('main').getByText(/۲۰۲[۰-۹]\/[۰-۹]{2}\/[۰-۹]{2}/).first()).toBeVisible(); // dates are Gregorian now
  await goto(page, 'داشبورد');
  await expect(card(page, 'موجودی کل')).toContainText('۳۳٬۸۰۰٬۰۰۰');
  await expect(card(page, 'درآمد ماه')).toContainText('۳۵٬۰۰۰٬۰۰۰');
  await goto(page, 'گزارش ماهانه'); // the report of the current Gregorian month holds the same two rows
  await expect(page.locator('main')).toContainText('۳۵٬۰۰۰٬۰۰۰');
  await expect(page.locator('main')).toContainText('۱٬۲۰۰٬۰۰۰');

  await goto(page, 'تنظیمات');
  await page.getByRole('radiogroup', { name: 'واحد نمایش مبلغ' }).getByRole('radio', { name: 'ریال' }).click();
  await goto(page, 'داشبورد');
  await expect(card(page, 'موجودی کل')).toContainText('۳۳۸٬۰۰۰٬۰۰۰'); // same money, in rial
  await page.reload(); // persisted
  await expect(card(page, 'موجودی کل')).toContainText('۳۳۸٬۰۰۰٬۰۰۰');
  await goto(page, 'تاریخچه تراکنش‌ها');
  await expect(page.locator('main')).toContainText('۳۵۰٬۰۰۰٬۰۰۰');
  await expect(page.locator('main')).toContainText('۱۲٬۰۰۰٬۰۰۰');
});

test('initial balance asks for confirmation and then joins the total', async ({ page }) => {
  await add(page, { type: 'income', amount: '1000000', reason: 'حقوق' });
  await goto(page, 'تنظیمات');
  await page.getByRole('textbox', { name: 'موجودی اولیه' }).fill('500000');
  await page.getByRole('button', { name: 'ذخیره موجودی اولیه' }).click();
  const confirm = page.getByRole('dialog', { name: 'تأیید تغییر موجودی اولیه' });
  await expect(confirm).toContainText('۱٬۰۰۰٬۰۰۰');
  await expect(confirm).toContainText('۱٬۵۰۰٬۰۰۰');
  await confirm.getByRole('button', { name: 'انصراف' }).click();
  await goto(page, 'داشبورد');
  await expect(card(page, 'موجودی کل')).toContainText('۱٬۰۰۰٬۰۰۰');
  await goto(page, 'تنظیمات');
  await page.getByRole('textbox', { name: 'موجودی اولیه' }).fill('500000');
  await page.getByRole('button', { name: 'ذخیره موجودی اولیه' }).click();
  await page.getByRole('button', { name: 'تأیید و ذخیره' }).click();
  await goto(page, 'داشبورد');
  await expect(card(page, 'موجودی کل')).toContainText('۱٬۵۰۰٬۰۰۰');
});

test('a budget cap warns at 80% and at 100% on the page and on the dashboard', async ({ page }) => {
  await add(page, { type: 'income', amount: '5000000', reason: 'حقوق' });
  await goto(page, 'بودجه');
  const overall = card(page, 'سقف کل ماه');
  await overall.getByRole('textbox', { name: 'سقف کل ماه' }).fill('1000000');
  await overall.getByRole('button', { name: 'ذخیره' }).click();
  await expect(overall).toContainText('۰٪ مصرف شده');

  await goto(page, 'داشبورد');
  await add(page, { amount: '850000', reason: 'اجاره' });
  await expect(card(page, 'بودجهٔ ماه')).toContainText('۸۵٪ مصرف شده — نزدیک سقف');
  await add(page, { amount: '250000', reason: 'خرید' });
  await expect(card(page, 'بودجهٔ ماه')).toContainText('از سقف گذشته: ۱۰۰٬۰۰۰ تومان');
  await goto(page, 'بودجه');
  await expect(card(page, 'سقف کل ماه')).toContainText('از سقف گذشته: ۱۰۰٬۰۰۰ تومان');
});

test('a new category is offered in the entry form; one with transactions is archived and leaves the form', async ({ page }) => {
  await goto(page, 'تنظیمات');
  const cats = card(page, 'دسته‌ها');
  await cats.getByRole('button', { name: 'افزودن دسته' }).click();
  await page.getByRole('dialog').getByLabel('نام دسته').fill('حیوانات خانگی');
  await page.getByRole('dialog').getByRole('button', { name: 'ذخیره' }).click();
  await expect(cats.getByText('حیوانات خانگی')).toBeVisible();

  await add(page, { amount: '120000', reason: 'غذای گربه', category: 'حیوانات خانگی' });
  await goto(page, 'تنظیمات');
  await cats.getByRole('button', { name: 'حذف حیوانات خانگی' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'بایگانی' }).click();
  await expect(cats.getByRole('list', { name: 'دسته‌های بایگانی‌شده' })).toContainText('حیوانات خانگی');

  await page.getByRole('button', { name: 'ثبت تراکنش' }).first().click();
  await expect(dialog(page).getByLabel('دسته').getByRole('option', { name: 'حیوانات خانگی' })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'بستن', exact: true }).click();
  await goto(page, 'تاریخچه تراکنش‌ها'); // the transaction keeps its category name
  await expect(page.locator('main').getByText('حیوانات خانگی').locator('visible=true').first()).toBeVisible();
});

test('the unit chosen in settings reaches the PDF text', async ({ page }) => {
  await add(page, { amount: '100000', reason: 'خرید' });
  await goto(page, 'تنظیمات');
  const rial = page.getByRole('radiogroup', { name: 'واحد نمایش مبلغ' }).getByRole('radio', { name: 'ریال' });
  await rial.click();
  await expect(rial).toBeChecked(); // checked = the setting is stored (the radio follows the database)
  await page.goto('/reports/monthly');
  const button = page.getByRole('button', { name: 'خروجی PDF' });
  await expect(button).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const text = (await pdfPages(new Uint8Array(readFileSync((await download.path())!)))).join(' ').replace(/\s+/g, ' ');
  expect(text).toContain('مبالغ به ریال');
  expect(text).toContain('۱٬۰۰۰٬۰۰۰'); // 100,000 toman = 1,000,000 rial
  expect(text).not.toContain('مبالغ به تومان');
});
