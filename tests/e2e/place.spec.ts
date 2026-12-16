import { expect, test } from '@playwright/test';
import { holeCenter, openApp } from './helpers/board.ts';
import {
  center,
  doc,
  isPhone,
  openBin,
  partCount,
  place,
  press,
  tapAt,
  TOUCH_OFFSET_PX,
} from './helpers/build.ts';
import { Touch } from './helpers/touch.ts';

test('REQ-INT-004: tap a bin entry, then the board, to place a part; it is selected and plugged in', async ({
  page,
}) => {
  await openApp(page);
  await place(page, 'resistor-470', 'c30');
  const d = await doc(page);
  const r = Object.values(d.parts)[0];
  expect(r?.pinHoles).toEqual({ '1': 'c30', '2': 'c34' });
  expect(r?.label).toBe('R1');
  await expect(page.locator(`[data-part-id="${r?.id}"]`)).toHaveClass(/part--selected/);
});

test('REQ-INT-004: an invalid spot shows a "can\'t place" ghost and places nothing', async ({
  page,
}) => {
  await openApp(page);
  const bin = await openBin(page);
  await press(page, bin.locator('.bin__entry[data-kind="resistor"] .bin__pick'));
  if (!(await isPhone(page))) {
    const p = await holeCenter(page, 'a61');
    await page.mouse.move(p.x, p.y);
    await expect(page.locator('.ghost')).toHaveAttribute('data-ghost-valid', 'false');
  }
  // First leg in a61, then a61 again for the usual layout: its other leg would be off the board.
  await tapAt(page, await holeCenter(page, 'a61'));
  await tapAt(page, await holeCenter(page, 'a61'));
  expect(await partCount(page)).toBe(0);
  await expect(page.getByTestId('notice')).toContainText("Can't place");
});

test('REQ-INT-004, REQ-INT-005: drag from the bin onto the board; touch shows a magnifier above the finger', async ({
  page,
}) => {
  await openApp(page);
  const bin = await openBin(page);
  const pick = bin.locator('.bin__entry[data-kind="led"] .bin__pick');
  await pick.scrollIntoViewIfNeeded();
  const from = await center(pick);
  const target = await holeCenter(page, 'e25');
  if (await isPhone(page)) {
    const touch = await Touch.attach(page);
    const finger = { x: target.x, y: target.y + TOUCH_OFFSET_PX };
    await touch.start([{ ...from, id: 1 }]);
    for (let i = 1; i <= 12; i++) {
      await touch.move([
        {
          x: from.x + ((finger.x - from.x) * i) / 12,
          y: from.y + ((finger.y - from.y) * i) / 12,
          id: 1,
        },
      ]);
    }
    const loupe = page.getByTestId('magnifier');
    await expect(loupe).toBeVisible();
    await expect(loupe).toHaveAttribute('data-hole', 'e25');
    const ghost = await page.locator('.ghost').boundingBox();
    expect(ghost).not.toBeNull();
    expect((ghost?.y ?? 0) + (ghost?.height ?? 0) / 2).toBeLessThanOrEqual(finger.y - 40);
    await touch.end();
    await expect(loupe).toHaveCount(0);
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++)
      await page.mouse.move(
        from.x + ((target.x - from.x) * i) / 10,
        from.y + ((target.y - from.y) * i) / 10,
      );
    await expect(page.getByTestId('magnifier')).toHaveCount(0);
    await page.mouse.up();
  }
  // The drop sets the first leg; a tap sets the other.
  expect(await partCount(page)).toBe(0);
  await expect(page.locator('.mode-banner')).toContainText('cathode');
  await tapAt(page, await holeCenter(page, 'e27'));
  await expect.poll(() => partCount(page)).toBe(1);
  const led = Object.values((await doc(page)).parts)[0];
  expect(led?.pinHoles).toEqual({ anode: 'e25', cathode: 'e27' });
});

test('REQ-INT-004: two-leg parts are placed leg by leg, the second leg in any direction', async ({
  page,
}) => {
  await openApp(page);
  const bin = await openBin(page);
  await press(page, bin.locator('.bin__entry[data-kind="led"] .bin__pick'));
  const banner = page.locator('.mode-banner');
  await expect(banner).toContainText('Tap where the anode (+, long leg) goes');
  await tapAt(page, await holeCenter(page, 'd34'));
  await expect(banner).toContainText('Now tap where the cathode (−, short leg) goes');
  // Too far for an LED's legs: refused with a notice, first leg kept.
  await tapAt(page, await holeCenter(page, 'd40'));
  await expect(page.getByTestId('notice')).toContainText('at most 3');
  expect(await partCount(page)).toBe(0);
  // Straight up the column: no rotation needed.
  await tapAt(page, await holeCenter(page, 'b34'));
  await expect.poll(() => partCount(page)).toBe(1);
  const led = Object.values((await doc(page)).parts)[0];
  expect(led?.pinHoles).toEqual({ anode: 'd34', cathode: 'b34' });
  await expect(banner).toHaveCount(0);
});
