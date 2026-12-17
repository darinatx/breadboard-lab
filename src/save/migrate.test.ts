import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog/index.ts';
import v1 from './fixtures/v1-document.json' with { type: 'json' };
import v2 from './fixtures/v2-expected.json' with { type: 'json' };
import { toSaveFile } from './format.ts';
import {
  LIMITS,
  loadSaveFile,
  loadSaveValue,
  MAX_TEXT,
  migrate1to2,
  MIGRATIONS,
  NEWER,
  NOT_CIRCUIT,
  type LoadErrorCode,
} from './migrate.ts';

const good = () =>
  JSON.parse(
    JSON.stringify(
      toSaveFile(
        {
          name: 'Test',
          doc: {
            schemaVersion: 1,
            board: { splitRails: false },
            parts: {
              p1: {
                id: 'p1',
                defId: 'pushbutton-tactile',
                label: 'S1',
                rotation: 0,
                pinHoles: { '1a': 'e10', '1b': 'e12', '2a': 'f10', '2b': 'f12' },
              },
              p2: {
                id: 'p2',
                defId: 'resistor-470',
                label: 'R1',
                rotation: 0,
                pinHoles: { '1': 'a20', '2': 'a24' },
              },
            },
            wires: {
              w1: { id: 'w1', from: 'a10', to: 'a19', color: 'green', bendPoints: [] },
            },
          },
          inputs: { p1: { pressed: true } },
          meter: { mode: 'off', red: null, black: null },
        },
        'x',
      ),
    ),
  );

const refuses = (v: unknown, code: LoadErrorCode, message?: string | RegExp) => {
  const r = typeof v === 'string' ? loadSaveFile(v, catalog) : loadSaveValue(v, catalog);
  expect(r.ok).toBe(false);
  if (r.ok) return;
  expect(r.error.code).toBe(code);
  if (typeof message === 'string') expect(r.error.message).toBe(message);
  else if (message) expect(r.error.message).toMatch(message);
  expect(r.error.message).toMatch(/\.$/);
};

describe('migrations (Phase 6 design §5.2)', () => {
  it('REQ-SAVE-004: migrations are ordered, one version each', () => {
    MIGRATIONS.forEach((m, i) => expect(m.from).toBe(i + 1));
  });

  it('REQ-SAVE-004: version 1 → 2 gives the fixture exactly', () => {
    const r = migrate1to2(v1);
    expect(r.ok && r.value).toEqual(v2);
  });

  it('REQ-SAVE-004, REQ-SAVE-005: a bare version-1 document loads as version 2 on board 1', () => {
    const r = loadSaveFile(JSON.stringify(v1), catalog);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual(v2);
  });

  it('REQ-SAVE-004: a newer version is refused, not partly loaded', () => {
    refuses({ ...good(), version: 3 }, 'newer', NEWER);
  });

  it('REQ-SAVE-007: a valid file loads', () => {
    expect(loadSaveFile(JSON.stringify(good()), catalog).ok).toBe(true);
  });
});

describe('malformed input (REQ-SAVE-007)', () => {
  it('REQ-SAVE-007: refuses text that is not JSON, or JSON that is not an object', () => {
    refuses('{"format": ', 'not-circuit', NOT_CIRCUIT);
    refuses('[1,2]', 'not-circuit', NOT_CIRCUIT);
    refuses('"hello"', 'not-circuit', NOT_CIRCUIT);
    refuses('null', 'not-circuit', NOT_CIRCUIT);
  });

  it('REQ-SAVE-007: refuses a missing or wrong format marker, or a bad version', () => {
    const noFormat = good();
    delete noFormat.format;
    refuses(noFormat, 'not-circuit', NOT_CIRCUIT);
    refuses({ ...good(), format: 'something-else' }, 'not-circuit');
    refuses({ ...good(), version: 0 }, 'not-circuit');
    refuses({ ...good(), version: '2' }, 'not-circuit');
    refuses({ ...good(), version: 1.5 }, 'not-circuit');
  });

  it('REQ-SAVE-007: refuses wrong types and unknown fields', () => {
    refuses({ ...good(), parts: {} }, 'invalid', /^This circuit is damaged: parts/);
    const f = good();
    f.wires[0].color = 'pink';
    refuses(f, 'invalid');
    const g = good();
    g.extra = 1;
    refuses(g, 'invalid', /extra/);
  });

  it('REQ-SAVE-007: refuses an unknown part, naming it', () => {
    const f = good();
    f.parts[1].defId = 'flux-capacitor';
    refuses(f, 'unknown-part', "It uses a part this version doesn't have: flux-capacitor.");
  });

  it('REQ-SAVE-007: refuses instruments as parts', () => {
    const f = good();
    f.parts[1].defId = 'meter-voltage';
    f.parts[1].pins = { red: null, black: null };
    refuses(f, 'invalid', /isn't a part you can place/);
  });

  it('REQ-SAVE-007: refuses an unknown or missing pin', () => {
    const f = good();
    f.parts[1].pins = { '1': { board: 1, hole: 'a20' }, x: { board: 1, hole: 'a24' } };
    refuses(f, 'invalid', /legs don't match/);
    const g = good();
    delete g.parts[1].pins['2'];
    refuses(g, 'invalid', /legs don't match/);
  });

  it('REQ-SAVE-007: refuses an invalid hole key or a board that is not in the file', () => {
    const f = good();
    f.wires[0].to.hole = 'z99';
    refuses(f, 'invalid', /isn't a hole/);
    const g = good();
    g.wires[0].to.board = 3;
    refuses(g, 'invalid', /board 3/);
  });

  it('REQ-SAVE-007: refuses two legs or wire ends in one hole', () => {
    const f = good();
    f.wires[0].to.hole = 'a20';
    refuses(f, 'invalid', /both in a20/);
  });

  it('REQ-SAVE-007: refuses ids that collide', () => {
    const f = good();
    f.wires[0].id = 'p1';
    refuses(f, 'invalid', /used twice/);
  });

  it('REQ-SAVE-007: refuses bad switch settings', () => {
    const f = good();
    f.inputs = { p1: { pressed: 'yes' } };
    refuses(f, 'invalid', /Pressed/);
    const g = good();
    g.inputs = { p9: { pressed: true } };
    refuses(g, 'invalid', /missing part/);
  });

  it('REQ-SAVE-007: refuses more than 5 MB before parsing', () => {
    refuses(' '.repeat(MAX_TEXT + 1), 'too-big');
  });

  it('REQ-SAVE-007: refuses deep nesting and huge arrays', () => {
    let deep: unknown = 1;
    for (let i = 0; i < 50; i++) deep = [deep];
    refuses({ ...good(), name: deep }, 'invalid', /nested too deeply/);
    const f = good();
    f.wires = Array.from({ length: LIMITS.wires + 1 }, () => f.wires[0]);
    refuses(f, 'invalid', /more than 4000 wires/);
    const g = good();
    g.wires[0].bends = Array.from({ length: LIMITS.bends + 1 }, () => ({ board: 1, x: 1, y: 1 }));
    refuses(g, 'invalid', /too many bends/);
  });

  it('REQ-SAVE-007: refuses points far off the board', () => {
    const f = good();
    f.wires[0].bends = [{ board: 1, x: 1e9, y: 0 }];
    refuses(f, 'invalid', /far off the board/);
  });
});
