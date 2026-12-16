import { expect, test } from '@playwright/test';
import { boardAreaBox, openApp } from './helpers/board.ts';

for (const size of [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
]) {
  test(`REQ-MOB-001: ${size.width}×${size.height} has no page scrolling and a large board area`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openApp(page);
    const dims = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
      w: window.innerWidth,
      h: window.innerHeight,
    }));
    expect(dims.sw).toBeLessThanOrEqual(dims.w);
    expect(dims.sh).toBeLessThanOrEqual(dims.h);
    const area = await boardAreaBox(page);
    const phonePortrait = size.width < 600 && size.height > size.width;
    if (phonePortrait) expect(area.height / size.height).toBeGreaterThanOrEqual(0.6);
    else
      expect((area.width * area.height) / (size.width * size.height)).toBeGreaterThanOrEqual(0.7);
  });
}

test('REQ-MOB-007: a portrait phone shows the board rotated with upright labels', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await expect(page.locator('svg.board')).toHaveAttribute('data-rotation', '90');
  const label = page.locator('.board__label').first();
  await expect(label).toHaveAttribute('transform', /^rotate\(-90 /);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('svg.board')).toHaveAttribute('data-rotation', '0');
});

test('REQ-MOB-001: phone-only and wide-only controls appear only at their sizes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  // Settings and Help show at every width; settings live only in Settings (REQ-UI-003).
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Help' })).toBeVisible();
  await expect(page.getByRole('toolbar', { name: 'Building tools' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Board tools' })).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('toolbar', { name: 'Building tools' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Board tools' })).toBeVisible();
});
