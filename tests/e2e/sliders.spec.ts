import { expect, test, type Locator, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import {
  center,
  dragRange,
  dragTo,
  isPhone,
  loadCircuit,
  press,
  selectPart,
  setRunning,
} from './helpers/build.ts';
import { current, input, output } from './helpers/sim.ts';

/** Bench supply → 100 Ω: 50 mA at the default 5 V, so a 10 mA limit puts it in CC. */
const bench = circuit()
  .part('PS1', 'bench-supply-15v', { '+': 'top+:20', '-': 'top-:20' })
  .wire('top+:22', 'a30')
  .part('R1', 'resistor-100', { '1': 'c30', '2': 'c34' })
  .wire('top-:36', 'a34')
  .build();
/** The output voltage with the 100 Ω load on its 0.05 Ω output (REQ-CMP-019). */
const loaded = (v: number) => (v * 100) / 100.05;

/** 9 V across a 10 kΩ pot, A to +9 V and B to 0 V: the wiper reads 9 V × (1 − position). */
const pot = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
  .part('RV1', 'pot-10k', { a: 'c30', wiper: 'c31', b: 'c32' })
  .wire('top+:22', 'a30')
  .wire('top-:24', 'a32')
  .build();

const undo = (page: Page) => page.locator('button[aria-label="Undo"]:visible');

/**
 * Selects a part and shows its card (the inspector sheet on phones). `corner`: by its body's
 * corner, for a part whose middle is a control (the pot's knob).
 */
async function inspect(page: Page, id: string, corner = false): Promise<Locator> {
  if (corner) {
    const body = page.locator(`[data-part-id="${id}"] [data-region="body"]`).first();
    if (await isPhone(page)) await body.tap({ position: { x: 3, y: 3 } });
    else await body.click({ position: { x: 3, y: 3 } });
  } else await selectPart(page, id);
  if (await isPhone(page))
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Inspect' }),
    );
  const insp = page.locator('[data-testid="inspector"]:visible');
  await expect(insp).toBeVisible();
  return insp;
}

const wiper = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          __bbl: {
            sim: {
              snapshot: {
                value: { parts: Record<string, { pinVoltages: Record<string, number> }> } | null;
              };
            };
          };
        }
      ).__bbl.sim.snapshot.value?.parts['RV1']?.pinVoltages['wiper'] ?? NaN,
  );

test('REQ-INS-025, REQ-CMP-019: the bench supply sliders move the output by keys, buttons and drag, while running, with no undo step', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, bench);
  await setRunning(page, true);
  const insp = await inspect(page, 'PS1');
  const volts = insp.locator('.slider-row[data-input="voltage"]');
  const limit = insp.locator('.slider-row[data-input="limit"]');
  const range = volts.locator('input[type="range"]');
  await expect(volts.locator('[data-value="voltage"]')).toHaveText('5.0 V');
  await expect(range).toHaveAttribute('aria-valuetext', '5.0 V');
  await expect.poll(() => output(page, 'PS1', 'terminalVoltage')).toBeCloseTo(loaded(5), 2);
  await expect(insp.locator('[data-value="card-state"]')).toHaveText('CV');

  // + and − step by 0.1 V.
  await press(page, volts.getByRole('button', { name: 'Increase voltage' }));
  await expect(volts.locator('[data-value="voltage"]')).toHaveText('5.1 V');
  await expect.poll(() => output(page, 'PS1', 'terminalVoltage')).toBeCloseTo(loaded(5.1), 2);
  await press(page, volts.getByRole('button', { name: 'Decrease voltage' }));
  await expect(volts.locator('[data-value="voltage"]')).toHaveText('5.0 V');

  if (!(await isPhone(page))) {
    // Keys: arrows one step, Page Up/Down ten, Home/End the ends.
    await range.focus();
    await page.keyboard.press('ArrowRight');
    await expect(range).toHaveAttribute('aria-valuetext', '5.1 V');
    await page.keyboard.press('PageUp');
    await expect(range).toHaveAttribute('aria-valuetext', '6.1 V');
    await expect.poll(() => output(page, 'PS1', 'terminalVoltage')).toBeCloseTo(loaded(6.1), 2);
    await page.keyboard.press('End');
    await expect(range).toHaveAttribute('aria-valuetext', '15.0 V');
    await page.keyboard.press('Home');
    await expect(range).toHaveAttribute('aria-valuetext', '0.0 V');
    await expect.poll(() => output(page, 'PS1', 'terminalVoltage')).toBeCloseTo(0, 3);
    await page.keyboard.press('PageDown');
    await expect(range).toHaveAttribute('aria-valuetext', '0.0 V');
  }

  // Drag the thumb to about 60%: about 9 V, on the 0.1 V steps.
  await dragRange(page, range, 0.6);
  await expect.poll(async () => Number(await range.inputValue())).toBeGreaterThan(7.5);
  const set = Number(await range.inputValue());
  expect(set).toBeLessThan(10.5);
  expect(Math.abs(set * 10 - Math.round(set * 10))).toBeLessThan(1e-9);
  await expect(volts.locator('[data-value="voltage"]')).toHaveText(`${set.toFixed(1)} V`);
  await expect.poll(() => output(page, 'PS1', 'terminalVoltage')).toBeCloseTo(loaded(set), 2);
  await expect.poll(() => input(page, 'PS1', 'voltage')).toBe(set);

  // The current limit, dragged to its bottom (10 mA): the 100 Ω now wants more, so CC.
  await dragRange(page, limit.locator('input[type="range"]'), 0);
  await expect(limit.locator('[data-value="limit"]')).toHaveText('10 mA');
  await expect(insp.locator('[data-value="card-state"]')).toHaveText('CC');
  await expect
    .poll(async () => Math.abs((await output(page, 'PS1', 'outputCurrent')) / 0.01 - 1))
    .toBeLessThan(0.02);
  await expect(page.locator('[data-part-id="PS1"]')).toHaveAttribute('data-mode', 'cc');

  // Inputs aren't edits: nothing went to undo.
  await expect(undo(page)).toBeDisabled();
});

/** Counts the sim's `setInput` calls, `input` events and animation frames (design §5.8). */
interface SendCount {
  sends: number[];
  inputs: number;
  frames: number;
}

/** Wraps the store's `setInput` (the dev hook) and starts counting frames. */
async function countSends(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as {
      __bbl: { sim: { setInput(p: string, k: string, v: unknown): void } };
      __sends?: SendCount & { on: boolean };
    };
    const sim = w.__bbl.sim;
    const real = sim.setInput.bind(sim);
    const c = { sends: [] as number[], inputs: 0, frames: 0, on: true };
    sim.setInput = (p, k, v) => {
      c.sends.push(v as number);
      real(p, k, v);
    };
    document.addEventListener('input', () => c.inputs++, true);
    const tick = () => {
      if (!c.on) return;
      c.frames++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    w.__sends = c;
  });
  /** Waits two frames (a pending send goes), stops counting and resets the counts. */
  return () =>
    page.evaluate(async () => {
      const c = (window as unknown as { __sends: SendCount & { on: boolean } }).__sends;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const out = { sends: [...c.sends], inputs: c.inputs, frames: c.frames };
      c.sends.length = 0;
      c.inputs = 0;
      c.frames = 0;
      return out;
    });
}

test('REQ-INS-025, REQ-INS-020: a drag sends at most one value per frame, and one commit on release', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, bench);
  await setRunning(page, true);
  const insp = await inspect(page, 'PS1');
  const range = insp.locator('.slider-row[data-input="voltage"] input[type="range"]');
  await range.scrollIntoViewIfNeeded();
  const take = await countSends(page);

  // A real drag, by mouse or one finger: never more sends than frames, nor than movements, plus
  // the release's commit; the last value sent is the one the thumb stopped on.
  await dragRange(page, range, 0.6);
  await expect.poll(async () => Number(await range.inputValue())).toBeGreaterThan(7.5);
  const drag = await take();
  const set = Number(await range.inputValue());
  expect(drag.inputs).toBeGreaterThan(1);
  expect(drag.sends.length).toBeGreaterThan(0);
  expect(drag.sends.length).toBeLessThanOrEqual(Math.min(drag.inputs, drag.frames) + 1);
  expect(drag.sends.at(-1)).toBe(set);
  await expect.poll(() => input(page, 'PS1', 'voltage')).toBe(set);

  // Four movements in each of 30 frames, then the release: at most 30 sends and the commit.
  const burst = await range.evaluate(async (el: HTMLInputElement) => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    for (let f = 0; f < 30; f++) {
      await frame();
      for (let k = 0; k < 4; k++) {
        el.value = String(2 + f * 0.2 + k * 0.05);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    await frame();
    el.value = '12';
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.value;
  });
  expect(burst).toBe('12');
  const moved = await take();
  expect(moved.inputs).toBe(120);
  expect(moved.sends.length).toBeLessThanOrEqual(31);
  expect(moved.sends.at(-1)).toBe(12);
  await expect.poll(() => input(page, 'PS1', 'voltage')).toBe(12);
  await expect(undo(page)).toBeDisabled();
});

test('REQ-INS-025: a slider setting is saved with the Sandbox circuit and restored after a reload', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, bench);
  const insp = await inspect(page, 'PS1');
  const volts = insp.locator('.slider-row[data-input="voltage"]');
  // Stopped works too (REQ-INS-025): three steps up.
  for (let i = 0; i < 3; i++)
    await press(page, volts.getByRole('button', { name: 'Increase voltage' }));
  await expect(volts.locator('[data-value="voltage"]')).toHaveText('5.3 V');
  // Wait for the autosave to hold it, then reload.
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage)
          .filter((k) => k.startsWith('bbl.circuit.'))
          .some(
            (k) =>
              (
                JSON.parse(localStorage.getItem(k) ?? '{}') as {
                  inputs?: Record<string, Record<string, unknown>>;
                }
              ).inputs?.['PS1']?.['voltage'] === 5.3,
          ),
      ),
    )
    .toBe(true);
  await page.reload();
  await page.locator('[data-hole="a1"]').waitFor();
  await expect(page.locator('[data-part-id="PS1"]')).toHaveCount(1);
  const again = await inspect(page, 'PS1');
  await expect(
    again.locator('.slider-row[data-input="voltage"] [data-value="voltage"]'),
  ).toHaveText('5.3 V');
  await setRunning(page, true);
  await expect.poll(() => output(page, 'PS1', 'terminalVoltage')).toBeCloseTo(loaded(5.3), 2);
});

test('REQ-CMP-015, REQ-INS-025: the pot turns by dragging its knob on the board, by arrows when selected and by its card slider', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, pot);
  await setRunning(page, true);
  const part = page.locator('[data-part-id="RV1"]');
  await expect(part).toHaveAttribute('data-position', '50');
  await expect.poll(() => wiper(page)).toBeCloseTo(4.5, 1);

  // Right by 40 px: 40 / 200 of the turn, +20%.
  const knob = await center(part.locator('[data-region="knob"]').first());
  await dragTo(page, knob, { x: knob.x + 40, y: knob.y }, { absolute: false });
  await expect(part).toHaveAttribute('data-position', '70');
  await expect.poll(() => input(page, 'RV1', 'position')).toBe(70);
  // 9 V × 0.3, less a little across the battery's 1.5 Ω.
  await expect.poll(() => wiper(page)).toBeCloseTo(2.7, 1);
  // Down by 100 px: −50%.
  await dragTo(page, knob, { x: knob.x, y: knob.y + 100 }, { absolute: false });
  await expect(part).toHaveAttribute('data-position', '20');
  await expect.poll(() => wiper(page)).toBeCloseTo(7.2, 1);
  await expect(undo(page)).toBeDisabled();

  // Its card shows the same position and turns it too.
  const insp = await inspect(page, 'RV1', true);
  const row = insp.locator('.slider-row[data-input="position"]');
  await expect(row.locator('[data-value="position"]')).toHaveText('20%');
  await press(page, row.getByRole('button', { name: 'Increase position' }));
  await expect(part).toHaveAttribute('data-position', '21');
  if (await isPhone(page)) {
    await expect(undo(page)).toBeDisabled();
    return;
  }
  // Arrows turn the selected pot instead of panning the board.
  await page.locator('svg.board').focus();
  await page.keyboard.press('ArrowUp');
  await expect(part).toHaveAttribute('data-position', '22');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(part).toHaveAttribute('data-position', '20');
  await expect(row.locator('[data-value="position"]')).toHaveText('20%');
  await expect(undo(page)).toBeDisabled();
});

/** 9 V across LDR + 10 kΩ, and across thermistor + 10 kΩ. */
const sensors = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
  .wire('top+:22', 'a30')
  .part('LDR1', 'ldr-gl5528', { '1': 'c30', '2': 'c31' })
  .part('R1', 'resistor-10000', { '1': 'd31', '2': 'd35' })
  .wire('top-:36', 'a35')
  .wire('top+:38', 'a40')
  .part('TH1', 'thermistor-10k', { '1': 'c40', '2': 'c41' })
  .part('R2', 'resistor-10000', { '1': 'd41', '2': 'd45' })
  .wire('top-:46', 'a45')
  .build();

test('REQ-INS-025, REQ-CMP-016, REQ-CMP-017: the LDR light and thermistor temperature sliders change the reading and show on the board; 44 px targets on touch', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, sensors);
  await setRunning(page, true);
  const phone = await isPhone(page);
  // Room light: about 10 kΩ, so about 0.45 mA through the pair.
  await expect.poll(() => output(page, 'LDR1', 'resistance')).toBeGreaterThan(9_000);
  const dim = await current(page, 'R1');
  const insp = await inspect(page, 'LDR1');
  const light = insp.locator('.slider-row[data-input="light"]');
  await expect(light.locator('[data-value="light"]')).toHaveText('Room light · 50%');
  if (phone) {
    // Thumb and − / + are finger-sized (guidelines: Slider row).
    for (const target of [
      light.locator('input[type="range"]'),
      light.getByRole('button', { name: 'Increase light' }),
      light.getByRole('button', { name: 'Decrease light' }),
    ]) {
      const b = await target.boundingBox();
      expect(Math.min(b?.width ?? 0, b?.height ?? 0)).toBeGreaterThanOrEqual(44);
    }
    await dragRange(page, light.locator('input[type="range"]'), 1);
  } else {
    await light.locator('input[type="range"]').focus();
    await page.keyboard.press('End');
  }
  await expect(light.locator('[data-value="light"]')).toHaveText('Sunlight · 100%');
  await expect(page.locator('[data-part-id="LDR1"]')).toHaveAttribute('data-light', '100');
  // Bright light: about 200 Ω, so the current nearly doubles.
  await expect.poll(() => output(page, 'LDR1', 'resistance')).toBeLessThan(300);
  await expect.poll(async () => (await current(page, 'R1')) / dim).toBeGreaterThan(1.9);
  if (phone) await press(page, page.getByRole('button', { name: 'Close inspector' }));

  // Warmer: an NTC's resistance falls, and the board's tag says the temperature.
  const th = await inspect(page, 'TH1');
  const temp = th.locator('.slider-row[data-input="temperature"]');
  await expect(temp.locator('[data-value="temperature"]')).toHaveText('25 °C');
  await expect.poll(() => output(page, 'TH1', 'resistance')).toBeCloseTo(10_000, -2);
  for (let i = 0; i < 3; i++)
    await press(page, temp.getByRole('button', { name: 'Increase temperature' }));
  await expect(temp.locator('[data-value="temperature"]')).toHaveText('28 °C');
  await expect(page.locator('[data-part-id="TH1"] [data-tag]')).toHaveAttribute(
    'data-tag',
    '28 °C',
  );
  // B = 3950: 10 kΩ × exp(3950 × (1/301.15 − 1/298.15)) ≈ 8.76 kΩ.
  await expect.poll(() => output(page, 'TH1', 'resistance')).toBeCloseTo(8_764, -2);
  await expect(undo(page)).toBeDisabled();
});
