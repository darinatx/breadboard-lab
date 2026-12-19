/**
 * Reads of the simulation's state through the app's test hook (Phase 7a T16). Assertions about
 * time use sim time from the snapshots, not wall time, so they hold on a loaded machine.
 */
import { expect, type Page } from '@playwright/test';
import { isPhone, press, visibleButton } from './build.ts';

interface Frame {
  t0: number;
  timePerDiv: number;
  columns: number;
  trigger: 'none' | 'waiting' | 'triggered' | 'held';
  channels: ({ min: ArrayLike<number>; max: ArrayLike<number> } | null)[];
}
interface SimHook {
  __bbl: {
    sim: {
      snapshot: {
        value: {
          simTime?: number;
          step?: number;
          pace?: { speed: number; ratio: number; busy: boolean };
          parts: Record<string, { outputs: Record<string, number | boolean>; current: number }>;
          scope?: Frame;
        } | null;
      };
      inputs: { value: Record<string, Record<string, number | string | boolean>> };
    };
  };
}

/** Sim time of the latest snapshot, s. */
export function simTime(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as SimHook).__bbl.sim.snapshot.value?.simTime ?? 0);
}

/** The fixed step the latest snapshot used, s; 0 on the DC path (REQ-SIM-020). */
export function stepInUse(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as SimHook).__bbl.sim.snapshot.value?.step ?? NaN);
}

/** One output of a part in the latest snapshot (NaN when absent). */
export function output(page: Page, partId: string, key: string): Promise<number> {
  return page.evaluate(
    ([id, k]) => {
      const v = (window as unknown as SimHook).__bbl.sim.snapshot.value?.parts[id]?.outputs[k];
      return typeof v === 'number' ? v : NaN;
    },
    [partId, key] as const,
  );
}

/** A part's current in the latest snapshot, A. */
export function current(page: Page, partId: string): Promise<number> {
  return page.evaluate(
    (id) => (window as unknown as SimHook).__bbl.sim.snapshot.value?.parts[id]?.current ?? NaN,
    partId,
  );
}

/** A part's input as the store holds it (undefined: still its default). */
export function input(page: Page, partId: string, key: string) {
  return page.evaluate(
    ([id, k]) => (window as unknown as SimHook).__bbl.sim.inputs.value[id]?.[k],
    [partId, key] as const,
  );
}

/** The latest scope frame, with channel 1's columns as plain arrays; null when the scope is off. */
export function scopeFrame(page: Page) {
  return page.evaluate(() => {
    const f = (window as unknown as SimHook).__bbl.sim.snapshot.value?.scope;
    if (!f) return null;
    const ch = f.channels[0];
    return {
      t0: f.t0,
      timePerDiv: f.timePerDiv,
      columns: f.columns,
      trigger: f.trigger,
      min: ch ? Array.from(ch.min) : null,
      max: ch ? Array.from(ch.max) : null,
    };
  });
}

/**
 * Sim time once a Pause or Stop has reached the worker. Both show at once, but the worker
 * finishes the batch it is in, so one more snapshot can still arrive; read too early, a Step
 * afterwards looks longer than its size, or a value read at Stop is already out of date. Time
 * never moves while paused or stopped, so it is read once it has held for 400 ms.
 */
export async function settledSimTime(page: Page): Promise<number> {
  let last = await simTime(page);
  let since = Date.now();
  await expect
    .poll(
      async () => {
        const t = await simTime(page);
        if (t !== last) [last, since] = [t, Date.now()];
        return Date.now() - since;
      },
      { timeout: 30_000, intervals: [50], message: 'sim time settles after Pause or Stop' },
    )
    .toBeGreaterThanOrEqual(400);
  return last;
}

/** Waits until sim time has moved `seconds` past `from`. */
export async function waitSimTime(page: Page, from: number, seconds: number) {
  await expect
    .poll(() => simTime(page), { timeout: 30_000, message: `sim time past ${from + seconds} s` })
    .toBeGreaterThanOrEqual(from + seconds);
}

/** The open Time menu (the header and the phone toolbar each have one; one shows). */
export const timeMenu = (page: Page) => visibleButton(page, 'time-menu');

/** Presses a Run-group control; on phones it is a row of the Time menu (design §2.1). */
export async function runControl(page: Page, testId: 'pause' | 'step' | 'reset') {
  if ((await isPhone(page)) && !(await timeMenu(page).isVisible()))
    await press(page, visibleButton(page, 'time'));
  await press(page, visibleButton(page, testId));
}

const SPEED_NAMES = ['0.01×', '0.1×', '0.25×', '1×', '2×', '5×', '10×'];

/**
 * Sets the Time menu's speed ("0.1×", on its slider, by keyboard) or step size ("100 ms", its
 * select), then closes the menu: changing either leaves it open (design §2.1).
 */
export async function timeMenuChoice(page: Page, name: string) {
  if (!(await timeMenu(page).isVisible())) await press(page, visibleButton(page, 'time'));
  const menu = timeMenu(page);
  if (name.endsWith('×')) {
    const slider = menu.getByRole('slider', { name: 'Speed' });
    await slider.focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < SPEED_NAMES.indexOf(name); i++) await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', name);
  } else {
    const select = menu.getByLabel('Step size');
    await select.selectOption({ label: name });
    await expect(select.locator('option:checked')).toHaveText(name);
  }
  await closeTimeMenu(page);
}

/**
 * Closes the Time menu if it is open: Time again on wide screens; on phones the menu is a sheet
 * over the toolbar, so a tap outside it, on the board area's empty top-left corner.
 */
export async function closeTimeMenu(page: Page) {
  if (!(await timeMenu(page).isVisible())) return;
  if (await isPhone(page)) {
    const area = await page.getByTestId('board-area').boundingBox();
    if (!area) throw new Error('no board area');
    await page.touchscreen.tap(area.x + 8, area.y + 8);
  } else await press(page, visibleButton(page, 'time'));
  await expect(timeMenu(page)).toBeHidden();
}
