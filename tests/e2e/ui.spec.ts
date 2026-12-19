import { expect, test, type Locator, type Page } from '@playwright/test';
import { openApp } from './helpers/board.ts';
import { isPhone, meterMode, openBin, press, setRunning } from './helpers/build.ts';

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('no box');
  return b;
};
const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: typeof a,
): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function openPanel(page: Page, name: 'Settings' | 'Help'): Promise<Locator> {
  await press(page, page.getByRole('button', { name, exact: true }));
  const panel = page.getByRole('dialog', { name });
  await expect(panel).toBeVisible();
  return panel;
}

test('REQ-UI-004: the toolbar is grouped Build, Run, Edit, with Help and Settings at the end', async ({
  page,
}) => {
  await openApp(page);
  if (await isPhone(page)) {
    const row = page.getByRole('navigation', { name: 'Board tools' });
    await expect(row.locator('.toolbar__sep')).toHaveCount(2);
    for (const b of await row.getByRole('button').all())
      expect((await box(b)).height).toBeGreaterThanOrEqual(44);
  } else {
    const groups = page.getByRole('toolbar', { name: 'Building tools' }).getByRole('group');
    await expect(groups).toHaveCount(3);
    expect(await groups.evaluateAll((g) => g.map((x) => x.getAttribute('aria-label')))).toEqual([
      'Build',
      'Run',
      'Edit',
    ]);
  }
  // Settings live in Settings only (REQ-UI-003): nothing switch-like sits in the header.
  await expect(page.locator('header').getByRole('switch')).toHaveCount(0);
  const help = await box(page.getByRole('button', { name: 'Help', exact: true }));
  const settings = await box(page.getByRole('button', { name: 'Settings', exact: true }));
  expect(settings.x).toBeGreaterThan(help.x);
});

test('REQ-UI-002: the running pill stacks above the wire-mode banner instead of covering it', async ({
  page,
}) => {
  await openApp(page);
  await press(page, page.locator('[data-testid="wire-mode"]:visible'));
  const banner = page.locator('.mode-banner');
  await expect(banner).toBeVisible();
  await setRunning(page, true);
  const pill = await box(page.getByTestId('running'));
  const b = await box(banner);
  expect(overlaps(pill, b)).toBe(false);
  expect(pill.y + pill.height).toBeLessThanOrEqual(b.y);
});

test('REQ-UI-002: Run is the one filled action, Stop is plain, and a running pill shows', async ({
  page,
}) => {
  await openApp(page);
  const run = page.locator('[data-testid="run"]:visible');
  await expect(run).toHaveClass(/button--primary/);
  await expect(page.getByTestId('running')).toHaveCount(0);
  await setRunning(page, true);
  await expect(run).not.toHaveClass(/button--primary/);
  await expect(run).toContainText('Stop');
  await expect(page.getByTestId('running')).toBeVisible();
  await setRunning(page, false);
  await expect(page.getByTestId('running')).toHaveCount(0);
  if (!(await isPhone(page))) {
    // A pressed tool is outlined, never filled with the accent.
    const parts = page.getByTestId('parts-toggle');
    await expect(parts).toHaveAttribute('aria-pressed', 'true');
    const [toolBg, runBg] = await Promise.all([
      parts.evaluate((e) => getComputedStyle(e).backgroundColor),
      run.evaluate((e) => getComputedStyle(e).backgroundColor),
    ]);
    expect(toolBg).not.toBe(runBg);
  }
});

test('REQ-UI-003: Settings has sections of full-width rows, label left and switch right', async ({
  page,
}) => {
  await openApp(page);
  await expect(page.getByRole('switch', { name: 'Split rails' })).toHaveCount(0);
  const panel = await openPanel(page, 'Settings');
  expect(await panel.locator('.section__title').allTextContents()).toEqual([
    'Board',
    'Simulation',
    'Sound',
    'Lessons',
  ]);
  const rows = panel.getByRole('switch');
  await expect(rows).toHaveCount(4);
  const titleLeft = (await box(panel.locator('.section__title').first())).x;
  for (const row of await rows.all()) {
    const label = await box(row.locator('.setting-row__label'));
    const track = await box(row.locator('.switch__track'));
    const r = await box(row);
    expect(Math.abs(label.x - titleLeft)).toBeLessThan(2);
    expect(track.x).toBeGreaterThan(label.x + label.width);
    expect(r.x + r.width - (track.x + track.width)).toBeLessThan(2);
  }
  // One home per setting: each control exists once in the whole page.
  for (const name of ['Split rails', 'Permanent damage', 'Sound effects', 'Unlock all lessons'])
    await expect(page.getByRole('switch', { name })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Sound (on|off)$/ })).toHaveCount(0);
  const phone = await isPhone(page);
  await expect(page.getByTestId('panel-settings')).toHaveClass(
    phone ? /panel-sheet/ : /panel-float/,
  );
  await press(page, page.getByRole('button', { name: 'Close settings' }));
  await expect(panel).toBeHidden();
});

test('REQ-UI-005: Help opens with one press even while Settings is open, and lists keys as keycaps', async ({
  page,
}) => {
  await openApp(page);
  await openPanel(page, 'Settings');
  const help = await openPanel(page, 'Help');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
  expect(await help.locator('.section__title').allTextContents()).toEqual([
    'View',
    'Build',
    'Simulate',
  ]);
  const phone = await isPhone(page);
  if (phone) await expect(help.locator('kbd')).toHaveCount(0);
  else await expect(help.locator('kbd').first()).toBeVisible();
  const h = await box(help);
  for (const name of ['Zoom in', 'Zoom out', 'Fit board'])
    expect(overlaps(h, await box(page.getByRole('button', { name })))).toBe(false);
  if (!phone) {
    // Escape closes it.
    await page.keyboard.press('Escape');
    await expect(help).toBeHidden();
  }
});

test('REQ-UI-006: the meter is titled, says OFF when off, always shows its probes, and fits its phone sheet', async ({
  page,
}) => {
  await openApp(page);
  const phone = await isPhone(page);
  await press(page, page.locator('[data-testid="meter-button"]:visible'));
  const meter = page.getByTestId('multimeter');
  await expect(meter).toBeVisible();
  if (phone) {
    // In the Sandbox the phone's meter is the Meter side of the Instruments sheet (Phase 7a).
    const sheet = page.getByTestId('sheet-meter');
    await expect(sheet.getByRole('heading', { name: 'Instruments' })).toBeVisible();
    await expect(sheet.getByRole('radio', { name: 'Meter' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByTestId('meter-display')).toHaveText('OFF');
    // Sized to its content: no empty half-sheet, nothing scrolled out of view.
    const fits = await sheet.evaluate((el) => {
      const body = el.querySelector('.bottom-sheet__body') as HTMLElement;
      return { scroll: body.scrollHeight - body.clientHeight, h: el.clientHeight };
    });
    expect(fits.scroll).toBeLessThanOrEqual(1);
    expect(fits.h).toBeLessThan(844 / 2);
  } else {
    await expect(meter.getByRole('heading', { name: 'Multimeter' })).toBeVisible();
  }
  for (const mode of ['Off', 'Volts', 'Amps', 'Ohms', 'Continuity']) {
    await press(page, page.getByRole('radio', { name: mode, exact: true }));
    if (!phone && mode === 'Off') {
      await expect(meter).toBeHidden();
      await press(page, page.locator('[data-testid="meter-button"]:visible'));
      continue;
    }
    await expect(page.getByTestId('dock-red')).toBeVisible();
    await expect(page.getByTestId('dock-black')).toBeVisible();
  }
  await expect(meter).toContainText('Drag a probe onto the board.');
});

const holeBox = (page: Page) => box(page.locator('[data-hole="c10"]'));
const sameHole = async (page: Page, before: { x: number; y: number; width: number }) => {
  const after = await holeBox(page);
  expect(Math.abs(after.x - before.x)).toBeLessThan(1);
  expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  expect(Math.abs(after.width - before.width)).toBeLessThan(0.5);
};
// Wide: the side panel toggles. Phone: the bin is a sheet over the board, opened and closed.
const toggleParts = async (page: Page) => {
  if (await isPhone(page)) {
    await page.getByTestId('parts-button').tap();
    await expect(page.getByTestId('sheet-bin')).toBeVisible();
    await page.getByTestId('sheet-bin').getByTestId('sheet-handle').focus();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('sheet-bin')).toBeHidden();
  } else await page.getByTestId('parts-toggle').click();
  await page.waitForTimeout(150);
};

test('REQ-BB-011, REQ-INT-001: opening or closing Parts leaves the board where it is', async ({
  page,
}) => {
  await openApp(page);
  const before = await holeBox(page);
  await toggleParts(page);
  await sameHole(page, before);
  await toggleParts(page);
  await sameHole(page, before);
});

test('REQ-BB-011, REQ-INT-001: in a lesson too, Parts leaves the board where it is', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch1-01-first-light'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  await page.waitForTimeout(150);
  const before = await holeBox(page);
  await toggleParts(page);
  await sameHole(page, before);
  await toggleParts(page);
  await sameHole(page, before);
});

test('REQ-INS-021, REQ-UI-011: below 700 px on a wide screen, Meter opens one Instruments card with a Meter / Scope switch', async ({
  page,
}) => {
  // A 650 px window is the wide layout on both projects; mobile-touch drives it by touch.
  await page.setViewportSize({ width: 650, height: 800 });
  await openApp(page);
  await expect(page.locator('[data-testid="scope-button"]:visible')).toHaveCount(0);
  const meterButton = page.locator('[data-testid="meter-button"]:visible');
  await press(page, meterButton);
  await expect(meterButton).toHaveAttribute('aria-pressed', 'true');
  const card = page.getByTestId('instruments-card');
  await expect(card.getByRole('heading', { name: 'Instruments' })).toBeVisible();
  await expect(card.getByRole('radio', { name: 'Meter' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('meter-display')).toHaveText('OFF');
  // The card stays inside the board area.
  const area = await box(page.getByTestId('board-area'));
  const c = await box(card);
  expect(c.x).toBeGreaterThanOrEqual(area.x);
  expect(c.x + c.width).toBeLessThanOrEqual(area.x + area.width);
  expect(c.y).toBeGreaterThanOrEqual(area.y);
  // Scope: the same card switches to the oscilloscope, with its probes ready to drag.
  await press(page, card.getByRole('radio', { name: 'Scope' }));
  await expect(card.getByTestId('scope-screen')).toBeVisible();
  await expect(card.getByTestId('scope-dock-ch1')).toBeVisible();
  // Touch targets are 44 px (a mouse gets the compact size).
  const touch = test.info().project.name === 'mobile-touch';
  for (const target of await card.getByRole('button').all())
    if (touch && (await target.isVisible())) {
      const b = await box(target);
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
    }
  // Closing the card leaves the scope on; Meter brings it back where it was.
  await press(page, card.getByRole('button', { name: 'Close instruments' }));
  await expect(card).toBeHidden();
  await press(page, meterButton);
  await expect(card.getByRole('radio', { name: 'Scope' })).toHaveAttribute('aria-checked', 'true');
  // Wider, the scope card and the Scope button take over; narrower again, the card returns.
  await page.setViewportSize({ width: 800, height: 800 });
  await expect(page.getByTestId('scope-float')).toBeVisible();
  await expect(page.locator('[data-testid="scope-button"]:visible')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(card).toBeHidden();
  await page.setViewportSize({ width: 650, height: 800 });
  await expect(card.getByTestId('scope-screen')).toBeVisible();
  await expect(page.getByTestId('scope-float')).toBeHidden();
});

test('REQ-UI-006: in a narrow board area the meter card fits inside it', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'phones show the meter as a sheet');
  // A lesson docks its panel on the right, so with the bin open the board area is narrow.
  await page.setViewportSize({ width: 800, height: 650 });
  await page.addInitScript(() => localStorage.setItem('bbl.lessons.unlockAll', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('lesson-ch3-01-resistors-in-series'));
  await press(page, page.getByTestId('lesson-intro').getByRole('button', { name: 'Start' }));
  await openBin(page);
  await meterMode(page, 'Volts');
  const area = await box(page.getByTestId('board-area'));
  const card = await box(page.locator('.meter-float'));
  expect(card.x).toBeGreaterThanOrEqual(area.x);
  expect(card.x + card.width).toBeLessThanOrEqual(area.x + area.width);
  // Long hole names on the probe chips stay on one line, and within the card.
  // The rails sit under the open bin here, so place the probes through the test hook.
  await page.evaluate(() => {
    const e = (
      window as unknown as { __bbl: { editor: { setProbe: (c: string, h: string) => void } } }
    ).__bbl.editor;
    e.setProbe('red', 'bottom+:4');
    e.setProbe('black', 'bottom-:9');
  });
  await expect(page.getByTestId('dock-black')).toHaveText('− rail, row 12');
  for (const color of ['red', 'black']) {
    const text = page.getByTestId(`dock-${color}`).locator('.probe-dock__text');
    const lines = await text.evaluate((e) => {
      const r = document.createRange();
      r.selectNodeContents(e);
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    });
    expect(lines, color).toBe(1);
    const t = await box(text);
    expect(t.x + t.width, color).toBeLessThanOrEqual(card.x + card.width);
  }
});

test("REQ-UI-002: in a narrow board area the mode banner and hole readout aren't squeezed", async ({
  page,
}) => {
  await openApp(page);
  if (!(await isPhone(page))) {
    await page.setViewportSize({ width: 620, height: 650 });
    await openApp(page);
  }
  const bin = await openBin(page);
  await press(page, bin.locator('.bin__entry[data-kind="led"] .bin__pick'));
  const banner = page.locator('.mode-banner');
  await expect(banner).toBeVisible();
  const b = await box(banner);
  expect(b.width).toBeGreaterThan(200);
  expect(overlaps(b, await box(page.locator('.zoom-float')))).toBe(false);
  // The hole readout isn't squeezed either: one line (on a phone it already has the width).
  if (await isPhone(page)) return;
  await press(page, banner.getByRole('button', { name: 'Cancel' }));
  // Hover any hole that's in the open part of the board area.
  const spot = await page.evaluate(() => {
    const a = document.querySelector('[data-testid="board-area"]')!.getBoundingClientRect();
    for (const h of document.querySelectorAll('[data-hole]')) {
      const r = h.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      if (
        x > a.left + a.width / 3 &&
        x < a.right - 20 &&
        y > a.top + a.height / 3 &&
        y < a.bottom - 80
      )
        return { x, y };
    }
    return null;
  });
  await page.mouse.move(spot!.x, spot!.y);
  const text = page.locator('.readout__text');
  await expect(text).toBeVisible();
  // One rectangle per line of the text.
  const lines = await text.evaluate((e) => {
    const r = document.createRange();
    r.selectNodeContents(e);
    return new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size;
  });
  expect(lines).toBe(1);
});
