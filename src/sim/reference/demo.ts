/** Reference-circuit and failure report used by `npm run sim:demo` (REQ-SIM-017, REQ-FAIL-018). Pure. */
import type { Catalog } from '../../catalog/index.ts';
import { createEngine } from '../engine.ts';
import { evaluate, REFERENCE_CIRCUITS, REFERENCE_TOLERANCE, type CheckResult } from './circuits.ts';
import { FAILURE_CHECKS, runFailureCheck, type FailureResult } from './failures.ts';

function fmt(value: number, unit: string): string {
  const a = Math.abs(value);
  if (unit === 'A' && a < 1 && a >= 1e-3) return `${(value * 1e3).toFixed(3)} mA`;
  if (unit === 'A' && a < 1e-3) return `${value.toExponential(2)} A`;
  return `${value.toFixed(4)} ${unit}`;
}

export function runDemo(cat: Catalog): {
  lines: string[];
  results: CheckResult[];
  failures: FailureResult[];
  allPass: boolean;
} {
  const results: CheckResult[] = [];
  const lines = [
    `Breadboard Lab — DC reference circuits (tolerance ±${REFERENCE_TOLERANCE * 100}%)`,
    '',
  ];
  for (const c of REFERENCE_CIRCUITS) {
    const engine = createEngine(cat);
    engine.load(c.doc, 1);
    for (const [id, key, value] of c.inputs ?? []) engine.setInput(id, key, value, 1);
    const snapshot = engine.solve();
    for (const r of evaluate(c, snapshot)) {
      results.push(r);
      const expected =
        r.kind === 'abs-max' ? `< ${fmt(r.expected, r.unit)}` : fmt(r.expected, r.unit);
      const diff =
        r.diffPercent === null
          ? ''
          : ` (${r.diffPercent >= 0 ? '+' : ''}${r.diffPercent.toFixed(2)}%)`;
      lines.push(
        `${r.pass ? 'PASS' : 'FAIL'}  ${c.id.padEnd(12)} ${c.title.padEnd(48)} ${r.label}: expected ${expected}, got ${fmt(r.actual, r.unit)}${diff}  [${snapshot.status}]`,
      );
    }
  }
  lines.push('', 'Failure checks (sim clock)', '');
  const failures = FAILURE_CHECKS.map((c) => runFailureCheck(cat, c));
  for (const f of failures)
    lines.push(`${f.pass ? 'PASS' : 'FAIL'}  ${f.id.padEnd(12)} ${f.title.padEnd(62)} ${f.detail}`);
  const allPass = results.every((r) => r.pass) && failures.every((f) => f.pass);
  const passed = results.filter((r) => r.pass).length + failures.filter((f) => f.pass).length;
  lines.push('', `${passed}/${results.length + failures.length} checks pass`);
  return { lines, results, failures, allPass };
}
