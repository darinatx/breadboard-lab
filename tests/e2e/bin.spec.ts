import { expect, test } from '@playwright/test';
import { openApp } from './helpers/board.ts';
import { center, isPhone, longPress, openBin, press } from './helpers/build.ts';

test('REQ-INT-001, REQ-INT-003, REQ-CMP-012, REQ-CMP-013…020: the bin lists the kinds by category; side panel on desktop, sheet on phones', async ({
  page,
}) => {
  await openApp(page);
  const bin = await openBin(page);
  const groups = await bin
    .locator('.bin__group')
    .evaluateAll((gs) =>
      gs.map((g) => [
        g.getAttribute('aria-label'),
        [...g.querySelectorAll('.bin__entry')].map((e) => e.getAttribute('data-kind')),
      ]),
    );
  expect(groups).toEqual([
    ['Power', ['battery', 'bench-supply', 'usb-supply']],
    ['Passive', ['potentiometer', 'resistor']],
    // Their own group, so the rows can read "Ceramic" and "Electrolytic" (Phase 7a T17).
    ['Capacitors', ['capacitor-ceramic', 'capacitor-electrolytic']],
    ['Protection', ['fuse']],
    ['Semiconductors', ['diode', 'led', 'zener']],
    ['Input', ['ldr', 'pushbutton', 'slide-switch', 'thermistor']],
  ]);
  await expect(bin.locator('[data-kind="ohmic-test"], [data-kind="meter"]')).toHaveCount(0);
  if (await isPhone(page))
    await expect(page.getByTestId('sheet-bin')).toHaveAttribute('data-height', 'half');
  else await expect(page.locator('aside.side--bin')).toBeVisible();
  // One compact row per part; defaults 470 Ω, red LED, 9 V; single-variant kinds show text.
  const value = (kind: string) => bin.locator(`.bin__entry[data-kind="${kind}"] .value`);
  await expect(value('resistor')).toHaveText('470 Ω');
  await expect(value('led')).toHaveText('Red');
  await expect(value('battery')).toHaveText('9 V');
  await expect(value('diode')).toHaveText('1N4001');
  const row = await bin.locator('.bin__entry[data-kind="resistor"]').boundingBox();
  expect(row?.height ?? 99).toBeLessThanOrEqual(48);
  // The row's icon is drawn in the chosen value: the LED's color, the resistor's four bands
  // (guidelines: Bin row); the menu itself shows text only.
  const icon = (kind: string) => bin.locator(`.bin__entry[data-kind="${kind}"] .part-icon`);
  await expect(icon('led').locator('path[fill="#ff3b3b"]')).toHaveCount(1);
  await expect(icon('resistor').locator('rect[width="2"]')).toHaveCount(4);
  await expect(value('resistor').locator('.vswatch')).toHaveCount(0);
  // Every part draws its own icon; printed values show on it (Phase 7a T17).
  await expect(bin.locator('.part-icon [data-fallback]')).toHaveCount(0);
  await expect(icon('capacitor-ceramic').locator('text')).toHaveText('104');
  await expect(icon('capacitor-electrolytic').locator('text')).toHaveText('100µ');
  await expect(icon('zener').locator('text')).toHaveText('5V1');
  await expect(icon('potentiometer').locator('text')).toHaveText('10k');
  await press(page, value('resistor'));
  const menu = page.getByTestId('value-menu');
  await expect(menu.getByRole('option')).toHaveCount(61);
  await expect(menu.getByRole('option', { selected: true })).toHaveText('470 Ω');
  await press(page, menu.locator('[data-def-id="resistor-4700"]'));
  await expect(menu).toHaveCount(0);
  await expect(value('resistor')).toHaveText('4.7 kΩ');
  await expect(bin.locator('.bin__entry[data-kind="resistor"]')).toHaveAttribute(
    'data-def-id',
    'resistor-4700',
  );
});

test('REQ-INT-001: value menus work from the keyboard', async ({ page }) => {
  await openApp(page);
  test.skip(await isPhone(page), 'keyboard path; touch is covered above');
  const bin = await openBin(page);
  const button = bin.locator('.bin__entry[data-kind="led"] .value');
  await button.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByTestId('value-menu');
  await expect(menu).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect(button).toHaveText('Green');
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(button).toHaveText('Green');
});

test('REQ-INT-002: search filters parts and preselects the matching variant', async ({ page }) => {
  await openApp(page);
  const bin = await openBin(page);
  const search = bin.getByRole('searchbox', { name: 'Search parts' });
  const kinds = () =>
    bin.locator('.bin__entry').evaluateAll((es) => es.map((e) => e.getAttribute('data-kind')));
  await search.fill('470');
  // The 470 nF and 470 µF capacitors match too (Phase 7a), in their own group after Passive.
  expect(await kinds()).toEqual(['resistor', 'capacitor-ceramic', 'capacitor-electrolytic']);
  await expect(bin.locator('.bin__entry[data-kind="resistor"] .value')).toHaveText('470 Ω');
  await search.fill('4.7k');
  await expect(bin.locator('.value')).toHaveText('4.7 kΩ');
  await search.fill('green');
  expect(await kinds()).toEqual(['led']);
  await expect(bin.locator('.value')).toHaveText('Green');
  await search.fill('BATT');
  expect(await kinds()).toEqual(['battery']);
  await search.fill('zzz');
  await expect(bin.getByText('No parts match')).toBeVisible();
});

test('REQ-INT-003, REQ-UI-007: part info shows the description and key values as rows', async ({
  page,
}) => {
  await openApp(page);
  const bin = await openBin(page);
  const entry = bin.locator('.bin__entry[data-kind="led"]');
  const pick = entry.locator('.bin__pick');
  const info = entry.getByTestId('part-info');
  if (await isPhone(page)) {
    await pick.scrollIntoViewIfNeeded();
    await longPress(page, await center(pick));
  } else {
    await pick.hover();
    await page.waitForTimeout(600);
  }
  const fv = info.locator('.row', { hasText: 'Forward voltage' });
  await expect(fv.locator('.row__value')).toHaveText('2 V at 20 mA');
  await expect(info.locator('ul, li')).toHaveCount(0);
  // The value keeps its unit on one line.
  const lines = await fv.locator('.row__value').evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    return new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size;
  });
  expect(lines).toBe(1);
  await expect(info).toContainText('Lights when current flows');
  // A long-press shows info instead of picking the part up.
  await expect(page.locator('svg.board')).not.toHaveAttribute('data-tool', 'placing');
  if (await isPhone(page)) await page.keyboard.press('Escape');
  else await page.mouse.move(5, 5);
  await expect(info).toHaveCount(0);
});
