import { expect, test } from '@playwright/test';
import { holeCenter, openApp } from './helpers/board.ts';
import {
  center,
  doc,
  dragTo,
  isPhone,
  press,
  selectWire,
  TOUCH_OFFSET_PX,
  visibleButton,
  wire,
} from './helpers/build.ts';
import { Touch } from './helpers/touch.ts';

const wires = async (page: import('@playwright/test').Page) =>
  Object.values((await doc(page)).wires);

test('REQ-INT-012: wire by two taps and by dragging; wire mode stays on; same or used holes refused', async ({
  page,
}) => {
  await openApp(page);
  await wire(page, 'c20', 'c25');
  expect((await wires(page)).map((w) => [w.from, w.to])).toEqual([['c20', 'c25']]);
  const mode = visibleButton(page, 'wire-mode');
  await press(page, mode);
  await expect(mode).toHaveAttribute('aria-pressed', 'true');
  // Drag from a free hole; a rubber band follows the pointer.
  const a = await holeCenter(page, 'd30');
  const b = await holeCenter(page, 'd35');
  if (await isPhone(page)) {
    const touch = await Touch.attach(page);
    await touch.start([{ ...a, id: 1 }]);
    for (let i = 1; i <= 10; i++) {
      await touch.move([
        {
          x: a.x + ((b.x - a.x) * i) / 10,
          y: a.y + ((b.y + TOUCH_OFFSET_PX - a.y) * i) / 10,
          id: 1,
        },
      ]);
    }
    await expect(page.locator('.wire--ghost')).toHaveCount(1);
    await touch.end();
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++)
      await page.mouse.move(a.x + ((b.x - a.x) * i) / 10, a.y + ((b.y - a.y) * i) / 10);
    await expect(page.locator('.wire--ghost')).toHaveCount(1);
    await page.mouse.up();
  }
  await expect.poll(async () => (await wires(page)).length).toBe(2);
  expect((await wires(page))[1]).toMatchObject({ from: 'd30', to: 'd35' });
  await expect(mode).toHaveAttribute('aria-pressed', 'true');
  // A second wire into a used hole isn't created.
  const before = (await wires(page)).length;
  const tap = async (h: string) => {
    const p = await holeCenter(page, h);
    if (await isPhone(page)) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
  };
  await tap('e40');
  await tap('d35');
  expect((await wires(page)).length).toBe(before);
  await press(page, mode);
  await expect(mode).toHaveAttribute('aria-pressed', 'false');
});

test('REQ-INT-013: rail wires default red and black; a selected wire can be recolored and undone', async ({
  page,
}) => {
  await openApp(page);
  await wire(page, 'top+:20', 'a30');
  await wire(page, 'top-:22', 'a35');
  await wire(page, 'c40', 'c45');
  expect((await wires(page)).map((w) => w.color)).toEqual(['red', 'black', 'green']);
  const id = (await wires(page))[2]?.id ?? '';
  await selectWire(page, id);
  if (await isPhone(page))
    await press(
      page,
      page.getByRole('toolbar', { name: 'Selected item' }).getByRole('button', { name: 'Color' }),
    );
  await press(
    page,
    page.locator('[data-testid="inspector"]:visible').getByRole('radio', { name: 'purple' }),
  );
  await expect.poll(async () => (await wires(page))[2]?.color).toBe('purple');
  if (await isPhone(page)) await press(page, page.getByRole('button', { name: 'Close inspector' }));
  await press(page, page.locator('button[aria-label="Undo"]:visible'));
  await expect.poll(async () => (await wires(page))[2]?.color).toBe('green');
});

test('REQ-INT-014: dragging a selected wire end moves it to another free hole', async ({
  page,
}) => {
  await openApp(page);
  await wire(page, 'c40', 'c45');
  const id = (await wires(page))[0]?.id ?? '';
  await selectWire(page, id);
  const end = await center(page.locator(`[data-wire-id="${id}"] [data-region="end:to"]`));
  await dragTo(page, end, await holeCenter(page, 'c48'));
  await expect.poll(async () => (await wires(page))[0]?.to).toBe('c48');
});
