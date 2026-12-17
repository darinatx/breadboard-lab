import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import { doc, loadCircuit, press } from './helpers/build.ts';

const r1 = circuit().part('R1', 'resistor-470', { '1': 'a10', '2': 'a14' }).build();

async function menu(page: Page, item: string) {
  await press(page, page.getByTestId('circuit-menu'));
  await press(page, page.getByTestId(`menu-${item}`));
}

const rows = (page: Page) =>
  page
    .getByTestId('circuits-list')
    .locator('.circuits__row')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-circuit')));

test('REQ-SAVE-001: the Sandbox keeps the circuit through a reload', async ({ page }) => {
  await openApp(page);
  await loadCircuit(page, r1);
  await page.waitForTimeout(400); // the autosave waits 300 ms after the last edit
  await page.reload();
  await page.locator('[data-hole="a1"]').waitFor();
  await expect(page.locator('[data-part-id="R1"]')).toHaveCount(1);
  await expect(page.getByTestId('bar-title')).toHaveText('Circuit 1');
});

test('REQ-SAVE-002: My circuits: new, open, rename, delete with Undo', async ({ page }) => {
  await openApp(page);
  await loadCircuit(page, r1);
  await menu(page, 'new');
  await expect(page.getByTestId('bar-title')).toHaveText('Circuit 2');
  expect(Object.keys((await doc(page)).parts)).toEqual([]);

  await menu(page, 'rename');
  await page.getByTestId('rename-field').fill('Blinker');
  await press(page, page.getByTestId('rename-save'));
  await expect(page.getByTestId('bar-title')).toHaveText('Blinker');

  await menu(page, 'my-circuits');
  await expect.poll(() => rows(page)).toEqual(['Blinker', 'Circuit 1']);
  await press(page, page.getByRole('button', { name: /^Circuit 1/ }));
  await expect(page.getByTestId('bar-title')).toHaveText('Circuit 1');
  await expect(page.locator('[data-part-id="R1"]')).toHaveCount(1);

  await menu(page, 'my-circuits');
  await press(page, page.getByRole('button', { name: 'More for Blinker' }));
  await press(page, page.getByRole('menuitem', { name: 'Delete' }));
  await press(
    page,
    page.getByTestId('confirm-dialog').getByRole('button', { name: 'Delete', exact: true }),
  );
  await expect.poll(() => rows(page)).toEqual(['Circuit 1']);
  await expect(page.getByTestId('toast')).toContainText('Deleted Blinker');
  await press(page, page.getByTestId('toast-action'));
  await expect(page.getByTestId('toast')).not.toContainText('Deleted');
  if (!(await page.getByTestId('circuits-list').isVisible())) await menu(page, 'my-circuits');
  await expect.poll(() => rows(page)).toEqual(expect.arrayContaining(['Blinker', 'Circuit 1']));
});

test('REQ-SAVE-006, REQ-SAVE-007: export a file and import it back; a bad file is refused', async ({
  page,
}, info) => {
  await openApp(page);
  await loadCircuit(page, r1);
  const download = page.waitForEvent('download');
  await menu(page, 'export');
  const file = await download;
  expect(file.suggestedFilename()).toBe('Circuit 1.breadboard.json');
  const path = info.outputPath('circuit.json');
  await file.saveAs(path);
  const text = await readFile(path, 'utf8');
  expect(JSON.parse(text)).toMatchObject({ format: 'breadboard-lab-circuit', version: 2 });

  const chooser = page.waitForEvent('filechooser');
  await menu(page, 'import');
  await (await chooser).setFiles(path);
  await expect(page.getByTestId('bar-title')).toHaveText('Circuit 1 (2)');
  await expect(page.locator('[data-part-id="R1"]')).toHaveCount(1);

  const bad = page.waitForEvent('filechooser');
  await menu(page, 'import');
  await (
    await bad
  ).setFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hi":1}') });
  await expect(page.getByTestId('circuit-error')).toContainText("isn't a Breadboard Lab circuit");
  await press(page, page.getByTestId('circuit-error').getByRole('button', { name: 'OK' }));
  await expect(page.getByTestId('bar-title')).toHaveText('Circuit 1 (2)');
});
