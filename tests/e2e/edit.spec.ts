import { expect, test } from '@playwright/test';
import { holeCenter, openApp } from './helpers/board.ts';
import {
  center,
  chooseVariant,
  doc,
  dragTo,
  isPhone,
  longPress,
  partCount,
  place,
  press,
  selectPart,
  tapAt,
} from './helpers/build.ts';

const firstPart = async (page: import('@playwright/test').Page) =>
  Object.values((await doc(page)).parts)[0];

test('REQ-INT-006, REQ-INT-007: select by tap; drag moves all legs; an invalid drop reverts', async ({
  page,
}) => {
  await openApp(page);
  await place(page, 'resistor-470', 'c30');
  await place(page, 'resistor-1000', 'c40');
  const r1 = (await doc(page)).parts['p1'];
  expect(r1?.pinHoles['1']).toBe('c30');
  // Tap empty board (left of the floating inspector) to deselect, then tap R1 to select it.
  await tapAt(page, await holeCenter(page, 'h5'));
  await expect(page.locator('.part--selected')).toHaveCount(0);
  await selectPart(page, 'p1');
  await expect(page.locator('[data-part-id="p1"]')).toHaveClass(/part--selected/);
  // Move three rows.
  const body = await center(page.locator('[data-part-id="p1"] [data-region="body"]'));
  const a = await holeCenter(page, 'c30');
  const b = await holeCenter(page, 'c33');
  await dragTo(page, body, { x: body.x + b.x - a.x, y: body.y + b.y - a.y }, { absolute: false });
  await expect
    .poll(async () => (await doc(page)).parts['p1']?.pinHoles)
    .toEqual({ '1': 'c33', '2': 'c37' });
  // Onto the other resistor: refused, stays put.
  const body2 = await center(page.locator('[data-part-id="p1"] [data-region="body"]'));
  const c = await holeCenter(page, 'c40');
  await dragTo(
    page,
    body2,
    { x: body2.x + c.x - b.x, y: body2.y + c.y - b.y },
    { absolute: false },
  );
  await page.waitForTimeout(100);
  expect((await doc(page)).parts['p1']?.pinHoles).toEqual({ '1': 'c33', '2': 'c37' });
});

test('REQ-INT-009, REQ-INT-010, REQ-INT-015, REQ-INT-017: rotate, delete, undo and redo', async ({
  page,
}) => {
  await openApp(page);
  const undo = page.locator('button[aria-label="Undo"]:visible');
  const redo = page.locator('button[aria-label="Redo"]:visible');
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await place(page, 'slide-switch-spdt', 'j30');
  const phone = await isPhone(page);
  if (phone)
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Rotate' }),
    );
  else await page.keyboard.press('r');
  await expect
    .poll(async () => (await firstPart(page))?.pinHoles)
    .toEqual({ a: 'j30', common: 'i30', b: 'h30' });
  if (phone)
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Delete' }),
    );
  else await page.keyboard.press('Delete');
  await expect.poll(() => partCount(page)).toBe(0);
  if (phone) await press(page, undo);
  else await page.keyboard.press('Control+z');
  await expect.poll(() => partCount(page)).toBe(1);
  await expect(redo).toBeEnabled();
  await press(page, redo);
  await expect.poll(() => partCount(page)).toBe(0);
  await press(page, undo);
  await press(page, undo);
  await expect.poll(async () => (await firstPart(page))?.rotation).toBe(0);
});

test('REQ-INT-011, REQ-UI-007, REQ-INT-023: long-press or right-click opens a menu sized to the pointer, with shortcuts; Delete works', async ({
  page,
}) => {
  await openApp(page);
  await place(page, 'resistor-470', 'c30');
  await tapAt(page, await holeCenter(page, 'h5'));
  await longPress(page, await center(page.locator('[data-part-id="p1"] [data-region="body"]')));
  const menu = page.getByTestId('context-menu');
  await expect(menu).toBeVisible();
  const touch = await isPhone(page);
  for (const item of await menu.getByRole('menuitem').all()) {
    const box = await item.boundingBox();
    // 44 px for touch; 32 px with a mouse or trackpad (REQ-INT-011).
    expect(box?.height).toBeGreaterThanOrEqual(touch ? 44 : 32);
    if (!touch) expect(box?.height).toBeLessThan(44);
  }
  // A resistor has no polarity and two legs: neither Rotate nor Flip. Copy, Cut and Duplicate
  // come first (REQ-INT-023), then Select several (REQ-INT-021).
  await expect(menu.getByRole('menuitem')).toHaveText([
    /^Copy(⌘|Ctrl)C$/,
    /^Cut(⌘|Ctrl)X$/,
    /^Duplicate(⌘|Ctrl)D$/,
    'DeleteDel',
    'Inspect',
    'Select several',
  ]);
  await expect(menu.getByRole('menuitem', { name: 'Delete' }).locator('kbd')).toHaveText('Del');
  await press(page, menu.getByRole('menuitem', { name: 'Delete' }));
  await expect(menu).toHaveCount(0);
  expect(await partCount(page)).toBe(0);
});

test('REQ-INT-018: changing a resistor value keeps its holes and label and is one undo', async ({
  page,
}) => {
  await openApp(page);
  await place(page, 'resistor-470', 'c30');
  if (await isPhone(page))
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Inspect' }),
    );
  const inspector = page.locator('[data-testid="inspector"]:visible');
  await chooseVariant(page, inspector, 'resistor-1000');
  await expect.poll(async () => (await firstPart(page))?.defId).toBe('resistor-1000');
  const p = await firstPart(page);
  expect(p?.label).toBe('R1');
  expect(p?.pinHoles).toEqual({ '1': 'c30', '2': 'c34' });
  if (await isPhone(page)) await press(page, page.getByRole('button', { name: 'Close inspector' }));
  await press(page, page.locator('button[aria-label="Undo"]:visible'));
  await expect.poll(async () => (await firstPart(page))?.defId).toBe('resistor-470');
});

test('REQ-INT-008: dragging one leg end bends just that leg, within the span', async ({ page }) => {
  await openApp(page);
  await place(page, 'resistor-470', 'c30');
  const leg = await center(page.locator('[data-part-id="p1"] [data-region="leg:2"]'));
  await dragTo(page, leg, await holeCenter(page, 'c36'));
  await expect
    .poll(async () => (await firstPart(page))?.pinHoles)
    .toEqual({ '1': 'c30', '2': 'c36' });
  const leg2 = await center(page.locator('[data-part-id="p1"] [data-region="leg:2"]'));
  await dragTo(page, leg2, await holeCenter(page, 'c45'));
  await page.waitForTimeout(100);
  expect((await firstPart(page))?.pinHoles['2']).toBe('c36');
});

test('REQ-INT-020, REQ-INT-009: an LED offers Flip, not Rotate; Flip swaps its legs and undoes', async ({
  page,
}) => {
  await openApp(page);
  await place(page, 'led-red', 'c40');
  const phone = await isPhone(page);
  const where = phone
    ? page.getByRole('toolbar', { name: 'Selected item' })
    : page.locator('[data-testid="inspector"]:visible');
  await expect(where.getByRole('button', { name: 'Rotate' })).toHaveCount(0);
  await press(page, where.getByRole('button', { name: 'Flip' }));
  await expect
    .poll(async () => (await firstPart(page))?.pinHoles)
    .toEqual({ anode: 'c41', cathode: 'c40' });
  if (phone) await press(page, page.locator('button[aria-label="Undo"]:visible'));
  else await page.keyboard.press('Control+z');
  await expect
    .poll(async () => (await firstPart(page))?.pinHoles)
    .toEqual({ anode: 'c40', cathode: 'c41' });
});
