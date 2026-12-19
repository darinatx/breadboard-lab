import { expect, test } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import {
  dragRange,
  isPhone,
  loadCircuit,
  parseReading,
  press,
  selectPart,
  selectWire,
  setRunning,
  visibleButton,
} from './helpers/build.ts';
import {
  closeTimeMenu,
  current,
  output,
  settledSimTime,
  runControl,
  simTime,
  timeMenu,
  timeMenuChoice,
  waitSimTime,
} from './helpers/sim.ts';

/** REQ-SIM-021's reference: 9 V (1.5 Ω) → 10 kΩ → 100 µF, charging from 0 V when Run starts. */
const rc = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
  .wire('top+:22', 'a30')
  .part('R1', 'resistor-10000', { '1': 'c30', '2': 'c34' })
  .part('C1', 'cap-elec-100u', { '+': 'd34', '-': 'd35' })
  .wire('top-:37', 'a35')
  .build();
/** Thevenin of the source, the 10 kΩ and the can's 1 MΩ leakage: V∞ ≈ 8.911 V, τ ≈ 0.990 s. */
const R = 10_000 + 1.5;
const RLEAK = 1e6;
const V_INF = (9 * RLEAK) / (RLEAK + R);
const TAU = 100e-6 * ((R * RLEAK) / (R + RLEAK));
const charge = (t: number) => V_INF * (1 - Math.exp(-t / TAU));

const pill = (page: import('@playwright/test').Page) => page.getByTestId('running');
/** At 1× the pill says "Running", or the speed reached when the machine is too busy. */
const RUNNING = /^Running( at [\d.]+× \(too busy\))?$/;

test('REQ-INS-019, REQ-INS-020, REQ-SIM-021, REQ-SIM-022, REQ-SIM-023: Pause keeps the results, Step moves time by exactly the step size, edits re-solve while paused, speed and Reset', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, rc);
  const phone = await isPhone(page);

  // Stopped: Pause and Step can't be used yet.
  if (phone) await press(page, visibleButton(page, 'time'));
  await expect(visibleButton(page, 'pause')).toBeDisabled();
  await expect(visibleButton(page, 'step')).toBeDisabled();
  await closeTimeMenu(page);
  await expect(pill(page)).toHaveCount(0);

  await setRunning(page, true);
  await expect(pill(page)).toHaveText(RUNNING);
  await waitSimTime(page, 0, 0.2);

  // Pause: time stops, the board keeps its results, the pill says when.
  await runControl(page, 'pause');
  await expect(visibleButton(page, 'pause')).toHaveText('Resume');
  await expect(pill(page)).toHaveText(/^Paused at \d+\.\d{3} s$/);
  const t1 = await settledSimTime(page);
  await expect(pill(page)).toHaveText(`Paused at ${t1.toFixed(3)} s`);
  const v1 = await output(page, 'C1', 'voltage');
  expect(Math.abs(v1 / charge(t1) - 1)).toBeLessThan(0.05);
  await expect(visibleButton(page, 'run')).toHaveAttribute('aria-pressed', 'true');

  // Step (10 ms by default): exactly one step size, and the capacitor on REQ-SIM-021's curve.
  // Time that moved while paused would show up here as more than 10 ms.
  await runControl(page, 'step');
  await expect.poll(() => simTime(page)).toBeGreaterThan(t1);
  const t2 = await simTime(page);
  expect(t2 - t1).toBeCloseTo(0.01, 9);
  expect(Math.abs((await output(page, 'C1', 'voltage')) / charge(t2) - 1)).toBeLessThan(0.05);
  await expect(pill(page)).toHaveText(`Paused at ${t2.toFixed(3)} s`);
  // Step size 100 ms, then Step again.
  await timeMenuChoice(page, '100 ms');
  await runControl(page, 'step');
  await expect.poll(() => simTime(page)).toBeGreaterThan(t2);
  const t3 = await simTime(page);
  expect(t3 - t2).toBeCloseTo(0.1, 9);
  await closeTimeMenu(page);

  // An edit while paused is solved at once; time stays put. Without its supply wire the
  // resistor carries nothing and the capacitor keeps its charge (REQ-SIM-022).
  expect(Math.abs(await current(page, 'R1'))).toBeGreaterThan(1e-4);
  const v3 = await output(page, 'C1', 'voltage');
  await selectWire(page, 'W1');
  if (phone)
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Delete' }),
    );
  else await page.keyboard.press('Delete');
  await expect(page.locator('[data-wire-id="W1"]')).toHaveCount(0);
  await expect.poll(async () => Math.abs(await current(page, 'R1'))).toBeLessThan(1e-6);
  expect(await simTime(page)).toBe(t3);
  expect(Math.abs((await output(page, 'C1', 'voltage')) - v3)).toBeLessThan(1e-3);
  await press(page, page.locator('button[aria-label="Undo"]:visible'));
  await expect(page.locator('[data-wire-id="W1"]')).toHaveCount(1);
  await expect.poll(async () => Math.abs(await current(page, 'R1'))).toBeGreaterThan(1e-4);
  expect(await simTime(page)).toBe(t3);

  // Resume, then a speed of 0.1×: the Time button and the pill say so, and sim time never runs
  // faster than chosen (a busy machine only slows it, REQ-SIM-023).
  await runControl(page, 'pause');
  await expect(pill(page)).toHaveText(RUNNING);
  await closeTimeMenu(page);
  await timeMenuChoice(page, '0.1×');
  await expect(visibleButton(page, 'time')).toHaveAccessibleName('Time: 0.1×');
  await expect(pill(page)).toHaveText(/^Running at 0\.1×$|\(too busy\)$/);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __bbl: { sim: { snapshot: { value: { pace?: { speed: number } } | null } } };
            }
          ).__bbl.sim.snapshot.value?.pace?.speed,
      ),
    )
    .toBe(0.1);
  const s0 = await simTime(page);
  const w0 = Date.now();
  await waitSimTime(page, s0, 0.1);
  // 0.1 s of sim time at 0.1× takes at least 1 s; allow one 50 ms tick of slack on each side.
  expect(Date.now() - w0).toBeGreaterThan(800);

  // Reset: stopped, time back to 0, the capacitor emptied (REQ-SIM-022); the speed is kept.
  await runControl(page, 'reset');
  await expect(visibleButton(page, 'run')).toHaveAttribute('aria-pressed', 'false');
  await expect(pill(page)).toHaveCount(0);
  await expect.poll(() => output(page, 'C1', 'voltage')).toBe(0);
  await expect(visibleButton(page, 'time')).toHaveAccessibleName('Time: 0.1×');
  await timeMenuChoice(page, '1×');
  await setRunning(page, true);
  await expect.poll(() => simTime(page)).toBeLessThan(t3);
});

test('REQ-INS-019: Space runs, pauses and resumes; "." steps while paused; Stop stays on its button', async ({
  page,
}) => {
  await openApp(page);
  test.skip(await isPhone(page), 'phones have no keyboard');
  await loadCircuit(page, rc);
  const board = page.locator('svg.board');
  await board.focus();
  await page.keyboard.press(' ');
  await expect(visibleButton(page, 'run')).toHaveAttribute('aria-pressed', 'true');
  await expect(pill(page)).toHaveText(RUNNING);
  await waitSimTime(page, 0, 0.05);
  await page.keyboard.press(' ');
  await expect(pill(page)).toHaveText(/^Paused at /);
  await expect(page.getByTestId('pause')).toHaveText('Resume');
  const t1 = await settledSimTime(page);
  await page.keyboard.press('.');
  await expect.poll(() => simTime(page)).toBeGreaterThan(t1);
  expect((await simTime(page)) - t1).toBeCloseTo(0.01, 9);
  // The shortcuts are on the buttons for assistive tech.
  await expect(page.getByTestId('pause')).toHaveAttribute('aria-keyshortcuts', 'Space');
  await expect(page.getByTestId('step')).toHaveAttribute('aria-keyshortcuts', '.');
  await page.keyboard.press(' ');
  await expect(pill(page)).toHaveText(RUNNING);
  // Space never stops: the run goes on until Stop.
  await page.keyboard.press(' ');
  await page.keyboard.press(' ');
  await expect(pill(page)).toHaveText(RUNNING);
  await expect(visibleButton(page, 'run')).toHaveAttribute('aria-pressed', 'true');
  // "." does nothing while running.
  const t2 = await simTime(page);
  await page.keyboard.press('.');
  await expect(visibleButton(page, 'run')).toHaveAttribute('aria-pressed', 'true');
  await waitSimTime(page, t2, 0.02);
});

test('REQ-INS-019, REQ-INS-020: on phones Pause, Step with its size, and Reset are one row of 44 px targets; Pause, Step and the size keep it open', async ({
  page,
}) => {
  await openApp(page);
  test.skip(!(await isPhone(page)), 'the Time menu holds them on phones');
  await loadCircuit(page, rc);
  const bar = page.getByRole('navigation', { name: 'Board tools' });
  await expect(bar.getByTestId('pause')).toHaveCount(0);
  await setRunning(page, true);
  await press(page, visibleButton(page, 'time'));
  const menu = timeMenu(page);
  await expect(menu).toBeVisible();
  const ids = ['pause', 'step', 'step-size', 'reset'];
  const boxes = await Promise.all(ids.map((id) => menu.getByTestId(id).boundingBox()));
  for (const [i, b] of boxes.entries()) {
    expect(b?.width ?? 0, ids[i]).toBeGreaterThanOrEqual(44);
    expect(b?.height ?? 0, ids[i]).toBeGreaterThanOrEqual(44);
    // One row, in this order.
    expect(Math.abs((b?.y ?? 0) - (boxes[0]?.y ?? 0)), ids[i]).toBeLessThan(2);
    if (i > 0) expect(b?.x ?? 0, ids[i]).toBeGreaterThan(boxes[i - 1]?.x ?? 0);
  }
  await press(page, menu.getByTestId('pause'));
  await expect(menu).toBeVisible();
  await expect(menu.getByTestId('pause')).toHaveText('Resume');
  const t1 = await settledSimTime(page);
  await press(page, menu.getByTestId('step'));
  await expect(menu).toBeVisible();
  await expect.poll(() => simTime(page)).toBeGreaterThan(t1);
  expect((await simTime(page)) - t1).toBeCloseTo(0.01, 9);
  // Choosing a size doesn't step; the next Step uses it.
  const t2 = await simTime(page);
  await menu.getByTestId('step-size').selectOption({ label: '1 ms' });
  await expect(menu).toBeVisible();
  expect(await simTime(page)).toBe(t2);
  await press(page, menu.getByTestId('step'));
  await expect.poll(() => simTime(page)).toBeGreaterThan(t2);
  expect((await simTime(page)) - t2).toBeCloseTo(0.001, 9);
  // Speed's + leaves it open too, and the Time button shows the speed.
  await press(page, menu.getByRole('button', { name: 'Increase speed' }));
  await expect(menu).toBeVisible();
  await closeTimeMenu(page);
  await expect(visibleButton(page, 'time')).toHaveAccessibleName('Time: 2×');
  await expect(visibleButton(page, 'time')).toHaveText('2×');
});

test('REQ-INS-020, REQ-UI-011: Speed is a slider over the seven speeds; the phone sheet leaves most of the board in view; Escape returns to Time', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, rc);
  await setRunning(page, true);
  await press(page, visibleButton(page, 'time'));
  const menu = timeMenu(page);
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute('role', 'dialog');
  const slider = menu.getByRole('slider', { name: 'Speed' });
  await expect(slider).toHaveAttribute('aria-valuetext', '1×');
  await expect(menu.getByLabel('Step size')).toBeVisible();
  if (await isPhone(page)) {
    const sheet = await menu.boundingBox();
    const view = page.viewportSize();
    expect(sheet?.height ?? 0).toBeLessThan((view?.height ?? 0) / 3);
    for (const name of ['Decrease speed', 'Increase speed']) {
      const b = await menu.getByRole('button', { name }).boundingBox();
      expect(b?.width ?? 0, name).toBeGreaterThanOrEqual(44);
      expect(b?.height ?? 0, name).toBeGreaterThanOrEqual(44);
    }
  }
  // Keys from the Slider row: arrows step through the speeds, Home and End go to the ends.
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(visibleButton(page, 'time')).toHaveAccessibleName('Time: 2×');
  await page.keyboard.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext', '10×');
  await expect(menu.getByRole('button', { name: 'Increase speed' })).toBeDisabled();
  await page.keyboard.press('Home');
  await expect(visibleButton(page, 'time')).toHaveAccessibleName('Time: 0.01×');
  await press(page, menu.getByRole('button', { name: 'Increase speed' }));
  await expect(slider).toHaveAttribute('aria-valuetext', '0.1×');
  await expect(menu).toBeVisible();
  // A drag to the top sends each speed once, as the thumb lands on it (REQ-INS-025).
  await page.evaluate(() => {
    const w = window as unknown as {
      __bbl: { sim: { setSpeed(v: number): void } };
      __speeds?: number[];
    };
    const sim = w.__bbl.sim;
    const real = sim.setSpeed.bind(sim);
    const speeds: number[] = [];
    sim.setSpeed = (v) => {
      speeds.push(v);
      real(v);
    };
    w.__speeds = speeds;
  });
  await dragRange(page, slider, 1);
  await expect(slider).toHaveAttribute('aria-valuetext', '10×');
  await expect(visibleButton(page, 'time')).toHaveAccessibleName('Time: 10×');
  const speeds = await page.evaluate(() => (window as unknown as { __speeds: number[] }).__speeds);
  expect(speeds.at(-1)).toBe(10);
  expect(new Set(speeds).size).toBe(speeds.length);
  expect(speeds).toEqual([...speeds].sort((a, b) => a - b));
  expect(speeds.every((v) => [0.25, 1, 2, 5, 10].includes(v))).toBe(true);
  // Escape closes it and puts the focus back on Time.
  await slider.focus();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(visibleButton(page, 'time')).toBeFocused();
});

test('REQ-SIM-022: Stop keeps the charge, the capacitor card shows its voltage and energy while stopped, and Run carries on from it', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, rc);
  await setRunning(page, true);
  await waitSimTime(page, 0, 0.5);
  await setRunning(page, false);
  await expect(pill(page)).toHaveCount(0);
  const tStop = await settledSimTime(page);
  const vStop = await output(page, 'C1', 'voltage');
  expect(vStop).toBeGreaterThan(3);

  // The card, stopped: the voltage it holds and the energy stored, ½ C V².
  await selectPart(page, 'C1');
  if (await isPhone(page))
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Inspect' }),
    );
  const tiles = page.locator('[data-testid="inspector"]:visible').getByTestId('card-tiles');
  await expect
    .poll(async () => parseReading(await tiles.locator('[data-value="charge"]').innerText()))
    .toBeCloseTo(vStop, 1);
  const energy = parseReading(await tiles.locator('[data-value="energy"]').innerText());
  expect(Math.abs(energy / (0.5 * 100e-6 * vStop * vStop) - 1)).toBeLessThan(0.02);
  if (await isPhone(page)) await press(page, page.getByRole('button', { name: 'Close inspector' }));

  // Run again: time carries on and so does the charge; it doesn't start again from 0 V.
  await setRunning(page, true);
  await waitSimTime(page, tStop, 0.05);
  expect(await output(page, 'C1', 'voltage')).toBeGreaterThan(vStop);
});
