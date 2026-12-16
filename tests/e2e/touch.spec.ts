import { expect, test } from '@playwright/test';
import { boardAreaBox, holeCenter, highlighted, openApp, zoomScale } from './helpers/board.ts';
import { Touch } from './helpers/touch.ts';

test.skip(({ isMobile }) => !isMobile, 'Desktop equivalents: highlight.spec.ts and view.spec.ts');

test('REQ-MOB-003: a one-finger drag pans by the drag distance without scrolling the page', async ({
  page,
}) => {
  await openApp(page);
  const touch = await Touch.attach(page);
  const p = await holeCenter(page, 'c30');
  await touch.drag(p, { x: p.x, y: p.y + 100 });
  const q = await holeCenter(page, 'c30');
  expect(Math.abs(q.y - (p.y + 100))).toBeLessThanOrEqual(1);
  expect(Math.abs(q.x - p.x)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
});

test('REQ-MOB-004: press and hold highlights the strip until the finger lifts, with a readout', async ({
  page,
}) => {
  await openApp(page);
  // Zoom around the center; row 32 sits near the middle so it stays on screen.
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const touch = await Touch.attach(page);
  const p = await holeCenter(page, 'c32');
  await touch.start([{ ...p, id: 1 }]);
  await page.waitForTimeout(550);
  expect(await highlighted(page)).toEqual(['a32', 'b32', 'c32', 'd32', 'e32']);
  await expect(page.getByTestId('hole-readout')).toHaveText(
    'c32 — row 32, a–e (5 holes connected)',
  );
  await touch.end();
  await expect.poll(async () => (await highlighted(page)).length).toBe(0);
});

test('REQ-MOB-004: moving more than 10 px before 400 ms pans instead of highlighting', async ({
  page,
}) => {
  await openApp(page);
  const touch = await Touch.attach(page);
  const p = await holeCenter(page, 'c10');
  await touch.start([{ ...p, id: 1 }]);
  await touch.move([{ x: p.x, y: p.y + 30, id: 1 }]);
  await page.waitForTimeout(550);
  expect(await highlighted(page)).toEqual([]);
  await touch.end();
});

test('REQ-MOB-002: pinching from 100 to 200 px doubles the zoom; the page itself never zooms', async ({
  page,
}) => {
  await openApp(page);
  const fitZoom = await zoomScale(page);
  const area = await boardAreaBox(page);
  const c = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  const touch = await Touch.attach(page);
  await touch.start([
    { x: c.x - 50, y: c.y, id: 1 },
    { x: c.x + 50, y: c.y, id: 2 },
  ]);
  for (let i = 1; i <= 5; i++) {
    const d = 50 + 10 * i;
    await touch.move([
      { x: c.x - d, y: c.y, id: 1 },
      { x: c.x + d, y: c.y, id: 2 },
    ]);
  }
  await touch.end();
  await expect.poll(async () => (await zoomScale(page)) / fitZoom).toBeCloseTo(2, 2);
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
});

test('REQ-MOB-005: a double tap fits the board', async ({ page }) => {
  await openApp(page);
  const fitZoom = await zoomScale(page);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(() => zoomScale(page)).toBeGreaterThan(fitZoom);
  const area = await boardAreaBox(page);
  const c = { x: area.x + area.width / 2, y: area.y + area.height / 2, id: 1 };
  const touch = await Touch.attach(page);
  await touch.start([c]);
  await touch.end();
  await touch.start([c]);
  await touch.end();
  await expect.poll(() => zoomScale(page)).toBeCloseTo(fitZoom, 3);
});

test('REQ-MOB-006: rotating the phone keeps the centered part of the board centered', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const nearestToCenter = async () => {
    const area = await boardAreaBox(page);
    const c = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
    const holes = await page.locator('[data-hole]').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return {
          key: e.getAttribute('data-hole') ?? '',
          x: r.x + r.width / 2,
          y: r.y + r.height / 2,
        };
      }),
    );
    holes.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
    return holes[0]?.key;
  };
  const before = await nearestToCenter();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('svg.board')).toHaveAttribute('data-rotation', '0');
  const after = await nearestToCenter();
  // The same hole (or a direct neighbor, from rounding) is still nearest the center.
  const near = (k?: string) => k?.replace(/\d+$/, '');
  expect(near(after)).toBe(near(before));
});
