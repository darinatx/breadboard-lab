import { expect, test } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { boardAreaBox, holeCenter, openApp } from './helpers/board.ts';
import {
  center,
  dragTo,
  loadCircuit,
  longPress,
  meterMode,
  placeLegs,
  press,
  probeTo,
  selectPart,
  tapAt,
  wire,
} from './helpers/build.ts';

for (const size of [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
]) {
  test(`REQ-MOB-001: ${size.width}×${size.height} has no page scrolling and a large board area`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openApp(page);
    const dims = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
      w: window.innerWidth,
      h: window.innerHeight,
    }));
    expect(dims.sw).toBeLessThanOrEqual(dims.w);
    expect(dims.sh).toBeLessThanOrEqual(dims.h);
    const area = await boardAreaBox(page);
    const phonePortrait = size.width < 600 && size.height > size.width;
    if (phonePortrait) expect(area.height / size.height).toBeGreaterThanOrEqual(0.6);
    else
      expect((area.width * area.height) / (size.width * size.height)).toBeGreaterThanOrEqual(0.7);
  });
}

test('REQ-MOB-007: a portrait phone shows the board rotated with upright labels', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await expect(page.locator('svg.board')).toHaveAttribute('data-rotation', '90');
  const label = page.locator('.board__label').first();
  await expect(label).toHaveAttribute('transform', /^rotate\(-90 /);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('svg.board')).toHaveAttribute('data-rotation', '0');
});

test('REQ-MOB-001: phone-only and wide-only controls appear only at their sizes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  // Settings and Help show at every width; settings live only in Settings (REQ-UI-003).
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Help' })).toBeVisible();
  await expect(page.getByRole('toolbar', { name: 'Building tools' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Board tools' })).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('toolbar', { name: 'Building tools' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Board tools' })).toBeVisible();
});

// Phase 5b: tidy boards (REQ-LAY-*).

const crowded = circuit()
  .part('R1', 'resistor-470', { '1': 'c30', '2': 'c34' })
  .part('R2', 'resistor-470', { '1': 'c32', '2': 'c36' })
  .wire('a33', 'e33')
  .build();

test('REQ-LAY-001, REQ-LAY-004: ends are drawn above every body, and labels on backings above them', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, crowded);
  const order = await page.evaluate(() => {
    const scene = document.querySelector('#scene');
    const kids = [...(scene?.children ?? [])].map((c) => c.getAttribute('class') ?? '');
    return {
      parts: kids.indexOf('parts'),
      ends: kids.indexOf('ends'),
      labels: kids.indexOf('board__labels'),
    };
  });
  expect(order.ends).toBeGreaterThan(order.parts);
  expect(order.labels).toBeGreaterThan(order.ends);
  // Two resistors (4 legs) and one wire (2 ends).
  await expect(page.locator('#scene .ends .end')).toHaveCount(6);
  const labels = await page.locator('#scene .board__labels text').count();
  expect(labels).toBeGreaterThan(20);
  await expect(page.locator('#scene .board__labels .board__label-back')).toHaveCount(labels);
});

test('REQ-LAY-002: the selected part is drawn on top and what it overlaps fades', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, crowded);
  await page.evaluate(() => {
    (window as unknown as { __bbl: { editor: { select(s: unknown): void } } }).__bbl.editor.select({
      kind: 'part',
      id: 'R1',
    });
  });
  await expect(page.locator('#scene .focus [data-part-id="R1"]')).toHaveCount(1);
  await expect(page.locator('#scene .parts [data-part-id="R1"]')).toHaveCount(0);
  await expect(page.locator('#scene .parts .is-faded [data-part-id="R2"]')).toHaveCount(1);
  await expect(page.locator('#scene .wires .is-faded [data-wire-id="W1"]')).toHaveCount(1);
});

const selected = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __bbl: { editor: { selection: { value: unknown } } } }).__bbl.editor
        .selection.value,
  );

test('REQ-LAY-003: tapping the same spot again picks the next item down, then wraps', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, crowded);
  const p = await holeCenter(page, 'c33');
  const picks = [];
  for (let i = 0; i < 4; i++) {
    await tapAt(page, p);
    picks.push(await selected(page));
    await page.waitForTimeout(400); // slower than a double tap
  }
  expect(picks).toEqual([
    { kind: 'part', id: 'R2' },
    { kind: 'part', id: 'R1' },
    { kind: 'wire', id: 'W1' },
    { kind: 'part', id: 'R2' },
  ]);
});

test('REQ-LAY-003: the menu lists everything under the press under Here', async ({ page }) => {
  await openApp(page);
  await loadCircuit(page, crowded);
  await longPress(page, await holeCenter(page, 'c33'));
  const menu = page.getByTestId('context-menu');
  await expect(menu.getByText('Here', { exact: true })).toBeVisible();
  await expect(menu.locator('[data-here]')).toHaveCount(3);
  await press(page, menu.locator('[data-here="W1"]'));
  expect(await selected(page)).toEqual({ kind: 'wire', id: 'W1' });
});

const docOf = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          __bbl: {
            editor: { doc: { value: import('../../src/circuit/document.ts').CircuitDocument } };
          };
        }
      ).__bbl.editor.doc.value,
  );

test('REQ-LAY-007: a wire drawn past a part goes around its body', async ({ page }) => {
  await openApp(page);
  await loadCircuit(page, circuit().part('R1', 'resistor-470', { '1': 'c14', '2': 'c18' }).build());
  await wire(page, 'c12', 'c20');
  const w = Object.values((await docOf(page)).wires)[0];
  expect(w?.routed).toBe(true);
  expect(w?.bendPoints.length).toBeGreaterThan(0);
});

test('REQ-LAY-008: Tidy in the wire-mode banner re-routes old straight wires, and undo restores them', async ({
  page,
}) => {
  await openApp(page);
  const before = circuit()
    .part('R1', 'resistor-470', { '1': 'c14', '2': 'c18' })
    .wire('c12', 'c20')
    .build();
  await loadCircuit(page, before);
  await press(page, page.locator('[data-testid="wire-mode"]:visible'));
  await press(page, page.getByTestId('tidy'));
  expect(Object.values((await docOf(page)).wires)[0]?.routed).toBe(true);
  await press(page, page.getByRole('button', { name: 'Undo' }).locator('visible=true'));
  expect((await docOf(page)).wires).toEqual(before.wires);
});

test('REQ-LAY-009: where two wires cross, the upper one has a board-colored band', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, circuit().wire('a10', 'e10').wire('c8', 'c12').build());
  await expect(page.locator('#scene .wires .wire__crossing')).toHaveCount(1);
});

test('REQ-LAY-006: an LED dome goes where there is room', async ({ page }) => {
  await openApp(page);
  // Resistor bodies fill the holes just above row d, so an LED at d10–d11 leans down.
  await loadCircuit(
    page,
    circuit()
      .part('R1', 'resistor-470', { '1': 'e8', '2': 'e12' })
      .part('R2', 'resistor-470', { '1': 'f8', '2': 'f12' })
      .build(),
  );
  await placeLegs(page, 'led-red', 'd10', 'd11');
  const led = Object.values((await docOf(page)).parts).find((p) => p.defId === 'led-red');
  expect(led?.bodySide).toBe(-1);
});

test("REQ-LAY-006: dragging a selected LED's bend handle moves only its dome, and Undo puts it back", async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(
    page,
    circuit()
      .part('D1', 'led-red', { anode: 'c30', cathode: 'c31' })
      .part('R1', 'resistor-470', { '1': 'a20', '2': 'a24' })
      .build(),
  );
  const handle = page.locator('#scene [data-region="dome"]');
  const dot = page.locator('#scene .dome-handle');
  await selectPart(page, 'R1');
  await expect(handle).toHaveCount(0); // only parts with a one-sided body have one
  await selectPart(page, 'D1');
  await expect(handle).toHaveCount(1);
  // A move grip with arrows, not one more yellow dot like the leg and wire ends.
  await expect(dot.locator('.board-handle--grip')).toHaveCount(1);
  await expect(dot.locator('.board-handle__arrows')).toHaveCount(1);
  await expect(dot.locator('.wire__handle')).toHaveCount(0);
  const hit = await handle.boundingBox();
  expect(Math.min(hit?.width ?? 0, hit?.height ?? 0)).toBeGreaterThanOrEqual(44);
  // Drag it two rows to the right of where it is.
  const from = await center(dot);
  const c30 = await holeCenter(page, 'c30');
  const c32 = await holeCenter(page, 'c32');
  await dragTo(page, from, { x: from.x + (c32.x - c30.x), y: from.y });
  const d1 = (await docOf(page)).parts['D1'];
  expect(d1?.body?.x).toBeGreaterThan(31);
  expect(d1?.pinHoles).toEqual({ anode: 'c30', cathode: 'c31' });
  await press(page, page.locator('button[aria-label="Undo"]:visible'));
  expect((await docOf(page)).parts['D1']?.body).toBeUndefined();
});

test('REQ-LAY-005: a probe on an LED leg leans away from the dome', async ({ page }) => {
  await openApp(page);
  await loadCircuit(
    page,
    circuit().part('D1', 'led-red', { anode: 'd10', cathode: 'd11' }).build(),
  );
  await meterMode(page, 'Volts');
  await probeTo(page, 'black', 'd10'); // its usual up-right lean would cross the dome
  const box = async (sel: string) => {
    const b = await page.locator(sel).first().boundingBox();
    if (!b) throw new Error(sel);
    return b;
  };
  const dome = await box('#scene [data-part-id="D1"] .part__body--led');
  const grip = await box('#scene [data-probe="black"] .probe__grip');
  const apart =
    grip.x > dome.x + dome.width ||
    grip.x + grip.width < dome.x ||
    grip.y > dome.y + dome.height ||
    grip.y + grip.height < dome.y;
  expect(apart).toBe(true);
});
