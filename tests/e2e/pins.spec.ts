import { expect, test, type Locator, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import {
  isPhone,
  loadCircuit,
  parseReading,
  press,
  selectPart,
  setRunning,
} from './helpers/build.ts';

/** 9 V → 470 Ω → red LED: 14.85 mA (REQ-INS-007's R1). */
const r1 = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
  .part('R1', 'resistor-470', { '1': 'c30', '2': 'c34' })
  .part('D1', 'led-red', { anode: 'c35', cathode: 'c36' })
  .wire('top+:21', 'a30')
  .wire('b34', 'b35')
  .wire('top-:30', 'a36')
  .build();

const inspector = (page: Page) => page.locator('[data-testid="inspector"]:visible');
const cards = (page: Page) => page.getByTestId('pinned-card');
const pinned = (page: Page) =>
  cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-pinned')));
/** The pointed part's outline on the board, as a Reading table row draws it (REQ-INS-016). */
const outline = (page: Page, id: string) =>
  page.locator(`svg.board .row-pointer [data-marker-part="${id}"]`);

/** Selects a part, shows its card (the inspector sheet on phones) and presses Pin. */
async function pin(page: Page, id: string) {
  await selectPart(page, id);
  if (await isPhone(page))
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Inspect' }),
    );
  const toggle = inspector(page).getByTestId('pin-toggle');
  await expect(toggle).toHaveAccessibleName('Pin');
  await press(page, toggle);
  await expect(toggle).toHaveAccessibleName('Unpin');
}

const currentOf = async (card: Locator) =>
  parseReading(await card.locator('[data-value="current"]').first().innerText());

test('REQ-INS-024: two pinned cards on wide screens, live while the selection changes; a third replaces the oldest; pointing outlines the part; delete and Unpin drop them', async ({
  page,
}) => {
  await openApp(page);
  test.skip(await isPhone(page), 'phones keep one pin, as a strip (next test)');
  await loadCircuit(page, r1);
  await setRunning(page, true);
  await pin(page, 'D1');
  await pin(page, 'R1');
  expect(await pinned(page)).toEqual(['D1', 'R1']);
  // Each card is headed by its part and shows its live readings.
  const led = cards(page).and(page.locator('[data-pinned="D1"]'));
  await expect(led.locator('.inspector__label')).toHaveText('D1');
  await expect(led.locator('.inspector__name')).toHaveText('Red LED');
  await expect.poll(async () => Math.abs((await currentOf(led)) / 0.01485 - 1)).toBeLessThan(0.02);

  // Selecting something else, or nothing, leaves them on screen.
  await selectPart(page, 'B1');
  await expect(inspector(page).locator('.inspector__label')).toHaveText('B1');
  expect(await pinned(page)).toEqual(['D1', 'R1']);
  await page.keyboard.press('Escape');
  await expect(inspector(page)).toHaveCount(0);
  expect(await pinned(page)).toEqual(['D1', 'R1']);

  // A third pin replaces the oldest.
  await pin(page, 'B1');
  expect(await pinned(page)).toEqual(['R1', 'B1']);
  await page.keyboard.press('Escape');

  // Pointing at a card outlines its part on the board; leaving takes the outline away.
  const res = cards(page).and(page.locator('[data-pinned="R1"]'));
  await res.locator('.inspector__label').hover();
  await expect(outline(page, 'R1')).toHaveCount(1);
  await page.mouse.move(5, 5);
  await expect(outline(page, 'R1')).toHaveCount(0);
  await expect.poll(async () => Math.abs((await currentOf(res)) / 0.01485 - 1)).toBeLessThan(0.02);

  // Deleting a pinned part drops its card; undoing the delete doesn't bring the pin back.
  await selectPart(page, 'R1');
  await page.keyboard.press('Delete');
  await expect(page.locator('[data-part-id="R1"]')).toHaveCount(0);
  expect(await pinned(page)).toEqual(['B1']);
  await press(page, page.locator('button[aria-label="Undo"]:visible'));
  await expect(page.locator('[data-part-id="R1"]')).toHaveCount(1);
  expect(await pinned(page)).toEqual(['B1']);

  // Unpin on the card.
  await press(page, cards(page).getByRole('button', { name: 'Unpin B1' }));
  await expect(cards(page)).toHaveCount(0);
});

test('REQ-INS-024: on phones one pin shows as a strip; a second replaces it; tapping it opens the part; deleting the part drops it', async ({
  page,
}) => {
  await openApp(page);
  test.skip(!(await isPhone(page)), 'wide screens show pinned cards (previous test)');
  await loadCircuit(page, r1);
  await setRunning(page, true);
  await pin(page, 'D1');
  await press(page, page.getByRole('button', { name: 'Close inspector' }));
  const strip = page.getByTestId('pin-strip');
  await expect(strip).toHaveAttribute('data-pinned', 'D1');
  // "D1 · 14.9 mA · 75%": the label, the current and the load.
  await expect(strip).toHaveText(/^D1 · 1[45]\.\d mA · \d+%$/);
  const box = await strip.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

  // A second pin replaces the first: one strip, now for R1.
  await pin(page, 'R1');
  await press(page, page.getByRole('button', { name: 'Close inspector' }));
  await expect(page.getByTestId('pin-strip')).toHaveCount(1);
  await expect(strip).toHaveAttribute('data-pinned', 'R1');
  await expect(strip).toHaveText(/^R1 · 1\d\d mW · \d+%$/);

  // Another selection leaves the strip; tapping it opens R1's card in the inspector sheet.
  await selectPart(page, 'B1');
  await expect(strip).toHaveAttribute('data-pinned', 'R1');
  await press(page, strip.getByRole('button', { name: /^R1 ·/ }));
  await expect(inspector(page).locator('.inspector__label')).toHaveText('R1');
  await expect(inspector(page).getByTestId('pin-toggle')).toHaveAccessibleName('Unpin');

  // Deleting R1 from its card takes the strip away.
  await press(page, inspector(page).getByRole('button', { name: 'Delete' }));
  await expect(page.locator('[data-part-id="R1"]')).toHaveCount(0);
  await expect(page.getByTestId('pin-strip')).toHaveCount(0);
});
