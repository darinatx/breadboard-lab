import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import type { MeterConfig } from '../sim/instruments/meter.ts';
import { context, simulate } from '../../tests/helpers/lessonSim.ts';
import { detect } from './detectors.ts';
import type { DetectorId } from './schema.ts';

const keys = (
  ids: DetectorId[],
  doc: ReturnType<ReturnType<typeof circuit>['build']>,
  meter?: MeterConfig,
) => detect(ids, context(doc, simulate(doc, meter ? { meter } : {}))).map((m) => m.key);

const loop = (led: { anode: string; cathode: string }) =>
  circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
    .part('D1', 'led-red', led)
    .wire('c14', 'top-:10');

describe('mistake detectors', () => {
  it('REQ-LES-014: LED backwards — a reversed LED in a powered loop', () => {
    expect(keys(['led-backwards'], loop({ anode: 'b14', cathode: 'b10' }).build())).toEqual([
      'led-backwards:D1',
    ]);
    expect(keys(['led-backwards'], loop({ anode: 'b10', cathode: 'b14' }).build())).toEqual([]);
    // Backwards but not in a closed loop: nothing to say yet.
    expect(keys(['led-backwards'], loop({ anode: 'b30', cathode: 'b10' }).build())).toEqual([]);
  });

  it('REQ-LES-014: both legs in one strip — a two-leg part bypassed by its strip', () => {
    expect(keys(['one-strip'], loop({ anode: 'b10', cathode: 'e10' }).build())).toEqual([
      'one-strip:D1',
    ]);
    expect(keys(['one-strip'], loop({ anode: 'b10', cathode: 'b14' }).build())).toEqual([]);
    // Rows 10 a–e and f–j are different strips (the channel splits them).
    expect(keys(['one-strip'], loop({ anode: 'e10', cathode: 'f10' }).build())).toEqual([]);
  });

  it('REQ-LES-014: wrong rail — battery + on a blue rail or − on a red rail', () => {
    const swapped = circuit().part('B1', 'battery-9v', { '+': 'top-:1', '-': 'top+:1' }).build();
    expect(keys(['wrong-rail'], swapped)).toEqual(['wrong-rail:B1']);
    const viaWire = circuit()
      .part('B1', 'battery-9v', { '+': 'a40', '-': 'top-:1' })
      .wire('b40', 'bottom-:3')
      .build();
    expect(keys(['wrong-rail'], viaWire)).toEqual(['wrong-rail:B1']);
    expect(keys(['wrong-rail'], loop({ anode: 'b10', cathode: 'b14' }).build())).toEqual([]);
  });

  it('REQ-LES-014: not across the channel — a pushbutton with both sides in one strip', () => {
    const across = circuit().part('S1', 'pushbutton-tactile', {
      '1a': 'e10',
      '1b': 'f10',
      '2a': 'e12',
      '2b': 'f12',
    });
    expect(keys(['not-across-channel'], across.build())).toEqual([]);
    const sideways = circuit().part('S1', 'pushbutton-tactile', {
      '1a': 'a10',
      '1b': 'd10',
      '2a': 'a12',
      '2b': 'd12',
    });
    expect(keys(['not-across-channel'], sideways.build())).toEqual([]);
    const oneStrip = circuit().part('S1', 'pushbutton-tactile', {
      '1a': 'a10',
      '1b': 'a13',
      '2a': 'c10',
      '2b': 'c13',
    });
    expect(keys(['not-across-channel'], oneStrip.build())).toEqual(['not-across-channel:S1']);
    // The pushbutton is not a two-leg part, so the one-strip detector leaves it alone.
    expect(keys(['one-strip'], oneStrip.build())).toEqual([]);
  });

  it('REQ-LES-014: ammeter in parallel — amps probes across a part', () => {
    const doc = loop({ anode: 'b10', cathode: 'b14' }).build();
    expect(keys(['ammeter-parallel'], doc, { mode: 'A', red: 'e10', black: 'e14' })).toEqual([
      'ammeter-parallel:__meter',
    ]);
    expect(keys(['ammeter-parallel'], doc, { mode: 'V', red: 'e10', black: 'e14' })).toEqual([]);
    // In series: the LED moved to row 20; the meter closes the gap.
    const gap = loop({ anode: 'b20', cathode: 'b14' }).build();
    gap.parts['D1']!.pinHoles = { anode: 'b20', cathode: 'b14' };
    expect(keys(['ammeter-parallel'], gap, { mode: 'A', red: 'e10', black: 'e20' })).toEqual([]);
  });

  it('REQ-LES-014: only enabled detectors run, and each mistake names its part', () => {
    const doc = loop({ anode: 'b14', cathode: 'b10' }).build();
    expect(detect([], context(doc, simulate(doc)))).toEqual([]);
    const [m] = detect(['led-backwards'], context(doc, simulate(doc)));
    expect(m).toMatchObject({ partId: 'D1', title: 'D1 is in backwards' });
    expect(m?.text).toMatch(/Flip it/);
  });

  it('REQ-LES-014, REQ-LES-025: the backwards card says it stays dark, not that no current flows', () => {
    const doc = loop({ anode: 'b14', cathode: 'b10' }).build();
    const [m] = detect(['led-backwards'], context(doc, simulate(doc)));
    expect(m?.text).toBe(
      'D1 only lights when current goes in at its long leg (+) and out at its short leg (−). Flip it round.',
    );
  });
});
