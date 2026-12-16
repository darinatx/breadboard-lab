import { expect, test, type Page } from '@playwright/test';
import { circuit } from '../../src/circuit/builder.ts';
import { openApp } from './helpers/board.ts';
import { loadCircuit, press, selectPart, setRunning } from './helpers/build.ts';

const noResistor = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
  .part('LED1', 'led-red', { anode: 'top+:30', cathode: 'top-:30' })
  .build();

const shorted = circuit()
  .part('B1', 'battery-9v', { '+': 'top+:20', '-': 'top-:20' })
  .wire('top+:30', 'top-:30')
  .build();

interface Hook {
  __bbl: {
    editor: { doc: { value: { parts: Record<string, { label: string }> } } };
    sim: {
      snapshot: {
        value: {
          parts: Record<
            string,
            { damage?: { kind: string }; outputs: Record<string, number | boolean> }
          >;
        } | null;
      };
    };
  };
}
const reading = (page: Page, id: string) =>
  page.evaluate((x) => (window as unknown as Hook).__bbl.sim.snapshot.value?.parts[x] ?? null, id);
const idOf = (page: Page, label: string) =>
  page.evaluate(
    (l) =>
      Object.entries((window as unknown as Hook).__bbl.editor.doc.value.parts).find(
        ([, p]) => p.label === l,
      )?.[0] ?? '',
    label,
  );

test('REQ-FAIL-004, REQ-FAIL-014, REQ-FAIL-015: an LED without a resistor burns out; the card explains; Replace, then Undo', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, noResistor);
  await setRunning(page, true);
  const card = page.getByTestId('failure-card');
  await expect(card).toBeVisible();
  await expect(card.getByTestId('failure-headline')).toHaveText('LED1 burned out.');
  await expect(card.getByTestId('failure-numbers')).toContainText('times its 20 mA limit');
  await expect(card.getByTestId('failure-cause')).toContainText("battery's own 1.5 Ω");
  await expect(card.getByTestId('failure-fix')).toHaveText(
    'Add a resistor in series: 470 Ω gives about 15 mA.',
  );
  await expect.poll(async () => (await reading(page, 'LED1'))?.damage?.kind).toBe('burned-out');

  await press(page, card.getByRole('button', { name: 'Replace' }));
  await expect(card).toBeHidden();
  const fresh = await idOf(page, 'LED1');
  expect(fresh).not.toBe('LED1');
  // Replace stopped the simulation, so the new LED is not powered into the same fault.
  await expect(page.locator('svg.board')).toHaveAttribute('data-running', 'false');
  await page.waitForTimeout(300);
  await expect(page.getByTestId('failure-card')).toHaveCount(0);

  // Undo brings the original, still damaged.
  await press(page, page.locator('button[aria-label="Undo"]:visible'));
  await expect.poll(() => idOf(page, 'LED1')).toBe('LED1');
  await setRunning(page, true);
  await expect.poll(async () => (await reading(page, 'LED1'))?.damage?.kind).toBe('burned-out');
});

test('REQ-FAIL-008, REQ-FAIL-014: a wire across the battery overheats it and the card explains the short', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, shorted);
  await setRunning(page, true);
  const card = page.getByTestId('failure-card');
  await expect(card.getByTestId('failure-headline')).toHaveText('Battery B1 overheated.');
  await expect(card.getByTestId('failure-cause')).toContainText('9 V ÷ 1.5 Ω ≈ 6 A');
});

test('REQ-UI-007: the failure card has a red stripe, a plain headline and a "How to fix" heading', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, noResistor);
  await setRunning(page, true);
  const card = page.getByTestId('failure-card');
  await expect(card).toBeVisible();
  const style = await card.evaluate((el) => {
    const c = getComputedStyle(el);
    const phone = el.classList.contains('failure-card--sheet');
    const stripe = phone ? c.borderTopColor : c.borderLeftColor;
    const width = phone ? c.borderTopWidth : c.borderLeftWidth;
    const root = getComputedStyle(document.documentElement);
    const probe = document.createElement('i');
    probe.style.color = root.getPropertyValue('--danger');
    document.body.append(probe);
    const danger = getComputedStyle(probe).color;
    probe.remove();
    const headline = getComputedStyle(el.querySelector('[data-testid="failure-headline"]')!).color;
    return { stripe, width, danger, headline, fg: getComputedStyle(el).color };
  });
  expect(style.stripe).toBe(style.danger);
  expect(style.width).toBe('4px');
  expect(style.headline).toBe(style.fg);
  await expect(card.getByRole('heading', { name: 'How to fix' })).toBeVisible();
});

test('REQ-FAIL-016: with permanent damage off the card says "would have" and the LED keeps lighting', async ({
  page,
}) => {
  await openApp(page);
  await press(page, page.getByRole('button', { name: 'Settings' }));
  const toggle = page.getByRole('switch', { name: /Permanent damage/ });
  await press(page, toggle);
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await press(page, page.getByRole('button', { name: 'Close settings' }));
  await loadCircuit(page, noResistor);
  await setRunning(page, true);
  await expect(page.getByTestId('failure-headline').first()).toContainText(
    'LED1 would have burned out.',
  );
  await expect.poll(async () => (await reading(page, 'LED1'))?.outputs['lit']).toBe(true);
  expect((await reading(page, 'LED1'))?.damage).toBeUndefined();
  // The setting is remembered.
  await page.reload();
  await press(page, page.getByRole('button', { name: 'Settings' }));
  await expect(page.getByRole('switch', { name: /Permanent damage/ })).toHaveAttribute(
    'aria-checked',
    'false',
  );
});

test('REQ-FAIL-012, REQ-FAIL-015: a damaged part shows Burned out and Replace in the inspector', async ({
  page,
}) => {
  await openApp(page);
  await loadCircuit(page, noResistor);
  await setRunning(page, true);
  await press(page, page.getByTestId('failure-card').getByRole('button', { name: 'Close' }));
  await setRunning(page, false);
  await selectPart(page, 'LED1');
  const phone = (await page.evaluate(() => window.innerWidth)) < 600;
  if (phone)
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Inspect' }),
    );
  const insp = page.locator('[data-testid="inspector"]:visible');
  await expect(insp.getByTestId('inspector-damage')).toHaveText('Burned out');
  await expect(insp.getByTestId('inspector-damage-effect')).toHaveText(
    'It no longer conducts, so the circuit is open here.',
  );
  // One full-width action: Replace spans the panel instead of sitting beside a label.
  const replace = insp.getByRole('button', { name: 'Replace' });
  const [r, i] = await Promise.all([replace.boundingBox(), insp.boundingBox()]);
  expect((r?.width ?? 0) / (i?.width ?? 1)).toBeGreaterThan(0.9);
  await press(page, replace);
  await expect.poll(() => idOf(page, 'LED1')).not.toBe('LED1');
});
