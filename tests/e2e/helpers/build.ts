/**
 * Building helpers that go through the UI in each project (Phase 3 design §13): the desktop
 * project clicks and drags with the mouse; mobile-touch taps and uses CDP touch drags.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import type { CircuitDocument } from '../../../src/circuit/document.ts';
import { holeCenter } from './board.ts';
import { Touch } from './touch.ts';

/** The touch offset in useBoardInput / useDragToBoard (REQ-INT-005). */
export const TOUCH_OFFSET_PX = 48;

export const isPhone = async (page: Page) => (await page.evaluate(() => window.innerWidth)) < 600;

export async function tapAt(page: Page, p: { x: number; y: number }) {
  if (await isPhone(page)) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

export async function press(page: Page, target: Locator) {
  if (await isPhone(page)) await target.tap();
  else await target.click();
}

export async function openBin(page: Page): Promise<Locator> {
  const bin = page.locator('[data-testid="parts-bin"]:visible');
  if (await isPhone(page)) {
    if (!(await page.getByTestId('sheet-bin').isVisible()))
      await page.getByTestId('parts-button').tap();
  } else if ((await page.getByTestId('parts-toggle').getAttribute('aria-pressed')) !== 'true') {
    await page.getByTestId('parts-toggle').click();
  }
  await expect(bin).toBeVisible();
  return bin;
}

/** Picks a variant with a value menu (bin row or inspector); no-op when it's already chosen. */
export async function chooseVariant(page: Page, scope: Locator, defId: string) {
  const button = scope.locator('button.value');
  if ((await button.count()) === 0) return;
  if ((await scope.getAttribute('data-def-id')) === defId) return;
  await press(page, button);
  await press(page, page.locator(`[role="option"][data-def-id="${defId}"]`));
  await expect(page.getByTestId('value-menu')).toHaveCount(0);
}

const kindOf = (defId: string) =>
  defId.startsWith('slide-switch') ? 'slide-switch' : (defId.split('-')[0] ?? defId);

/** Places a part with its first pin in `hole`: choose in the bin, then tap/click the board. */
export async function place(page: Page, defId: string, hole: string) {
  const before = await partCount(page);
  const bin = await openBin(page);
  const entry = bin.locator(`.bin__entry[data-kind="${kindOf(defId)}"]`);
  await chooseVariant(page, entry, defId);
  await press(page, entry.locator('.bin__pick'));
  await expect(page.locator('svg.board')).toHaveAttribute('data-tool', 'placing');
  const point = await holeCenter(page, hole);
  await tapAt(page, point);
  // Two-leg parts are placed leg by leg: the same hole again gives the usual layout.
  if ((await page.locator('svg.board').getAttribute('data-tool')) === 'placing')
    await tapAt(page, point);
  await expect.poll(() => partCount(page)).toBe(before + 1);
}

/** Places a two-leg part leg by leg: first leg in `a`, the other in `b`. */
export async function placeLegs(page: Page, defId: string, a: string, b: string) {
  const before = await partCount(page);
  const bin = await openBin(page);
  const entry = bin.locator(`.bin__entry[data-kind="${kindOf(defId)}"]`);
  await chooseVariant(page, entry, defId);
  await press(page, entry.locator('.bin__pick'));
  await tapAt(page, await holeCenter(page, a));
  await expect(page.locator('.mode-banner')).toContainText('Now tap where');
  await tapAt(page, await holeCenter(page, b));
  await expect.poll(() => partCount(page)).toBe(before + 1);
}

/** Adds a wire by turning wire mode on, tapping both holes, and turning it off. */
export async function wire(page: Page, a: string, b: string) {
  const before = await page.locator('[data-wire-id]').count();
  const btn = page.locator('[data-testid="wire-mode"]:visible');
  await press(page, btn);
  await expect(page.locator('svg.board')).toHaveAttribute('data-tool', 'wiring');
  await tapAt(page, await holeCenter(page, a));
  await tapAt(page, await holeCenter(page, b));
  await expect(page.locator('[data-wire-id]')).toHaveCount(before + 1);
  await press(page, btn);
  await expect(page.locator('svg.board')).toHaveAttribute('data-tool', 'select');
}

/** Drags with the mouse (desktop) or one finger (touch); touch lands TOUCH_OFFSET_PX higher. */
export async function dragTo(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  opts: { absolute?: boolean } = {},
) {
  if (await isPhone(page)) {
    const touch = await Touch.attach(page);
    const dy = opts.absolute === false ? 0 : TOUCH_OFFSET_PX;
    await touch.drag(from, { x: to.x, y: to.y + dy }, 12);
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(
        from.x + ((to.x - from.x) * i) / steps,
        from.y + ((to.y - from.y) * i) / steps,
      );
    }
    await page.mouse.up();
  }
}

/** Drags a range input's thumb to `fraction` of its track, by mouse or one finger. */
export async function dragRange(page: Page, range: Locator, fraction: number) {
  await range.scrollIntoViewIfNeeded();
  const box = await range.boundingBox();
  if (!box) throw new Error('range not visible');
  const min = Number(await range.getAttribute('min'));
  const max = Number(await range.getAttribute('max'));
  // The thumb is 20 px across with a fine pointer and --touch (44 px) on touch (Slider row).
  const half = (await isPhone(page)) ? 22 : 10;
  const y = box.y + box.height / 2;
  const thumbAt = (f: number) => ({ x: box.x + half + f * (box.width - 2 * half), y });
  const now = (Number(await range.inputValue()) - min) / (max - min);
  // An end is pushed past the track, as a finger or mouse pushed to the end is.
  const to =
    fraction <= 0
      ? { x: box.x - 20, y }
      : fraction >= 1
        ? { x: box.x + box.width + 20, y }
        : thumbAt(fraction);
  await dragTo(page, thumbAt(now), to, { absolute: false });
}

export async function center(l: Locator) {
  const b = await l.boundingBox();
  if (!b) throw new Error('not visible');
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

export const partCount = (page: Page) => page.locator('[data-part-id]').count();

/** The committed document, read through the app's test hook. */
export function doc(page: Page): Promise<CircuitDocument> {
  return page.evaluate(
    () =>
      (window as unknown as { __bbl: { editor: { doc: { value: CircuitDocument } } } }).__bbl.editor
        .doc.value,
  );
}

/** Test setup only: loads a circuit without the UI (the behaviour under test is elsewhere). */
export async function loadCircuit(page: Page, d: CircuitDocument) {
  await page.evaluate((x) => {
    (
      window as unknown as { __bbl: { editor: { resetDocument(d: unknown): void } } }
    ).__bbl.editor.resetDocument(x);
  }, d);
}

export async function setRunning(page: Page, on: boolean) {
  const run = page.locator('[data-testid="run"]:visible');
  if ((await run.getAttribute('aria-pressed')) !== String(on)) await press(page, run);
  await expect(run).toHaveAttribute('aria-pressed', String(on));
}

export async function selectPart(page: Page, id: string) {
  await press(page, page.locator(`[data-part-id="${id}"] [data-region="body"]`).first());
}

/** Opens the meter (sheet on phones, floating card on desktop) and picks a mode. */
export async function meterMode(
  page: Page,
  name: 'Off' | 'Volts' | 'Amps' | 'Ohms' | 'Continuity',
) {
  if (await isPhone(page)) {
    if (!(await page.getByTestId('sheet-meter').isVisible()))
      await page.locator('[data-testid="meter-button"]:visible').tap();
  } else if (!(await page.getByTestId('multimeter').isVisible())) {
    await page.locator('[data-testid="meter-button"]:visible').click();
  }
  await press(page, page.getByRole('radio', { name, exact: true }));
}

/** Drags a probe from its dock to a hole. */
export async function probeTo(page: Page, color: 'red' | 'black', hole: string) {
  const dock = page.getByTestId(`dock-${color}`);
  await dock.scrollIntoViewIfNeeded();
  await dragTo(page, await center(dock), await holeCenter(page, hole));
  await expect(dock).toHaveAttribute('data-placed', hole);
}

export async function meterValue(page: Page): Promise<string> {
  return (await page.getByTestId('meter-display').innerText()).trim();
}

/** "14.85 mA" → 0.01485 */
export function parseReading(text: string): number {
  const m = /(-?[\d.]+)\s*([nµmkM]?)/.exec(text);
  if (!m) return NaN;
  const k: Record<string, number> = { n: 1e-9, µ: 1e-6, m: 1e-3, '': 1, k: 1e3, M: 1e6 };
  return Number(m[1]) * (k[m[2] ?? ''] ?? 1);
}

/** Long press (touch) or right-click (mouse). */
export async function longPress(page: Page, p: { x: number; y: number }) {
  if (await isPhone(page)) {
    const touch = await Touch.attach(page);
    await touch.start([{ ...p, id: 1 }]);
    await page.waitForTimeout(550);
    await touch.end();
  } else {
    await page.mouse.click(p.x, p.y, { button: 'right' });
  }
}

/** Builds R1 (9 V → 470 Ω → red LED) through the UI: R1 c30–c34, LED1 d34–d35. */
export async function buildR1(page: Page) {
  await place(page, 'battery-9v', 'top+:20');
  await place(page, 'resistor-470', 'c30');
  await place(page, 'led-red', 'd34');
  await wire(page, 'top+:21', 'a30');
  await wire(page, 'top-:30', 'a35');
}

/** Selects a wire by tapping/clicking the middle of its line. */
/**
 * Selects a wire by a tap on its middle. A tap goes to fixed screen coordinates, so it waits for
 * the wire to hold still first (the board can still be sliding after a card, sheet or lesson strip
 * changes), and taps again if the wire does not show as selected.
 */
export async function selectWire(page: Page, id: string) {
  const wire = page.locator(`[data-wire-id="${id}"]`);
  const line = wire.locator('.wire__line');
  await expect(async () => {
    if (await wire.evaluate((g) => g.classList.contains('wire--selected'))) return;
    const a = await center(line);
    await page.waitForTimeout(100);
    const b = await center(line);
    expect(Math.hypot(b.x - a.x, b.y - a.y), 'the wire is still moving').toBeLessThan(0.5);
    await tapAt(page, b);
    await expect(wire).toHaveClass(/\bwire--selected\b/, { timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
}

/** Visible copy of a button that exists in both the header and the phone toolbar. */
export const visibleButton = (page: Page, testId: string) =>
  page.locator(`[data-testid="${testId}"]:visible`);

interface Hook {
  __bbl: {
    editor: { doc: { value: CircuitDocument } };
    sim: {
      snapshot: {
        value: { parts: Record<string, { outputs: Record<string, number | boolean> }> } | null;
      };
    };
  };
}

/** LED brightness from the latest delivered snapshot. */
export function snapshotBrightness(page: Page, partId: string): Promise<number> {
  return page.evaluate(
    (id) =>
      Number(
        (window as unknown as Hook).__bbl.sim.snapshot.value?.parts[id]?.outputs['brightness'] ??
          NaN,
      ),
    partId,
  );
}

export function partIdByLabel(page: Page, label: string): Promise<string> {
  return page.evaluate(
    (l) =>
      Object.values((window as unknown as Hook).__bbl.editor.doc.value.parts).find(
        (p) => p.label === l,
      )?.id ?? '',
    label,
  );
}
