/** A small valid lesson for unit tests (Phase 5): 9 V battery and 470 Ω locked, add an LED. */
import type { Lesson } from '../../src/lessons/schema.ts';

export function sampleLesson(): Lesson {
  return {
    id: 'test-first-light',
    chapter: 1,
    order: 1,
    title: 'First light',
    intro: 'Put an LED in so [B1] can light it.',
    start: {
      doc: {
        schemaVersion: 1,
        board: { splitRails: false },
        parts: {
          B1: {
            id: 'B1',
            defId: 'battery-9v',
            label: 'B1',
            rotation: 0,
            pinHoles: { '+': 'top+:1', '-': 'top-:1' },
          },
          R1: {
            id: 'R1',
            defId: 'resistor-470',
            label: 'R1',
            rotation: 0,
            pinHoles: { '1': 'top+:5', '2': 'a10' },
          },
        },
        wires: { W1: { id: 'W1', from: 'c12', to: 'top-:10', color: 'black', bendPoints: [] } },
      },
      locked: ['B1', 'R1', 'W1'],
    },
    roles: {
      B1: { kind: 'battery', part: 'B1' },
      R1: { kind: 'resistor', part: 'R1' },
      LED1: { kind: 'led' },
    },
    bin: [{ defId: 'led-red', max: 1 }],
    tools: { wire: true, meter: false },
    objectives: [
      {
        id: 'lit',
        text: 'Make [LED1] light up',
        check: { kind: 'part-state', role: 'LED1', state: 'lit', value: true },
      },
    ],
    hints: [
      { text: 'An LED needs current through it.' },
      { text: 'Put [LED1] between row 10 and row 12.' },
      {
        text: 'Long leg in b10, short leg in b12.',
        ghost: {
          parts: [
            {
              id: 'G1',
              defId: 'led-red',
              label: 'LED1',
              rotation: 0,
              pinHoles: { anode: 'b10', cathode: 'b12' },
            },
          ],
          wires: [],
        },
      },
    ],
    detectors: ['led-backwards', 'one-strip'],
    recap: '[LED1] carries {{LED1.current}}.',
  };
}

/** A small valid steps lesson (Phase 5 amendment 1): read, point, place, light. */
export function sampleStepsLesson(): Lesson {
  const l = sampleLesson();
  return {
    ...l,
    id: 'test-steps',
    mode: 'steps',
    introFigure: {
      rows: [1, 12],
      labels: [
        { target: 'c10', text: 'A hole' },
        { target: 'channel', text: 'The middle channel' },
        { target: 'top+', text: 'The + rail' },
      ],
    },
    objectives: [
      { id: 'read', text: 'Read this, then press **Next**.', check: { kind: 'info' } },
      {
        id: 'point',
        text: 'Point at hole **c10**.',
        tip: 'On a phone, press and hold.',
        marks: { holes: ['c10'] },
        check: { kind: 'point', hole: 'c10', excludes: ['f10'] },
      },
      {
        id: 'place',
        text: 'Place [LED1] in the marked rows.',
        marks: { holes: ['b10', 'b12'] },
        check: { kind: 'action', action: 'place' },
      },
      {
        id: 'lit',
        text: 'Press **Run** to light [LED1].',
        marks: { roles: ['LED1'] },
        check: { kind: 'part-state', role: 'LED1', state: 'lit', value: true },
      },
    ],
    hints: [],
  };
}
