import type { Page } from '@playwright/test';

/**
 * Opens the app in the Sandbox (it starts on the lesson list otherwise) with the controls tip
 * already dismissed (unless asked otherwise).
 */
export async function openApp(page: Page, opts: { keepTip?: boolean } = {}) {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('bbl.e2e.started')) {
      sessionStorage.setItem('bbl.e2e.started', '1');
      localStorage.setItem('bbl.screen.last', 'sandbox');
    }
  });
  if (!opts.keepTip) {
    await page.addInitScript(() => localStorage.setItem('bbl.tip.controls.dismissed', '1'));
  }
  await page.goto('/');
  await page.locator('[data-hole="a1"]').waitFor();
}

/** Center of a hole in page (CSS px) coordinates. */
export async function holeCenter(page: Page, key: string) {
  const box = await page.locator(`[data-hole="${key}"]`).boundingBox();
  if (!box) throw new Error(`hole ${key} not visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function highlighted(page: Page): Promise<string[]> {
  const keys = await page
    .locator('[data-highlight-hole]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-highlight-hole') ?? ''));
  return keys.sort();
}

export async function boardAreaBox(page: Page) {
  const box = await page.getByTestId('board-area').boundingBox();
  if (!box) throw new Error('no board area');
  return box;
}

/** Zoom level relative to fit, read from the SVG. */
export async function zoomScale(page: Page): Promise<number> {
  return Number(await page.locator('svg.board').getAttribute('data-zoom'));
}
