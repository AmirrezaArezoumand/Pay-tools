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
  await expect(dialog(page).getByLabel('مبلغ')).toBeFocused(); // typing starts immediately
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

const save = async (page: Page, name = 'ثبت و بستن') => dialog(page).getByRole('button', { name }).click();

test('foreign currency: live toman preview, stored with original amount shown', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('ارز').selectOption('USD');
  await dialog(page).getByLabel('مبلغ').fill('50');
  await dialog(page).getByLabel('دلیل').fill('اشتراک دلاری');
  await dialog(page).getByLabel('نرخ هر ۱ دلار آمریکا به تومان').fill('95000');
  await expect(dialog(page).getByText('≈ ۴٬۷۵۰٬۰۰۰ تومان')).toBeVisible();
  await save(page);
  const row = page.getByRole('listitem').filter({ hasText: 'اشتراک دلاری' });
  await expect(row).toContainText('۵۰ USD');
  await expect(row).toContainText('۴٬۷۵۰٬۰۰۰');
  // the rate is remembered for the next USD entry
  await openAdd(page);
  await dialog(page).getByLabel('ارز').selectOption('USD');
  await expect(dialog(page).getByLabel('نرخ هر ۱ دلار آمریکا به تومان')).toHaveValue('۹۵٬۰۰۰');
});

test('switching currency never keeps the previous rate', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('ارز').selectOption('USD');
  await dialog(page).getByLabel('نرخ هر ۱ دلار آمریکا به تومان').fill('95000');
  await dialog(page).getByLabel('ارز').selectOption('EUR');
  await expect(dialog(page).getByLabel('نرخ هر ۱ یورو به تومان')).toHaveValue('');
});

test('duplicate warning: cancel saves nothing, confirm saves', async ({ page }) => {
  const fill = async () => {
    await openAdd(page);
    await dialog(page).getByLabel('مبلغ').fill('777');
    await dialog(page).getByLabel('دلیل').fill('تکراری');
    await save(page);
  };
  await fill();
  await expect(page.getByRole('listitem').filter({ hasText: 'تکراری' })).toHaveCount(1);
  await fill();
  await expect(page.getByText(/تراکنش مشابهی/)).toBeVisible();
  await page.getByRole('button', { name: 'انصراف' }).click();
  await dialog(page).getByRole('button', { name: 'بستن', exact: true }).click();
  await page.getByRole('button', { name: 'دور بینداز' }).click(); // the typed row is unsaved, so closing asks first
  await expect(page.getByRole('listitem').filter({ hasText: 'تکراری' })).toHaveCount(1);
  await fill();
  await page.getByRole('button', { name: 'ثبت کن' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'تکراری' })).toHaveCount(2);
});

test('a future date warns, still saves, and the row is badged «آینده»', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('مبلغ').fill('100');
  await dialog(page).getByLabel('دلیل').fill('آینده‌نگر');
  await dialog(page).getByLabel('تاریخ', { exact: true }).fill('۱۵۰۰/۰۱/۰۱');
  await dialog(page).getByLabel('تاریخ', { exact: true }).blur();
  await expect(dialog(page).getByText('این تراکنش برای تاریخ آینده ثبت می‌شود')).toBeVisible();
  await save(page);
  await expect(page.getByRole('listitem').filter({ hasText: 'آینده‌نگر' })).toContainText('آینده');
});

test('Esc with the calendar open closes only the calendar, never the form', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('دلیل').fill('نباید پاک شود');
  await dialog(page).getByRole('button', { name: 'باز کردن تقویم' }).click();
  await expect(dialog(page).getByRole('grid')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page).getByRole('grid')).toBeHidden();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByLabel('دلیل')).toHaveValue('نباید پاک شود');
});

test('a drag that ends on the backdrop does not close the form or lose typed text', async ({ page }) => {
  await openAdd(page);
  const reason = dialog(page).getByLabel('دلیل');
  await reason.fill('متن مهم');
  const box = (await reason.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(5, 5); // release over the backdrop
  await page.mouse.up();
  await expect(dialog(page)).toBeVisible();
  await expect(reason).toHaveValue('متن مهم');
});

test('«ثبت و بعدی» keeps focus flowing and its toast is visible above the open dialog', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('مبلغ').fill('10');
  await dialog(page).getByLabel('دلیل').fill('اولی');
  await save(page, 'ثبت و بعدی');
  await expect(dialog(page).getByLabel('مبلغ')).toBeFocused();
  const toast = page.getByText('ثبت شد');
  await expect(toast).toBeVisible();
  // The region is a popover in the top layer: it is drawn above the modal's backdrop, not under it.
  const inTopLayer = await toast.evaluate((el) => !!el.closest('[popover]')?.matches(':popover-open'));
  expect(inTopLayer).toBe(true);
  await page.screenshot({ path: 'test-results/toast-over-dialog.png' });
});

test('delete puts keyboard focus on «برگردان» and Enter undoes', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('مبلغ').fill('10');
  await dialog(page).getByLabel('دلیل').fill('کیبوردی');
  await save(page);
  const row = page.getByRole('listitem').filter({ hasText: 'کیبوردی' });
  await row.getByRole('button', { name: 'حذف کیبوردی' }).click();
  await page.getByRole('button', { name: 'حذف کن' }).click();
  await expect(page.getByRole('button', { name: 'برگردان' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row).toHaveCount(1);
});

test('month filter keeps this month and hides it for another month', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('مبلغ').fill('10');
  await dialog(page).getByLabel('دلیل').fill('امروزی');
  await save(page);
  await page.getByLabel('بازه').selectOption('month');
  await expect(page.getByRole('listitem').filter({ hasText: 'امروزی' })).toHaveCount(1);
  const month = page.getByLabel('ماه', { exact: true });
  const current = await month.inputValue();
  await month.selectOption(current === '1' ? '2' : '1');
  await expect(page.getByText('نتیجه‌ای پیدا نشد')).toBeVisible();
  await page.getByRole('button', { name: 'پاک‌کردن فیلترها' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'امروزی' })).toHaveCount(1);
});

test('the «تومان» suffix never overlaps the typed amount', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('ارز').selectOption('USD');
  for (const label of ['مبلغ', 'نرخ هر ۱ دلار آمریکا به تومان']) {
    const input = dialog(page).getByLabel(label);
    await input.fill('95000');
    const overlap = await input.evaluate((el: HTMLInputElement) => {
      const suffix = el.parentElement!.querySelector('span');
      if (!suffix) return false;
      const s = suffix.getBoundingClientRect();
      const i = el.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(el).paddingLeft);
      // text starts at the left (dir=ltr); the suffix sits on the left edge in an RTL page
      return s.right > i.left + pad + 0.5 && s.left < i.left + pad + 40 && s.left >= i.left;
    });
    expect(overlap, label).toBe(false);
  }
});

test('closing a half-filled form asks first; discarding writes nothing', async ({ page }) => {
  await openAdd(page);
  await dialog(page).getByLabel('دلیل').fill('نیمه‌کاره');
  await page.keyboard.press('Escape');
  const ask = page.getByRole('dialog', { name: 'بستن بدون ذخیره؟' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'ادامهٔ ویرایش' }).click();
  await expect(dialog(page).getByLabel('دلیل')).toHaveValue('نیمه‌کاره');
  await page.keyboard.press('Escape');
  await ask.getByRole('button', { name: 'دور بینداز' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('listitem').filter({ hasText: 'نیمه‌کاره' })).toHaveCount(0);
});
