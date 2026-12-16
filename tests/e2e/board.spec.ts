import { expect, test } from '@playwright/test';
import { holeCenter, highlighted, openApp } from './helpers/board.ts';

test('REQ-BB-009: the board shows all 830 holes as vector graphics', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('[data-hole]')).toHaveCount(830);
  await expect(page.locator('svg.board image')).toHaveCount(0);
});

test('REQ-BB-009: hole positions follow the model geometry', async ({ page }) => {
  await openApp(page);
  const rotated = (await page.locator('svg.board').getAttribute('data-rotation')) === '90';
  const a1 = await holeCenter(page, 'a1');
  const a2 = await holeCenter(page, 'a2');
  const j1 = await holeCenter(page, 'j1');
  const pitch = Math.hypot(a2.x - a1.x, a2.y - a1.y);
  // a and j are 11 pitches apart across the board; rows run along the long axis.
  expect(Math.hypot(j1.x - a1.x, j1.y - a1.y) / pitch).toBeCloseTo(11, 1);
  if (rotated) expect(a2.y).toBeGreaterThan(a1.y);
  else expect(a2.x).toBeGreaterThan(a1.x);
  const tp1 = await holeCenter(page, 'top+:1');
  const bm50 = await holeCenter(page, 'bottom-:50');
  expect(Math.hypot(bm50.x - tp1.x, bm50.y - tp1.y) / pitch).toBeGreaterThan(50);
});

test('REQ-BB-010: the split-rails switch adds break markers and splits connectivity', async ({
  page,
  isMobile,
}) => {
  await openApp(page);
  await expect(page.locator('[data-split-marker]')).toHaveCount(0);
  // The switch lives in Settings at every width (REQ-UI-003).
  await page.getByRole('button', { name: 'Settings' }).click();
  const sw = page.getByRole('switch', { name: 'Split rails' });
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-split-marker]')).toHaveCount(4);
  await page.getByRole('button', { name: 'Close settings' }).click();
  if (!isMobile) {
    const p = await holeCenter(page, 'top+:3');
    await page.mouse.move(p.x, p.y);
    await expect.poll(async () => (await highlighted(page)).length).toBe(25);
  }
  await page.getByRole('button', { name: 'Settings' }).click();
  await sw.click();
  await expect(page.locator('[data-split-marker]')).toHaveCount(0);
});
