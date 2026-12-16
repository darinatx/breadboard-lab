import { describe, expect, it } from 'vitest';
import { fit, toScreen } from '../render/viewport.ts';
import { createAppStore, TIP_DISMISSED_KEY } from './appStore.ts';

const memoryStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};

describe('app store', () => {
  it('REQ-BB-011: the first area size fits the board; resizes refit until the player navigates', () => {
    const s = createAppStore();
    s.setArea({ w: 1280, h: 752 });
    expect(s.viewport.value).toEqual(fit({ w: 1280, h: 752 }));
    s.setArea({ w: 900, h: 700 });
    expect(s.viewport.value).toEqual(fit({ w: 900, h: 700 }));
    s.zoomBy(2);
    expect(s.hasNavigated.value).toBe(true);
    s.setArea({ w: 1000, h: 700 });
    expect(s.viewport.value).not.toEqual(fit({ w: 1000, h: 700 }));
    s.fitView();
    expect(s.viewport.value).toEqual(fit({ w: 1000, h: 700 }));
  });

  it('REQ-BB-011: a side panel opening keeps the zoom and the board still on screen', () => {
    const s = createAppStore();
    s.setArea({ w: 505, h: 612 }, { left: 0, top: 56, windowResized: true });
    s.interacted();
    const p = { x: 10, y: 12 };
    const before = s.viewport.value;
    const at0 = toScreen(before, p);
    // Parts opens on the left: the area is narrower and starts 240 px further right.
    s.setArea({ w: 265, h: 612 }, { left: 240, top: 56, windowResized: false });
    const after = s.viewport.value;
    expect(after.scale).toBe(before.scale);
    expect(after.rotation).toBe(before.rotation);
    const at1 = toScreen(after, p);
    expect(at1.x + 240).toBeCloseTo(at0.x);
    expect(at1.y).toBeCloseTo(at0.y);
  });

  it('REQ-BB-011: a panel that opens with a new view gets the view fitted to the area left', () => {
    const s = createAppStore();
    s.setArea({ w: 505, h: 612 }, { left: 0, top: 56, windowResized: true });
    s.interacted();
    s.fitView(); // a new view: pending until the player next interacts
    s.setArea({ w: 265, h: 612 }, { left: 240, top: 56, windowResized: false });
    expect(s.viewport.value).toEqual(fit({ w: 265, h: 612 }));
  });

  it('REQ-BB-010: toggling split rails changes which holes highlight together', () => {
    const s = createAppStore();
    s.setHover('top+:3');
    expect(s.highlightedHoles.value).toHaveLength(50);
    s.setSplitRails(true);
    expect(s.highlightedHoles.value).toHaveLength(25);
    s.setHover(null);
    expect(s.highlightedHoles.value).toHaveLength(0);
  });

  it('REQ-BB-019: dismissing the tip is remembered across store instances', () => {
    const storage = memoryStorage();
    const a = createAppStore(storage);
    expect(a.tipOpen.value).toBe(true);
    a.dismissTip();
    expect(storage.getItem(TIP_DISMISSED_KEY)).toBe('1');
    const b = createAppStore(storage);
    expect(b.tipOpen.value).toBe(false);
    b.openTip();
    expect(b.tipOpen.value).toBe(true);
  });

  it('REQ-UI-005: one panel at a time; closing Help on first visit is remembered', () => {
    const storage = memoryStorage();
    const s = createAppStore(storage);
    expect(s.panel.value).toBe('help');
    s.openPanel('settings');
    expect(s.panel.value).toBe('settings');
    expect(s.tipOpen.value).toBe(false);
    expect(storage.getItem(TIP_DISMISSED_KEY)).toBe('1');
    s.openPanel('help');
    expect(s.settingsOpen.value).toBe(false);
    s.openPanel(null);
    expect(s.panel.value).toBeNull();
  });

  it('REQ-UI-005: a phone sheet and a panel never show together', () => {
    const s = createAppStore(memoryStorage());
    s.openPanel('settings');
    s.editor.openSheet('bin');
    expect(s.panel.value).toBeNull();
    s.openPanel('help');
    expect(s.editor.sheet.value).toBeNull();
  });

  it('REQ-BB-019: a touch device keeps touch wording even if wheel events arrive', () => {
    const s = createAppStore();
    s.setDetectedInput('touch');
    s.setDetectedInput('mouse');
    expect(s.detectedInput.value).toBe('touch');
  });
});
