import { expect, test, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import { isPhone, loadCircuit, press, setRunning, visibleButton } from './helpers/build.ts';

const twoLeds = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
  .part('LED1', 'led-red', { anode: 'top+:30', cathode: 'top-:30' })
  .part('LED2', 'led-green', { anode: 'top+:34', cathode: 'top-:34' })
  .build();

/** Opens the Circuit menu and returns it. */
async function circuitMenu(page: Page) {
  await press(page, page.getByTestId('circuit-menu'));
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  return menu;
}

test('REQ-SBX-001: the Sandbox opens from the lesson list with every part and a circuit', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('bbl.tip.controls.dismissed', '1'));
  await page.goto('/');
  await press(page, page.getByTestId('sandbox'));
  await expect(page.getByTestId('bar-title')).toHaveText('Circuit 1');
  if (await isPhone(page)) await page.getByTestId('parts-button').tap();
  const bin = page.locator('[data-testid="parts-bin"]:visible');
  for (const name of ['Battery', 'Resistor', 'Fuse', 'Diode', 'LED', 'Pushbutton', 'Slide switch'])
    await expect(
      bin.getByRole('button', { name: new RegExp(`^Place .*${name}`, 'i') }).first(),
    ).toBeVisible();
  await expect(bin.locator('[data-locked], [data-count]')).toHaveCount(0);
});

test('REQ-SBX-002: the Damage toggle and the Settings switch are one setting', async ({ page }) => {
  // The header has Damage and Repair all from 1310 px (Phase 7a design §2.1); narrower, the
  // Circuit menu has them, as on phones.
  if (test.info().project.name === 'desktop')
    await page.setViewportSize({ width: 1440, height: 720 });
  await openApp(page);
  const phone = await isPhone(page);
  const toggle = async () => {
    if (phone) await press(page, (await circuitMenu(page)).getByTestId('damage-toggle'));
    else await press(page, visibleButton(page, 'damage-toggle'));
  };
  await toggle();
  await page.keyboard.press('Escape');
  await press(page, page.getByRole('button', { name: 'Settings' }));
  await expect(page.getByRole('switch', { name: 'Permanent damage' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await press(page, page.getByRole('switch', { name: 'Permanent damage' }));
  await press(page, page.getByRole('button', { name: 'Close settings' }));
  if (phone) {
    const menu = await circuitMenu(page);
    await expect(menu.getByTestId('damage-toggle')).toHaveAttribute('aria-checked', 'true');
  } else {
    await expect(visibleButton(page, 'damage-toggle')).toHaveText('Damage on');
  }
  expect(await page.evaluate(() => localStorage.getItem('bbl.damage.enabled'))).toBe('1');
});

test('REQ-SBX-003: Repair all replaces every damaged part in one undoable edit', async ({
  page,
}) => {
  // The header has Damage and Repair all from 1310 px (Phase 7a design §2.1); narrower, the
  // Circuit menu has them, as on phones.
  if (test.info().project.name === 'desktop')
    await page.setViewportSize({ width: 1440, height: 720 });
  await openApp(page);
  await loadCircuit(page, twoLeds);
  await setRunning(page, true);
  await expect(page.getByTestId('failure-card')).toBeVisible();
  await expect(page.getByTestId('failure-repair-all')).toBeVisible();
  if (await isPhone(page)) await press(page, (await circuitMenu(page)).getByTestId('repair-all'));
  else await press(page, visibleButton(page, 'repair-all'));
  await expect(page.getByTestId('failure-card')).toHaveCount(0);
  await expect(page.locator('[data-testid="repair-all"]:visible')).toHaveCount(0);
  await expect(visibleButton(page, 'run')).toHaveAttribute('aria-pressed', 'false');
  const labels = await page.evaluate(() =>
    Object.values(
      (
        window as unknown as {
          __bbl: { editor: { doc: { value: { parts: Record<string, { label: string }> } } } };
        }
      ).__bbl.editor.doc.value.parts,
    )
      .map((p) => p.label)
      .sort(),
  );
  expect(labels).toEqual(['B1', 'LED1', 'LED2']);
  await press(page, page.locator('[aria-label="Undo"]:visible'));
  // Undo brings the damaged parts back, still damaged (ADR-010).
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __bbl: { damagedParts: { value: string[] } } }).__bbl.damagedParts
            .value.length,
      ),
    )
    .toBe(2);
});
