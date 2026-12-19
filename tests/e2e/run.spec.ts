import { expect, test } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import {
  center,
  isPhone,
  loadCircuit,
  press,
  setRunning,
  snapshotBrightness,
  visibleButton,
} from './helpers/build.ts';
import { Touch } from './helpers/touch.ts';

const battery = () => circuit().part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' });
const r1 = battery()
  .part('R1', 'resistor-470', { '1': 'c30', '2': 'c34' })
  .part('D1', 'led-red', { anode: 'c35', cathode: 'c36' })
  .wire('top+:21', 'a30')
  .wire('b34', 'b35')
  .wire('top-:30', 'a36')
  .build();
const r9 = battery()
  .wire('top+:21', 'a25')
  .part('S1', 'pushbutton-tactile', { '1a': 'e25', '1b': 'f25', '2a': 'e27', '2b': 'f27' })
  .part('R1', 'resistor-470', { '1': 'd27', '2': 'd31' })
  .part('D1', 'led-red', { anode: 'c31', cathode: 'c32' })
  .wire('top-:30', 'a32')
  .build();
/** Two buttons in series (AND): the LED lights only with both down. */
const and2 = battery()
  .wire('top+:21', 'a25')
  .part('S1', 'pushbutton-tactile', { '1a': 'e25', '1b': 'f25', '2a': 'e27', '2b': 'f27' })
  .wire('c27', 'c33')
  .part('S2', 'pushbutton-tactile', { '1a': 'e33', '1b': 'f33', '2a': 'e35', '2b': 'f35' })
  .part('R1', 'resistor-470', { '1': 'd35', '2': 'd39' })
  .part('D1', 'led-red', { anode: 'c39', cathode: 'c40' })
  .wire('top-:33', 'a40')
  .build();
const r10 = battery()
  .part('S1', 'slide-switch-spdt', { a: 'c30', common: 'c31', b: 'c32' })
  .wire('top+:22', 'a31')
  .part('R1', 'resistor-1000', { '1': 'a30', '2': 'top-:24' })
  .build();

test('REQ-INS-001, REQ-INS-003: stopped by default; Run lights the LED with the snapshot brightness; Stop turns it off', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, r1);
  const led = page.locator('[data-part-id="D1"]');
  await expect(visibleButton(page, 'run')).toHaveAttribute('aria-pressed', 'false');
  await expect(led).toHaveAttribute('data-lit', 'false');
  const t0 = Date.now();
  await setRunning(page, true);
  await expect(led).toHaveAttribute('data-lit', 'true', { timeout: 500 });
  expect(Date.now() - t0).toBeLessThan(1500);
  const snap = await snapshotBrightness(page, 'D1');
  const shown = Number(await led.getAttribute('data-brightness'));
  expect(Math.abs(shown - snap)).toBeLessThanOrEqual(0.01 * snap);
  await setRunning(page, false);
  await expect(led).toHaveAttribute('data-lit', 'false');
});

test('REQ-INS-004: holding the pushbutton cap lights the LED; releasing turns it off; no drag, no undo', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, r9);
  await setRunning(page, true);
  const led = page.locator('[data-part-id="D1"]');
  const cap = await center(page.locator('[data-part-id="S1"] [data-region="actuator"]'));
  if (await isPhone(page)) {
    const touch = await Touch.attach(page);
    await touch.start([{ ...cap, id: 1 }]);
    await expect(led).toHaveAttribute('data-lit', 'true');
    await touch.end();
  } else {
    await page.mouse.move(cap.x, cap.y);
    await page.mouse.down();
    await expect(led).toHaveAttribute('data-lit', 'true');
    await page.mouse.up();
  }
  await expect(led).toHaveAttribute('data-lit', 'false');
  await expect(page.locator('button[aria-label="Undo"]:visible')).toBeDisabled();
});

test('REQ-INS-004: double-clicking or double-tapping a cap latches it, so two buttons can be down at once', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, and2);
  await setRunning(page, true);
  const led = page.locator('[data-part-id="D1"]');
  const cap = (id: string) => page.locator(`[data-part-id="${id}"] [data-region="actuator"]`);
  const latchCap = async (id: string) => {
    if (await isPhone(page)) {
      await cap(id).tap();
      await cap(id).tap();
    } else await cap(id).dblclick();
  };
  await latchCap('S1');
  await expect(page.locator('[data-part-id="S1"]')).toHaveAttribute('data-latched', 'true');
  await expect(led).toHaveAttribute('data-lit', 'false');
  await latchCap('S2');
  await expect(led).toHaveAttribute('data-lit', 'true');
  // One more press lets S1 go.
  await press(page, cap('S1'));
  await expect(page.locator('[data-part-id="S1"]')).toHaveAttribute('data-latched', 'false');
  await expect(led).toHaveAttribute('data-lit', 'false');
  await expect(page.locator('button[aria-label="Undo"]:visible')).toBeDisabled();
});

test('REQ-INS-004, REQ-INT-017: holding P holds the selected pushbutton; releasing P lets go', async ({
  page,
}) => {
  await openApp(page);
  test.skip(await isPhone(page), 'phones have no keyboard');
  await loadCircuit(page, r9);
  await setRunning(page, true);
  // Select it by its body's corner: the cap covers the middle.
  await page
    .locator('[data-part-id="S1"] [data-region="body"]')
    .first()
    .click({ position: { x: 4, y: 4 } });
  await expect(page.locator('aside.side--inspector')).toBeVisible();
  const led = page.locator('[data-part-id="D1"]');
  await expect(led).toHaveAttribute('data-lit', 'false');
  await page.keyboard.down('p');
  await expect(led).toHaveAttribute('data-lit', 'true');
  await page.keyboard.up('p');
  await expect(led).toHaveAttribute('data-lit', 'false');
  await expect(page.locator('button[aria-label="Undo"]:visible')).toBeDisabled();
});

test('REQ-INS-002: Reset stops, returns the switch to a, and leaves the circuit alone', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, r10);
  await setRunning(page, true);
  const sw = page.locator('[data-part-id="S1"]');
  await expect(sw).toHaveAttribute('data-position', 'a');
  await press(page, page.locator('[data-part-id="S1"] [data-region="actuator"]'));
  await expect(sw).toHaveAttribute('data-position', 'b');
  // On phones Reset is a row of the Time menu (Phase 7a design §2.1).
  if (await isPhone(page)) await press(page, visibleButton(page, 'time'));
  await press(page, visibleButton(page, 'reset'));
  await expect(visibleButton(page, 'run')).toHaveAttribute('aria-pressed', 'false');
  await expect(sw).toHaveAttribute('data-position', 'a');
  await expect(page.locator('[data-part-id]')).toHaveCount(3);
});
