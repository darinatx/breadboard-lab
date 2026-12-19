import { expect, test, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { boardAreaBox, holeCenter, openApp, zoomScale } from './helpers/board.ts';
import { loadCircuit } from './helpers/build.ts';

async function bodyBox(page: Page) {
  const b = await page.locator('.board__body').boundingBox();
  if (!b) throw new Error('no board body');
  return b;
}

test('REQ-BB-011: on load the whole board is visible and centered', async ({ page }) => {
  for (const size of [
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await openApp(page);
    const area = await boardAreaBox(page);
    const body = await bodyBox(page);
    expect(body.x).toBeGreaterThanOrEqual(area.x - 1);
    expect(body.y).toBeGreaterThanOrEqual(area.y - 1);
    expect(body.x + body.width).toBeLessThanOrEqual(area.x + area.width + 1);
    expect(body.y + body.height).toBeLessThanOrEqual(area.y + area.height + 1);
    expect(Math.abs(body.x + body.width / 2 - (area.x + area.width / 2))).toBeLessThanOrEqual(1);
  }
});

test('REQ-BB-011, REQ-UI-008: before any zoom or pan, a window resize refits the board inside a 16 px margin', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  await page.setViewportSize({ width: 900, height: 700 });
  const m = 16;
  await expect
    .poll(async () => {
      const area = await boardAreaBox(page);
      const body = await bodyBox(page);
      return Math.round(
        Math.max(body.width / (area.width - 2 * m), body.height / (area.height - 2 * m)) * 100,
      );
    })
    .toBe(100);
});

test('REQ-BB-014: zoom buttons step the zoom, fit restores it, and are touch-sized', async ({
  page,
}) => {
  await openApp(page);
  const fitZoom = await zoomScale(page);
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  for (const name of ['Zoom in', 'Zoom out', 'Fit board']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  await zoomIn.click();
  await expect.poll(() => zoomScale(page)).toBeCloseTo(fitZoom * 1.5, 3);
  await zoomIn.click();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect.poll(() => zoomScale(page)).toBeCloseTo(fitZoom * 1.5, 3);
  await page.getByRole('button', { name: 'Fit board' }).click();
  await expect.poll(() => zoomScale(page)).toBeCloseTo(fitZoom, 3);
});

test('REQ-BB-011, REQ-UI-008: after Fit, supplies beside the rails are whole and clear of the zoom buttons', async ({
  page,
  isMobile,
}) => {
  // A bench supply on the top rails at column 3 and a USB supply on the bottom rails, as a
  // player puts them: at 375 × 812 the board turns and both sit beside it, the bench supply
  // at the top right by the zoom buttons (Phase 7a design §2).
  const doc = circuit()
    .part('PS1', 'bench-supply-15v', { '+': 'top+:3', '-': 'top-:3' })
    .part('USB1', 'usb-5v', { '+': 'bottom+:3', '-': 'bottom-:3' })
    .build();
  for (const size of [
    { width: 375, height: 812 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await openApp(page);
    await loadCircuit(page, doc);
    const fitButton = page.getByRole('button', { name: 'Fit board' });
    if (isMobile) await fitButton.tap();
    else await fitButton.click();
    const zoom = await page.getByRole('group', { name: 'Zoom' }).boundingBox();
    const area = await boardAreaBox(page);
    if (!zoom) throw new Error('no zoom buttons');
    for (const id of ['PS1', 'USB1']) {
      const part = await page.locator(`[data-part-id="${id}"]`).boundingBox();
      if (!part) throw new Error(`${id} not drawn`);
      // At least --space-2 (8 px) from the zoom group, sub-pixel rounding aside.
      const gap = Math.max(
        zoom.x - (part.x + part.width),
        part.x - (zoom.x + zoom.width),
        zoom.y - (part.y + part.height),
        part.y - (zoom.y + zoom.height),
      );
      expect(gap, `${id} at ${size.width} px`).toBeGreaterThanOrEqual(7.9);
      // Whole, inside the board area's 16 px margin.
      expect(part.x).toBeGreaterThanOrEqual(area.x + 15.5);
      expect(part.y).toBeGreaterThanOrEqual(area.y + 15.5);
      expect(part.x + part.width).toBeLessThanOrEqual(area.x + area.width - 15.5);
      expect(part.y + part.height).toBeLessThanOrEqual(area.y + area.height - 15.5);
    }
  }
});

test('REQ-BB-019, REQ-UI-005: Help opens on the first visit, matches the device, never covers the zoom buttons, and can be reopened', async ({
  page,
  isMobile,
}) => {
  await openApp(page, { keepTip: true });
  const tip = page.getByRole('dialog', { name: 'Help' });
  await expect(tip).toBeVisible();
  const zoom = tip.locator('.help-row', { hasText: 'Zoom' });
  await expect(zoom).toContainText(isMobile ? 'Pinch' : 'Pinch or Ctrl/⌘ + scroll');
  await expect(tip.locator('.help-row', { hasText: 'See connections' })).toContainText(
    isMobile ? 'Press and hold a hole' : 'Point at a hole',
  );
  const t = await tip.boundingBox();
  for (const name of ['Zoom in', 'Zoom out', 'Fit board']) {
    const b = await page.getByRole('button', { name }).boundingBox();
    if (!t || !b) throw new Error('missing box');
    const overlap =
      t.x < b.x + b.width && b.x < t.x + t.width && t.y < b.y + b.height && b.y < t.y + t.height;
    expect(overlap).toBe(false);
  }
  await page.getByRole('button', { name: 'Close help' }).click();
  await expect(tip).toBeHidden();
  await page.reload();
  await page.locator('[data-hole="a1"]').waitFor();
  await expect(tip).toBeHidden();
  const help = page.getByRole('button', { name: 'Help', exact: true });
  const hb = await help.boundingBox();
  expect(hb?.height).toBeGreaterThanOrEqual(44);
  await help.click();
  await expect(tip).toBeVisible();
});

test.describe('mouse, trackpad and keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'Touch equivalents: touch.spec.ts (REQ-MOB-002, 003)');

  test('REQ-BB-012: a mouse wheel zooms around the pointer and the page does not scroll', async ({
    page,
  }) => {
    await openApp(page);
    const fitZoom = await zoomScale(page);
    const p = await holeCenter(page, 'c10');
    await page.mouse.move(p.x, p.y);
    await page.mouse.wheel(0, -100);
    await expect.poll(() => zoomScale(page)).toBeGreaterThan(fitZoom);
    const q = await holeCenter(page, 'c10');
    expect(Math.abs(q.x - p.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(q.y - p.y)).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(() => [window.scrollX, window.scrollY, window.visualViewport?.scale]),
    ).toEqual([0, 0, 1]);
  });

  test('REQ-BB-012: pinch / Ctrl + scroll zooms in and is limited to 12×', async ({ page }) => {
    await openApp(page);
    const fitZoom = await zoomScale(page);
    const p = await holeCenter(page, 'c10');
    await page.mouse.move(p.x, p.y);
    await page.keyboard.down('Control');
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -40);
    await page.keyboard.up('Control');
    await expect.poll(async () => (await zoomScale(page)) / fitZoom).toBeCloseTo(12, 3);
  });

  test('REQ-BB-017: two-finger trackpad scroll pans the board, both axes', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    const fitZoom = await zoomScale(page);
    const p = await holeCenter(page, 'c30');
    await page.mouse.move(p.x, p.y);
    await page.mouse.wheel(30, -20);
    await expect.poll(async () => (await holeCenter(page, 'c30')).x).toBeCloseTo(p.x - 30, 0);
    expect((await holeCenter(page, 'c30')).y).toBeCloseTo(p.y + 20, 0);
    // Sticky: later plain scrolling keeps panning rather than zooming.
    await page.mouse.wheel(0, 120);
    expect(await zoomScale(page)).toBeCloseTo(fitZoom, 6);
  });

  test('REQ-BB-013: click-and-drag pans by the drag distance, within limits', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Zoom in' }).click();
    const p = await holeCenter(page, 'c30');
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 50, p.y, { steps: 5 });
    await page.mouse.move(p.x + 100, p.y, { steps: 5 });
    await page.mouse.up();
    const q = await holeCenter(page, 'c30');
    expect(Math.abs(q.x - (p.x + 100))).toBeLessThanOrEqual(1);
    expect(Math.abs(q.y - p.y)).toBeLessThanOrEqual(1);
    // Fling far away: the board still overlaps ≥20% of each axis.
    await page.mouse.move(400, 400);
    await page.mouse.down();
    await page.mouse.move(5000, 5000, { steps: 4 });
    await page.mouse.up();
    const area = await boardAreaBox(page);
    const body = await bodyBox(page);
    const ox = Math.min(body.x + body.width, area.x + area.width) - Math.max(body.x, area.x);
    const oy = Math.min(body.y + body.height, area.y + area.height) - Math.max(body.y, area.y);
    expect(ox).toBeGreaterThanOrEqual(Math.min(0.2 * area.width, body.width) - 1);
    expect(oy).toBeGreaterThanOrEqual(Math.min(0.2 * area.height, body.height) - 1);
  });

  test('REQ-BB-018: keyboard zooms, fits and pans once per key press', async ({ page }) => {
    await openApp(page);
    const board = page.locator('svg.board');
    await board.focus();
    await expect(board).toBeFocused();
    const fitZoom = await zoomScale(page);
    await page.keyboard.press('+');
    await expect.poll(() => zoomScale(page)).toBeCloseTo(fitZoom * 1.5, 3);
    await page.keyboard.press('=');
    await page.keyboard.press('-');
    await expect.poll(() => zoomScale(page)).toBeCloseTo(fitZoom * 1.5, 3);
    const area = await boardAreaBox(page);
    const p = await holeCenter(page, 'c30');
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(async () => (await holeCenter(page, 'c30')).x)
      .toBeCloseTo(p.x - 0.1 * area.width, 0);
    await page.keyboard.press('0');
    await expect.poll(() => zoomScale(page)).toBeCloseTo(fitZoom, 3);
  });
});
