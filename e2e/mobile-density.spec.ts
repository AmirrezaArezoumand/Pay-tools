import { test, expect } from '@playwright/test';

// Mobile (below the lg breakpoint) is denser and more minimal; desktop is untouched.
test('mobile is compact but keeps comfortable tap targets; desktop keeps its size', async ({ page }, testInfo) => {
  await page.goto('/');
  const isMobile = testInfo.project.name === 'mobile';
  const rootPx = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const add = await page.getByRole('button', { name: 'ثبت تراکنش' }).first().boundingBox();
  const mainPad = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('main')!).paddingTop));
  if (isMobile) {
    expect(rootPx).toBe(14);
    expect(mainPad).toBeLessThanOrEqual(12);
    expect(add!.height).toBeGreaterThanOrEqual(40); // primary tap targets are not shrunk below 40px
  } else if (testInfo.project.name === 'desktop') {
    expect(rootPx).toBe(16);
    expect(mainPad).toBe(32);
    expect(add!.height).toBe(40);
  }
  const menu = page.getByRole('button', { name: 'باز کردن منو' });
  if (await menu.isVisible()) expect((await menu.boundingBox())!.height).toBeGreaterThanOrEqual(40);
});
