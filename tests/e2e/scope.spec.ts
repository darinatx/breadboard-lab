import { expect, test, type Locator, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { holeCenter, openApp } from './helpers/board.ts';
import {
  center,
  dragTo,
  isPhone,
  loadCircuit,
  meterMode,
  meterValue,
  parseReading,
  press,
  probeTo,
  selectPart,
  setRunning,
  visibleButton,
} from './helpers/build.ts';
import {
  closeTimeMenu,
  current,
  output,
  runControl,
  scopeFrame,
  simTime,
  stepInUse,
  waitSimTime,
} from './helpers/sim.ts';

/**
 * 9 V → slide switch → 1 kΩ → 100 µF. The switch's b side is +9 V (charge), its a side 0 V
 * (discharge), so flipping it starts a charging edge (REQ-INS-022's "button that charges a
 * capacitor"). The capacitor's + strip is column 35.
 */
const rc = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
  .part('S1', 'slide-switch-spdt', { a: 'c30', common: 'c31', b: 'c32' })
  .wire('top+:23', 'a32')
  .wire('top-:25', 'a30')
  .part('R1', 'resistor-1000', { '1': 'd31', '2': 'd35' })
  .part('C1', 'cap-elec-100u', { '+': 'c35', '-': 'c36' })
  .wire('top-:37', 'a36')
  .build();

/**
 * Theory for the charge (REQ-SIM-021): the battery's 1.5 Ω and the 1 kΩ charge the can, whose
 * own leakage (1 MΩ per 100 µF, REQ-CMP-014) sits across it. Thevenin: V∞ = 9 V × Rl / (Rl + R),
 * τ = C × (R ∥ Rl), with R = 1001.5 Ω, Rl = 1 MΩ: V∞ ≈ 8.991 V, τ ≈ 100.05 ms.
 */
const R = 1000 + 1.5;
const RLEAK = 1e6;
const V_INF = (9 * RLEAK) / (RLEAK + R);
const TAU = 100e-6 * ((R * RLEAK) / (R + RLEAK));

async function flip(page: Page, to: 'a' | 'b') {
  const sw = page.locator('[data-part-id="S1"]');
  if ((await sw.getAttribute('data-position')) !== to)
    await press(page, page.locator('[data-part-id="S1"] [data-region="actuator"]'));
  await expect(sw).toHaveAttribute('data-position', to);
}

/** Opens the scope: the header's Scope button, or the phone's Instruments sheet (Scope tab). */
async function openScope(page: Page) {
  if (await isPhone(page)) {
    await press(page, visibleButton(page, 'meter-button'));
    const sheet = page.getByTestId('sheet-meter');
    await expect(sheet).toBeVisible();
    await press(page, sheet.getByRole('radio', { name: 'Scope' }));
    await expect(sheet.getByTestId('scope-screen')).toBeVisible();
    return sheet;
  }
  await press(page, visibleButton(page, 'scope-button'));
  const card = page.getByTestId('scope-float');
  await expect(card.getByTestId('scope-screen')).toBeVisible();
  return card;
}

test('REQ-INS-021, REQ-INS-022, REQ-INS-023, REQ-SIM-020, REQ-SIM-021: an RC charging curve captured with Single, held while running, Re-arm waits again', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, rc);
  const card = await openScope(page);
  await expect(card.getByTestId('scope-readouts-1')).toHaveAttribute('data-state', 'no-probe');
  await expect(card.getByTestId('scope-reference')).toHaveText('Channels read against 0 V');

  // CH1 by dragging its probe from the card onto the capacitor's + strip.
  const dock = card.getByTestId('scope-dock-ch1');
  await dock.scrollIntoViewIfNeeded();
  await dragTo(page, await center(dock), await holeCenter(page, 'e35'));
  await expect(dock).toHaveAttribute('data-placed', 'e35');
  await expect(card.getByTestId('scope-readouts-1')).toHaveAttribute('data-state', 'live');
  await expect(page.locator('[data-probe="ch1"]')).toBeVisible();

  // Charge it, then Auto sizes the screen for the 0 → 9 V signal: 2 V/div, and 100 ms/div for a
  // signal that doesn't repeat. One step down gives 50 ms/div: the screen is 500 ms, about 5 τ.
  await setRunning(page, true);
  // τ = 100 ms: the default 100 µs step (REQ-SIM-020's first example).
  await expect.poll(() => stepInUse(page)).toBe(1e-4);
  await flip(page, 'b');
  await expect.poll(() => output(page, 'C1', 'voltage'), { timeout: 30_000 }).toBeGreaterThan(8.5);
  await press(page, card.getByTestId('scope-auto'));
  await expect(card.getByTestId('scope-vdiv-1').locator('output')).toHaveText('2 V');
  await expect(card.getByTestId('scope-time').locator('output')).toHaveText('100 ms');
  await press(page, card.getByRole('button', { name: 'Decrease time per division' }));
  await expect(card.getByTestId('scope-time').locator('output')).toHaveText('50 ms');
  await expect(card.getByTestId('scope-readouts-1').locator('[data-readout="Max"]')).toContainText(
    'V',
  );

  // Discharge, then arm Single on CH1's rising edge at 1 V (the defaults) and flip to charge.
  await flip(page, 'a');
  await expect.poll(() => output(page, 'C1', 'voltage'), { timeout: 30_000 }).toBeLessThan(0.02);
  await press(page, card.getByTestId('scope-trigger'));
  await press(page, card.getByRole('menuitemradio', { name: 'Single' }));
  await expect(card.getByTestId('scope-trigger')).toContainText('Single · CH1 ↑');
  const screen = card.getByTestId('scope-screen');
  await expect(screen).toHaveAttribute('data-trigger', 'waiting');
  await expect(card.getByTestId('scope-level')).toHaveAttribute('aria-valuenow', '1');
  await flip(page, 'b');
  await expect(screen).toHaveAttribute('data-trigger', 'held', { timeout: 30_000 });
  await expect(card.getByTestId('scope-rearm')).toBeVisible();

  // The held screen is the charging curve, read from the frame's columns.
  const f = await scopeFrame(page);
  if (!f?.min || !f.max) throw new Error('no CH1 frame');
  expect(f.trigger).toBe('held');
  expect(f.timePerDiv).toBe(0.05);
  const w = (f.timePerDiv * 10) / f.columns; // 1 ms a column
  const mid = f.min.map((lo, i) => (lo + (f.max?.[i] ?? NaN)) / 2);
  expect(mid.every(Number.isFinite)).toBe(true);
  // Flat before the flip, then the edge. The trigger sits one division from the left (design §5.6).
  const base = Math.max(...f.max.slice(0, 10));
  expect(base).toBeLessThan(0.05);
  const s = f.max.findIndex((v) => v > base + 0.05);
  expect(s).toBeGreaterThan(10);
  const crossing = f.max.findIndex((v) => v >= 1);
  expect(Math.abs(crossing - f.columns / 10)).toBeLessThanOrEqual(2);
  // The edge starts within column s: tStart is good to one column (1% of τ).
  const tStart = s * w;
  const at = (t: number) => {
    const x = t / w - 0.5;
    const i = Math.floor(x);
    const a = mid[i] ?? NaN;
    return a + ((mid[i + 1] ?? a) - a) * (x - i);
  };
  const rise = (k: number) => base + (V_INF - base) * (1 - Math.exp(-k));
  // Rising all the way (column averages never fall by more than 10 mV).
  for (let i = s; i + 1 < mid.length; i++)
    expect(mid[i + 1] as number).toBeGreaterThanOrEqual((mid[i] as number) - 0.01);
  // The 63.2% point lands at τ within 5% (GAC-2): the column and the edge's column add at most
  // 2 ms (2%), and V∞'s leakage term moves it by under 0.2%.
  const v63 = rise(1);
  const j = mid.findIndex((v, i) => i >= s && v >= v63);
  expect(j).toBeGreaterThan(s);
  const ja = mid[j - 1] as number;
  const jb = mid[j] as number;
  const t63 = (j - 1 + 0.5 + (v63 - ja) / (jb - ja)) * w - tStart;
  expect(Math.abs(t63 / TAU - 1)).toBeLessThan(0.05);
  // And it is an exponential, not a ramp: at 2 τ and 3 τ it is at 86.5% and 95.0% (± 2% of V∞).
  for (const k of [0.5, 2, 3])
    expect(Math.abs(at(tStart + k * TAU) - rise(k))).toBeLessThan(0.02 * V_INF);

  // Held while it runs on: discharging and a whole screen of sim time later, the same trace.
  const t1 = await simTime(page);
  await flip(page, 'a');
  await waitSimTime(page, t1, 0.6);
  const g = await scopeFrame(page);
  expect(g?.trigger).toBe('held');
  expect(g?.t0).toBe(f.t0);
  expect(g?.max).toEqual(f.max);
  await expect(screen).toHaveAttribute('data-trigger', 'held');

  // Re-arm: waiting for the next edge again, and the button goes.
  await press(page, card.getByTestId('scope-rearm'));
  await expect(screen).toHaveAttribute('data-trigger', 'waiting');
  await expect(card.getByTestId('scope-rearm')).toHaveCount(0);
});

/** A readout tile's value in volts ("8.99 V" → 8.99). */
async function readout(card: Locator, ch: 1 | 2, label: string) {
  return parseReading(
    await card
      .getByTestId(`scope-readouts-${ch}`)
      .locator(`[data-readout="${label}"] .tile__value`)
      .innerText(),
  );
}

test('REQ-INS-021, REQ-INS-023, REQ-INS-019: the ground clip sets the reference, channels turn off, "No probe", "—" for no frequency, and a paused trace stays put', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, rc);
  const card = await openScope(page);
  const dock = (p: 'ch1' | 'ch2' | 'ground') => card.getByTestId(`scope-dock-${p}`);
  const drop = async (p: 'ch1' | 'ch2' | 'ground', hole: string) => {
    await dock(p).scrollIntoViewIfNeeded();
    await dragTo(page, await center(dock(p)), await holeCenter(page, hole));
    await expect(dock(p)).toHaveAttribute('data-placed', hole);
  };
  await drop('ch1', 'e35');
  await setRunning(page, true);
  await flip(page, 'b');
  await expect.poll(() => output(page, 'C1', 'voltage'), { timeout: 30_000 }).toBeGreaterThan(8.5);
  // Against 0 V the charged capacitor reads about 9 V; the charge never repeats.
  await expect.poll(() => readout(card, 1, 'Max')).toBeGreaterThan(8.5);
  await expect(
    card.getByTestId('scope-readouts-1').locator('[data-readout="Freq"] .tile__value'),
  ).toHaveText('—');

  // The ground clip on the switch's common strip (9 V through the switch): CH1 now reads the
  // resistor's few millivolts. Tapping its chip puts it back, and 0 V is the reference again.
  await drop('ground', 'e31');
  await expect(card.getByTestId('scope-reference')).toHaveText(
    'Channels read against the ground clip',
  );
  await expect.poll(async () => Math.abs(await readout(card, 1, 'Max'))).toBeLessThan(0.1);
  await press(page, dock('ground'));
  await expect(dock('ground')).toHaveAttribute('data-placed', '');
  await expect(card.getByTestId('scope-reference')).toHaveText('Channels read against 0 V');
  await expect.poll(() => readout(card, 1, 'Max')).toBeGreaterThan(8.5);

  // CH2: "No probe" until placed; its switch turns it off and on again.
  const ch2 = card.getByTestId('scope-readouts-2');
  await expect(ch2).toHaveAttribute('data-state', 'no-probe');
  await expect(ch2).toHaveText('No probe');
  await drop('ch2', 'e31');
  await expect(ch2).toHaveAttribute('data-state', 'live');
  await expect.poll(() => readout(card, 2, 'Avg')).toBeGreaterThan(8.5);
  await press(page, card.getByTestId('scope-on-2'));
  await expect(card.getByTestId('scope-on-2')).toHaveAttribute('aria-checked', 'false');
  await expect(ch2).toHaveAttribute('data-state', 'off');
  await expect(ch2).toHaveText('Turned off');
  await press(page, card.getByTestId('scope-on-2'));
  await expect(ch2).toHaveAttribute('data-state', 'live');

  // Paused, the trace stays put: flipping the switch is solved at once (the resistor's current
  // turns round) but the screen doesn't move; Step moves it on by exactly the step.
  await runControl(page, 'pause');
  await closeTimeMenu(page);
  await expect.poll(async () => (await scopeFrame(page))?.max?.length).toBe(500);
  const f1 = await scopeFrame(page);
  const t1 = await simTime(page);
  await flip(page, 'a');
  await expect.poll(() => current(page, 'R1')).toBeLessThan(-1e-3);
  expect((await scopeFrame(page))?.t0).toBe(f1?.t0);
  expect(await simTime(page)).toBe(t1);
  await runControl(page, 'step');
  await expect.poll(() => simTime(page)).toBeGreaterThan(t1);
  // Within one column (2 ms at 100 ms/div): the screen's left edge sits on a column.
  const moved = ((await scopeFrame(page))?.t0 ?? NaN) - (f1?.t0 ?? NaN);
  expect(Math.abs(moved - 0.01)).toBeLessThanOrEqual(0.002 + 1e-9);
});

test('REQ-INS-022: the trigger level marker drags by mouse or touch, and steps by keys', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, rc);
  const card = await openScope(page);
  await press(page, card.getByTestId('scope-trigger'));
  await press(page, card.getByRole('menuitemradio', { name: 'Auto' }));
  await expect(card.getByTestId('scope-trigger')).toContainText('Auto · CH1 ↑');
  const marker = card.getByTestId('scope-level');
  await marker.scrollIntoViewIfNeeded();
  await expect(marker).toHaveAttribute('aria-valuenow', '1');
  // Up one division of the 8 on screen (2 V/div): about 3 V, to a tenth of a division.
  const screen = await card.getByTestId('scope-screen').boundingBox();
  if (!screen) throw new Error('no screen');
  const from = await center(marker);
  await dragTo(page, from, { x: from.x, y: from.y - screen.height / 8 }, { absolute: false });
  await expect
    .poll(async () => Number(await marker.getAttribute('aria-valuenow')))
    .toBeGreaterThan(2.5);
  const level = Number(await marker.getAttribute('aria-valuenow'));
  expect(level).toBeLessThan(3.5);
  expect(Math.abs(level * 5 - Math.round(level * 5))).toBeLessThan(1e-9);
  if (await isPhone(page)) return;
  // Keys: a tenth of a division per arrow, a whole one per Page key.
  await marker.focus();
  await page.keyboard.press('ArrowDown');
  await expect(marker).toHaveAttribute('aria-valuenow', String(Number((level - 0.2).toFixed(1))));
  await page.keyboard.press('PageUp');
  await expect(marker).toHaveAttribute('aria-valuenow', String(Number((level + 1.8).toFixed(1))));
});

const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('REQ-INS-021, REQ-UI-011: the scope opens with the meter and the inspector, covering neither them nor the run controls; on phones both instruments stay live in one sheet', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, rc);
  const card = await openScope(page);
  const dock = card.getByTestId('scope-dock-ch1');
  await dock.scrollIntoViewIfNeeded();
  await dragTo(page, await center(dock), await holeCenter(page, 'e35'));
  await expect(dock).toHaveAttribute('data-placed', 'e35');
  await setRunning(page, true);
  await flip(page, 'b');

  if (await isPhone(page)) {
    // The Meter tab of the same sheet: the meter reads the capacitor while the scope runs on.
    const sheet = page.getByTestId('sheet-meter');
    await press(page, sheet.getByRole('radio', { name: 'Meter' }));
    await meterMode(page, 'Volts');
    await probeTo(page, 'red', 'e35');
    await probeTo(page, 'black', 'top-:38');
    await expect
      .poll(async () => parseReading(await meterValue(page)), { timeout: 30_000 })
      .toBeGreaterThan(8.5);
    const t0 = (await scopeFrame(page))?.t0 ?? NaN;
    await expect.poll(async () => (await scopeFrame(page))?.t0 ?? NaN).toBeGreaterThan(t0);
    // The run controls stay clear of the sheet.
    const run = await visibleButton(page, 'run').boundingBox();
    const s = await sheet.boundingBox();
    if (!run || !s) throw new Error('not visible');
    expect(overlaps(run, s)).toBe(false);
    await press(page, sheet.getByRole('radio', { name: 'Scope' }));
    await expect(card.getByTestId('scope-readouts-1')).toHaveAttribute('data-state', 'live');
    return;
  }
  await meterMode(page, 'Volts');
  await selectPart(page, 'C1');
  const panels = {
    scope: page.getByTestId('scope-float'),
    meter: page.getByTestId('multimeter'),
    inspector: page.locator('aside.side--inspector'),
  };
  const boxes: Record<string, { x: number; y: number; width: number; height: number }> = {};
  for (const [name, el] of Object.entries(panels)) {
    await expect(el).toBeVisible();
    const b = await el.boundingBox();
    if (!b) throw new Error(`${name} not visible`);
    boxes[name] = b;
  }
  const names = Object.keys(boxes);
  for (const a of names)
    for (const b of names)
      if (a < b) expect(overlaps(boxes[a]!, boxes[b]!), `${a} over ${b}`).toBe(false);
  for (const id of ['run', 'pause', 'step', 'time', 'reset', 'scope-button', 'meter-button']) {
    const c = await visibleButton(page, id).boundingBox();
    if (!c) throw new Error(`${id} not visible`);
    for (const [name, b] of Object.entries(boxes))
      expect(overlaps(c, b), `${name} over ${id}`).toBe(false);
  }
});
