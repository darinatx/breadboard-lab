import { expect, test, type Locator, type Page } from '@playwright/test';
import { openApp } from './helpers/board.ts';
import { chooseVariant, openBin, press } from './helpers/build.ts';

/** Guidelines: Bin row. Every row's last item ends at least --space-3 inside the panel or sheet. */
const MARGIN = 12;

/**
 * Each row's kind, fit level and how far its last item ends inside the panel's or sheet's edge,
 * at its own level and at each smaller level (so a tight row can be shown to need it).
 */
async function rows(bin: Locator) {
  return bin.evaluate((b) => {
    const panel = b.parentElement as HTMLElement;
    const inner = panel.getBoundingClientRect().left + panel.clientLeft + panel.clientWidth;
    return [...b.querySelectorAll<HTMLElement>('.bin__entry')].map((e) => {
      const kids = [...e.children].filter((c) => !c.classList.contains('bin__popover'));
      const margin = () =>
        Math.round((inner - Math.max(...kids.map((c) => c.getBoundingClientRect().right))) * 10) /
        10;
      const fit = e.dataset['fit'] ?? '';
      const at: number[] = [];
      for (let l = 0; l <= Number(fit); l++) {
        e.dataset['fit'] = String(l);
        at.push(margin());
      }
      e.dataset['fit'] = fit;
      // The two-line form: where the name and the value's text sit, and the name's size.
      const name = e.querySelector<HTMLElement>('.bin__name')!;
      const pick = e.querySelector<HTMLElement>('.bin__pick')!;
      const text = e.querySelector<HTMLElement>('.value__text');
      const fixed = e.querySelector<HTMLElement>('.value--fixed');
      // A fixed value is a span with no text box of its own: its text starts inside its padding.
      const valueLeft = text
        ? text.getBoundingClientRect().left
        : fixed
          ? fixed.getBoundingClientRect().left +
            fixed.clientLeft +
            parseFloat(getComputedStyle(fixed).paddingLeft)
          : null;
      const value = text ?? fixed;
      const nr = name.getBoundingClientRect();
      const lines = {
        nameLeft: nr.left,
        nameSize: getComputedStyle(name).fontSize,
        pickBottom: pick.getBoundingClientRect().bottom,
        pickHeight: pick.getBoundingClientRect().height,
        valueLeft,
        valueTop: value?.getBoundingClientRect().top ?? null,
      };
      return { kind: e.dataset['kind'] ?? '', fit, margin: margin(), at, lines };
    });
  });
}

/** Every value in a row's value menu, read from the menu itself. */
async function variants(page: Page, row: Locator): Promise<string[]> {
  await press(page, row.locator('button.value'));
  const menu = page.getByTestId('value-menu');
  const ids = await menu
    .getByRole('option')
    .evaluateAll((os) => os.map((o) => o.getAttribute('data-def-id') ?? ''));
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  return ids;
}

const SIZES = [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
  { width: 360, height: 640 },
];

for (const size of SIZES) {
  test(`REQ-INT-001, REQ-INT-003, REQ-UI-011: at ${size.width}×${size.height} every bin row ends ${MARGIN} px inside, for every capacitor value`, async ({
    page,
  }) => {
    test.skip(
      size.width < 600 && test.info().project.name === 'desktop',
      'below 600 px the bin is the phone sheet, opened and driven by touch',
    );
    await page.setViewportSize(size);
    await openApp(page);
    const bin = await openBin(page);
    const tight: string[] = [];
    const check = async (label: string) => {
      const rs = await rows(bin);
      expect(rs.length, label).toBe(15);
      for (const r of rs) expect(r.margin, `${label}: ${r.kind}`).toBeGreaterThanOrEqual(MARGIN);
      // Only rows that need it are tight: each smaller level is taken only when the one
      // before it would end less than the margin inside.
      for (const r of rs) {
        expect(['0', '1', '2', '3'], `${label}: ${r.kind}`).toContain(r.fit);
        for (const m of r.at.slice(0, -1)) expect(m, `${label}: ${r.kind}`).toBeLessThan(MARGIN);
        // Two lines at full size: the value's text starts under the name, below the name's
        // full-height pick (guidelines: Bin row).
        if (r.fit === '3') {
          const l = r.lines;
          expect(l.nameSize, `${label}: ${r.kind}`).toBe('14px');
          expect(l.valueTop!, `${label}: ${r.kind}`).toBeGreaterThanOrEqual(l.pickBottom - 0.5);
          expect(Math.abs(l.valueLeft! - l.nameLeft), `${label}: ${r.kind}`).toBeLessThanOrEqual(1);
          expect(l.pickHeight, `${label}: ${r.kind}`).toBeGreaterThanOrEqual(32);
        }
      }
      const t = rs.filter((r) => r.fit !== '0');
      if (t.length > 0)
        tight.push(`${label}: ${t.map((r) => `${r.kind}@${r.fit} ${r.margin}`).join(', ')}`);
      return rs;
    };
    const first = await check('defaults');
    expect(first.find((r) => r.kind === 'resistor')?.fit).toBe('0');
    for (const kind of ['capacitor-ceramic', 'capacitor-electrolytic']) {
      const row = bin.locator(`.bin__entry[data-kind="${kind}"]`);
      const ids = await variants(page, row);
      expect(ids.length).toBeGreaterThan(10);
      for (const id of ids) {
        await chooseVariant(page, row, id);
        await expect(row).toHaveAttribute('data-def-id', id);
        await check(id);
      }
    }
    test.info().annotations.push({ type: 'tight rows', description: tight.join(' | ') });
    // Rows under Capacitors use the short names; the full names stay in their accessible names.
    const cer = bin.locator('.bin__entry[data-kind="capacitor-ceramic"]');
    await expect(cer.locator('.bin__name')).toHaveText('Ceramic');
    await expect(cer.locator('button.value')).toHaveAccessibleName(/^Ceramic capacitor value:/);
    await expect(
      bin.locator('.bin__entry[data-kind="capacitor-electrolytic"] .bin__name'),
    ).toHaveText('Electrolytic');
  });
}
