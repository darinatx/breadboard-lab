import { expect, test } from '@playwright/test';
import { holeCenter, highlighted, openApp } from './helpers/board.ts';
import { wire } from './helpers/build.ts';
import { Touch } from './helpers/touch.ts';

test.describe('mouse/trackpad pointer', () => {
  test.skip(
    ({ isMobile }) => isMobile,
    'Touch equivalent: touch.spec.ts press-and-hold (REQ-MOB-004)',
  );

  test('REQ-BB-015: pointing at c10 highlights exactly a10–e10', async ({ page }) => {
    await openApp(page);
    const p = await holeCenter(page, 'c10');
    await page.mouse.move(p.x, p.y);
    await expect.poll(() => highlighted(page)).toEqual(['a10', 'b10', 'c10', 'd10', 'e10']);
  });

  test('REQ-BB-015: pointing at a rail hole highlights the whole rail', async ({ page }) => {
    await openApp(page);
    const p = await holeCenter(page, 'top+:3');
    await page.mouse.move(p.x, p.y);
    await expect.poll(async () => (await highlighted(page)).length).toBe(50);
  });

  test('REQ-BB-015: moving off the hole or off the board clears the highlight', async ({
    page,
  }) => {
    await openApp(page);
    const p = await holeCenter(page, 'c10');
    await page.mouse.move(p.x, p.y);
    await expect.poll(async () => (await highlighted(page)).length).toBe(5);
    const between = await holeCenter(page, 'c11');
    await page.mouse.move((p.x + between.x) / 2, p.y + 0.5 * (between.x - p.x));
    await expect.poll(async () => (await highlighted(page)).length).toBe(0);
    await page.mouse.move(p.x, p.y);
    await expect.poll(async () => (await highlighted(page)).length).toBe(5);
    await page.mouse.move(5, 5);
    await expect.poll(async () => (await highlighted(page)).length).toBe(0);
  });

  test('REQ-BB-016: the readout names the hole and is a live region', async ({ page }) => {
    await openApp(page);
    const readout = page.getByTestId('hole-readout');
    await expect(readout).toHaveAttribute('aria-live', 'polite');
    const p = await holeCenter(page, 'c10');
    await page.mouse.move(p.x, p.y);
    await expect(readout).toHaveText('c10 — row 10, a–e (5 holes connected)');
    const r = await holeCenter(page, 'top+:3');
    await page.mouse.move(r.x, r.y);
    // Named by color and sign, and the side the rail is drawn on (right when the board is upright).
    const upright = (await page.locator('svg.board').getAttribute('data-rotation')) === '90';
    await expect(readout).toHaveText(
      `Red + rail (${upright ? 'right' : 'top'}), hole 3 (50 holes connected)`,
    );
  });
});

test('REQ-INT-016, REQ-BB-016: highlight and readout follow wires (hover with a mouse, press and hold by touch)', async ({
  page,
  isMobile,
}) => {
  await openApp(page);
  await wire(page, 'c20', 'c30');
  const p = await holeCenter(page, 'a20');
  const expected = ['a20', 'b20', 'c20', 'd20', 'e20', 'a30', 'b30', 'c30', 'd30', 'e30'].sort();
  // REQ-BB-016: the readout counts what the highlight shows, the wire's holes included.
  const readout = page.getByTestId('hole-readout');
  const tenConnected = 'a20 — row 20, a–e (10 holes connected)';
  if (isMobile) {
    const touch = await Touch.attach(page);
    await touch.start([{ ...p, id: 1 }]);
    await page.waitForTimeout(550);
    await expect.poll(() => highlighted(page)).toEqual(expected);
    await expect(readout).toHaveText(tenConnected);
    await touch.end();
  } else {
    await page.mouse.move(p.x, p.y);
    await expect.poll(() => highlighted(page)).toEqual(expected);
    await expect(readout).toHaveText(tenConnected);
  }
});
