import { expect, test } from '@playwright/test';
import { openApp } from './helpers/board.ts';
import {
  isPhone,
  meterMode,
  meterValue,
  parseReading,
  partCount,
  place,
  press,
  probeTo,
  setRunning,
  wire,
} from './helpers/build.ts';

test('REQ-INT-019, REQ-INS-007: build 9 V → 470 Ω → red LED from the bin, run, read the LED current, undo it all', async ({
  page,
}) => {
  await openApp(page);
  await place(page, 'battery-9v', 'top+:20');
  await place(page, 'resistor-470', 'c30');
  await place(page, 'led-red', 'c40');
  await wire(page, 'top+:21', 'a30');
  await wire(page, 'top-:30', 'a41');
  await setRunning(page, true);
  // Gap between the resistor (row 34) and the LED (row 40): the ammeter bridges it.
  await expect(page.locator('svg.board [data-kind="led"]')).toHaveAttribute('data-lit', 'false');
  await meterMode(page, 'Amps');
  await probeTo(page, 'red', 'e34');
  await probeTo(page, 'black', 'e40');
  await expect
    .poll(async () => parseReading(await meterValue(page)) / 0.01485, { timeout: 2000 })
    .toBeGreaterThan(0.98);
  expect(parseReading(await meterValue(page)) / 0.01485).toBeLessThan(1.02);
  await expect(page.locator('svg.board [data-kind="led"]')).toHaveAttribute('data-lit', 'true');

  // Undo every edit back to an empty board.
  if (await isPhone(page)) await page.getByRole('button', { name: 'Close instruments' }).tap();
  const undo = page.locator('button[aria-label="Undo"]:visible');
  for (let i = 0; i < 20 && (await undo.isEnabled()); i++) await press(page, undo);
  await expect(undo).toBeDisabled();
  expect(await partCount(page)).toBe(0);
  await expect(page.locator('[data-wire-id]')).toHaveCount(0);
});
