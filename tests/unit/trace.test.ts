import { describe, expect, it } from 'vitest';
import {
  buildReport,
  findReqRefs,
  findTestTitles,
  parseRequirements,
} from '../../scripts/trace.ts';
import { readFileSync } from 'node:fs';

/** Test sources live in fixture files so the trace scanner doesn't mistake them for real tests. */
const fixture = (name: string): string =>
  readFileSync(new URL(`../fixtures/trace/${name}`, import.meta.url), 'utf8');
const REQS = fixture('requirements.md');

describe('traceability script', () => {
  it('REQ-NFR-005: parses requirement IDs and priorities', () => {
    expect(parseRequirements(REQS)).toEqual([
      { id: 'REQ-ZZ-001', priority: 'Must' },
      { id: 'REQ-ZZ-002', priority: 'Should' },
      { id: 'REQ-ZZ-003', priority: 'Must' },
    ]);
  });

  it('REQ-NFR-005: finds test titles, including it.each and template literals', () => {
    const src = fixture('titles.txt');
    expect(findTestTitles(src)).toEqual([
      'REQ-ZZ-001: strips connect',
      'plain title',
      'REQ-ZZ-003: case %s',
    ]);
    expect([...findReqRefs(src)].sort()).toEqual(['REQ-ZZ-001', 'REQ-ZZ-003']);
  });

  it('REQ-NFR-005: marks covered and uncovered Musts and flags untagged tests', () => {
    const report = buildReport(
      [{ file: 'specs/phase-1/requirements.md', text: REQS }],
      [{ file: 'a.test.ts', text: fixture('untagged.txt') }],
    );
    expect(report.rows.find((r) => r.id === 'REQ-ZZ-001')?.tests).toEqual(['a.test.ts']);
    expect(report.uncoveredMusts).toEqual(['REQ-ZZ-003']);
    expect(report.untaggedTests).toEqual([{ file: 'a.test.ts', title: 'no id here' }]);
    expect(report.ok).toBe(false);
  });

  it('REQ-NFR-005: a phase not yet started (no tasks file) is listed as planned, not missing', () => {
    const report = buildReport(
      [
        { file: 'specs/phase-1/requirements.md', text: REQS },
        {
          file: 'specs/phase-2/requirements.md',
          text: '### REQ-YY-001 — t\n- **Priority:** Must\n',
          planned: true,
        },
      ],
      [{ file: 'a.test.ts', text: fixture('tagged.txt') }],
    );
    expect(report.rows.find((r) => r.id === 'REQ-YY-001')?.planned).toBe(true);
    expect(report.uncoveredMusts).not.toContain('REQ-YY-001');
    expect(report.plannedMusts).toEqual(['REQ-YY-001']);
  });

  it('REQ-NFR-005: passes when every Must is covered and every test is tagged', () => {
    const report = buildReport(
      [{ file: 'r.md', text: '### REQ-X-001 — t\n- **Priority:** Must\n' }],
      [{ file: 'b.test.ts', text: fixture('tagged.txt') }],
    );
    expect(report.ok).toBe(true);
  });
});
