import { expect, test, type Page } from '@playwright/test';
import { holeCenter } from './helpers/board.ts';
import {
  dragTo,
  isPhone,
  openBin,
  placeLegs,
  press,
  selectWire,
  setRunning,
  tapAt,
} from './helpers/build.ts';
import { Touch } from './helpers/touch.ts';

/** On phones the lesson panel is a sheet opened from the strip under the header. */
async function lessonPanel(page: Page) {
  if ((await isPhone(page)) && !(await page.getByTestId('sheet-lesson').isVisible()))
    await press(page, page.getByTestId('lesson-strip'));
  const panel = page.locator('[data-testid="lesson-panel"]:visible');
  await expect(panel).toBeVisible();
  return panel;
}

/** Phones: close the lesson sheet so the board can be touched. */
async function boardFree(page: Page) {
  if ((await isPhone(page)) && (await page.getByTestId('sheet-lesson').isVisible()))
    await press(page, page.getByTestId('lesson-strip'));
  await expect(page.getByTestId('sheet-lesson')).toBeHidden();
}

/** Points at a hole the way a player would: hover with a mouse, press and hold by touch. */
async function pointAt(page: Page, hole: string) {
  const p = await holeCenter(page, hole);
  if (await isPhone(page)) {
    const touch = await Touch.attach(page);
    await touch.start([{ ...p, id: 1 }]);
    await page.waitForTimeout(1200);
    await touch.end();
  } else {
    await page.mouse.move(p.x, p.y);
    await page.waitForTimeout(800);
  }
}

const marker = (page: Page, hole: string) => page.locator(`[data-marker-hole="${hole}"]`);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bbl.tip.controls.dismissed', '1'));
});

test('REQ-LES-019, REQ-LES-020…023: lesson 1.1, every step by touch or mouse, to three stars', async ({
  page,
}) => {
  await page.goto('/');
  // The list: 1.1 open, 1.2 locked until 1.1 is done.
  await expect(page.getByTestId('lesson-list')).toBeVisible();
  await expect(page.getByTestId('lesson-ch1-close-the-loop')).toBeDisabled();
  await press(page, page.getByTestId('lesson-ch1-meet-the-breadboard'));

  // The intro shows a labelled figure of the board, and says it goes one step at a time.
  const intro = page.getByTestId('lesson-intro');
  await expect(intro.getByRole('heading', { name: 'Meet the breadboard' })).toBeVisible();
  await expect(intro.getByTestId('board-figure')).toBeVisible();
  await expect(intro.getByTestId('figure-captions').locator('li')).toHaveCount(6);
  await expect(intro.getByTestId('intro-steps')).toHaveText('6 steps, one at a time.');
  await press(page, intro.getByRole('button', { name: 'Start' }));

  // Step 1 is read-only: Next. On phones its sheet opens by itself. No hints in this lesson.
  if (await isPhone(page)) await expect(page.getByTestId('sheet-lesson')).toBeVisible();
  const panel = await lessonPanel(page);
  await expect(panel.getByText('Step 1 of 6')).toBeVisible();
  await expect(panel.getByTestId('hint-button')).toHaveCount(0);
  await press(page, panel.getByTestId('step-next'));
  await expect(marker(page, 'c10')).toHaveCount(1);
  await boardFree(page);
  if (await isPhone(page)) await expect(page.getByTestId('lesson-strip')).toContainText('2/6');

  // Point at a strip, the other half of the row, then a rail.
  await pointAt(page, 'c10');
  await expect(marker(page, 'f10')).toHaveCount(1);
  await pointAt(page, 'f10');
  await expect(marker(page, 'top+:5')).toHaveCount(1);
  await pointAt(page, 'top+:5');
  await expect(marker(page, 'c10')).toHaveCount(1);
  await expect(marker(page, 'f10')).toHaveCount(1);

  // A wire across the channel, by two taps, leaving wire mode on as a beginner would.
  await press(page, page.locator('[data-testid="wire-mode"]:visible'));
  await tapAt(page, await holeCenter(page, 'c10'));
  await tapAt(page, await holeCenter(page, 'f10'));
  await expect(page.locator('[data-wire-id]')).toHaveCount(1);
  await expect(marker(page, 'a10')).toHaveCount(1);
  // The point step left wire mode, so holding a10 highlights instead of starting a wire.
  await expect(page.locator('svg.board')).toHaveAttribute('data-tool', 'select');
  await pointAt(page, 'a10');
  await expect(page.locator('[data-wire-id]')).toHaveCount(1);
  const done = page.getByTestId('lesson-complete');
  await expect(done).toBeVisible();
  await expect(done.getByRole('img', { name: '3 of 3 stars' })).toBeVisible();
  await press(page, done.getByRole('button', { name: 'Lessons' }));
  await expect(page.getByTestId('lesson-ch1-close-the-loop')).toBeEnabled();
});

test('REQ-LES-022: lesson 1.2, wire mode left on from step 2 never blocks selecting the wire in step 4', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch1-close-the-loop'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  // On phones the sheet opens by itself for the first (info) step.
  if (await isPhone(page)) await expect(page.getByTestId('sheet-lesson')).toBeVisible();
  await press(page, (await lessonPanel(page)).getByTestId('step-next'));
  await boardFree(page);
  // Step 2: a wire by two taps, leaving wire mode on, then Run.
  await press(page, page.locator('[data-testid="wire-mode"]:visible'));
  const a12 = await holeCenter(page, 'a12');
  const rail = await holeCenter(page, 'bottom-:9');
  await tapAt(page, a12);
  await tapAt(page, rail);
  await expect(page.locator('[data-wire-id]')).toHaveCount(1);
  const onStep = async (n: number) =>
    (await isPhone(page))
      ? expect(page.getByTestId('lesson-strip')).toContainText(`${n}/4`)
      : expect(page.getByTestId('steps')).toContainText(`Step ${n} of 4`);
  await setRunning(page, true);
  await onStep(3);
  // Step 3: Stop. Step 4 starts with the select tool, so a tap on the wire selects it.
  await setRunning(page, false);
  await onStep(4);
  await expect(page.locator('svg.board')).toHaveAttribute('data-tool', 'select');
  await selectWire(page, (await page.locator('[data-wire-id]').getAttribute('data-wire-id'))!);
  await press(
    page,
    page
      .getByRole('button', { name: /^Delete/ })
      .locator('visible=true')
      .first(),
  );
  await expect(page.locator('[data-wire-id]')).toHaveCount(0);
  await setRunning(page, true);
  await expect(page.getByTestId('lesson-complete')).toBeVisible();
});

test('REQ-LES-019, REQ-LES-009…016: lesson 1.4 with hints and a mistake, to two stars', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch1-01-first-light'));

  // Intro, then the workbench with the lesson's title and only its parts.
  const intro = page.getByTestId('lesson-intro');
  await expect(intro.getByRole('heading', { name: 'Your first light' })).toBeVisible();
  await press(page, intro.getByRole('button', { name: 'Start' }));
  await expect(intro).toHaveCount(0);
  await expect(page.getByTestId('bar-title')).toHaveText('Your first light');
  await expect(page.locator('[data-testid="wire-mode"]:visible')).toHaveCount(0);
  await expect(marker(page, 'c10')).toHaveCount(1);
  await expect(marker(page, 'c12')).toHaveCount(1);

  // Three hints; the third asks first, then shows the ghost.
  let panel = await lessonPanel(page);
  await expect(panel.getByTestId('step-lit')).toBeVisible();
  await press(page, panel.getByTestId('hint-button'));
  await expect(panel.getByTestId('hint-1')).toBeVisible();
  await press(page, panel.getByTestId('hint-button'));
  await expect(panel.getByTestId('hint-2')).toBeVisible();
  await press(page, panel.getByTestId('hint-button'));
  const confirm = page.getByTestId('confirm-dialog');
  await press(page, confirm.getByRole('button', { name: 'Show hint' }));
  await expect(panel.getByTestId('hint-3')).toBeVisible();
  await expect(page.getByTestId('solution-ghost')).toHaveCount(1);

  // The LED in backwards: running shows the mistake card.
  await placeLegs(page, 'led-red', 'b12', 'b10');
  await setRunning(page, true);
  const card = page.getByTestId('mistake-card');
  await expect(card).toHaveAttribute('data-detector', 'led-backwards');
  await expect(card).toContainText('backwards');

  // Fix it: undo, place it the right way round. The card goes and the step finishes.
  await press(page, page.getByRole('button', { name: 'Undo' }).locator('visible=true').first());
  await placeLegs(page, 'led-red', 'b10', 'b12');
  await expect(card).toHaveCount(0);
  const done = page.getByTestId('lesson-complete');
  await expect(done).toBeVisible();
  await expect(done.getByRole('img', { name: '2 of 3 stars' })).toBeVisible();
  await expect(done).toContainText('third hint');
  await expect(done).toContainText(/1\d\.\d mA/);

  // Back to the list: two stars on 1.4, kept after a reload.
  await press(page, done.getByRole('button', { name: 'Lessons' }));
  await expect(page.getByTestId('lesson-list')).toBeVisible();
  await expect(
    page.getByTestId('lesson-ch1-01-first-light').getByRole('img', { name: '2 of 3 stars' }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByTestId('lesson-ch1-01-first-light').getByRole('img', { name: '2 of 3 stars' }),
  ).toBeVisible();
  panel = page.getByTestId('lesson-list');
  await expect(panel).toBeVisible();
});

test('REQ-UI-010, REQ-LES-023: an intro taller than the window opens at its title', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch1-meet-the-breadboard'));
  const intro = page.getByTestId('lesson-intro');
  await expect(intro.getByRole('heading', { name: 'Meet the breadboard' }).first()).toBeInViewport({
    ratio: 1,
  });
});

/** The header's tool labels as drawn: [text, on-screen width]. */
const toolLabels = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.bar__tools .button__text')]
      .filter((t) => t.offsetParent)
      .map((t) => [t.textContent, Math.round(t.getBoundingClientRect().width)] as const),
  );
/**
 * How far the header's content runs past its content edge, inside its side padding (px; ≤ 0
 * fits). With `spare`, as if its content were that much wider: the actions' right padding grows
 * by it for the measurement only. The actions come last (pushed right), so they end at the
 * content edge exactly when everything fits.
 */
const headerOverflow = (page: Page, spare = 0) =>
  page.evaluate((extra) => {
    const bar = document.querySelector<HTMLElement>('.bar')!;
    const actions = document.querySelector<HTMLElement>('.bar__actions')!;
    const was = actions.style.paddingRight;
    if (extra > 0)
      actions.style.paddingRight = `${parseFloat(getComputedStyle(actions).paddingRight) + extra}px`;
    const edge =
      bar.getBoundingClientRect().left +
      bar.clientLeft +
      bar.clientWidth -
      parseFloat(getComputedStyle(bar).paddingRight);
    const past = Math.round((actions.getBoundingClientRect().right - edge) * 10) / 10;
    const over = Math.max(bar.scrollWidth - bar.clientWidth, past);
    actions.style.paddingRight = was;
    return over;
  }, spare);

/** Room every header cut-off leaves in its fullest state, in DejaVu Sans too (guidelines §4). */
const HEADER_SPARE = 8;

for (const width of [600, 825, 1000, 1280]) {
  test(`REQ-UI-010, REQ-LES-020: at ${width} px the tool buttons a lesson names keep their labels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    await press(page, page.getByTestId('lesson-ch1-meet-the-breadboard'));
    await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
    for (const screen of ['lesson', 'sandbox']) {
      if (screen === 'sandbox') {
        await press(page, page.getByTestId('back-to-lessons'));
        await press(page, page.getByTestId('sandbox'));
      }
      const labels = await toolLabels(page);
      expect(
        labels.map(([t]) => t),
        screen,
      ).toEqual(expect.arrayContaining(['Parts', 'Wire', 'Run']));
      if (screen === 'sandbox') {
        // Below 700 px Meter opens the Instruments card and Scope leaves the header.
        expect(labels.map(([t]) => t)).toContain('Meter');
        expect(labels.some(([t]) => t === 'Scope')).toBe(width >= 700);
      }
      for (const [t, w] of labels) expect(w, `${screen}: ${t}`).toBeGreaterThan(10);
      expect(await headerOverflow(page), screen).toBeLessThanOrEqual(0);
    }
  });
}

/** Both sides of every header breakpoint (guidelines §4; Phase 7a design §2.1), widest first. */
const TIGHT_WIDTHS = [
  2020, 2019, 1700, 1699, 1440, 1310, 1309, 1100, 1099, 1030, 1029, 980, 979, 930, 929, 860, 859,
  800, 799, 760, 759, 700, 699, 600,
];
/** From here the header's tool labels sit beside their icons; below it, under them. */
const LABELS_BESIDE_MIN = 2020;

/** The fullest header: a damaged part (Repair all), Damage off, Stop and Resume, 0.01×. */
const fillHeader = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __bbl: FullStore }).__bbl;
    s.editor.resetDocument({
      schemaVersion: 1,
      board: { splitRails: false },
      parts: {
        R9: {
          id: 'R9',
          defId: 'resistor-470',
          label: 'R9',
          rotation: 0,
          pinHoles: { '1': 'a40', '2': 'a44' },
        },
      },
      wires: {},
    });
    s.sim.damage.value = { R9: { kind: 'burned-out', at: 0 } };
    s.sim.setDamageEnabled(false);
    s.sim.setRunning(true);
    s.sim.pause();
    s.sim.setSpeed(0.01);
  });
interface FullStore {
  editor: { resetDocument(d: unknown): void };
  sim: {
    damage: { value: unknown };
    setDamageEnabled(on: boolean): void;
    setRunning(on: boolean): void;
    pause(): void;
    setSpeed(x: number): void;
  };
}

test('REQ-UI-010, REQ-UI-011, REQ-INS-019, REQ-INS-020, REQ-INS-021, REQ-SBX-003: the fullest header fits at every breakpoint with 8 px to spare, with Scope, in the Sandbox and a lesson', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('bbl.e2e.started')) return;
    sessionStorage.setItem('bbl.e2e.started', '1');
    localStorage.setItem('bbl.screen.last', 'sandbox');
    localStorage.setItem('bbl.lessons.unlockAll', '1');
    localStorage.setItem('bbl.tip.controls.dismissed', '1');
  });
  await page.setViewportSize({ width: 2020, height: 700 });
  await page.goto('/');
  for (const screen of ['sandbox', 'lesson']) {
    await page.setViewportSize({ width: 2020, height: 700 });
    if (screen === 'lesson') {
      await press(page, page.getByTestId('back-to-lessons'));
      // The widest lesson header: Wire and Meter both shown.
      await press(page, page.getByTestId('lesson-ch3-01-resistors-in-series'));
      await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
    }
    await page.locator('svg.board [data-hole="a1"]').first().waitFor();
    await fillHeader(page);
    await expect(page.locator('[data-testid="pause"]:visible')).toContainText('Resume');
    await expect(page.locator('[data-testid="repair-all"]:visible')).toBeVisible();
    for (const width of TIGHT_WIDTHS) {
      await page.setViewportSize({ width, height: 700 });
      // Widest first, so a frame before the header re-renders has too much in it, never too little.
      // Room to spare, so a wider font (CI's DejaVu Sans) or one more button still fits.
      await expect
        .poll(() => headerOverflow(page, HEADER_SPARE), { message: `${screen} at ${width} px` })
        .toBeLessThanOrEqual(0);
      await expect(page.locator('.bar__tools .button').first()).toHaveCSS(
        'flex-direction',
        width >= LABELS_BESIDE_MIN ? 'row' : 'column',
      );
      await expect(page.locator('[data-testid="time"]:visible')).toHaveText('0.01×');
      // The Sandbox has Scope from 700 px; lessons don't offer it until Phase 7a2.
      await expect(page.locator('[data-testid="scope-button"]:visible')).toHaveCount(
        screen === 'sandbox' && width >= 700 ? 1 : 0,
      );
    }
  }
});

test("REQ-LES-020, REQ-UI-010: a step's Next stays in view when the panel scrolls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 825, height: 600 });
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch1-meet-the-breadboard'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  const next = page.getByTestId('step-next');
  await expect(next).toBeInViewport({ ratio: 1 });
  await press(page, next);
  await expect(page.getByTestId('step-strip')).toBeVisible();
});

test("REQ-LES-021: a marked part's outline goes round the part as drawn", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch1-close-the-loop'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  for (const id of ['B1', 'R1', 'LED1']) {
    const outline = page.locator(`[data-marker-part="${id}"]`);
    await expect(outline).toHaveCount(1);
    // Every element drawn for the part (a battery's body, an LED's dome) is inside the outline.
    await expect
      .poll(async () => {
        const o = (await outline.boundingBox())!;
        const drawn = await page
          .locator(`svg.board [data-part-id="${id}"]`)
          .evaluateAll((els) =>
            els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0),
          );
        return drawn.every(
          (r) =>
            r.left >= o.x - 1 &&
            r.top >= o.y - 1 &&
            r.right <= o.x + o.width + 1 &&
            r.bottom <= o.y + o.height + 1,
        );
      }, id)
      .toBe(true);
  }
});

test("REQ-CMP-011, REQ-INT-007, REQ-LES-010: the battery's body sits off the board and drags on its own", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch1-close-the-loop'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  const body = page.locator('[data-part-id="B1"] [data-region="body"] rect').first();
  const lead = page.locator('[data-part-id="B1"] [data-region="leg:+"]').first();
  const holesUnder = () =>
    body.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [...document.querySelectorAll('[data-hole]')]
        .filter((h) => /^[a-j]\d+$/.test(h.getAttribute('data-hole') ?? ''))
        .filter((h) => {
          const c = h.getBoundingClientRect();
          const x = c.left + c.width / 2;
          const y = c.top + c.height / 2;
          return x > r.left && x < r.right && y > r.top && y < r.bottom;
        }).length;
    });
  // Off the board: it covers no hole a row could use, and it's in view.
  await expect.poll(holesUnder).toBe(0);
  await expect(body).toBeInViewport();
  // Dragging it (even though the lesson locks B1) moves the body three holes along; the lead
  // stays in its hole. Measured against the holes, since selecting B1 may resize the board view.
  const centerOf = async (l: typeof body) => {
    const r = (await l.boundingBox())!;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  const inHoles = async () => {
    const [c, hole, a10, a13] = [
      await centerOf(body),
      await holeCenter(page, 'bottom+:3'),
      await holeCenter(page, 'a10'),
      await holeCenter(page, 'a13'),
    ];
    const s = Math.hypot(a13.x - a10.x, a13.y - a10.y) / 3; // pixels per hole
    return {
      x: (c.x - hole.x) / s,
      y: (c.y - hole.y) / s,
      along: { x: (a13.x - a10.x) / 3 / s, y: (a13.y - a10.y) / 3 / s },
    };
  };
  const before = await inHoles();
  const from = await centerOf(body);
  const a10 = await holeCenter(page, 'a10');
  const a13 = await holeCenter(page, 'a13');
  await dragTo(
    page,
    from,
    { x: from.x + a13.x - a10.x, y: from.y + a13.y - a10.y },
    { absolute: false },
  );
  await expect(page.getByText("Part of the lesson, can't be moved")).toHaveCount(0);
  await expect
    .poll(async () => {
      const after = await inHoles();
      return Math.hypot(
        after.x - before.x - 3 * before.along.x,
        after.y - before.y - 3 * before.along.y,
      );
    })
    .toBeLessThan(0.3);
  const leadAt = await centerOf(lead);
  const hole = await holeCenter(page, 'bottom+:3');
  expect(Math.hypot(leadAt.x - hole.x, leadAt.y - hole.y)).toBeLessThan(2);
});

test('REQ-LES-025: no lesson starts with one part drawn over another', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  const ids = await page
    .locator('[data-testid^="lesson-ch"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!));
  expect(ids.length).toBe(19);
  const overlaps: string[] = [];
  for (const id of ids) {
    await press(page, page.getByTestId(id));
    await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
    await expect(page.getByTestId('circuit-menu')).toHaveCount(0);
    await expect(page.locator('svg.board')).toBeVisible();
    const found = await page.evaluate(() => {
      // Each part's drawn body (dome, case, band), not its legs, in screen pixels.
      const boxes = new Map<string, DOMRect[]>();
      for (const el of document.querySelectorAll('svg.board [data-part-id] [data-region="body"]')) {
        const id = el.closest('[data-part-id]')!.getAttribute('data-part-id')!;
        const r = el.getBoundingClientRect();
        if (r.width > 0) boxes.set(id, [...(boxes.get(id) ?? []), r]);
      }
      const hit = (a: DOMRect, b: DOMRect) =>
        a.left + 1 < b.right &&
        b.left + 1 < a.right &&
        a.top + 1 < b.bottom &&
        b.top + 1 < a.bottom;
      const ids = [...boxes.keys()];
      const out: string[] = [];
      ids.forEach((a, i) =>
        ids.slice(i + 1).forEach((b) => {
          if (boxes.get(a)!.some((x) => boxes.get(b)!.some((y) => hit(x, y))))
            out.push(`${a}/${b}`);
        }),
      );
      return out;
    });
    overlaps.push(...found.map((f) => `${id}: ${f}`));
    await press(page, page.getByTestId('back-to-lessons'));
  }
  expect(overlaps).toEqual([]);
});

test("REQ-CMP-010: an LED's + and − sit by its anode and cathode, upright", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  // Lesson 1.3's LED is in backwards: anode in c12, cathode in c10.
  await press(page, page.getByTestId('lesson-ch1-which-way-round'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  const led = page.locator('svg.board [data-part-id="LED1"]');
  const centerOf = async (sel: string) => {
    const r = (await led.locator(sel).boundingBox())!;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  };
  const plus = await centerOf('.part__sign--plus');
  const minus = await centerOf('.part__sign--minus');
  const [a, k] = [await holeCenter(page, 'c12'), await holeCenter(page, 'c10')];
  const d = (p: { x: number; y: number }, q: { x: number; y: number }) =>
    Math.hypot(p.x - q.x, p.y - q.y);
  expect(d(plus, a)).toBeLessThan(d(plus, k));
  expect(d(minus, k)).toBeLessThan(d(minus, a));
  // Upright whichever way the board is turned: the minus is a level stroke.
  expect(minus.w).toBeGreaterThan(minus.h * 2);
  // Neither sign is drawn over any hole.
  const over = await page.evaluate(() => {
    const signs = [...document.querySelectorAll('svg.board .part__sign')].map((e) =>
      e.getBoundingClientRect(),
    );
    return [...document.querySelectorAll('svg.board .board__hole')].filter((h) => {
      const r = h.getBoundingClientRect();
      return signs.some(
        (s) => s.left < r.right && r.left < s.right && s.top < r.bottom && r.top < s.bottom,
      );
    }).length;
  });
  expect(over).toBe(0);
});

test('REQ-INT-001: opening a lesson resets the parts bin to its default for the window', async ({
  page,
}) => {
  test.skip(
    test.info().project.name !== 'desktop',
    'wide screens only: on a phone the bin is a sheet',
  );
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  const toggle = page.getByTestId('parts-toggle');
  // Lesson 1.4 finished, then straight on with Next lesson.
  const finishFirstLight = async (binAtRun: boolean) => {
    await page.goto('/');
    const back = page.getByTestId('back-to-lessons');
    if (await back.isVisible()) {
      const intro = page.getByTestId('lesson-intro');
      if (await intro.isVisible()) await press(page, intro.getByRole('button', { name: 'Start' }));
      await press(page, back);
    }
    await press(page, page.getByTestId('lesson-ch1-01-first-light'));
    await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
    await placeLegs(page, 'led-red', 'c10', 'c12');
    if ((await toggle.getAttribute('aria-pressed')) !== String(binAtRun)) await press(page, toggle);
    await expect(toggle).toHaveAttribute('aria-pressed', String(binAtRun));
    await setRunning(page, true);
    await press(page, page.getByRole('button', { name: 'Next lesson' }));
    await expect(page.getByTestId('bar-title')).toHaveText('Why the resistor?');
  };
  // A small window: the bin starts closed, so after being opened in 1.4 it's closed in 1.5.
  await page.setViewportSize({ width: 800, height: 650 });
  await finishFirstLight(true);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  // A big window: it starts open, so after being closed in 1.4 it's open in 1.5.
  await page.setViewportSize({ width: 1280, height: 800 });
  await finishFirstLight(false);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
});

test('REQ-INT-001: no part name in the bin is cut off, even beside a value menu and count', async ({
  page,
}) => {
  if (test.info().project.name === 'desktop')
    await page.setViewportSize({ width: 800, height: 650 });
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch1-04-from-scratch'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  const bin = await openBin(page);
  const names = bin.locator('.bin__name');
  await expect(names).toHaveCount(3);
  const cut = await names.evaluateAll((els) =>
    els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
  );
  expect(cut).toEqual([]);
  // One line per row: the icon carries the value's colors, so the menu has no swatch.
  expect(await bin.locator('.value .vswatch').count()).toBe(0);
  for (const h of await bin
    .locator('.bin__entry')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height)))
    expect(h).toBeLessThan(48);
});

test("REQ-INT-001: lesson 2.4's battery reads 6 V in the bin, on its icon and in its name", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch2-04-bright-but-safe'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  const bin = await openBin(page);
  const row = bin.locator('.bin__entry[data-kind="battery"]');
  await expect(row.locator('.value')).toHaveText('4 × AA · 6 V');
  await expect(row.locator('.part-icon text')).toHaveText('6V');
});

test('REQ-LES-021: the meter card never covers a marked hole', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'phones show the meter as a sheet');
  await page.setViewportSize({ width: 800, height: 650 });
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch2-01-measuring-volts'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  await press(page, page.locator('[data-testid="meter-button"]:visible'));
  const rings = page.locator('.lesson-marker__ring');
  await expect(rings).toHaveCount(2);
  const card = await page.locator('.meter-float').boundingBox();
  expect(card).not.toBeNull();
  for (const r of await rings.all()) {
    const b = await r.boundingBox();
    expect(b).not.toBeNull();
    if (!b || !card) continue;
    // The hole under the ring: its centre, steady while the ring pulses, with 8 px around it.
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    const covered =
      x - 8 < card.x + card.width &&
      x + 8 > card.x &&
      y - 8 < card.y + card.height &&
      y + 8 > card.y;
    expect(covered).toBe(false);
  }
});

test('REQ-LES-010, REQ-SBX-001: locked parts stay put, and the Sandbox has every part', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch1-01-first-light'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  await press(page, page.locator('[data-part-id="R1"] [data-region="body"]').first());
  await press(
    page,
    page
      .getByRole('button', { name: /^Delete/ })
      .locator('visible=true')
      .first(),
  );
  await expect(page.getByText("Part of the lesson, can't be moved")).toBeVisible();
  await expect(page.locator('[data-part-id="R1"]')).toHaveCount(1);
  await press(page, page.getByTestId('back-to-lessons'));
  await press(page, page.getByTestId('sandbox'));
  await expect(page.getByTestId('bar-title')).toHaveText('Circuit 1');
  await expect(page.locator('[data-testid="wire-mode"]:visible')).toHaveCount(1);
});
