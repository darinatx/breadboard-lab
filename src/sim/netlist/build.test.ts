import { describe, expect, it } from 'vitest';
import { circuit } from '../../circuit/builder.ts';
import { testCatalog } from '../../../tests/helpers/testCatalog.ts';
import { solveDoc } from '../../../tests/helpers/sim.ts';
import { buildNetlist } from './build.ts';

const nodeOf = (net: ReturnType<typeof buildNetlist>, partId: string, pin: number) =>
  net.devices.find((d) => d.partId === partId)?.terminals[pin];

describe('netlist', () => {
  it('REQ-SIM-001: same strip shares a node; wired strips share; strips joined only by a part do not', () => {
    const net = buildNetlist(
      circuit()
        .part('R1', 'resistor-100', { '1': 'a10', '2': 'a12' })
        .part('R2', 'resistor-100', { '1': 'e10', '2': 'a14' })
        .part('R3', 'resistor-100', { '1': 'a16', '2': 'j20' })
        .wire('b14', 'b16')
        .build(),
      testCatalog,
    );
    expect(nodeOf(net, 'R1', 0)).toBe(nodeOf(net, 'R2', 0));
    expect(nodeOf(net, 'R2', 1)).toBe(nodeOf(net, 'R3', 0));
    expect(nodeOf(net, 'R1', 0)).not.toBe(nodeOf(net, 'R1', 1));
  });

  it('REQ-SIM-001: split rails make two nodes unless a wire joins them', () => {
    const doc = (wire: boolean) => {
      const b = circuit()
        .splitRails(true)
        .part('R1', 'resistor-100', { '1': 'top+:2', '2': 'a10' })
        .part('R2', 'resistor-100', { '1': 'top+:40', '2': 'a20' });
      return (wire ? b.wire('top+:24', 'top+:27') : b).build();
    };
    const apart = buildNetlist(doc(false), testCatalog);
    const joined = buildNetlist(doc(true), testCatalog);
    expect(nodeOf(apart, 'R1', 0)).not.toBe(nodeOf(apart, 'R2', 0));
    expect(nodeOf(joined, 'R1', 0)).toBe(nodeOf(joined, 'R2', 0));
  });

  it('REQ-SIM-001: node ids are dense and list their holes; building is deterministic', () => {
    const doc = circuit()
      .part('R1', 'resistor-100', { '1': 'a10', '2': 'a12' })
      .wire('c12', 'top-:3')
      .build();
    const a = buildNetlist(doc, testCatalog);
    const b = buildNetlist(doc, testCatalog);
    expect(a.pinNodeCount).toBe(2);
    expect(a.nodeHoles[0]).toEqual(['a10', 'b10', 'c10', 'd10', 'e10']);
    expect(a.nodeHoles[1]).toHaveLength(55);
    expect(JSON.stringify({ ...a, devices: a.devices.map((d) => d.terminals) })).toBe(
      JSON.stringify({ ...b, devices: b.devices.map((d) => d.terminals) }),
    );
  });

  it('REQ-SIM-002: a part with a pin not inserted is excluded and diagnosed', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-100', { '1': 'top+:5', '2': null })
      .build();
    const s = solveDoc(doc);
    expect(s.diagnostics).toContainEqual({ code: 'part-not-inserted', partId: 'R1' });
    expect(s.parts['R1']).toMatchObject({ included: false, complete: false, current: 0 });
  });

  it('REQ-SIM-002: invalid hole keys are diagnosed and treated as not inserted', () => {
    const doc = circuit()
      .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
      .part('R1', 'resistor-100', { '1': 'z99', '2': 'a10' })
      .wire('q1', 'a10')
      .build();
    const net = buildNetlist(doc, testCatalog);
    expect(net.diagnostics).toContainEqual({ code: 'invalid-hole', partId: 'R1' });
    expect(net.diagnostics).toContainEqual({ code: 'invalid-hole', wireId: 'W1' });
    expect(net.excluded).toEqual(['R1']);
  });

  it('REQ-SIM-002: an unknown defId is diagnosed, not thrown', () => {
    const s = solveDoc(circuit().part('X', 'no-such-part', {}).build());
    expect(s.diagnostics).toContainEqual({ code: 'unknown-part', partId: 'X' });
  });
});
