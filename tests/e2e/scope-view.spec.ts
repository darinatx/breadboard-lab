import { expect, test, type Locator, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import type { CircuitDocument } from '../../src/circuit/document.ts';
import { boardAreaBox, openApp } from './helpers/board.ts';
import { loadCircuit, visibleButton } from './helpers/build.ts';

/**
 * Instrument cards never hide the circuit (Phase 7a design §2, T17): opening one slides the
 * board, at the same scale, so no part or probe clip is under it.
 */

/** The exit review's RC circuit, at the board's left end where the Scope card opens. */
const rcLeft = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:3', '-': 'top-:3' })
  .wire('top+:5', 'j5')
  .part('S1', 'slide-switch-spdt', { a: 'f5', common: 'f6', b: 'f7' })
  .wire('top-:7', 'j7')
  .part('R1', 'resistor-1000', { '1': 'i6', '2': 'i12' })
  .part('C1', 'cap-elec-100u', { '+': 'h12', '-': 'h14' })
  .wire('j14', 'top-:14')
  .build();

/** An RC circuit at the right end of the lower half, where the Meter card opens. */
const rcRight = circuit()
  .part('B1', 'battery-9v', { '+': 'bottom+:50', '-': 'bottom-:50' })
  .part('R1', 'resistor-1000', { '1': 'b52', '2': 'b58' })
  .part('C1', 'cap-elec-100u', { '+': 'c58', '-': 'c60' })
  .wire('a60', 'bottom-:48')
  .build();

/**
 * A long circuit along the lower half, its battery below the rails at column 37: slid clear of
 * the Scope card, the battery runs under the Meter card, so the board goes up as well.
 */
const rcLong = circuit()
  .part('B1', 'battery-9v', { '+': 'bottom+:30', '-': 'bottom-:30' })
  .wire('bottom+:5', 'a5')
  .part('S1', 'slide-switch-spdt', { a: 'e5', common: 'e6', b: 'e7' })
  .wire('bottom-:7', 'a7')
  .part('R1', 'resistor-1000', { '1': 'b6', '2': 'b12' })
  .part('C1', 'cap-elec-100u', { '+': 'c12', '-': 'c14' })
  .wire('d14', 'd30')
  .part('R2', 'resistor-1000', { '1': 'a30', '2': 'a36' })
  .build();

type Box = { x: number; y: number; width: number; height: number };
const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Every part and probe clip drawn on the board, with its box on the page. */
async function drawn(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('svg.board [data-part-id], svg.board [data-probe]')].map((e) => {
      const r = e.getBoundingClientRect();
      const id = e.getAttribute('data-part-id') ?? `probe ${e.getAttribute('data-probe')}`;
      return { id, x: r.x, y: r.y, width: r.width, height: r.height };
    }),
  );
}

const scale = async (page: Page) =>
  Number(await page.locator('svg.board').getAttribute('data-zoom'));

/** Probes into holes through the store, before the instrument opens. */
async function probe(page: Page, at: Record<string, string>) {
  await page.evaluate((x) => {
    const s = (
      window as unknown as {
        __bbl: { scope: { setProbe(p: string, hole: string): void } };
      }
    ).__bbl.scope;
    for (const [p, hole] of Object.entries(x)) s.setProbe(p, hole);
  }, at);
}

async function start(page: Page, size: { width: number; height: number }, doc: CircuitDocument) {
  await page.setViewportSize(size);
  await openApp(page);
  // The meter's mode is saved with the circuit: start with every instrument closed.
  await page.evaluate(() => {
    const s = (
      window as unknown as {
        __bbl: {
          editor: { setMeter(m: { mode: string; red: null; black: null }): void };
          scope: { close(): void };
        };
      }
    ).__bbl;
    s.editor.setMeter({ mode: 'off', red: null, black: null });
    s.scope.close();
  });
  await loadCircuit(page, doc);
  await page.evaluate(() => (window as unknown as { __bbl: { fitView(): void } }).__bbl.fitView());
  const area = await boardAreaBox(page);
  // Settled on Fit: the view the store fitted is the one drawn.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const s = (
          window as unknown as {
            __bbl: { hasNavigated: { value: boolean }; viewport: { value: { scale: number } } };
          }
        ).__bbl;
        const svg = document.querySelector('svg.board');
        return (
          !s.hasNavigated.value && Number(svg?.getAttribute('data-zoom')) === s.viewport.value.scale
        );
      }),
    )
    .toBe(true);
  return { area, scale: await scale(page) };
}

async function press(page: Page, target: Locator, touch: boolean) {
  if (touch) await target.tap();
  else await target.click();
}

/** Nothing under any of the cards, everything inside the board area, the scale unchanged. */
async function expectClear(page: Page, cards: Locator[], area: Box, before: number, label: string) {
  for (const c of cards) await expect(c).toBeVisible();
  await expect.poll(() => scale(page), `${label}: scale`).toBe(before);
  const boxes: Box[] = [];
  for (const c of cards) {
    const b = await c.boundingBox();
    if (!b) throw new Error('no card');
    boxes.push(b);
  }
  await expect
    .poll(
      async () =>
        (await drawn(page)).filter((i) => boxes.some((b) => overlap(i, b))).map((i) => i.id),
      `${label}: nothing under a card`,
    )
    .toEqual([]);
  for (const i of await drawn(page)) {
    expect(i.x, `${label}: ${i.id}`).toBeGreaterThanOrEqual(area.x);
    expect(i.x + i.width, `${label}: ${i.id}`).toBeLessThanOrEqual(area.x + area.width);
    expect(i.y, `${label}: ${i.id}`).toBeGreaterThanOrEqual(area.y);
    expect(i.y + i.height, `${label}: ${i.id}`).toBeLessThanOrEqual(area.y + area.height);
  }
}

test('REQ-INS-021, REQ-UI-008, REQ-BB-011: opening the Scope card slides the circuit and its probe clips out from under it at the same scale; closing slides it back', async ({
  page,
  isMobile,
}) => {
  for (const size of [
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
  ]) {
    const label = `${size.width} × ${size.height}`;
    const { area, scale: before } = await start(page, size, rcLeft);
    const tx = await page.locator('.board__body').boundingBox();
    // The review's probes: CH1 on the capacitor's + strip, CH2 on the switch's common.
    await probe(page, { ch1: 'g12', ch2: 'g6' });
    await press(page, visibleButton(page, 'scope-button'), isMobile);
    const card = page.getByTestId('scope-float');
    await expect(page.locator('[data-probe="ch1"]')).toBeVisible();
    await expect(page.locator('[data-probe="ch2"]')).toBeVisible();
    await expectClear(page, [card], area, before, label);
    expect((await drawn(page)).map((i) => i.id).sort()).toEqual(
      ['B1', 'C1', 'R1', 'S1', 'probe ch1', 'probe ch2'].sort(),
    );

    // Closing it: the untouched view slides back to the centered Fit.
    await press(page, card.getByRole('button', { name: /close/i }), isMobile);
    await expect(card).toBeHidden();
    await expect
      .poll(async () => (await page.locator('.board__body').boundingBox())?.x)
      .toBeCloseTo(tx!.x, 0);
  }
});

test('REQ-INS-021, REQ-UI-008: below 700 px the Instruments card on Scope slides the turned board clear', async ({
  page,
  isMobile,
}) => {
  const { area, scale: before } = await start(page, { width: 690, height: 800 }, rcLeft);
  await probe(page, { ch1: 'g12', ch2: 'g6' });
  await press(page, visibleButton(page, 'meter-button'), isMobile);
  const card = page.getByTestId('instruments-card');
  await expect(card).toBeVisible();
  await press(page, card.getByRole('radio', { name: 'Scope' }), isMobile);
  await expect(card.getByTestId('scope-screen')).toBeVisible();
  await expectClear(page, [page.locator('.instruments-float')], area, before, '690 × 800');
});

test('REQ-INS-005, REQ-UI-008: the Meter card, alone and with the Scope card, slides the circuit clear at the same scale', async ({
  page,
  isMobile,
}) => {
  const size = { width: 1280, height: 800 };
  const meter = page.locator('.meter-float');
  {
    const { area, scale: before } = await start(page, size, rcRight);
    await press(page, visibleButton(page, 'meter-button'), isMobile);
    await expectClear(page, [meter], area, before, 'meter');
  }
  {
    const { area, scale: before } = await start(page, size, rcLong);
    await press(page, visibleButton(page, 'scope-button'), isMobile);
    await press(page, visibleButton(page, 'meter-button'), isMobile);
    await expectClear(page, [page.getByTestId('scope-float'), meter], area, before, 'both');
  }
});
