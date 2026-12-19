import { expect, test, type Locator, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import { loadCircuit, meterMode } from './helpers/build.ts';

/**
 * Phase 7a T17 exit review (product owner, 2026-12-18, "Collapse to rows"): on wide screens the
 * inspector card gets its full height first, and pinned cards that don't fit the rest of the
 * column collapse to one-line rows (guidelines: Pinned card; design §5.9).
 */

/** The exit-review RC circuit: 9 V, a slide switch, 1 kΩ into a 100 µF can. */
const rc = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:3', '-': 'top-:3' })
  .wire('top+:5', 'j5')
  .part('S1', 'slide-switch-spdt', { a: 'f5', common: 'f6', b: 'f7' })
  .wire('top-:7', 'j7')
  .part('R1', 'resistor-1000', { '1': 'i6', '2': 'i12' })
  .part('C1', 'cap-elec-100u', { '+': 'h12', '-': 'h14' })
  .wire('j14', 'top-:14')
  .build();

type Bbl = {
  pins: { toggle(id: string): void };
  editor: { select(x: { kind: 'part'; id: string } | null): void };
};

/** Tap on the touch project, click otherwise (both run these wide sizes). */
const hit = (target: Locator) => (test.info().project.use.hasTouch ? target.tap() : target.click());

const column = (page: Page) => page.locator('.side-stack .pinned-cards');
const rowButton = (page: Page, id: string) =>
  page.locator(`[data-testid="pinned-card"][data-pinned="${id}"] [data-testid="pinned-row"]`);
/** The pointed part's outline on the board, as a Reading table row draws it (REQ-INS-016). */
const outline = (page: Page, id: string) =>
  page.locator(`svg.board .row-pointer [data-marker-part="${id}"]`);

async function run(page: Page) {
  const button = page.locator('[data-testid="run"]:visible');
  await hit(button);
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

/** Run, the Meter card on V, R1 and C1 pinned, then S1 selected. */
async function setUp(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await openApp(page);
  await loadCircuit(page, rc);
  await run(page);
  await meterMode(page, 'Volts');
  await expect(page.getByTestId('multimeter')).toBeVisible();
  await page.evaluate(() => {
    const b = (window as unknown as { __bbl: Bbl }).__bbl;
    b.pins.toggle('R1');
    b.pins.toggle('C1');
    b.editor.select({ kind: 'part', id: 'S1' });
  });
  await expect(page.locator('[data-testid="inspector"][data-inspect-part="S1"]')).toBeVisible();
}

/** The column as laid out: the inspector card's scroll, the pinned cards' boxes, the meter's top. */
function geometry(page: Page) {
  return page.evaluate(() => {
    const stack = document.querySelector<HTMLElement>('.side-stack')!;
    const inspector = stack.querySelector<HTMLElement>(':scope > .side--inspector');
    const pinned = stack.querySelector<HTMLElement>(':scope > .pinned-cards')!;
    const meter = document.querySelector<HTMLElement>('.meter-float');
    return {
      rows: pinned.hasAttribute('data-rows'),
      inspector: inspector && {
        scroll: inspector.scrollHeight,
        client: inspector.clientHeight,
        bottom: inspector.getBoundingClientRect().bottom,
      },
      pinned: { scroll: pinned.scrollHeight, client: pinned.clientHeight },
      cards: [...pinned.querySelectorAll<HTMLElement>(':scope > .pinned')].map((c) => {
        const r = c.getBoundingClientRect();
        return { id: c.dataset['pinned'], top: r.top, bottom: r.bottom, height: r.height };
      }),
      meterTop: meter?.getBoundingClientRect().top ?? null,
      available: parseFloat(stack.style.maxHeight),
      gap: parseFloat(getComputedStyle(stack).rowGap),
      viewport: window.innerHeight,
      fine: matchMedia('(pointer: fine)').matches,
    };
  });
}

/**
 * Collapsed: both pinned rows whole, in order, under the inspector card and above the Meter card.
 * The inspector card is in full where it fits beside the rows: always with a fine pointer at
 * these sizes. On touch (44 px rows and a taller Meter card) it doesn't, so it takes the rest of
 * the column and scrolls, never the rows (guidelines: Pinned card).
 */
async function expectCollapsed(page: Page) {
  await expect(column(page)).toHaveAttribute('data-rows', '');
  const g = await geometry(page);
  const ins = g.inspector!;
  const rowsHeight = g.cards.reduce((h, c) => h + c.height, 0) + g.gap * (g.cards.length - 1);
  // The inspector card's full height, borders included.
  const full = ins.scroll + 2;
  const fits = full + g.gap + rowsHeight <= g.available + 0.5;
  if (g.fine) expect(fits, "S1's card fits beside the rows").toBe(true);
  if (fits) expect(ins.scroll, "S1's card is shown in full").toBeLessThanOrEqual(ins.client);
  else {
    // The inspector card gives way: it ends one gap above the rows, which keep their height.
    expect(ins.scroll).toBeGreaterThan(ins.client);
    expect(Math.abs(g.cards[0]!.top - g.gap - ins.bottom)).toBeLessThan(1);
  }
  expect(g.cards.map((c) => c.id)).toEqual(['R1', 'C1']);
  expect(g.pinned.scroll).toBeLessThanOrEqual(g.pinned.client);
  expect(g.meterTop).not.toBeNull();
  for (const c of g.cards) {
    expect(c.top, c.id).toBeGreaterThanOrEqual(ins.bottom);
    expect(c.bottom, c.id).toBeLessThanOrEqual(g.meterTop!);
    // One line: `--touch-fine` with a fine pointer, `--touch` on touch (plus the 1 px borders).
    expect(c.height, c.id).toBeGreaterThanOrEqual(g.fine ? 32 : 44);
    expect(c.height, c.id).toBeLessThanOrEqual((g.fine ? 32 : 44) + 2.5);
  }
  for (const id of ['R1', 'C1']) {
    // Live, read as the phone strip reads.
    await expect(rowButton(page, id)).toBeVisible();
    await expect(rowButton(page, id)).toHaveText(
      new RegExp(`^${id} · \\d+(\\.\\d+)? [µmn]?[AWV] · \\d+%$`),
    );
    // The Unpin icon button stays.
    await expect(
      page.locator(`[data-pinned="${id}"]`).getByRole('button', { name: `Unpin ${id}` }),
    ).toBeVisible();
  }
  // The card bodies are hidden, all of them: no mix.
  await expect(column(page).locator('.inspector__name:visible')).toHaveCount(0);
}

test('REQ-INS-024, REQ-UI-011: at 1280 × 800 pinned cards that do not fit under the full inspector card collapse to rows above the Meter card; a row opens its part; with no selection and no meter the cards return', async ({
  page,
}) => {
  await setUp(page, { width: 1280, height: 800 });
  await expectCollapsed(page);

  // Pointing at a row outlines its part, as the cards do.
  if (!test.info().project.use.hasTouch) {
    await rowButton(page, 'C1').hover();
    await expect(outline(page, 'C1')).toHaveCount(1);
    await page.mouse.move(5, 5);
    await expect(outline(page, 'C1')).toHaveCount(0);
  }

  // Clicking a row opens (selects) its part; R1's card is sized first in turn, the rows stay.
  await hit(rowButton(page, 'R1'));
  await expect(page.locator('[data-testid="inspector"][data-inspect-part="R1"]')).toBeVisible();
  await expectCollapsed(page);

  // Meter closed and nothing selected: the two full cards come back.
  await meterMode(page, 'Off');
  await expect(page.getByTestId('multimeter')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { __bbl: Bbl }).__bbl.editor.select(null));
  await expect(page.locator('[data-testid="inspector"]:visible')).toHaveCount(0);
  await expect(column(page)).not.toHaveAttribute('data-rows', '');
  const back = await geometry(page);
  expect(back.inspector).toBeNull();
  expect(back.pinned.scroll).toBeLessThanOrEqual(back.pinned.client);
  for (const c of back.cards) expect(c.bottom, c.id).toBeLessThanOrEqual(back.viewport);
  await expect(column(page).locator('.inspector__name:visible')).toHaveText([
    '1 kΩ resistor',
    /^100 µF electrolytic/,
  ]);
  await expect(column(page).getByTestId('pinned-row').filter({ visible: true })).toHaveCount(0);

  // Selecting S1 again with the meter open collapses them again.
  await meterMode(page, 'Volts');
  await page.evaluate(() =>
    (window as unknown as { __bbl: Bbl }).__bbl.editor.select({ kind: 'part', id: 'S1' }),
  );
  await expectCollapsed(page);
});

test('REQ-INS-024, REQ-UI-011: at 1024 × 768 the same column collapses to rows above the Meter card, the inspector card sized first', async ({
  page,
}) => {
  await setUp(page, { width: 1024, height: 768 });
  await expectCollapsed(page);
});
