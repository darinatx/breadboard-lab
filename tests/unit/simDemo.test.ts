import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/catalog/index.ts';
import { REFERENCE_CIRCUITS } from '../../src/sim/reference/circuits.ts';
import { runDemo } from '../../src/sim/reference/demo.ts';

describe('sim demo', () => {
  it('REQ-SIM-017: prints one passing line per reference check', () => {
    const { lines, allPass, results } = runDemo(catalog);
    const checks = REFERENCE_CIRCUITS.reduce((n, c) => n + c.checks.length, 0);
    expect(results).toHaveLength(checks);
    expect(lines.filter((l) => l.startsWith('PASS'))).toHaveLength(checks + 3);
    expect(allPass).toBe(true);
  });

  it('REQ-FAIL-018: sim:demo checks the no-resistor LED, the 10-minute LED and the fuse', () => {
    const { failures } = runDemo(catalog);
    expect(failures.map((f) => [f.id, f.pass])).toEqual([
      ['F1', true],
      ['F2', true],
      ['F3', true],
    ]);
  });
});
