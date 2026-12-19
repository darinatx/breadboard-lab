import { expect, test } from '@playwright/test';
import { holeCenter, openApp } from './helpers/board.ts';
import { circuit } from '../../src/circuit/builder.ts';
import {
  buildR1,
  isPhone,
  loadCircuit,
  parseReading,
  press,
  selectPart,
  setRunning,
} from './helpers/build.ts';
import { dragTo, partIdByLabel, place, snapshotBrightness } from './helpers/build.ts';

test('REQ-INS-010: the LED inspector shows label, name and live values; "stopped" while stopped', async ({
  page,
}) => {
  await openApp(page);
  await buildR1(page);
  const ledId = await partIdByLabel(page, 'LED1');
  await selectPart(page, ledId);
  if (await isPhone(page))
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Inspect' }),
    );
  const insp = page.locator('[data-testid="inspector"]:visible');
  await expect(insp.locator('.inspector__label')).toHaveText('LED1');
  await expect(insp.locator('.inspector__name')).toHaveText('Red LED');
  await expect(insp.getByTestId('inspector-status')).toHaveText('Simulation stopped');
  if (await isPhone(page)) await press(page, page.getByRole('button', { name: 'Close inspector' }));
  await setRunning(page, true);
  if (await isPhone(page))
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Inspect' }),
    );
  const current = insp.locator('[data-value="current"]');
  await expect
    .poll(async () => Math.abs(parseReading(await current.innerText()) / 0.01485 - 1))
    .toBeLessThan(0.02);
  await expect(insp.locator('[data-value="voltage"]')).toContainText('V');
  await expect(insp.locator('[data-value="power"]')).toContainText('W');
  const pct = Math.round((await snapshotBrightness(page, ledId)) * 100);
  await expect(insp.locator('[data-value="state"]')).toHaveText(`Lit, ${pct}%`);
  // Compact layout: pin voltages as tiles with short names; actions in the header row.
  await expect(insp.locator('[data-pin="anode"]')).toContainText('Anode +');
  await expect(insp.locator('[data-pin="cathode"]')).toContainText('Cathode −');
  await expect(insp.getByRole('button', { name: 'Flip' })).toBeVisible();
  await expect(insp.getByRole('button', { name: 'Delete' })).toBeVisible();
  // No reading spills out of its tile.
  const spills = await insp
    .locator('.tile')
    .evaluateAll(
      (tiles) =>
        tiles.filter((t) => [...t.children].some((c) => c.scrollWidth > t.clientWidth)).length,
    );
  expect(spills).toBe(0);
  if (!(await isPhone(page))) {
    const box = await page.locator('aside.side--inspector').boundingBox();
    // The name takes its own line when it doesn't fit beside the label and four icon buttons
    // ("Red LED" did not; guidelines: Panel, 2026-12-18), so one text line more than before.
    expect(box?.height ?? 999).toBeLessThan(320);
    expect(box?.width ?? 999).toBeLessThanOrEqual(270);
  }
});

test('REQ-INS-010: the floating inspector never covers the selected part', async ({ page }) => {
  await openApp(page);
  test.skip(await isPhone(page), 'phones show the inspector in a bottom sheet');
  // A part near the board's right end sits where the inspector usually floats.
  await place(page, 'resistor-470', 'j55');
  const inspector = page.locator('aside.side--inspector');
  await expect(inspector).toBeVisible();
  // The compact inspector is short: move the board up so the part sits under it.
  const box = await inspector.boundingBox();
  const part = await page.locator('svg.board [data-part-id="p1"]').boundingBox();
  if (!box || !part) throw new Error('not visible');
  const dy = box.y + box.height / 2 - (part.y + part.height / 2);
  await page.evaluate(
    (d) =>
      (window as unknown as { __bbl: { panView(x: number, y: number): void } }).__bbl.panView(0, d),
    dy,
  );
  await expect(inspector).toHaveAttribute('data-side', 'left');
  const a = await inspector.boundingBox();
  const p = await page.locator('svg.board [data-part-id="p1"]').boundingBox();
  if (!a || !p) throw new Error('not visible');
  const overlap =
    a.x < p.x + p.width && p.x < a.x + a.width && a.y < p.y + p.height && p.y < a.y + a.height;
  expect(overlap).toBe(false);
  // Selecting by dragging a leg, with the drop refused, must also re-check the side.
  await page.keyboard.press('Escape');
  await expect(inspector).toHaveCount(0);
  const leg = await page.evaluate(
    () =>
      (
        window as unknown as {
          __bbl: {
            editor: {
              doc: { value: { parts: Record<string, { pinHoles: Record<string, string> }> } };
            };
          };
        }
      ).__bbl.editor.doc.value.parts['p1']?.pinHoles['1'] ?? '',
  );
  const at = await holeCenter(page, leg);
  const far = await holeCenter(page, 'j45');
  await dragTo(page, at, far); // too far for a resistor's legs, so the drop is refused
  await expect(inspector).toHaveAttribute('data-side', 'left');
  // A part on the left keeps the inspector on the right.
  await place(page, 'resistor-470', 'j5');
  await expect(inspector).toHaveAttribute('data-side', 'right');
});

test('REQ-INS-011: the inspector lists limits when stopped, and live values against limits with a heat bar when running', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(
    page,
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
      .part('R1', 'resistor-470', { '1': 'top+:25', '2': 'a30' })
      .part('LED1', 'led-red', { anode: 'b30', cathode: 'b32' })
      .wire('c32', 'top-:32')
      .build(),
  );
  const openInspector = async () => {
    await selectPart(page, 'LED1');
    if (await isPhone(page))
      await press(
        page,
        page
          .getByRole('toolbar', { name: 'Selected item' })
          .getByRole('button', { name: 'Inspect' }),
      );
  };
  await openInspector();
  const insp = page.locator('[data-testid="inspector"]:visible');
  const ratings = insp.getByTestId('inspector-ratings');
  await expect(ratings.locator('[data-rating="current"]')).toHaveText(/Max current\s*20 mA/);
  await expect(ratings.locator('[data-rating="reverse"]')).toHaveText(/Max reverse\s*5 V/);
  await expect(ratings.locator('li')).toHaveCount(0);
  if (await isPhone(page)) await press(page, page.getByRole('button', { name: 'Close inspector' }));
  await setRunning(page, true);
  if (await isPhone(page)) await openInspector();
  const row = insp.locator('[data-limit="current"]');
  await expect(row).toContainText('of 20 mA');
  await expect(row).toHaveAttribute('data-level', 'ok');
  await expect(insp.getByTestId('heat')).toBeVisible();
});

test('REQ-INS-011: a hot part pulled out of its circuit keeps its heat bar while it cools', async ({
  page,
}) => {
  await openApp(page);
  // 100 Ω straight across 9 V: about 0.8 W in a 1/4 W resistor, so it heats.
  await loadCircuit(
    page,
    circuit()
      .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
      .part('R1', 'resistor-100', { '1': 'top+:25', '2': 'a30' })
      .wire('c30', 'top-:30')
      .build(),
  );
  await setRunning(page, true);
  const heat = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            __bbl: {
              sim: { snapshot: { value: { parts: Record<string, { heat?: number }> } | null } };
            };
          }
        ).__bbl.sim.snapshot.value?.parts['R1']?.heat ?? 0,
    );
  await expect.poll(heat).toBeGreaterThan(0.2);
  // Pull the wire: R1 is no longer in a complete circuit.
  await page.evaluate(() => {
    const e = (
      window as unknown as {
        __bbl: { editor: { select(i: unknown): void; deleteSelected(): void } };
      }
    ).__bbl.editor;
    e.select({ kind: 'wire', id: 'W1' });
    e.deleteSelected();
  });
  await selectPart(page, 'R1');
  if (await isPhone(page))
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Inspect' }),
    );
  const insp = page.locator('[data-testid="inspector"]:visible');
  await expect(insp.getByTestId('inspector-status')).toHaveText('Not part of a complete circuit');
  const bar = insp.getByTestId('heat');
  await expect(bar).toBeVisible();
  const first = Number(await bar.getAttribute('value'));
  expect(first).toBeGreaterThan(0);
  // It cools: the bar goes down.
  await expect.poll(async () => Number(await bar.getAttribute('value'))).toBeLessThan(first);
});
