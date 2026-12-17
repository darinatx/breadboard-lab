import { describe, expect, it } from 'vitest';
import { byAttr, expand } from '../../tests/helpers/visual.ts';
import { circuitSubtitle } from './Circuits.tsx';
import { TextField } from './kit/kit.tsx';

const MIN = 60_000;
const meta = (o: object) => ({ id: 'c1', name: 'Circuit 1', updatedAt: 0, parts: 12, ...o });

describe('My circuits (REQ-SAVE-002, 003)', () => {
  it('REQ-SAVE-002: a row says how many parts and how long ago it changed', () => {
    expect(circuitSubtitle(meta({}), 3 * MIN)).toBe('12 parts · 3 min ago');
    expect(circuitSubtitle(meta({ parts: 1 }), 10_000)).toBe('1 part · just now');
    expect(circuitSubtitle(meta({}), 5 * 60 * MIN)).toBe('12 parts · 5 h ago');
    expect(circuitSubtitle(meta({}), 30 * 60 * MIN)).toBe('12 parts · yesterday');
    expect(circuitSubtitle(meta({}), 72 * 60 * MIN)).toBe('12 parts · 3 days ago');
  });

  it("REQ-SAVE-003: an unreadable circuit says it can't be opened", () => {
    expect(circuitSubtitle(meta({ broken: true }), 0)).toBe("Can't open");
  });

  it('REQ-SAVE-008: the share link field is read-only, labelled, and shows its note', () => {
    const els = expand(
      <TextField label="Link" value="https://x/#c1.abc" readOnly hint="Link copied" />,
    );
    const input = byAttr(els, 'id', 'field-link')[0];
    expect(input?.props['readOnly']).toBe(true);
    expect(input?.props['aria-describedby']).toBe('field-link-note');
    expect(byAttr(els, 'for', 'field-link')).toHaveLength(1);
  });

  it('REQ-SAVE-002: a rename field with an error marks itself invalid', () => {
    const els = expand(<TextField label="Name" value="" error="A name needs a letter." />);
    expect(byAttr(els, 'id', 'field-name')[0]?.props['aria-invalid']).toBe(true);
  });
});
