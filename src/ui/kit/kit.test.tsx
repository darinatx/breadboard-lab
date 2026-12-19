import { describe, expect, it, vi } from 'vitest';
import { byAttr, expand, findAll } from '../../../tests/helpers/visual.ts';
import {
  IconButton,
  Keycap,
  Panel,
  Row,
  Section,
  Segmented,
  SettingRow,
  Tile,
  segmentedKey,
} from './kit.tsx';

describe('UI kit', () => {
  it('REQ-UI-003: a setting row is one labelled switch with its hint as the description', () => {
    const onChange = vi.fn();
    const [row] = expand(
      <SettingRow
        label="Split rails"
        hint="Each rail breaks."
        checked={false}
        onChange={onChange}
      />,
    );
    expect(row?.props['role']).toBe('switch');
    expect(row?.props['aria-checked']).toBe(false);
    expect(row?.props['aria-label']).toBe('Split rails');
    const hint = byAttr([row!], 'class', 'setting-row__hint')[0];
    expect(row?.props['aria-describedby']).toBe(hint?.props['id']);
    (row?.props['onClick'] as () => void)();
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('REQ-UI-003: a setting row without a hint has no description', () => {
    const [row] = expand(<SettingRow label="Sound" checked onChange={() => {}} />);
    expect(row?.props['aria-describedby']).toBeUndefined();
    expect(byAttr([row!], 'class', 'setting-row__hint')).toHaveLength(0);
  });

  it('REQ-UI-001: a panel has a titled head with Close last', () => {
    const [panel] = expand(
      <Panel title="Settings" actions={<button type="button">A</button>} onClose={() => {}}>
        body
      </Panel>,
    );
    expect(panel?.props['aria-label']).toBe('Settings');
    const actions = byAttr([panel!], 'class', 'panel__actions')[0]!;
    const last = actions.children.at(-1);
    expect(last?.props['aria-label']).toBe('Close settings');
  });

  it('REQ-UI-001: a bare panel has no head', () => {
    const [panel] = expand(
      <Panel title="Help" bare>
        body
      </Panel>,
    );
    expect(byAttr([panel!], 'class', 'panel__head')).toHaveLength(0);
  });

  it('REQ-UI-001: an icon button always has an accessible name', () => {
    const [b] = expand(
      <IconButton label="Delete" onClick={() => {}}>
        x
      </IconButton>,
    );
    expect(b?.props['aria-label']).toBe('Delete');
    expect(b?.props['title']).toBe('Delete');
  });

  it('REQ-UI-005: keycaps render one kbd per key', () => {
    const els = expand(<Keycap keys={['⌘', 'Z']} />);
    expect(findAll(els, (e) => e.type === 'kbd')).toHaveLength(2);
  });

  it('REQ-UI-006: a segmented control is a radio group with one checked option', () => {
    const onChange = vi.fn();
    const els = expand(
      <Segmented
        label="Meter mode"
        value="V"
        onChange={onChange}
        options={[
          { value: 'off', label: 'Off' },
          { value: 'V', label: 'V', name: 'Volts' },
        ]}
      />,
    );
    expect(els[0]?.props['role']).toBe('radiogroup');
    const radios = byAttr(els, 'role', 'radio');
    expect(radios.map((r) => r.props['aria-checked'])).toEqual([false, true]);
    expect(radios[1]?.props['aria-label']).toBe('Volts');
    (radios[0]?.props['onClick'] as () => void)();
    expect(onChange).toHaveBeenCalledWith('off');
  });

  it('REQ-UI-006, REQ-UI-011: a segmented control has one Tab stop; arrows, Home and End move the choice', () => {
    const opts = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B', disabled: true },
      { value: 'c', label: 'C' },
      { value: 'd', label: 'D' },
    ] as const;
    expect(segmentedKey(opts, 'a', 'ArrowRight')).toBe('c');
    expect(segmentedKey(opts, 'c', 'ArrowDown')).toBe('d');
    expect(segmentedKey(opts, 'd', 'ArrowRight')).toBe('a');
    expect(segmentedKey(opts, 'a', 'ArrowLeft')).toBe('d');
    expect(segmentedKey(opts, 'c', 'ArrowUp')).toBe('a');
    expect(segmentedKey(opts, 'c', 'Home')).toBe('a');
    expect(segmentedKey(opts, 'a', 'End')).toBe('d');
    expect(segmentedKey(opts, 'a', 'Enter')).toBeNull();
    const onChange = vi.fn();
    const els = expand(<Segmented label="Pick" value="c" onChange={onChange} options={opts} />);
    expect(byAttr(els, 'role', 'radio').map((r) => r.props['tabIndex'])).toEqual([-1, -1, 0, -1]);
    const ev = {
      key: 'ArrowRight',
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      currentTarget: null,
    };
    (els[0]?.props['onKeyDown'] as (e: unknown) => void)(ev);
    expect(onChange).toHaveBeenCalledWith('d');
    // The board's own arrow keys (pan, knob) don't also act.
    expect(ev.preventDefault).toHaveBeenCalled();
    expect(ev.stopPropagation).toHaveBeenCalled();
  });

  it('REQ-UI-007: tiles, rows and sections use the shared classes', () => {
    const els = expand(
      <Section title="Board">
        <Tile label="Current" value="14.9 mA" />
        <Row label="Max current">20 mA</Row>
      </Section>,
    );
    expect(byAttr(els, 'class', 'section__title')).toHaveLength(1);
    expect(byAttr(els, 'class', 'tile')).toHaveLength(1);
    expect(byAttr(els, 'class', 'row__label')).toHaveLength(1);
  });
});
