import { describe, expect, it } from 'vitest';
import { keepUnits, limitRows, meterText, pinShort, ratingTiles, si } from './format.ts';

describe('formatting', () => {
  it('REQ-INS-010: values use 4 significant figures and SI prefixes', () => {
    expect(si(0.014853, 'A')).toBe('14.85 mA');
    expect(si(0.0149, 'A')).toBe('14.90 mA');
    expect(si(4.5, 'V')).toBe('4.500 V');
    expect(si(2200, 'Ω')).toBe('2.200 kΩ');
    expect(si(0, 'V')).toBe('0.000 V');
    expect(si(-2.5e-6, 'A')).toBe('-2.500 µA');
    expect(si(0.99999, 'V')).toBe('1.000 V');
    expect(si(0.00099999, 'A')).toBe('1.000 mA');
    expect(si(4700, 'Ω', { trim: true })).toBe('4.7 kΩ');
  });

  it('REQ-INS-005: the meter shows readings, OL, PWR or dashes', () => {
    expect(meterText({ mode: 'V', state: 'ok', value: 4.5 })).toBe('4.500 V');
    expect(meterText({ mode: 'V', state: 'no-probe', value: 0 })).toBe('- - - -');
    expect(meterText({ mode: 'ohm', state: 'over', value: 0 })).toBe('OL');
    expect(meterText({ mode: 'ohm', state: 'powered', value: 0 })).toBe('PWR');
    expect(meterText({ mode: 'ohm', state: 'ok', value: 470 })).toBe('470.0 Ω');
  });
});

describe('meter resolution', () => {
  it('REQ-INS-005: readings below the meter resolution show as zero, with no sign', () => {
    expect(meterText({ mode: 'A', state: 'ok', value: -8.118e-12 })).toBe('0.000 A');
    expect(meterText({ mode: 'A', state: 'ok', value: 4e-8 })).toBe('0.000 A');
    expect(meterText({ mode: 'V', state: 'ok', value: -3e-9 })).toBe('0.000 V');
    expect(meterText({ mode: 'V', state: 'ok', value: 5e-5 })).toBe('0.000 V');
    // At and above the resolution the reading is shown as usual.
    expect(meterText({ mode: 'A', state: 'ok', value: 1e-7 })).toBe('100.0 nA');
    expect(meterText({ mode: 'A', state: 'ok', value: -0.007068 })).toBe('-7.068 mA');
    expect(meterText({ mode: 'V', state: 'ok', value: 2e-4 })).toBe('200.0 µV');
    expect(meterText({ mode: 'Ω', state: 'ok', value: 2200 })).toBe('2.200 kΩ');
  });
});

describe('limits (Phase 4)', () => {
  it('REQ-INS-011: running, each rated value shows beside its limit, amber from 80%, red above', () => {
    expect(
      limitRows(
        { maxCurrent: 0.02, maxReverseVoltage: 5 },
        { current: 0.0149, power: 0.03, across: 2 },
      ),
    ).toMatchObject([
      { key: 'current', label: 'Current', text: '14.90 mA of 20 mA max', level: 'ok' },
    ]);
    expect(
      limitRows({ maxCurrent: 0.02 }, { current: 0.0149, power: 0, across: 2 })[0],
    ).toMatchObject({ max: '20 mA', fraction: 0.745 });
    expect(limitRows({ maxCurrent: 0.02 }, { current: 0.017, power: 0, across: 2 })[0]?.level).toBe(
      'warn',
    );
    expect(
      limitRows({ maxCurrent: 0.02 }, { current: -0.03, power: 0, across: -6 })[0],
    ).toMatchObject({
      key: 'current',
      label: 'Current',
      text: '30.00 mA of 20 mA max',
      level: 'over',
    });
    expect(
      limitRows({ maxPower: 0.25 }, { current: 0.089, power: 0.786, across: 8.87 }),
    ).toMatchObject([
      { key: 'power', label: 'Power', text: '786.0 mW of 250 mW max', level: 'over' },
    ]);
    // Reversed: the reverse voltage is shown against its limit.
    expect(
      limitRows(
        { maxCurrent: 0.02, maxReverseVoltage: 5 },
        { current: -1e-9, power: 0, across: -4.5 },
      )[1],
    ).toMatchObject({
      key: 'reverse',
      label: 'Reverse voltage',
      text: '4.500 V of 5 V max',
      level: 'warn',
    });
  });

  it('REQ-FAIL-011: a blown meter fuse reads FUSE', () => {
    expect(meterText({ mode: 'A', state: 'fuse', value: null })).toBe('FUSE');
  });
});

describe('compact inspector', () => {
  it('REQ-INS-010: pin tiles use short pin names with the sign', () => {
    expect(pinShort('Anode (+, long leg)')).toBe('Anode +');
    expect(pinShort('Cathode (−, short leg)')).toBe('Cathode −');
    expect(pinShort('Anode')).toBe('Anode');
    expect(pinShort('+')).toBe('+');
    // REQ-UI-007: a bare pin number reads as a leg.
    expect(pinShort('1')).toBe('Leg 1');
    expect(pinShort('2')).toBe('Leg 2');
  });
});

describe('capacitor voltage limits (REQ-CMP-014, REQ-FAIL-021, REQ-FAIL-022)', () => {
  it('REQ-CMP-014: a working-voltage rating is a limit row and a stopped tile', () => {
    const rows = limitRows({ maxWorkingVoltage: 16 }, { current: 0, power: 0, across: 12.8 });
    expect(rows).toEqual([
      {
        key: 'voltage',
        label: 'Voltage',
        text: '12.80 V of 16 V max',
        max: '16 V',
        value: '12.8 V',
        fraction: 0.8,
        level: 'warn',
      },
    ]);
    expect(ratingTiles({ maxWorkingVoltage: 16, maxReverseWorkingVoltage: 1 })).toEqual([
      { key: 'voltage', label: 'Max voltage', value: '16 V' },
      { key: 'reverse', label: 'Max reverse', value: '1 V' },
    ]);
  });

  it('REQ-FAIL-021: reversed, an electrolytic is held to its reverse limit', () => {
    const rows = limitRows(
      { maxWorkingVoltage: 16, maxReverseWorkingVoltage: 1 },
      { current: 0, power: 0, across: -2 },
    );
    expect(rows.map((r) => [r.key, r.max, r.fraction, r.level])).toEqual([
      ['reverse', '1 V', 2, 'over'],
    ]);
  });

  it('REQ-FAIL-022: a part without polarity counts either direction against its rating', () => {
    const rows = limitRows({ maxWorkingVoltage: 50 }, { current: 0, power: 0, across: -25 });
    expect(rows.map((r) => [r.key, r.fraction])).toEqual([['voltage', 0.5]]);
  });
});

describe('inspector ratings while stopped', () => {
  it('REQ-INS-011: stopped, each rating is a tile with a short label and the limit', () => {
    expect(ratingTiles({ maxCurrent: 0.02, maxReverseVoltage: 5 })).toEqual([
      { key: 'current', label: 'Max current', value: '20 mA' },
      { key: 'reverse', label: 'Max reverse', value: '5 V' },
    ]);
    expect(ratingTiles({ maxPower: 0.25 })).toEqual([
      { key: 'power', label: 'Max power', value: '250 mW' },
    ]);
    expect(ratingTiles({})).toEqual([]);
  });

  it('REQ-UI-007: a number never wraps away from its unit in running text', () => {
    expect(keepUnits('97 times its 20 mA limit, for 280 µs at 9 V and 1.5 Ω')).toBe(
      '97 times its 20\u00a0mA limit, for 280\u00a0µs at 9\u00a0V and 1.5\u00a0Ω',
    );
    expect(keepUnits('LED1 burned out after 2 seconds')).toBe('LED1 burned out after 2 seconds');
  });
});

describe('a value held at its limit (Phase 7a design §2, Limits as set)', () => {
  it('REQ-INS-011, REQ-CMP-019: a supply holding its limit reads amber at 100%, not red from solver rounding', () => {
    // A bench supply in CC at a 10 mA limit reads 10.000000000005 mA.
    const [held] = limitRows(
      { maxCurrent: 0.01 },
      { current: 0.010000000000005, power: 0, across: 5 },
    );
    expect(held?.level).toBe('warn');
    expect(held?.max).toBe('10 mA');
    const [over] = limitRows({ maxCurrent: 0.01 }, { current: 0.01001, power: 0, across: 5 });
    expect(over?.level).toBe('over');
  });
});
