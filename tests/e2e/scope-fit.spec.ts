import { expect, test, type Locator, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import { loadCircuit } from './helpers/build.ts';

/**
 * Phase 7a T17 exit review (product owner, 2026-12-18): on a phone the Instruments sheet's Scope
 * tab at half height shows the whole screen right under Meter / Scope, with the top of the board
 * still in view above it, so a switch can be flipped while the trace is watched (guidelines:
 * Scope card). The probe chips are one compact line under the screen.
 */

/** The exit-review circuit: 9 V, a slide switch, 1 kΩ into 100 µF. */
const rc = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:3', '-': 'top-:3' })
  .wire('top+:5', 'j5')
  .part('S1', 'slide-switch-spdt', { a: 'f5', common: 'f6', b: 'f7' })
  .wire('top-:7', 'j7')
  .part('R1', 'resistor-1000', { '1': 'i6', '2': 'i12' })
  .part('C1', 'cap-elec-100u', { '+': 'h12', '-': 'h14' })
  .wire('j14', 'top-:14')
  .build();

interface Hook {
  __bbl: {
    scope: { setProbe(p: 'ch1' | 'ch2' | 'ground', hole: string | null): void };
    sim: { setInput(id: string, key: string, value: string): void };
  };
}

/** Tap on touch projects, click otherwise (the desktop project also runs the phone sizes). */
const hit = (target: Locator) => (test.info().project.use.hasTouch ? target.tap() : target.click());

async function box(l: Locator) {
  const b = await l.boundingBox();
  if (!b) throw new Error('not visible');
  return b;
}

async function openScopeTab(page: Page) {
  await hit(page.locator('[data-testid="meter-button"]:visible'));
  const sheet = page.getByTestId('sheet-meter');
  await expect(sheet).toBeVisible();
  await hit(sheet.getByRole('radio', { name: 'Scope' }));
  await expect(sheet.getByTestId('scope-screen')).toBeVisible();
  return sheet;
}

for (const size of [
  { width: 375, height: 812 },
  { width: 360, height: 640 },
]) {
  test(`REQ-INS-021, REQ-MOB-009, REQ-UI-011: at ${size.width} × ${size.height} the Scope tab at half height shows the whole 16:10 screen under Meter / Scope, with the top of the board above it`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openApp(page);
    await loadCircuit(page, rc);
    const sheet = await openScopeTab(page);
    await expect(sheet).toHaveAttribute('data-height', 'half');
    await page.evaluate(() => {
      const s = (window as unknown as Hook).__bbl.scope;
      s.setProbe('ch1', 'g12');
      s.setProbe('ch2', 'g6');
      s.setProbe('ground', 'top-:20');
    });
    await hit(page.locator('[data-testid="run"]:visible'));
    for (const p of ['b', 'a', 'b'])
      await page.evaluate(
        (x) => (window as unknown as Hook).__bbl.sim.setInput('S1', 'position', x),
        p,
      );
    await expect(sheet.locator('.scope__trace--1')).toHaveCount(1);

    // The screen comes right after the Meter / Scope control and lies wholly inside the sheet's
    // visible body, unscrolled.
    const body = sheet.locator('.bottom-sheet__body');
    await expect.poll(() => body.evaluate((b) => b.scrollTop)).toBe(0);
    const seg = await box(sheet.getByRole('radiogroup', { name: 'Instrument' }));
    const screen = await box(sheet.getByTestId('scope-screen'));
    const visible = await box(body);
    expect(screen.y).toBeGreaterThan(seg.y + seg.height);
    expect(screen.y - (seg.y + seg.height)).toBeLessThanOrEqual(16);
    expect(screen.y).toBeGreaterThanOrEqual(visible.y);
    expect(screen.y + screen.height).toBeLessThanOrEqual(visible.y + visible.height);
    expect(screen.x).toBeGreaterThanOrEqual(visible.x);
    expect(screen.x + screen.width).toBeLessThanOrEqual(visible.x + visible.width);
    // Full width (less the body's padding) and 16:10.
    expect(screen.width).toBeGreaterThanOrEqual(size.width - 2 * 12 - 1);
    expect(Math.abs(screen.width / screen.height - 16 / 10)).toBeLessThan(0.02);

    // The top of the board stays in view above the sheet: its first row and the battery.
    const s = await box(sheet);
    const area = await box(page.getByTestId('board-area'));
    for (const hole of ['a1', 'top+:3']) {
      const h = await box(page.locator(`[data-hole="${hole}"]`));
      expect(h.y).toBeGreaterThanOrEqual(area.y);
      expect(h.y + h.height).toBeLessThan(s.y);
    }
    // A switch on the board can be flipped with the sheet open and the trace in view.
    expect(s.y - area.y).toBeGreaterThanOrEqual(120);

    // The probe chips are one line under the screen: CH1, its switch, CH2, its switch, Ground,
    // each at least 44 px tall.
    const line = sheet.getByTestId('scope-probes');
    const controls = line.getByRole('button').or(line.getByRole('switch'));
    await expect(controls).toHaveCount(5);
    const tops = new Set<number>();
    for (const c of await controls.all()) {
      const b = await box(c);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.y).toBeGreaterThanOrEqual(screen.y + screen.height);
      tops.add(Math.round(b.y));
    }
    expect(tops.size).toBe(1);
  });
}
