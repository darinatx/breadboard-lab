import { expect, test } from '@playwright/test';

/** Runs in both the desktop and mobile-touch projects (ADR-008). */
test.describe('simulation worker', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dev/sim-harness.html');
    await expect(page.getByTestId('harness-status')).toHaveText('Ready');
  });

  test('REQ-SIM-014: R1 solved in the worker gives the LED current within 2% of 14.85 mA', async ({
    page,
  }) => {
    const s = await page.evaluate(() => window.simHarness.load('R1'));
    expect(s.status).toBe('ok');
    expect(Math.abs((s.parts['D1']?.current ?? 0) / (7 / 471.5) - 1)).toBeLessThan(0.02);
  });

  test('REQ-SIM-014: pressing the R9 button via setInput returns the updated current', async ({
    page,
  }) => {
    const released = await page.evaluate(() => window.simHarness.load('R9 released'));
    expect(Math.abs(released.parts['D1']?.current ?? 1)).toBeLessThan(1e-6);
    const pressed = await page.evaluate(() => window.simHarness.setInput('S1', 'pressed', true));
    expect(pressed.revision).toBeGreaterThan(released.revision);
    expect(Math.abs((pressed.parts['D1']?.current ?? 0) / (7 / 471.5) - 1)).toBeLessThan(0.02);
    expect(pressed.parts['D1']?.outputs['lit']).toBe(true);
  });

  test('REQ-SIM-014: a rejected input is reported and the worker keeps answering', async ({
    page,
  }) => {
    await page.evaluate(() => window.simHarness.load('R1'));
    await page.evaluate(() => window.simHarness.setInput('R1', 'pressed', true));
    const events = await page.evaluate(() => window.simHarness.events());
    expect(events.some((e) => e.type === 'error')).toBe(true);
    const again = await page.evaluate(() => window.simHarness.load('R6'));
    expect(again.status).toBe('ok');
  });
});
