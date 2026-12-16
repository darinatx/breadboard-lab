import { expect, test } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import { loadCircuit } from './helpers/build.ts';

test('REQ-CMP-010: every kind is drawn with its distinguishing marks', async ({ page }) => {
  await openApp(page);
  await loadCircuit(
    page,
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
      .part('R1', 'resistor-470', { '1': 'c25', '2': 'c29' })
      .part('D1', 'led-green', { anode: 'c32', cathode: 'c33' })
      .part('D2', 'diode-1n4001', { anode: 'c36', cathode: 'c40' })
      .part('S1', 'slide-switch-spdt', { a: 'h25', common: 'h26', b: 'h27' })
      .part('S2', 'pushbutton-tactile', { '1a': 'e45', '1b': 'f45', '2a': 'e47', '2b': 'f47' })
      .build(),
  );
  const bands = await page
    .locator('[data-part-id="R1"] [data-band]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-band')));
  expect(bands).toEqual(['yellow', 'violet', 'brown', 'gold']);
  await expect(page.locator('[data-part-id="D1"]')).toHaveAttribute('data-color', 'green');
  await expect(page.locator('[data-part-id="D1"]')).toHaveAttribute('data-lit', 'false');
  await expect(page.locator('[data-part-id="D2"] [data-cathode-band]')).toHaveCount(1);
  await expect(page.locator('[data-part-id="S1"]')).toHaveAttribute('data-position', 'a');
  await expect(page.locator('[data-part-id="S2"]')).toHaveAttribute('data-pressed', 'false');
  await expect(page.locator('[data-part-id="B1"]')).toContainText('9V');
});
