import { describe, expect, it } from 'vitest';
import { circuit } from '../circuit/builder.ts';
import { testCatalog } from '../../tests/helpers/testCatalog.ts';
import { createEngine } from '../sim/engine.ts';
import { REFERENCE_CIRCUITS } from '../sim/reference/circuits.ts';
import { createHandler } from './handler.ts';

const r1 = REFERENCE_CIRCUITS.find((c) => c.id === 'R1')?.doc;

describe('worker message handler', () => {
  it('REQ-SIM-014: load replies with a snapshot for that revision', () => {
    const handle = createHandler(createEngine(testCatalog));
    const [reply] = handle({ v: 4, type: 'load', revision: 4, doc: r1 });
    expect(reply?.type).toBe('snapshot');
    if (reply?.type === 'snapshot') {
      expect(reply.snapshot.revision).toBe(4);
      expect(Math.abs((reply.snapshot.parts['D1']?.current ?? 0) / (7 / 471.5) - 1)).toBeLessThan(
        0.02,
      );
    }
  });

  it.each([
    ['unknown type', { v: 4, type: 'explode', revision: 1 }],
    ['unknown version', { v: 2, type: 'load', revision: 1, doc: r1 }],
    ['not an object', 'hello'],
    ['bad revision', { v: 4, type: 'load', revision: -1, doc: r1 }],
    ['bad document', { v: 4, type: 'load', revision: 1, doc: { parts: 3 } }],
    [
      'bad input value',
      { v: 4, type: 'setInput', revision: 1, partId: 'S1', key: 'pressed', value: {} },
    ],
  ])('REQ-SIM-014: %s gets an error reply and the handler keeps working', (_name, msg) => {
    const handle = createHandler(createEngine(testCatalog));
    expect(handle(msg)[0]?.type).toBe('error');
    expect(handle({ v: 4, type: 'load', revision: 2, doc: r1 })[0]?.type).toBe('snapshot');
  });

  it('REQ-SIM-014: a rejected setInput still answers with a snapshot for its revision', () => {
    const handle = createHandler(createEngine(testCatalog));
    handle({ v: 4, type: 'load', revision: 1, doc: r1 });
    const replies = handle({
      v: 4,
      type: 'setInput',
      revision: 2,
      partId: 'R1',
      key: 'pressed',
      value: true,
    });
    expect(replies.map((r) => r.type)).toEqual(['error', 'snapshot']);
    expect(replies[1]?.type === 'snapshot' && replies[1].snapshot.revision).toBe(2);
  });
});

describe('worker message handler, protocol v2', () => {
  it('REQ-INS-001: setPowered off answers with an unpowered snapshot', () => {
    const handle = createHandler(createEngine(testCatalog));
    handle({ v: 4, type: 'load', revision: 1, doc: r1 });
    const [reply] = handle({ v: 4, type: 'setPowered', revision: 2, on: false });
    expect(reply?.type === 'snapshot' && reply.snapshot.status).toBe('no-circuit');
    expect(handle({ v: 4, type: 'setPowered', revision: 3, on: 'yes' })[0]?.type).toBe('error');
  });

  it('REQ-INS-005: setMeter answers with a meter reading; bad meters are rejected', () => {
    const handle = createHandler(createEngine(testCatalog));
    handle({ v: 4, type: 'load', revision: 1, doc: r1 });
    const [reply] = handle({
      v: 4,
      type: 'setMeter',
      revision: 2,
      meter: { mode: 'V', red: 'top+:9', black: 'top-:9' },
    });
    expect(reply?.type === 'snapshot' && reply.snapshot.meter?.state).toBe('ok');
    expect(
      handle({
        v: 4,
        type: 'setMeter',
        revision: 3,
        meter: { mode: 'kV', red: null, black: null },
      })[0]?.type,
    ).toBe('error');
  });
});

describe('worker message handler, protocol v3 and v4', () => {
  const noResistor = circuit()
    .part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' })
    .part('D1', 'led-red', { anode: 'top+:10', cathode: 'top-:10' })
    .build();

  it('REQ-SIM-018: setPowered starts and stops the clock', () => {
    const calls: string[] = [];
    const engine = createEngine(testCatalog);
    const handle = createHandler(engine, {
      start: () => calls.push('start'),
      stop: () => calls.push('stop'),
      setPaused: () => {},
      setSpeed: () => {},
      step: (t) => engine.advance(t),
    });
    handle({ v: 4, type: 'setPowered', revision: 1, on: true });
    handle({ v: 4, type: 'setPowered', revision: 2, on: false });
    expect(calls).toEqual(['start', 'stop']);
  });

  it('REQ-FAIL-003, REQ-FAIL-015, REQ-FAIL-016: reset, setDamage and setDamageEnabled reach the engine', () => {
    const engine = createEngine(testCatalog);
    const handle = createHandler(engine);
    handle({ v: 4, type: 'load', revision: 1, doc: r1 });
    const [damaged] = handle({
      v: 4,
      type: 'setDamage',
      revision: 2,
      damage: { D1: { kind: 'burned-out', at: 1 } },
    });
    expect(damaged?.type === 'snapshot' && damaged.snapshot.parts['D1']?.damage?.kind).toBe(
      'burned-out',
    );
    handle({ v: 4, type: 'setDamageEnabled', revision: 3, on: false });
    handle({ v: 4, type: 'setDamage', revision: 4, damage: {} });
    handle({ v: 4, type: 'load', revision: 5, doc: noResistor });
    expect(engine.advance(0.5).events?.[0]?.wouldHave).toBe(true);
    const [reset] = handle({ v: 4, type: 'reset', revision: 6 });
    expect(reset?.type === 'snapshot' && reset.snapshot.simTime).toBe(0);
    const [fuse] = handle({ v: 4, type: 'replaceMeterFuse', revision: 7 });
    expect(fuse?.type).toBe('snapshot');
  });

  it.each([
    [
      'bad damage map',
      { v: 4, type: 'setDamage', revision: 1, damage: { D1: { kind: 'melted', at: 0 } } },
    ],
    ['bad damage setting', { v: 4, type: 'setDamageEnabled', revision: 1, on: 'yes' }],
  ])('REQ-SIM-014: %s is rejected with an error', (_label, msg) => {
    const [reply] = createHandler(createEngine(testCatalog))(msg);
    expect(reply?.type).toBe('error');
  });

  it('REQ-INS-019, REQ-INS-020, REQ-INS-021: Pause, Step, speed and scope reach the clock and engine', () => {
    const engine = createEngine(testCatalog);
    const calls: string[] = [];
    const handle = createHandler(engine, {
      start: () => calls.push('start'),
      stop: () => calls.push('stop'),
      setPaused: (on) => calls.push(`paused:${on}`),
      setSpeed: (x) => calls.push(`speed:${x}`),
      step: (t) => {
        calls.push(`step:${t}`);
        return engine.advance(t);
      },
    });
    handle({ v: 4, type: 'load', revision: 1, doc: r1 });
    handle({ v: 4, type: 'setPowered', revision: 2, on: true });
    handle({ v: 4, type: 'setPaused', revision: 3, on: true });
    const [stepped] = handle({ v: 4, type: 'step', revision: 4, seconds: 0.01 });
    expect(stepped?.type === 'snapshot' && stepped.snapshot.revision).toBe(4);
    expect(stepped?.type === 'snapshot' && stepped.snapshot.simTime).toBeCloseTo(0.01, 12);
    handle({ v: 4, type: 'setSpeed', revision: 5, speed: 0.1 });
    expect(calls).toEqual(['start', 'paused:true', 'step:0.01', 'speed:0.1']);
    const scope = {
      channels: [
        { probe: 'a10', on: true },
        { probe: null, on: false },
      ],
      ground: null,
      timePerDiv: 0.001,
      trigger: { mode: 'off', source: 0, edge: 'rise', level: 1 },
      armed: 0,
    };
    const [withScope] = handle({ v: 4, type: 'setScope', revision: 6, scope } as never);
    expect(withScope?.type === 'snapshot' && withScope.snapshot.scope?.columns).toBe(500);
    const [off] = handle({ v: 4, type: 'setScope', revision: 7, scope: null });
    expect(off?.type === 'snapshot' && off.snapshot.scope).toBeUndefined();
  });

  it('REQ-SIM-014: bad Step sizes, speeds and scope settings are refused with an error', () => {
    const handle = createHandler(createEngine(testCatalog));
    const err = (m: unknown) => handle(m)[0]?.type;
    expect(err({ v: 4, type: 'step', revision: 1, seconds: 0.5 })).toBe('error');
    expect(err({ v: 4, type: 'setSpeed', revision: 2, speed: 100 })).toBe('error');
    expect(err({ v: 4, type: 'setSpeed', revision: 3, speed: Number.NaN })).toBe('error');
    expect(err({ v: 4, type: 'setPaused', revision: 4, on: 'yes' })).toBe('error');
    expect(err({ v: 4, type: 'setScope', revision: 5, scope: { channels: [] } })).toBe('error');
    expect(err({ v: 3, type: 'setPaused', revision: 6, on: true })).toBe('error');
  });

  it("REQ-SIM-014: clock snapshots after any message carry that message's revision", () => {
    const engine = createEngine(testCatalog);
    const handle = createHandler(engine);
    handle({ v: 4, type: 'load', revision: 1, doc: r1 });
    handle({ v: 4, type: 'replaceMeterFuse', revision: 9 });
    expect(engine.advance(0.05).revision).toBe(9);
  });
});
