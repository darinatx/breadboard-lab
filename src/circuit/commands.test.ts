import { describe, expect, it } from 'vitest';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { buildNetlist } from '../sim/netlist/build.ts';
import {
  bendBody,
  addBend,
  addWire,
  defaultWireColor,
  deleteItem,
  flipPart,
  moveBend,
  moveLeg,
  movePart,
  moveWireEnd,
  placePart,
  placePartLegs,
  removeBend,
  replacePart,
  rotatePart,
  setVariant,
  setWireColor,
  tidyWires,
} from './commands.ts';
import { randomBuild } from '../../tests/helpers/randomBuild.ts';
import { emptyCircuit, type CircuitDocument } from './document.ts';
import { holePoint } from './geometry.ts';

const at = (h: string) => holePoint(h) ?? { x: NaN, y: NaN };
const must = <T>(r: { ok: true; value: T } | { ok: false; error: { detail: string } }): T => {
  if (!r.ok) throw new Error(r.error.detail);
  return r.value;
};
function withResistor(): { doc: CircuitDocument; id: string } {
  const r = must(placePart(emptyCircuit(), testCatalog, 'resistor-470', at('a10')));
  return { doc: r.doc, id: r.partId };
}

describe('commands', () => {
  it('REQ-INT-004: placePart records every pin hole and refuses invalid spots', () => {
    const { doc, id } = withResistor();
    expect(doc.parts[id]).toMatchObject({
      defId: 'resistor-470',
      label: 'R1',
      rotation: 0,
      pinHoles: { '1': 'a10', '2': 'a14' },
    });
    const again = placePart(doc, testCatalog, 'resistor-470', at('a10'));
    expect(again.ok).toBe(false);
    expect(placePart(doc, testCatalog, 'nope', at('a30')).ok).toBe(false);
  });

  it('REQ-INT-004: a placed battery gets a body just outside the rails', () => {
    const r = must(placePart(emptyCircuit(), testCatalog, 'battery-9v', at('top+:1')));
    expect(r.doc.parts[r.partId]?.body).toEqual({ x: 3, y: -3 });
  });

  it('REQ-INT-007: movePart moves all legs, keeping the document unchanged on failure', () => {
    const { doc, id } = withResistor();
    const next = must(movePart(doc, testCatalog, id, { dx: 3, dy: 0 }));
    expect(next.parts[id]?.pinHoles).toEqual({ '1': 'a13', '2': 'a17' });
    expect(movePart(doc, testCatalog, id, { dx: 60, dy: 0 }).ok).toBe(false);
  });

  it('REQ-INT-008: moveLeg bends one leg within its span', () => {
    const { doc, id } = withResistor();
    expect(must(moveLeg(doc, testCatalog, id, '2', at('a17'))).parts[id]?.pinHoles).toEqual({
      '1': 'a10',
      '2': 'a17',
    });
    const far = moveLeg(doc, testCatalog, id, '2', at('a25'));
    expect(!far.ok && far.error.code).toBe('span');
  });

  it('REQ-INT-009: rotatePart turns the part and four turns restore it', () => {
    let doc = must(placePart(emptyCircuit(), testCatalog, 'slide-switch-spdt', at('c30'))).doc;
    const id = Object.keys(doc.parts)[0] as string;
    const start = doc.parts[id]?.pinHoles;
    doc = must(rotatePart(doc, testCatalog, id));
    expect(doc.parts[id]?.rotation).toBe(90);
    expect(doc.parts[id]?.pinHoles).toEqual({ a: 'c30', common: 'b30', b: 'a30' });
    for (let i = 0; i < 3; i++) doc = must(rotatePart(doc, testCatalog, id));
    expect(doc.parts[id]?.pinHoles).toEqual(start);
    expect(doc.parts[id]?.rotation).toBe(0);
  });

  it('REQ-INT-009: a blocked rotation is refused with a message', () => {
    const { doc } = must(placePart(emptyCircuit(), testCatalog, 'slide-switch-spdt', at('a30')));
    const id = Object.keys(doc.parts)[0] as string;
    const r = rotatePart(doc, testCatalog, id);
    expect(!r.ok && r.error.detail).toMatch(/Can't rotate it here/);
  });

  it('REQ-INT-009: two-leg parts are not rotated', () => {
    const { doc, id } = withResistor();
    const r = rotatePart(doc, testCatalog, id);
    expect(!r.ok && r.error.code).toBe('not-rotatable');
  });

  it("REQ-INT-020: flipPart swaps a polarized part's legs; twice restores it", () => {
    let doc = must(placePart(emptyCircuit(), testCatalog, 'led-red', at('c30'))).doc;
    const id = Object.keys(doc.parts)[0] as string;
    const start = doc.parts[id];
    doc = must(flipPart(doc, testCatalog, id));
    expect(doc.parts[id]?.pinHoles).toEqual({ anode: 'c31', cathode: 'c30' });
    expect(doc.parts[id]?.rotation).toBe(180);
    expect(doc.parts[id]?.label).toBe('LED1');
    doc = must(flipPart(doc, testCatalog, id));
    expect(doc.parts[id]).toEqual(start);
    const r = withResistor();
    const res = flipPart(r.doc, testCatalog, r.id);
    expect(!res.ok && res.error.code).toBe('not-flippable');
  });

  it('REQ-INT-010: deleteItem removes a part or wire and frees its holes', () => {
    const { doc, id } = withResistor();
    const gone = must(deleteItem(doc, id));
    expect(gone.parts[id]).toBeUndefined();
    expect(must(placePart(gone, testCatalog, 'resistor-470', at('a10'))).doc.parts).toBeDefined();
    const w = must(addWire(doc, 'c10', 'c20', 'green'));
    expect(must(deleteItem(w.doc, w.wireId)).wires).toEqual({});
    expect(deleteItem(doc, 'zz').ok).toBe(false);
  });

  it('REQ-INT-012: addWire joins two free holes; same or used holes are refused', () => {
    const { doc } = withResistor();
    const w = must(addWire(doc, 'c10', 'c20', 'green'));
    expect(w.doc.wires[w.wireId]).toEqual({
      id: 'w1',
      from: 'c10',
      to: 'c20',
      color: 'green',
      bendPoints: [],
    });
    expect(addWire(doc, 'c10', 'c10', 'green').ok).toBe(false);
    expect(addWire(doc, 'a10', 'c20', 'green').ok).toBe(false);
  });

  it('REQ-INT-013: default wire color by rail; recolor', () => {
    expect(defaultWireColor('top+:3', 'a10', 'green')).toBe('red');
    expect(defaultWireColor('a10', 'bottom-:3', 'green')).toBe('black');
    expect(defaultWireColor('a10', 'c20', 'yellow')).toBe('yellow');
    const w = must(addWire(withResistor().doc, 'c10', 'c20', 'green'));
    expect(must(setWireColor(w.doc, w.wireId, 'purple')).wires[w.wireId]?.color).toBe('purple');
  });

  it('REQ-INT-014: wire ends move; bends are visual only', () => {
    const w = must(addWire(withResistor().doc, 'c10', 'c20', 'green'));
    const movedEnd = must(moveWireEnd(w.doc, w.wireId, 'to', 'c25'));
    expect(movedEnd.wires[w.wireId]?.to).toBe('c25');
    expect(moveWireEnd(w.doc, w.wireId, 'to', 'a10').ok).toBe(false);
    const bent = must(addBend(w.doc, w.wireId, 0, { x: 15, y: 9 }));
    const bent2 = must(moveBend(bent, w.wireId, 0, { x: 16, y: 8 }));
    expect(bent2.wires[w.wireId]?.bendPoints).toEqual([{ x: 16, y: 8 }]);
    expect(must(removeBend(bent2, w.wireId, 0)).wires[w.wireId]?.bendPoints).toEqual([]);
    const nodes = (d: CircuitDocument) => {
      const n = buildNetlist(d, testCatalog);
      return JSON.stringify([n.nodeHoles, n.devices.map((x) => x.terminals)]);
    };
    expect(nodes(bent2)).toBe(nodes(w.doc));
  });

  it('REQ-INT-018: setVariant keeps holes and label, refuses another kind', () => {
    const { doc, id } = withResistor();
    const next = must(setVariant(doc, testCatalog, id, 'resistor-1000'));
    expect(next.parts[id]).toMatchObject({
      defId: 'resistor-1000',
      label: 'R1',
      pinHoles: { '1': 'a10', '2': 'a14' },
    });
    expect(setVariant(doc, testCatalog, id, 'led-red').ok).toBe(false);
  });

  it('REQ-INT-004: placePartLegs places a two-leg part by its legs', () => {
    const r = must(placePartLegs(emptyCircuit(), testCatalog, 'led-red', at('d34'), at('e34')));
    const part = r.doc.parts[r.partId];
    expect(part?.pinHoles).toEqual({ anode: 'd34', cathode: 'e34' });
    expect(part?.rotation).toBe(270);
    expect(part?.label).toBe('LED1');
    const far = placePartLegs(r.doc, testCatalog, 'led-red', at('a10'), at('a20'));
    expect(!far.ok && far.error.code).toBe('span');
    const busy = placePartLegs(r.doc, testCatalog, 'resistor-470', at('a30'), at('d34'));
    expect(!busy.ok && busy.error.code).toBe('invalid-placement');
    const sw = placePartLegs(r.doc, testCatalog, 'slide-switch-spdt', at('a40'), at('a41'));
    expect(sw.ok).toBe(false);
    const bat = must(
      placePartLegs(emptyCircuit(), testCatalog, 'battery-9v', at('top+:20'), at('bottom-:5')),
    );
    expect(bat.doc.parts[bat.partId]?.body).toBeDefined();
  });
});

describe('replace (Phase 4)', () => {
  it('REQ-FAIL-015: Replace gives the part a new id and keeps its kind, label, rotation and holes', () => {
    const { doc, id } = withResistor();
    const r = must(replacePart(doc, id));
    expect(r.doc.parts[id]).toBeUndefined();
    const fresh = r.doc.parts[r.partId];
    expect(r.partId).not.toBe(id);
    expect({ ...fresh, id }).toEqual(doc.parts[id]);
    expect(replacePart(doc, 'p99')).toMatchObject({ ok: false, error: { code: 'not-found' } });
  });

  it('REQ-FAIL-015: new parts never take a reserved (damaged) id', () => {
    const r = must(
      placePart(emptyCircuit(), testCatalog, 'resistor-470', at('a10'), 0, ['p1', 'p2']),
    );
    expect(r.partId).toBe('p3');
    const legs = must(
      placePartLegs(emptyCircuit(), testCatalog, 'resistor-470', at('a10'), at('a14'), ['p1']),
    );
    expect(legs.partId).toBe('p2');
    const { doc, id } = withResistor();
    expect(must(replacePart(doc, id, ['p7'])).partId).toBe('p8');
  });
});

describe('layout fields (Phase 5b §3)', () => {
  const routed = (): CircuitDocument => {
    const { doc, wireId } = must(addWire(emptyCircuit(), 'a1', 'a9', 'green'));
    const w = doc.wires[wireId];
    if (!w) throw new Error('no wire');
    return {
      ...doc,
      wires: { [wireId]: { ...w, bendPoints: [{ x: 3, y: 7 }], routed: true } },
    };
  };
  const wireOf = (d: CircuitDocument) => Object.values(d.wires)[0];

  it('REQ-LAY-007: adding, moving or removing a bend by hand clears routed', () => {
    const doc = routed();
    const id = Object.keys(doc.wires)[0] ?? '';
    expect(wireOf(must(addBend(doc, id, 0, { x: 2, y: 7 })))?.routed).toBeUndefined();
    expect(wireOf(must(moveBend(doc, id, 0, { x: 4, y: 7 })))?.routed).toBeUndefined();
    expect(wireOf(must(removeBend(doc, id, 0)))?.routed).toBeUndefined();
  });

  it('REQ-LAY-007: recoloring keeps a routed wire routed', () => {
    const doc = routed();
    const id = Object.keys(doc.wires)[0] ?? '';
    expect(wireOf(must(setWireColor(doc, id, 'blue')))?.routed).toBe(true);
  });
});

describe('tidyWires (Phase 5b §5 Tidy)', () => {
  it('REQ-LAY-008: Tidy changes only bends, so the netlist is identical (200 builds)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const doc = randomBuild(seed, 20, 20);
      const r = tidyWires(doc, []);
      expect(r.ok, `seed ${seed}`).toBe(true);
      if (!r.ok) continue;
      const nodes = (d: CircuitDocument) => {
        const n = buildNetlist(d, testCatalog);
        return JSON.stringify([n.nodeHoles, n.devices.map((x) => x.terminals)]);
      };
      expect(nodes(r.value), `seed ${seed}`).toBe(nodes(doc));
      const shape = (d: CircuitDocument) =>
        Object.values(d.wires).map((w) => [w.id, w.from, w.to, w.color]);
      expect(shape(r.value)).toEqual(shape(doc));
      expect(r.value.parts).toEqual(doc.parts);
    }
  });
});

describe('wire colors (Phase 5b)', () => {
  it('REQ-LAY-010: + rail ends make red, − rail ends black, others the chosen color', () => {
    expect(defaultWireColor('top+:3', 'c10', 'green')).toBe('red');
    expect(defaultWireColor('c10', 'bottom+:7', 'green')).toBe('red');
    expect(defaultWireColor('top-:3', 'c10', 'green')).toBe('black');
    expect(defaultWireColor('c10', 'bottom-:7', 'blue')).toBe('black');
    expect(defaultWireColor('c10', 'c20', 'yellow')).toBe('yellow');
    // + to − is red (and a short the failure system reports).
    expect(defaultWireColor('top+:3', 'top-:3', 'green')).toBe('red');
  });

  it('REQ-LAY-010: a recolored rail wire keeps its new color', () => {
    const { doc, wireId } = must(addWire(emptyCircuit(), 'top+:3', 'c10', 'red'));
    const blue = must(setWireColor(doc, wireId, 'blue'));
    expect(blue.wires[wireId]?.color).toBe('blue');
    expect(must(addBend(blue, wireId, 0, { x: 3, y: 8 })).wires[wireId]?.color).toBe('blue');
  });
});

describe('body side (Phase 5b §5)', () => {
  const led = () => {
    const r = must(placePartLegs(emptyCircuit(), testCatalog, 'led-red', at('d10'), at('d11')));
    return { doc: r.doc, id: r.partId };
  };

  it('REQ-LAY-006: flipping an LED keeps its body on the same side of the board', () => {
    const { doc, id } = led();
    expect(doc.parts[id]?.bodySide).toBeUndefined();
    const flipped = must(flipPart(doc, testCatalog, id));
    expect(flipped.parts[id]?.bodySide).toBe(-1);
    expect(must(flipPart(flipped, testCatalog, id)).parts[id]?.bodySide).toBeUndefined();
  });
});
describe('bending the body (Phase 5b §5)', () => {
  const led = () => {
    const r = must(placePartLegs(emptyCircuit(), testCatalog, 'led-red', at('d10'), at('d11')));
    return { doc: r.doc, id: r.partId };
  };

  it('REQ-LAY-006: bending moves only the dome; the legs stay in their holes', () => {
    const { doc, id } = led();
    const bent = must(bendBody(doc, testCatalog, id, { x: 12.04, y: 9.97 }));
    expect(bent.parts[id]?.body).toEqual({ x: 12, y: 10 });
    expect(bent.parts[id]?.pinHoles).toEqual(doc.parts[id]?.pinHoles);
  });

  it("REQ-LAY-006: bending holds the dome within the legs' reach", () => {
    const { doc, id } = led();
    expect(must(bendBody(doc, testCatalog, id, { x: 20, y: 11 })).parts[id]?.body).toEqual({
      x: 13.5,
      y: 11,
    });
  });

  it('REQ-LAY-006: only a part with a one-sided body can be bent', () => {
    const r = must(
      placePartLegs(emptyCircuit(), testCatalog, 'resistor-470', at('d10'), at('d14')),
    );
    expect(bendBody(r.doc, testCatalog, r.partId, { x: 12, y: 9 }).ok).toBe(false);
  });

  it('REQ-LAY-006: flipping keeps a bent dome where it is; moving carries it along', () => {
    const { doc, id } = led();
    const bent = must(bendBody(doc, testCatalog, id, { x: 12, y: 10 }));
    expect(must(flipPart(bent, testCatalog, id)).parts[id]?.body).toEqual({ x: 12, y: 10 });
    const moved = must(movePart(bent, testCatalog, id, { dx: 3, dy: 0 }));
    expect(moved.parts[id]?.body).toEqual({ x: 15, y: 10 });
  });
});
