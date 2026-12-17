import { expect, test } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import { doc, loadCircuit, press } from './helpers/build.ts';

const r1 = circuit()
  .part('R1', 'resistor-470', { '1': 'a10', '2': 'a14' })
  .wire('c10', 'top+:12')
  .build();

test('REQ-SAVE-008: Share gives a link that opens a copy of the circuit', async ({ page }) => {
  await openApp(page);
  await loadCircuit(page, r1);
  await press(page, page.getByTestId('circuit-menu'));
  await press(page, page.getByTestId('menu-share'));
  const field = page.getByTestId('share-link');
  await expect(field).toHaveValue(/#c1\./);
  const url = await field.inputValue();
  expect(url.length).toBeLessThanOrEqual(2000);
  await page.keyboard.press('Escape');

  await page.goto(url);
  const dialog = page.getByRole('dialog', { name: 'Open shared circuit?' });
  await expect(dialog).toContainText('Circuit 1');
  await press(page, dialog.getByRole('button', { name: 'Open', exact: true }));
  await expect(page.getByTestId('bar-title')).toHaveText('Circuit 1 (2)');
  const d = await doc(page);
  expect(Object.values(d.parts).map((p) => [p.label, p.pinHoles])).toEqual([
    ['R1', { '1': 'a10', '2': 'a14' }],
  ]);
  expect(Object.values(d.wires).map((w) => [w.from, w.to])).toEqual([['c10', 'top+:12']]);
  expect(new URL(page.url()).hash).toBe('');
});

test('REQ-SAVE-008: a cut-off link says so and changes nothing', async ({ page }) => {
  await openApp(page);
  await page.goto('/#c1.43HLrCgpLUpVyEnMLWBkZGYQ');
  const dialog = page.getByTestId('link-error');
  await expect(dialog).toContainText('incomplete');
  await press(page, dialog.getByRole('button', { name: 'OK' }));
  await expect(page.getByTestId('link-error')).toHaveCount(0);
});

test('REQ-SAVE-008: Escape closes the Share dialog', async ({ page }) => {
  await openApp(page);
  await press(page, page.getByTestId('circuit-menu'));
  await press(page, page.getByTestId('menu-share'));
  await expect(page.getByTestId('share-link')).toHaveValue(/#c1\./);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('share-dialog')).toHaveCount(0);
});
