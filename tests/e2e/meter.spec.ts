import { expect, test } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import {
  loadCircuit,
  meterMode,
  meterValue,
  parseReading,
  press,
  probeTo,
  setRunning,
} from './helpers/build.ts';

const divider = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
  .part('R1', 'resistor-10000', { '1': 'top+:22', '2': 'a30' })
  .part('R2', 'resistor-10000', { '1': 'b30', '2': 'top-:28' })
  .build();

const ohms = circuit()
  .part('R1', 'resistor-2200', { '1': 'c30', '2': 'c34' })
  .part('R2', 'resistor-4700', { '1': 'd38', '2': 'd42' })
  .build();

test('REQ-INS-005, REQ-INS-006: dashes without probes; volts across the lower divider resistor; 0.000 V stopped; swapped reads negative', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, divider);
  await meterMode(page, 'Volts');
  expect(await meterValue(page)).toBe('- - - -');
  await probeTo(page, 'red', 'e30');
  await probeTo(page, 'black', 'top-:29');
  await expect.poll(() => meterValue(page)).toBe('0.000 V');
  await setRunning(page, true);
  await expect
    .poll(async () => Math.abs(parseReading(await meterValue(page)) / 4.5 - 1))
    .toBeLessThan(0.02);
  await expect(page.locator('[data-probe="red"]')).toBeVisible();
  await probeTo(page, 'red', 'top-:30');
  await probeTo(page, 'black', 'd30');
  await expect.poll(async () => parseReading(await meterValue(page))).toBeLessThan(-4.4);
});

test('REQ-INS-008: ohms of 2.2 kΩ, of 2.2 kΩ ∥ 4.7 kΩ, OL when open, PWR when powered', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, ohms);
  await meterMode(page, 'Ohms');
  await probeTo(page, 'red', 'e30');
  await probeTo(page, 'black', 'e34');
  await expect
    .poll(async () => Math.abs(parseReading(await meterValue(page)) / 2200 - 1))
    .toBeLessThan(0.02);
  await expect.poll(() => meterValue(page)).toMatch(/^2\.\d{3} kΩ$/);
  await probeTo(page, 'red', 'e45');
  await expect.poll(() => meterValue(page)).toBe('OL');
  // Parallel: put the 4.7 kΩ across the same strips.
  await loadCircuit(
    page,
    circuit()
      .part('R1', 'resistor-2200', { '1': 'c30', '2': 'c34' })
      .part('R2', 'resistor-4700', { '1': 'd30', '2': 'd34' })
      .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
      .wire('top+:21', 'a30')
      .build(),
  );
  await probeTo(page, 'red', 'e30');
  await expect
    .poll(async () => Math.abs(parseReading(await meterValue(page)) / 1499 - 1))
    .toBeLessThan(0.02);
  await setRunning(page, true);
  await expect.poll(() => meterValue(page)).toBe('PWR');
  await expect(page.getByTestId('meter-hint')).toContainText(
    'Stop the simulation or disconnect the battery',
  );
});

test('REQ-INS-008, REQ-SIM-007: Ω reads a resistor when an LED dangles behind an open button', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(
    page,
    circuit()
      .part('R1', 'resistor-1000', { '1': 'c35', '2': 'f35' })
      .part('B1', 'battery-9v', { '+': 'top+:16', '-': 'top-:16' })
      .part('LED1', 'led-red', { anode: 'b35', cathode: 'b37' })
      .part('S1', 'pushbutton-tactile', { '1a': 'e37', '1b': 'f37', '2a': 'e39', '2b': 'f39' })
      .wire('h35', 'top+:28')
      .wire('a39', 'top-:31')
      .build(),
  );
  await meterMode(page, 'Ohms');
  await probeTo(page, 'red', 'e35');
  await probeTo(page, 'black', 'g35');
  await expect.poll(() => meterValue(page)).toBe('1.000 kΩ');
});

test('REQ-INS-009: continuity is on within a strip and off through 470 Ω', async ({ page }) => {
  await openApp(page);
  await loadCircuit(page, circuit().part('R1', 'resistor-470', { '1': 'c30', '2': 'c34' }).build());
  await meterMode(page, 'Continuity');
  await probeTo(page, 'red', 'e30');
  await probeTo(page, 'black', 'a30');
  await expect(page.getByTestId('continuity')).toHaveAttribute('data-on', 'true');
  await probeTo(page, 'black', 'e34');
  await expect(page.getByTestId('continuity')).toHaveAttribute('data-on', 'false');
});

test('REQ-FAIL-011: amps probes across the battery blow the meter fuse; it reads FUSE until replaced', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, divider);
  await meterMode(page, 'Amps');
  await probeTo(page, 'red', 'top+:30');
  await probeTo(page, 'black', 'top-:30');
  await setRunning(page, true);
  await expect.poll(() => meterValue(page)).toBe('FUSE');
  await expect(page.getByTestId('failure-card')).toContainText("The meter's fuse blew.");
  await expect(page.getByTestId('failure-card')).toContainText('put the meter in series');
  await press(page, page.getByTestId('failure-card').getByRole('button', { name: 'Close' }));
  await meterMode(page, 'Volts');
  await expect
    .poll(async () => Math.abs(parseReading(await meterValue(page)) / 9 - 1))
    .toBeLessThan(0.02);
  await meterMode(page, 'Amps');
  await expect.poll(() => meterValue(page)).toBe('FUSE');
  await probeTo(page, 'red', 'e30');
  await press(page, page.getByRole('button', { name: 'Replace fuse' }));
  await expect.poll(() => meterValue(page)).not.toBe('FUSE');
});

test('REQ-UI-006: a placed probe names its hole as the player sees it, never an internal key', async ({
  page,
}) => {
  await openApp(page);
  await meterMode(page, 'Volts');
  await probeTo(page, 'red', 'e30');
  await probeTo(page, 'black', 'top-:29');
  await expect(page.getByTestId('dock-red')).toHaveText('e30');
  const black = page.getByTestId('dock-black');
  await expect(black).toHaveText('− rail, row 36');
  await expect(black).toHaveAttribute('aria-label', /− rail, row 36/);
});
