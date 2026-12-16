import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  DETECTOR_IDS,
  OBJECTIVE_KINDS,
  RESERVED_OBJECTIVE_KINDS,
  STEP_CHECK_KINDS,
} from './schema.ts';

const doc = readFileSync(new URL('../../docs/lesson-schema.md', import.meta.url), 'utf8');

describe('lesson schema docs', () => {
  it.each([...OBJECTIVE_KINDS, ...RESERVED_OBJECTIVE_KINDS])(
    'REQ-LES-002: objective kind %s is documented',
    (kind) => {
      expect(doc).toContain(`\`${kind}\``);
    },
  );

  it.each([...STEP_CHECK_KINDS, ...ACTIONS])(
    'REQ-LES-002, REQ-LES-022: step check or action %s is documented',
    (kind) => {
      expect(doc).toContain(`\`${kind}\``);
    },
  );

  it('REQ-LES-025: has the "Writing for beginners" checklist, with steps, marks, tips and figures', () => {
    expect(doc).toContain('## Writing for beginners');
    expect(doc).toContain('## Steps lessons');
    expect(doc).toContain('## Board figures');
    for (const f of ['mode', 'introFigure', 'tip', 'marks', 'figure', 'events'])
      expect(doc, f).toContain(`\`${f}\``);
  });

  it.each(DETECTOR_IDS)('REQ-LES-002: detector %s is documented', (id) => {
    expect(doc).toContain(`\`${id}\``);
  });

  it('REQ-LES-002: covers every top-level field, roles, fixtures and how to run the checks', () => {
    for (const field of [
      'id',
      'chapter',
      'order',
      'title',
      'intro',
      'start.doc',
      'start.locked',
      'start.meter',
      'roles',
      'bin',
      'tools',
      'objectives',
      'hints',
      'detectors',
      'recap',
      'ghost',
    ])
      expect(doc, field).toContain(`\`${field}\``);
    expect(doc).toContain('## Roles');
    expect(doc).toContain('## Solution fixtures');
    expect(doc).toContain('content.test.ts');
  });
});
