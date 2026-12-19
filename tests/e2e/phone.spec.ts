import { expect, test } from '@playwright/test';
import { holeCenter, openApp } from './helpers/board.ts';
import { place } from './helpers/build.ts';
import { Touch } from './helpers/touch.ts';

test.skip(
  ({ isMobile }) => !isMobile,
  'Phone layout; desktop has the header toolbar (tests in edit.spec.ts)',
);

for (const size of [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
]) {
  test(`REQ-MOB-008: all building buttons fit at ${size.width}×${size.height}, each at least 44 px`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openApp(page);
    const bar = page.getByRole('navigation', { name: 'Board tools' });
    // Pause, Step and Reset are rows of the Time menu on phones (Phase 7a design §2.1).
    for (const name of ['Parts', 'Wire', 'Meter', 'Run', 'Time: 1×', 'Undo', 'Redo']) {
      const b = await bar.getByRole('button', { name, exact: true }).boundingBox();
      expect(b, name).not.toBeNull();
      expect(b?.width ?? 0, name).toBeGreaterThanOrEqual(44);
      expect(b?.height ?? 0, name).toBeGreaterThanOrEqual(44);
      expect((b?.x ?? 0) + (b?.width ?? 0), name).toBeLessThanOrEqual(size.width);
    }
    await place(page, 'resistor-470', 'c30');
    const sel = page.getByRole('toolbar', { name: 'Selected item' });
    for (const name of ['Delete', 'Inspect']) {
      const b = await sel.getByRole('button', { name }).boundingBox();
      expect(b?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      size.width,
    );
  });
}

test('REQ-MOB-009: sheets open at half, resize by the handle, leave the board pannable, one at a time', async ({
  page,
}) => {
  await openApp(page);
  await page.locator('[data-testid="parts-button"]:visible').tap();
  const sheet = page.getByTestId('sheet-bin');
  await expect(sheet).toHaveAttribute('data-height', 'half');
  const handle = sheet.getByTestId('sheet-handle');
  const h = await handle.boundingBox();
  if (!h) throw new Error('no handle');
  const touch = await Touch.attach(page);
  const start = { x: h.x + h.width / 2, y: h.y + h.height / 2 };
  await touch.drag(start, { x: start.x, y: 60 });
  await expect(sheet).toHaveAttribute('data-height', 'full');
  const h2 = await handle.boundingBox();
  await touch.drag({ x: start.x, y: (h2?.y ?? 0) + 10 }, { x: start.x, y: 830 });
  await expect(sheet).toHaveAttribute('data-height', 'peek');
  // The board above the peeking sheet still pans.
  const p = await holeCenter(page, 'c20');
  await touch.drag(p, { x: p.x, y: p.y + 60 });
  const q = await holeCenter(page, 'c20');
  expect(q.y - p.y).toBeGreaterThan(50);
  // Opening the meter closes the parts sheet.
  await page.locator('[data-testid="meter-button"]:visible').tap();
  await expect(page.getByTestId('sheet-meter')).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await page.getByRole('button', { name: 'Close instruments' }).tap();
  await expect(page.getByTestId('sheet-meter')).toHaveCount(0);
});
