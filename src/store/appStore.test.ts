import { describe, expect, it } from 'vitest';
import { BOARD_BOUNDS } from '../board/geometry.ts';
import { circuit } from '../circuit/builder.ts';
import { holePoint } from '../circuit/geometry.ts';
import { circuitBoxes } from '../render/layout.ts';
import { cardBox, fit, toScreen, type Card, type Size, type Viewport } from '../render/viewport.ts';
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

  it('REQ-BB-011, REQ-UI-008: Fit frames each part and wire drawn off the board as drawn', () => {
    const s = createAppStore();
    s.setArea({ w: 375, h: 700 });
    // On-board parts leave the scene the board itself.
    s.editor.resetDocument(
      circuit().part('R1', 'resistor-100', { '1': 'c10', '2': 'c14' }).build(),
    );
    expect(s.scene.value).toEqual(BOARD_BOUNDS);
    // A bench supply on the top rails at column 3: its 6 × 3.6 body, 3 units out, with 0.1 for
    // its outline's stroke, and its pins.
    const d = circuit()
      .part('PS1', 'bench-supply-15v', { '+': 'top+:3', '-': 'top-:3' })
      .wire('a20', 'a24')
      .build();
    d.wires['W1']!.bendPoints = [{ x: 22, y: 24 }]; // a hand bend below the board
    s.editor.resetDocument(d);
    const scene = s.scene.value;
    const box = scene.items?.find((r) => r.minY < BOARD_BOUNDS.minY);
    expect(box?.minX).toBeCloseTo(1.9, 9);
    expect(box?.maxX).toBeCloseTo(8.1, 9);
    expect(box?.minY).toBeCloseTo(-4.9, 9);
    expect(box?.maxY).toBeCloseTo(1, 9);
    expect(scene.minY).toBeCloseTo(-4.9, 9);
    expect(scene.maxY).toBeGreaterThanOrEqual(24);
    // Not yet navigated: the view follows the scene and is its fit.
    expect(s.viewport.value).toEqual(fit({ w: 375, h: 700 }, undefined, scene));
  });

  describe('the board slides clear of instrument cards (Phase 7a design §2, T17)', () => {
    // The exit review's RC circuit, at the 1280 × 800 board area.
    const area = { w: 1040, h: 744 };
    const rc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:3', '-': 'top-:3' })
      .wire('top+:5', 'j5')
      .part('S1', 'slide-switch-spdt', { a: 'f5', common: 'f6', b: 'f7' })
      .wire('top-:7', 'j7')
      .part('R1', 'resistor-1000', { '1': 'i6', '2': 'i12' })
      .part('C1', 'cap-elec-100u', { '+': 'h12', '-': 'h14' })
      .wire('j14', 'top-:14')
      .build();
    const setup = (size: Size = area, doc = rc) => {
      const s = createAppStore();
      s.setArea(size);
      s.editor.resetDocument(doc);
      return s;
    };
    type Store = ReturnType<typeof setup>;
    /** The smallest gap, px, between any box of the circuit (with placed probes) and a card. */
    const clearance = (s: Store, card: Card, meter = 268) => {
      const sc = s.scope.state.value;
      const boxes = circuitBoxes(s.editor.doc.value, s.catalog, [
        ['ch1', sc.channels[0].probe],
        ['ch2', sc.channels[1].probe],
      ]);
      const k = cardBox(s.area.value, card, { meter });
      return Math.min(
        ...boxes.map((r) => {
          const a = toScreen(s.viewport.value, { x: r.minX, y: r.minY });
          const b = toScreen(s.viewport.value, { x: r.maxX, y: r.maxY });
          const box = {
            minX: Math.min(a.x, b.x),
            maxX: Math.max(a.x, b.x),
            minY: Math.min(a.y, b.y),
            maxY: Math.max(a.y, b.y),
          };
          return Math.max(
            k.minX - box.maxX,
            box.minX - k.maxX,
            k.minY - box.maxY,
            box.minY - k.maxY,
          );
        }),
      );
    };
    const same = (a: Viewport, b: Viewport) => {
      expect(a.scale).toBeCloseTo(b.scale, 9);
      expect(a.tx).toBeCloseTo(b.tx, 6);
      expect(a.ty).toBeCloseTo(b.ty, 6);
    };

    it('REQ-INS-021, REQ-UI-008, REQ-BB-011: opening the Scope card slides an unmoved view at the same scale until the circuit and its probe clips clear it; closing slides it back', () => {
      const s = setup();
      const before = s.viewport.value;
      same(before, fit(area, undefined, s.scene.value));
      expect(clearance(s, 'scope')).toBeLessThan(0); // under the card
      s.scope.open();
      s.scope.setProbe('ch1', 'g12');
      s.scope.setProbe('ch2', 'g6');
      s.fitView(); // probes placed: Fit counts their clips
      expect(s.openCards.value).toEqual(['scope']);
      expect(s.viewport.value.scale).toBe(before.scale);
      expect(clearance(s, 'scope')).toBeGreaterThanOrEqual(16 - 1e-6);
      expect(s.hasNavigated.value).toBe(false);
      s.scope.close();
      same(s.viewport.value, before);
    });

    it('REQ-INS-021, REQ-BB-011, REQ-BB-012: Fit with the card open is Fit, slid; zoom limits stay as they were', () => {
      const s = setup();
      const fitted = s.viewport.value.scale;
      s.scope.open();
      s.zoomBy(2);
      s.fitView();
      expect(s.viewport.value.scale).toBe(fitted);
      expect(clearance(s, 'scope')).toBeGreaterThanOrEqual(16 - 1e-6);
      // Zooming out stops at the same Fit as without the card.
      s.zoomBy(0.5);
      expect(s.viewport.value.scale).toBe(fitted);
    });

    it('REQ-INS-021, REQ-BB-011: a view the player moved slides clear when the card opens and stays put when it closes', () => {
      const s = setup();
      s.panView(10, 20);
      const panned = s.viewport.value;
      s.scope.open();
      expect(s.viewport.value.scale).toBe(panned.scale);
      expect(s.viewport.value.ty).toBeCloseTo(panned.ty, 9);
      expect(clearance(s, 'scope')).toBeGreaterThanOrEqual(16 - 1e-6);
      expect(s.hasNavigated.value).toBe(true);
      const slid = s.viewport.value;
      s.scope.close();
      expect(s.viewport.value).toEqual(slid);
    });

    it('REQ-INS-005: the Meter card, and the Scope and Meter cards together, slide the circuit clear of both', () => {
      // An RC circuit at the right end of the lower half, where the meter card opens.
      const right = circuit()
        .part('B1', 'battery-9v', { '+': 'bottom+:50', '-': 'bottom-:50' })
        .part('R1', 'resistor-1000', { '1': 'b52', '2': 'b58' })
        .part('C1', 'cap-elec-100u', { '+': 'c58', '-': 'c60' })
        .wire('a60', 'bottom-:48')
        .build();
      const s = setup(area, right);
      const scale = s.viewport.value.scale;
      expect(clearance(s, 'meter')).toBeLessThan(0);
      s.editor.setMeterMode('V');
      expect(s.openCards.value).toEqual(['meter']);
      expect(s.viewport.value.scale).toBe(scale);
      expect(clearance(s, 'meter')).toBeGreaterThanOrEqual(16 - 1e-6);
      // A taller card (as measured, e.g. with the blown-fuse note) counts when it next opens.
      s.editor.setMeterMode('off');
      s.meterCardHeight.value = 362;
      s.editor.setMeterMode('V');
      expect(clearance(s, 'meter', 362)).toBeGreaterThanOrEqual(16 - 1e-6);
      s.scope.open();
      expect(s.openCards.value).toEqual(['scope', 'meter']);
      expect(clearance(s, 'meter', 362)).toBeGreaterThanOrEqual(16 - 1e-6);
      expect(clearance(s, 'scope')).toBeGreaterThanOrEqual(16 - 1e-6);
    });

    it('REQ-INS-005: the Meter card measured taller just after it opens slides the board again, until the player acts', () => {
      const right = circuit()
        .part('B1', 'battery-9v', { '+': 'bottom+:50', '-': 'bottom-:50' })
        .part('R1', 'resistor-1000', { '1': 'b52', '2': 'b58' })
        .build();
      const s = setup(area, right);
      s.editor.setMeterMode('V');
      expect(clearance(s, 'meter')).toBeGreaterThanOrEqual(16 - 1e-6);
      s.meterCardHeight.value = 330; // App's first measurement, e.g. touch-sized controls
      expect(clearance(s, 'meter', 330)).toBeGreaterThanOrEqual(16 - 1e-6);
      s.interacted();
      const settled = s.viewport.value;
      s.meterCardHeight.value = 362; // later growth (a blown fuse) leaves the view alone
      expect(s.viewport.value).toEqual(settled);
    });

    it('REQ-INS-005, REQ-LES-021: in a lesson the step’s marked holes clear the Meter card too, so it stays at the bottom-right', () => {
      // Lesson 2.1 at an 800 px board area: the + rail's marked hole is under the meter's place.
      const size = { w: 800, h: 744 };
      const s = createAppStore();
      s.setArea(size);
      s.lessons.setUnlockAll(true);
      expect(s.lessons.openLesson('ch2-01-measuring-volts')).toBe(true);
      s.lessons.closeIntro();
      const scale = s.viewport.value.scale;
      // Opening the meter completes the first objective; the next one marks the rail holes.
      s.editor.setMeterMode('V');
      const holes = s.lessons.marks.value.holes;
      expect(holes).toEqual(['bottom+:5', 'bottom-:5']);
      expect(s.viewport.value.scale).toBe(scale);
      const k = cardBox(size, 'meter');
      for (const h of holes) {
        const p = toScreen(s.viewport.value, holePoint(h)!);
        const gap = Math.max(k.minX - p.x, p.x - k.maxX, k.minY - p.y, p.y - k.maxY);
        expect(gap, h).toBeGreaterThanOrEqual(16);
      }
    });

    it('REQ-INS-021: below 700 px the Instruments card slides the turned board the same way', () => {
      const narrow = { w: 690, h: 744 };
      const s = setup(narrow);
      s.instrumentsCardLayout.value = true;
      const scale = s.viewport.value.scale;
      s.scope.open(); // the scope opens in the card, which isn't shown yet
      expect(s.openCards.value).toEqual([]);
      s.instrumentsCard.value = true;
      expect(s.openCards.value).toEqual(['instruments']);
      expect(s.viewport.value.scale).toBe(scale);
      expect(clearance(s, 'instruments')).toBeGreaterThanOrEqual(16 - 1e-6);
    });

    it('REQ-INS-021: nothing moves with no parts on the board, or on a phone', () => {
      const empty = setup(area, circuit().build());
      const before = empty.viewport.value;
      empty.scope.open();
      expect(empty.viewport.value).toEqual(before);
      const phone = setup();
      phone.layout.value = 'phone';
      const was = phone.viewport.value;
      phone.scope.open();
      expect(phone.openCards.value).toEqual([]);
      expect(phone.viewport.value).toEqual(was);
    });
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
