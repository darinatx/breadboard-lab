import { expect, test } from '@playwright/test';

test('REQ-NFR-004: app shell loads and shows the title', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Breadboard Lab' })).toBeVisible();
  await expect(page).toHaveTitle('Breadboard Lab');
});

test('REQ-NFR-006: no horizontal scrolling at 360 px wide', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
});

test('REQ-NFR-006: sets a mobile viewport meta tag', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /width=device-width/,
  );
});
