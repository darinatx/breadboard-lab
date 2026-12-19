import { expect, test, type Locator, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import { loadCircuit } from './helpers/build.ts';

/**
 * Phase 7a T17 exit review (product owner, 2026-12-18): phone sheets clear the selection bar
 * (guidelines: Sheet), card heads show the full part name (guidelines: Panel), and the bench
 * supply's Current tile reads against its limit as set (design §2, Limits as set).
 */

/** The exit-review circuit: a bench supply on the top rails, a pot feeding R1 and an LED. */
const bench = circuit()
  .part('PS1', 'bench-supply-15v', { '+': 'top+:3', '-': 'top-:3' })
  .part('P1', 'pot-10k', { a: 'g8', wiper: 'g9', b: 'g10' })
  .wire('top+:8', 'j8')
  .wire('j10', 'top-:11')
  .part('R1', 'resistor-220', { '1': 'i9', '2': 'i14' })
  .part('D1', 'led-red', { anode: 'h14', cathode: 'h16' })
  .wire('j16', 'top-:17')
  .build();

const NAMES: Record<string, string> = {
  PS1: 'Bench supply (0–15 V, 1 A)',
  P1: '10 kΩ potentiometer',
};

/** Tap on touch projects, click otherwise (the desktop project also runs the phone sizes). */
const hit = (target: Locator) => (test.info().project.use.hasTouch ? target.tap() : target.click());

/** Shows a part's card: the inspector panel, or on phones the sheet (as its Inspect button). */
async function showCard(page: Page, id: string) {
  await page.evaluate(
    (x) =>
      (
        window as unknown as { __bbl: { inspect(item: { kind: 'part'; id: string }): void } }
      ).__bbl.inspect({ kind: 'part', id: x }),
    id,
  );
  await expect(page.locator(`[data-testid="inspector"][data-inspect-part="${id}"]`)).toBeVisible();
}

/** Selects PS1 on the board and opens its card from the phone's selection bar. */
async function inspectFromBar(page: Page) {
  await hit(page.locator('[data-part-id="PS1"] [data-region="body"]').first());
  await hit(
    page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Inspect' }),
  );
  await expect(page.locator('[data-testid="inspector"][data-inspect-part="PS1"]')).toBeVisible();
}

async function run(page: Page) {
  const button = page.locator('[data-testid="run"]:visible');
  await hit(button);
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

/** The open sheet scrolled to its end: its last content's bottom, the bar's and strip's places. */
async function sheetEnd(page: Page) {
  return page.evaluate(() => {
    const sheet = document.querySelector<HTMLElement>('.bottom-sheet')!;
    const body = sheet.querySelector<HTMLElement>('.bottom-sheet__body')!;
    body.scrollTop = body.scrollHeight;
    const shown = [...body.querySelectorAll<HTMLElement>('*')].filter(
      (e) => e.getClientRects().length > 0,
    );
    const r = (e: Element | null) => e?.getBoundingClientRect() ?? null;
    return {
      last: Math.max(...shown.map((e) => e.getBoundingClientRect().bottom)),
      bodyBottom: r(body)!.bottom,
      sheetTop: r(sheet)!.top,
      sheetBottom: r(sheet)!.bottom,
      title: r(sheet.querySelector('.bottom-sheet__title'))!.bottom,
      barTop: r(document.querySelector('.toolbar .selection-bar'))?.top ?? null,
      stripBottom: r(document.querySelector('[data-testid="pin-strip"]'))?.bottom ?? null,
    };
  });
}

const setHeight = (page: Page, h: 'peek' | 'half' | 'full') =>
  page.evaluate(
    (x) =>
      (
        window as unknown as { __bbl: { editor: { setSheetHeight(h: string): void } } }
      ).__bbl.editor.setSheetHeight(x),
    h,
  );

test('REQ-MOB-009, REQ-UI-011, REQ-INS-024: at 375 × 812 every sheet scrolls clear of the selection bar at every height, and the pinned strip sits on the sheet', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openApp(page);
  await loadCircuit(page, bench);
  await run(page);
  await inspectFromBar(page);
  await expect(page.locator('.toolbar .selection-bar')).toBeVisible();

  // The inspector sheet: the bench supply's last row (pin voltages) clears the bar.
  for (const h of ['half', 'full'] as const) {
    await setHeight(page, h);
    await expect(page.getByTestId('sheet-inspector')).toHaveAttribute('data-height', h);
    const end = await sheetEnd(page);
    expect(end.barTop, h).not.toBeNull();
    expect(end.last, h).toBeLessThanOrEqual(end.barTop! + 0.5);
    expect(end.bodyBottom, h).toBeLessThanOrEqual(end.barTop! + 0.5);
    // It sits right on the bar: no gap for the board to show through.
    expect(Math.abs(end.sheetBottom - end.barTop!), h).toBeLessThan(0.5);
    const pins = page.locator('[data-testid="sheet-inspector"] .tile--pin');
    await expect(pins).toHaveCount(2);
    for (const box of await pins.evaluateAll((ps) =>
      ps.map((p) => p.getBoundingClientRect().bottom),
    ))
      expect(box, h).toBeLessThanOrEqual(end.barTop! + 0.5);
  }
  // At peek, the title still shows above the bar.
  await setHeight(page, 'peek');
  const peek = await sheetEnd(page);
  expect(peek.title).toBeLessThanOrEqual(peek.barTop! + 0.5);
  await setHeight(page, 'half');

  // Pinned: the strip sits on top of the sheet, not over its content.
  await hit(page.locator('[data-testid="sheet-inspector"] [data-testid="pin-toggle"]'));
  await expect(page.getByTestId('pin-strip')).toBeVisible();
  const pinned = await sheetEnd(page);
  expect(pinned.stripBottom).toBeLessThanOrEqual(pinned.sheetTop + 0.5);
  expect(pinned.last).toBeLessThanOrEqual(pinned.barTop! + 0.5);

  // The Instruments sheet (sized to the meter) and the parts bin, with PS1 still selected.
  for (const [button, sheet] of [
    ['meter-button', 'sheet-meter'],
    ['parts-button', 'sheet-bin'],
  ] as const) {
    await hit(page.locator(`[data-testid="${button}"]:visible`));
    await expect(page.getByTestId(sheet)).toBeVisible();
    await expect(page.locator('.toolbar .selection-bar')).toBeVisible();
    const end = await sheetEnd(page);
    expect(end.last, sheet).toBeLessThanOrEqual(end.barTop! + 0.5);
    expect(end.bodyBottom, sheet).toBeLessThanOrEqual(end.barTop! + 0.5);
    expect(end.stripBottom, sheet).toBeLessThanOrEqual(end.sheetTop + 0.5);
  }

  // Nothing selected: no bar, and the sheet goes back down to the toolbar.
  await page.evaluate(() =>
    (window as unknown as { __bbl: { editor: { select(x: null): void } } }).__bbl.editor.select(
      null,
    ),
  );
  await expect(page.locator('.toolbar .selection-bar')).toHaveCount(0);
  const toolbarTop = await page.locator('.toolbar').evaluate((t) => t.getBoundingClientRect().top);
  await expect
    .poll(() =>
      page.getByTestId('sheet-bin').evaluate((s) => Math.round(s.getBoundingClientRect().bottom)),
    )
    .toBe(Math.round(toolbarTop));
});

/** The card head's name: its text, whether it is cut, and where it sits against the head. */
async function headName(head: Locator) {
  return head.evaluate((h) => {
    const n = h.querySelector<HTMLElement>('.inspector__name')!;
    const hr = h.getBoundingClientRect();
    const nr = n.getBoundingClientRect();
    const tools = [...h.children].find((c) => !c.classList.contains('inspector__title'));
    const tr = tools?.getBoundingClientRect() ?? null;
    return {
      text: (n.textContent ?? '').replace(/\u00a0/g, ' '),
      scroll: n.scrollWidth,
      client: n.clientWidth,
      overflow: getComputedStyle(n).textOverflow,
      left: nr.left - hr.left,
      right: hr.right - nr.right,
      // A name on the actions' line ends before them; on its own line it starts below them.
      clearOfTools: !tr || nr.right <= tr.left + 0.5 || nr.top >= tr.bottom - 0.5,
      wrapped: h.hasAttribute('data-wrap'),
    };
  });
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
  { width: 360, height: 640 },
]) {
  test(`REQ-INS-010, REQ-INS-024, REQ-UI-011: at ${size.width} × ${size.height} card heads show the full part name, never cut off`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openApp(page);
    await loadCircuit(page, bench);
    await run(page);
    const heads: string[] = [];
    for (const id of ['PS1', 'P1', 'D1']) {
      await showCard(page, id);
      const head = page.locator(
        `[data-testid="inspector"][data-inspect-part="${id}"] .inspector__head`,
      );
      const n = await headName(head);
      const want = NAMES[id] ?? 'Red LED';
      expect(n.text, id).toBe(want);
      expect(n.scroll, id).toBeLessThanOrEqual(n.client);
      expect(n.left, id).toBeGreaterThanOrEqual(-0.5);
      expect(n.right, id).toBeGreaterThanOrEqual(-0.5);
      expect(n.clearOfTools, id).toBe(true);
      heads.push(`${id}: ${n.wrapped ? 'two lines' : 'one line'}`);
      // With a fine pointer the icon buttons are small, so a short name stays beside the label.
      if (id === 'D1' && size.width >= 600 && !test.info().project.use.hasTouch)
        expect(n.wrapped, 'a short name stays beside the label').toBe(false);
      await expect(head.locator('.inspector__name')).toBeVisible();
    }
    // Wide: a pinned card's head too.
    if (size.width >= 600) {
      await page.locator('[data-testid="inspector"] [data-testid="pin-toggle"]').click();
      await showCard(page, 'PS1');
      await page.locator('[data-testid="inspector"] [data-testid="pin-toggle"]').click();
      const card = page.locator('[data-testid="pinned-card"][data-pinned="PS1"] .inspector__head');
      const n = await headName(card);
      expect(n.text).toBe(NAMES['PS1']);
      expect(n.scroll).toBeLessThanOrEqual(n.client);
      expect(n.right).toBeGreaterThanOrEqual(-0.5);
      expect(n.clearOfTools).toBe(true);
    }
    test.info().annotations.push({ type: 'heads', description: heads.join(', ') });
  });
}

test('REQ-CMP-019, REQ-INS-011: a bench supply holding a 10 mA limit reads "of 10 mA" with a full amber bar', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, bench);
  await page.evaluate(() => {
    const s = (
      window as unknown as {
        __bbl: { sim: { setInput(id: string, k: string, v: number): void } };
      }
    ).__bbl.sim;
    s.setInput('PS1', 'voltage', 9);
    s.setInput('PS1', 'limit', 0.01);
    // The wiper at the + end puts R1 and the LED across 9 V: about 30 mA wanted.
    s.setInput('P1', 'position', 0);
  });
  await run(page);
  await showCard(page, 'PS1');
  const card = page.locator('[data-testid="inspector"][data-inspect-part="PS1"]');
  await expect(card.locator('[data-value="card-state"]')).toHaveText('CC');
  const current = card.locator('[data-limit="current"]');
  await expect(current.locator('.tile__limit')).toHaveText('of 10 mA');
  await expect(current).toHaveAttribute('data-level', 'warn');
  const width = await current
    .locator('.tile__bar i')
    .evaluate((i) => parseFloat((i as HTMLElement).style.width));
  expect(width).toBeGreaterThan(98);
  await expect(card.getByTestId('card-note')).toContainText('it holds 10.0 mA');
});
