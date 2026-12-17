import type { CDPSession, Page } from '@playwright/test';

/**
 * Multi-touch via the Chrome DevTools Protocol, since Playwright only offers tap()
 * (design §10). Chromium projects only.
 */
export class Touch {
  private readonly cdp: CDPSession;
  private constructor(cdp: CDPSession) {
    this.cdp = cdp;
  }

  static async attach(page: Page): Promise<Touch> {
    return new Touch(await page.context().newCDPSession(page));
  }

  private send(
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    points: { x: number; y: number; id: number }[],
  ) {
    return this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p) => ({
        x: p.x,
        y: p.y,
        id: p.id,
        radiusX: 1,
        radiusY: 1,
        force: 1,
      })),
    });
  }

  start(points: { x: number; y: number; id: number }[]) {
    return this.send('touchStart', points);
  }
  move(points: { x: number; y: number; id: number }[]) {
    return this.send('touchMove', points);
  }
  end(points: { x: number; y: number; id: number }[] = []) {
    return this.send('touchEnd', points);
  }

  /** One-finger drag in `steps` moves. */
  async drag(from: { x: number; y: number }, to: { x: number; y: number }, steps = 8) {
    await this.start([{ ...from, id: 1 }]);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      await this.move([
        { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, id: 1 },
      ]);
    }
    // Hold still at the drop point before lifting, as a finger does. Lifting mid-move makes
    // Chromium on Linux start a fling, and the next tap only stops the fling: no click.
    await new Promise((r) => setTimeout(r, 120));
    await this.move([{ ...to, id: 1 }]);
    await this.end();
  }
}
