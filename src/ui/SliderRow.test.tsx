// The app loads preact/compat (ValueMenu, Dialog, boardLayers). Its vnode hook renames an
// input's onChange to oninput, so these tests load it too.
import 'preact/compat';
import { describe, expect, it, vi } from 'vitest';
import { mountRange } from '../../tests/helpers/range.ts';
import { byAttr, expand, findAll } from '../../tests/helpers/visual.ts';
import type { InputDef } from '../catalog/define.ts';
import { SliderRow } from './SliderRow.tsx';
import {
  createAnnouncer,
  createFrameSender,
  createLiveSlider,
  nudge,
  sliderKey,
  valueText,
} from './slider.ts';

type NumberInput = Extract<InputDef, { type: 'number' }>;

const position: NumberInput = {
  key: 'position',
  label: 'Position',
  type: 'number',
  min: 0,
  max: 100,
  step: 1,
  default: 50,
  unit: '%',
};
const volts: NumberInput = {
  key: 'voltage',
  label: 'Voltage',
  type: 'number',
  min: 0,
  max: 15,
  step: 0.1,
  default: 5,
  unit: 'V',
};
const limit: NumberInput = {
  key: 'limit',
  label: 'Current limit',
  type: 'number',
  min: 0.01,
  max: 1,
  step: 0.01,
  default: 0.1,
  unit: 'A',
};
const light: NumberInput = {
  key: 'light',
  label: 'Light',
  type: 'number',
  min: 0,
  max: 100,
  step: 1,
  default: 50,
  unit: '%',
  words: [
    { at: 0, text: 'Dark' },
    { at: 50, text: 'Room light' },
    { at: 90, text: 'Sunlight' },
  ],
};
const temp: NumberInput = {
  key: 'temperature',
  label: 'Temperature',
  type: 'number',
  min: -20,
  max: 100,
  step: 1,
  default: 25,
  unit: '°C',
};

describe('slider keys and steps (REQ-INS-025)', () => {
  it('REQ-INS-025: arrows step by one step, Page Up/Down by ten, Home/End go to the ends', () => {
    expect(sliderKey(position, 50, 'ArrowRight')).toBe(51);
    expect(sliderKey(position, 50, 'ArrowUp')).toBe(51);
    expect(sliderKey(position, 50, 'ArrowLeft')).toBe(49);
    expect(sliderKey(position, 50, 'ArrowDown')).toBe(49);
    expect(sliderKey(position, 50, 'PageUp')).toBe(60);
    expect(sliderKey(position, 50, 'PageDown')).toBe(40);
    expect(sliderKey(position, 50, 'Home')).toBe(0);
    expect(sliderKey(position, 50, 'End')).toBe(100);
    expect(sliderKey(position, 50, 'a')).toBeNull();
  });

  it('REQ-INS-025, REQ-CMP-019: steps never leave the range and land exactly on the step', () => {
    expect(sliderKey(position, 98, 'PageUp')).toBe(100);
    expect(sliderKey(position, 3, 'PageDown')).toBe(0);
    expect(nudge(volts, 9, 1)).toBe(9.1);
    expect(nudge(volts, 0.3, -1)).toBe(0.2);
    expect(nudge(volts, 14.95, 1)).toBe(15);
    expect(nudge(limit, 0.25, 1)).toBe(0.26);
    expect(nudge(limit, 0.01, -1)).toBe(0.01);
  });

  it('REQ-INS-025: the value in words, with the number', () => {
    expect(valueText(position, 47)).toBe('47%');
    expect(valueText(volts, 9)).toBe('9.0 V');
    expect(valueText(limit, 0.25)).toBe('250 mA');
    expect(valueText(limit, 1)).toBe('1 A');
    expect(valueText(temp, -5)).toBe('−5 °C');
    expect(valueText(light, 0)).toBe('Dark · 0%');
    expect(valueText(light, 50)).toBe('Room light · 50%');
    expect(valueText(light, 89)).toBe('Room light · 89%');
    expect(valueText(light, 100)).toBe('Sunlight · 100%');
  });

  it('REQ-INS-025: a drag sends at most once per frame, and the last value on release', () => {
    const sent: number[] = [];
    const frames: (() => void)[] = [];
    const s = createFrameSender<number>(
      (v) => sent.push(v),
      (cb) => frames.push(cb),
    );
    s.push(1);
    s.push(2);
    s.push(3);
    expect(frames).toHaveLength(1);
    frames.shift()!();
    expect(sent).toEqual([3]);
    s.push(4);
    s.push(5);
    s.flush();
    expect(sent).toEqual([3, 5]);
    frames.shift()!(); // the frame after the release sends nothing more
    expect(sent).toEqual([3, 5]);
    s.flush();
    expect(sent).toEqual([3, 5]);
  });

  it('REQ-INS-025: the value is announced at most every 500 ms while dragging, and on release', () => {
    const a = createAnnouncer(500);
    expect(a('10%', 0)).toBe('10%');
    expect(a('11%', 200)).toBeNull();
    expect(a('12%', 499)).toBeNull();
    expect(a('13%', 500)).toBe('13%');
    expect(a('14%', 600, true)).toBe('14%');
  });
});

describe('Slider row (REQ-INS-025, REQ-UI-011)', () => {
  const row = (over: Partial<Parameters<typeof SliderRow>[0]> = {}) =>
    expand(
      <SliderRow
        id="p1-position"
        def={position}
        value={47}
        onInput={() => {}}
        onCommit={() => {}}
        {...over}
      />,
    );

  it('REQ-INS-025: label and value in words above a range with − and + buttons', () => {
    const els = row();
    const label = byAttr(els, 'class', 'slider-row__label')[0]!;
    expect(label.props['for']).toBe('p1-position');
    const range = findAll(els, (e) => e.type === 'input')[0]!;
    expect(range.props['type']).toBe('range');
    expect(range.props['id']).toBe('p1-position');
    expect(range.props['min']).toBe(0);
    expect(range.props['max']).toBe(100);
    expect(range.props['step']).toBe(1);
    expect(range.props['value']).toBe(47);
    expect(range.props['aria-valuetext']).toBe('47%');
    const buttons = findAll(els, (e) => e.type === 'button');
    expect(buttons.map((b) => b.props['aria-label'])).toEqual([
      'Decrease position',
      'Increase position',
    ]);
    expect(byAttr(els, 'data-value', 'position')).toHaveLength(1);
  });

  it('REQ-INS-025: − and + commit one step; a key commits its step and is consumed', () => {
    const onCommit = vi.fn();
    const els = row({ onCommit });
    const [minus, plus] = findAll(els, (e) => e.type === 'button');
    (minus!.props['onClick'] as () => void)();
    (plus!.props['onClick'] as () => void)();
    expect(onCommit.mock.calls).toEqual([[46], [48]]);
    const range = findAll(els, (e) => e.type === 'input')[0]!;
    const ev = { key: 'PageUp', preventDefault: vi.fn() };
    (range.props['onKeyDown'] as (e: unknown) => void)(ev);
    expect(onCommit).toHaveBeenLastCalledWith(57);
    expect(ev.preventDefault).toHaveBeenCalled();
    const tab = { key: 'Tab', preventDefault: vi.fn() };
    (range.props['onKeyDown'] as (e: unknown) => void)(tab);
    expect(tab.preventDefault).not.toHaveBeenCalled();
  });

  it('REQ-INS-025: dragging sends snapped values as input; release commits', () => {
    const onInput = vi.fn();
    const onCommit = vi.fn();
    const range = mountRange(
      <SliderRow id="v" def={volts} value={5} onInput={onInput} onCommit={onCommit} />,
    );
    range.fire('input', '7.300000001');
    expect(onInput.mock.calls).toEqual([[7.3]]);
    expect(onCommit).not.toHaveBeenCalled();
    range.fire('change', '7.4');
    expect(onCommit.mock.calls).toEqual([[7.4]]);
    expect(onInput).toHaveBeenCalledTimes(1);
  });

  it('REQ-INS-025, REQ-INS-020: several movements in one frame send once; the release commits once', () => {
    const sent: number[] = [];
    const frames: (() => void)[] = [];
    const spoken: [number, boolean][] = [];
    const live = createLiveSlider<number>(
      (v) => sent.push(v),
      (cb) => frames.push(cb),
      (v, force) => spoken.push([v, force]),
    );
    const range = mountRange(
      <SliderRow id="v" def={volts} value={5} onInput={live.onInput} onCommit={live.onCommit} />,
    );
    const frame = () => frames.splice(0).forEach((cb) => cb());
    // Four movements in each of three frames: one send a frame, the frame's last value.
    for (let f = 0; f < 3; f++) {
      for (let k = 0; k < 4; k++) range.fire('input', String(6 + f + k / 10));
      frame();
    }
    expect(sent).toEqual([6.3, 7.3, 8.3]);
    // Two more, then the release in the same frame: the commit sends at once, and that frame
    // has nothing left to send.
    range.fire('input', '8.5');
    range.fire('input', '8.6');
    range.fire('change', '8.6');
    expect(sent).toEqual([6.3, 7.3, 8.3, 8.6]);
    frame();
    expect(sent).toEqual([6.3, 7.3, 8.3, 8.6]);
    // Movements are polite; only the release speaks for sure.
    expect(spoken.filter(([, force]) => force)).toEqual([[8.6, true]]);
    expect(spoken.filter(([, force]) => !force)).toHaveLength(14);
  });

  it('REQ-INS-025: the release listener goes with the row', () => {
    const range = mountRange(
      <SliderRow id="v" def={volts} value={5} onInput={() => {}} onCommit={() => {}} />,
    );
    expect(range.added('change')).toBe(1);
    range.unmount();
    expect(range.added('change')).toBe(0);
  });

  it('REQ-INS-025: at an end, the button that would go past it is disabled', () => {
    const atMin = findAll(row({ value: 0 }), (e) => e.type === 'button');
    expect(atMin.map((b) => !!b.props['disabled'])).toEqual([true, false]);
    const atMax = findAll(row({ value: 100 }), (e) => e.type === 'button');
    expect(atMax.map((b) => !!b.props['disabled'])).toEqual([false, true]);
  });

  it('REQ-INS-025: a slider a lesson fixes is disabled, with its reason under it', () => {
    const els = row({ fixed: 'Set by the lesson' });
    const range = findAll(els, (e) => e.type === 'input')[0]!;
    expect(range.props['disabled']).toBe(true);
    expect(findAll(els, (e) => e.type === 'button').every((b) => b.props['disabled'])).toBe(true);
    const hint = byAttr(els, 'class', 'slider-row__hint')[0]!;
    expect(range.props['aria-describedby']).toBe(hint.props['id']);
  });

  it('REQ-INS-025: the polite live region holds the announced value', () => {
    const live = byAttr(row({ announce: '47%' }), 'aria-live', 'polite')[0]!;
    expect(live.props['class']).toContain('visually-hidden');
  });

  it("REQ-INS-020, REQ-UI-011: a Slider row can say its value in its own words (the Time menu's speeds)", () => {
    const els = row({ value: 30, text: (v: number) => `${v / 10}×` });
    const range = findAll(els, (e) => e.type === 'input')[0]!;
    expect(range.props['aria-valuetext']).toBe('3×');
  });
});
