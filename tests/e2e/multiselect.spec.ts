import { expect, test, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { holeCenter, openApp } from './helpers/board.ts';
import {
  center,
  doc,
  dragTo,
  isPhone,
  loadCircuit,
  longPress,
  press,
  selectPart,
} from './helpers/build.ts';
import { Touch } from './helpers/touch.ts';

const two = circuit()
  .part('R1', 'resistor-470', { '1': 'a10', '2': 'a14' })
  .part('R2', 'resistor-470', { '1': 'a20', '2': 'a24' })
  .part('S1', 'slide-switch-spdt', { a: 'f40', common: 'f41', b: 'f42' })
  .wire('c10', 'c20')
  .build();

const count = (page: Page) => page.locator('[data-testid="selection-count"]:visible');

/** Corners just outside two holes, so an area drawn between them takes both. */
async function around(page: Page, a: string, b: string) {
  const p = await holeCenter(page, a);
  const q = await holeCenter(page, b);
  const pad = 8;
  return {
    from: { x: Math.min(p.x, q.x) - pad, y: Math.min(p.y, q.y) - pad },
    to: { x: Math.max(p.x, q.x) + pad, y: Math.max(p.y, q.y) + pad },
  };
}

test('REQ-INT-021, REQ-INT-022: an area selects several; dragging one moves them all as one edit', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, two);
  const phone = await isPhone(page);
  const { from, to } = await around(page, 'e10', 'a24');
  if (phone) {
    // Touch: Select more from one item, then a lasso with one finger.
    await selectPart(page, 'R1');
    await press(page, page.getByTestId('select-more'));
    const touch = await Touch.attach(page);
    await touch.start([{ ...from, id: 1 }]);
    for (const p of [
      { x: to.x, y: from.y },
      { x: to.x, y: to.y },
      { x: from.x, y: to.y },
      { x: from.x, y: from.y + 1 },
    ])
      await touch.move([{ ...p, id: 1 }]);
    await page.waitForTimeout(120);
    await touch.end();
    await press(page, page.getByTestId('mode-done'));
  } else {
    await page.keyboard.down('Shift');
    await dragTo(page, from, to);
    await page.keyboard.up('Shift');
  }
  await expect(count(page)).toHaveText('3 selected');

  // Drag R1 two holes along its row: R2 and the wire come too.
  const body = await center(page.locator('[data-part-id="R1"] [data-region="body"]').first());
  const step = {
    x: (await holeCenter(page, 'a12')).x - (await holeCenter(page, 'a10')).x,
    y: (await holeCenter(page, 'a12')).y - (await holeCenter(page, 'a10')).y,
  };
  // A group moves by the pointer's movement, so no touch offset (design §5.6).
  await dragTo(page, body, { x: body.x + step.x, y: body.y + step.y }, { absolute: false });
  await expect
    .poll(async () => (await doc(page)).parts['R2']?.pinHoles)
    .toEqual({ '1': 'a22', '2': 'a26' });
  const d = await doc(page);
  expect(d.parts['R1']?.pinHoles).toEqual({ '1': 'a12', '2': 'a16' });
  expect([d.wires['W1']?.from, d.wires['W1']?.to]).toEqual(['c12', 'c22']);
  await press(page, page.locator('[aria-label="Undo"]:visible'));
  await expect
    .poll(async () => (await doc(page)).parts['R1']?.pinHoles)
    .toEqual({ '1': 'a10', '2': 'a14' });
});

test('REQ-INT-023: copy and paste places a copy with new labels and the switch position', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, two);
  await page.evaluate(() =>
    (
      window as unknown as { __bbl: { sim: { setInput(id: string, k: string, v: string): void } } }
    ).__bbl.sim.setInput('S1', 'position', 'b'),
  );
  // Its slider sits at the b end (it would flip); take the switch at its a end.
  const aEnd = await holeCenter(page, 'f40');
  if (!(await isPhone(page))) await page.mouse.click(aEnd.x, aEnd.y);
  if (await isPhone(page)) {
    // One item: Copy from its long-press menu.
    await longPress(page, aEnd);
    await press(page, page.getByRole('menuitem', { name: /^Copy/ }));
    // Paste from the same menu (the bar offers Paste once nothing is selected).
    await longPress(page, aEnd);
    await press(page, page.getByRole('menuitem', { name: /^Paste/ }));
    await expect(page.getByTestId('mode-banner')).toContainText('drag it into place');
    // The ghost starts mid-view; a finger drag moves it by whole holes to f50–f52.
    const t = await page.evaluate(
      () =>
        (
          window as unknown as {
            __bbl: { editor: { tool: { value: { dx: number; dy: number } } } };
          }
        ).__bbl.editor.tool.value,
    );
    const f40 = await holeCenter(page, 'f40');
    const f41 = await holeCenter(page, 'f41');
    const g40 = await holeCenter(page, 'g40');
    const alongRow = { x: f41.x - f40.x, y: f41.y - f40.y };
    const alongCol = { x: f40.x - g40.x, y: f40.y - g40.y };
    const ddx = 10 - t.dx;
    const ddy = 0 - t.dy;
    const area = (await page.getByTestId('board-area').boundingBox())!;
    const start = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
    await dragTo(
      page,
      start,
      {
        x: start.x + ddx * alongRow.x + ddy * alongCol.x,
        y: start.y + ddx * alongRow.y + ddy * alongCol.y,
      },
      { absolute: false },
    );
    await press(page, page.getByTestId('paste-place'));
  } else {
    await page.keyboard.press('ControlOrMeta+c');
    await page.keyboard.press('ControlOrMeta+v');
    await expect(page.getByTestId('mode-banner')).toContainText('click where it goes');
    const p = await holeCenter(page, 'f51');
    await page.mouse.move(p.x - 3, p.y);
    await page.mouse.move(p.x, p.y);
    await page.mouse.click(p.x, p.y);
  }
  await expect.poll(async () => Object.keys((await doc(page)).parts).length).toBe(4);
  const d = await doc(page);
  const copy = Object.values(d.parts).find((p) => !['R1', 'R2', 'S1'].includes(p.id))!;
  expect(copy.label).toBe('SW1'); // the original is labelled S1, so SW1 is free
  expect(copy.pinHoles).toEqual({ a: 'f50', common: 'f51', b: 'f52' });
  const inputs = await page.evaluate(
    (id) =>
      (window as unknown as { __bbl: { sim: { inputs: { value: Record<string, unknown> } } } })
        .__bbl.sim.inputs.value[id],
    copy.id,
  );
  expect(inputs).toEqual({ position: 'b' });
});

test('REQ-INT-022, REQ-INT-023: the floating toolbar sits above the group and duplicates or deletes it', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, two);
  await page.evaluate(() => {
    const e = (window as unknown as { __bbl: { editor: { selectAll(): void } } }).__bbl.editor;
    e.selectAll();
  });
  const bar = page.getByTestId('selection-toolbar');
  await expect(bar).toBeVisible();
  await expect(count(page)).toHaveText('4 selected');
  // Never over the group: its box ends above R1's legs, or starts below them.
  const b = (await bar.boundingBox())!;
  const leg = await holeCenter(page, 'a10');
  expect(b.y + b.height <= leg.y || b.y >= leg.y).toBe(true);

  // Duplicate starts a paste of the group; the toolbar steps aside until it ends.
  await press(page, bar.getByRole('button', { name: 'Duplicate' }));
  await expect(page.getByTestId('mode-banner')).toContainText('Paste');
  await expect(bar).toHaveCount(0);
  await press(page, page.getByTestId('mode-done'));
  await expect(count(page)).toHaveText('4 selected');
  await press(page, bar.getByRole('button', { name: 'Delete' }));
  await expect.poll(async () => Object.keys((await doc(page)).parts).length).toBe(0);
  await expect(bar).toHaveCount(0);
});
