import { expect, test, type Locator, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import { isPhone, loadCircuit, parseReading, press, setRunning } from './helpers/build.ts';
import { Touch } from './helpers/touch.ts';

/** 9 V → R1 470 Ω → LED1, R2 1 kΩ straight across the rails, and a wire. */
const led = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
  .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
  .part('LED1', 'led-red', { anode: 'b10', cathode: 'top-:12' })
  .part('R2', 'resistor-1000', { '1': 'top+:20', '2': 'top-:22' })
  .wire('c30', 'c35')
  .build();

/** Test setup only: selecting several is covered by multiselect.spec. */
async function selectAll(page: Page) {
  await page.evaluate(() =>
    (window as unknown as { __bbl: { editor: { selectAll(): void } } }).__bbl.editor.selectAll(),
  );
}

async function selectWires(page: Page, ids: string[]) {
  await page.evaluate((w) => {
    (
      window as unknown as { __bbl: { editor: { selectSet(s: unknown): void } } }
    ).__bbl.editor.selectSet({ parts: new Set(), wires: new Set(w), ends: new Set() });
  }, ids);
}

/** The group view: on a phone, opened from the Selection toolbar's Inspect. */
async function groupView(page: Page): Promise<Locator> {
  if (await isPhone(page))
    await press(
      page,
      page
        .getByRole('toolbar', { name: 'Selected items' })
        .getByRole('button', { name: 'Inspect' }),
    );
  const view = page.locator('[data-testid="group-inspector"]:visible');
  await expect(view).toBeVisible();
  return view;
}

const row = (view: Locator, id: string) => view.locator(`[data-part-row="${id}"]`);

/** A row's current: its own cell on wide screens, the first number of the line on phones. */
async function currentOf(page: Page, view: Locator, id: string): Promise<number> {
  const r = row(view, id);
  const text = (await isPhone(page))
    ? ((await r.locator('[data-value="line"]').innerText()).split(' · ')[0] ?? '')
    : await r.locator('[data-value="current"]').innerText();
  return parseReading(text);
}

const order = (view: Locator) =>
  view
    .locator('[data-part-row]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-part-row')));

/** The pointed-at row's part outline on the board (REQ-INS-016). */
const outline = (page: Page) => page.locator('svg.board .row-pointer [data-marker-part="R2"]');

const hoverItem = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __bbl: { editor: { hoverItem: { value: unknown } } } }).__bbl.editor
        .hoverItem.value,
  );

test('REQ-INS-012, REQ-INS-013: a group lists every part and reads both currents within 2%', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, led);
  await selectAll(page);
  const view = await groupView(page);
  await expect(view.getByTestId('group-heading')).toHaveText('4 parts, 1 wire selected');
  expect(await order(view)).toEqual(['B1', 'LED1', 'R1', 'R2']);
  await expect(view.getByTestId('group-stopped')).toHaveText('Simulation stopped');
  await expect(view.getByTestId('group-wires')).toContainText('1 wire');
  if (await isPhone(page)) await press(page, page.getByRole('button', { name: 'Close inspector' }));
  await setRunning(page, true);
  const live = await groupView(page);
  for (const id of ['LED1', 'R1'])
    await expect
      .poll(async () => Math.abs((await currentOf(page, live, id)) / 0.01485 - 1))
      .toBeLessThan(0.02);
  await expect(row(live, 'LED1')).toContainText('of 20 mA');
  await expect(row(live, 'LED1').locator('[data-testid="row-heat"]')).toHaveCount(1);
});

test('REQ-INS-014, REQ-INS-015: sort by nearest limit, open a part, and come back', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, led);
  await selectAll(page);
  await setRunning(page, true);
  const view = await groupView(page);
  await press(page, view.getByRole('radio', { name: 'Nearest limit' }));
  // LED1 at 75% of 20 mA, R1 at 40% of 250 mW, R2 at 32%, B1 at about 2% of 1 A.
  await expect.poll(() => order(view)).toEqual(['LED1', 'R1', 'R2', 'B1']);
  // Open LED1 by mouse or tap; desktop also by keyboard below.
  await press(page, row(view, 'LED1').locator('.readings__open'));
  const card = page.locator('[data-testid="inspector"]:visible');
  await expect(card.locator('.inspector__label')).toHaveText('LED1');
  const back = page.locator('[data-testid="inspector-back"]:visible');
  await expect(back).toHaveText('Back to 5 selected');
  await press(page, back);
  const again = page.locator('[data-testid="group-inspector"]:visible');
  await expect(again.getByTestId('group-heading')).toHaveText('4 parts, 1 wire selected');
  await expect(again.getByRole('radio', { name: 'Nearest limit' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  if (!(await isPhone(page))) {
    // Keyboard: focus the first row, arrow down to the second, Enter opens it.
    await again.locator('.readings__open').first().focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(card.locator('.inspector__label')).toHaveText('R1');
    await page.keyboard.press('Escape');
    await expect(back).toHaveCount(0);
  }
});

test('REQ-INS-016: pointing at a row outlines its part and brings it to the front of the board', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, led);
  await selectAll(page);
  const view = await groupView(page);
  const open = row(view, 'R2').locator('.readings__open');
  if (await isPhone(page)) {
    const box = await open.boundingBox();
    if (!box) throw new Error('no row');
    const p = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
    const touch = await Touch.attach(page);
    await touch.start([p]);
    await page.waitForTimeout(450);
    expect(await hoverItem(page)).toEqual({ kind: 'part', id: 'R2' });
    await expect(page.locator('svg.board .focus [data-part-id="R2"]')).toHaveCount(1);
    await expect(outline(page)).toHaveCount(1);
    await touch.end();
    expect(await hoverItem(page)).toBeNull();
    await expect(outline(page)).toHaveCount(0);
    // The hold didn't open the part.
    await expect(view).toBeVisible();
  } else {
    await open.hover();
    expect(await hoverItem(page)).toEqual({ kind: 'part', id: 'R2' });
    await expect(page.locator('svg.board .focus [data-part-id="R2"]')).toHaveCount(1);
    await expect(outline(page)).toHaveCount(1);
    await page.mouse.move(5, 5);
    expect(await hoverItem(page)).toBeNull();
    await expect(outline(page)).toHaveCount(0);
  }
});

test('REQ-INS-017: only wires are listed by their ends and open like parts', async ({ page }) => {
  await openApp(page);
  await loadCircuit(page, {
    ...led,
    wires: {
      ...led.wires,
      W2: { id: 'W2', from: 'top+:30', to: 'd40', color: 'red', bendPoints: [] },
    },
  });
  await selectWires(page, ['W1', 'W2']);
  const view = await groupView(page);
  await expect(view.getByTestId('group-heading')).toHaveText('2 wires selected');
  await expect(view.getByTestId('group-wire-W1')).toContainText('c30 → c35');
  await press(page, view.getByTestId('group-wire-W2'));
  await expect(page.locator('[data-testid="inspector"]:visible')).toHaveAttribute(
    'data-inspect-wire',
    'W2',
  );
  await press(page, page.locator('[data-testid="inspector-back"]:visible'));
  await expect(
    page.locator('[data-testid="group-inspector"]:visible').getByTestId('group-heading'),
  ).toHaveText('2 wires selected');
});
