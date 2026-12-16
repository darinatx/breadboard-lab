/**
 * Failure checks for `npm run sim:demo` (REQ-FAIL-018; Phase 4 design §14): each runs a
 * document on the sim clock and checks what failed and when. Pure.
 */
import type { Catalog } from '../../catalog/index.ts';
import { circuit } from '../../circuit/builder.ts';
import type { CircuitDocument } from '../../circuit/document.ts';
import { createEngine } from '../engine.ts';
import type { FailureEvent, SimSnapshot } from '../snapshot.ts';

export interface FailureCheck {
  id: string;
  title: string;
  doc: CircuitDocument;
  /** Sim seconds to run, in steps of `step`. */
  seconds: number;
  step: number;
  judge(events: FailureEvent[], last: SimSnapshot): { pass: boolean; detail: string };
}

const nine = () => circuit().part('B1', 'battery-9v', { '+': 'top+:1', '-': 'top-:1' });
const ms = (s: number) => `${(s * 1000).toFixed(2)} ms`;

export const FAILURE_CHECKS: FailureCheck[] = [
  {
    id: 'F1',
    title: '9 V → red LED, no resistor: burns out within 1 s',
    doc: nine().part('D1', 'led-red', { anode: 'top+:10', cathode: 'top-:10' }).build(),
    seconds: 1,
    step: 0.05,
    judge(events) {
      const e = events.find((x) => x.partId === 'D1');
      return e && e.kind === 'burned-out' && e.at < 1
        ? { pass: true, detail: `burned out at ${ms(e.at)}` }
        : { pass: false, detail: 'no failure' };
    },
  },
  {
    id: 'F2',
    title: '9 V → 470 Ω → red LED: survives 10 min',
    doc: nine()
      .part('R1', 'resistor-470', { '1': 'top+:5', '2': 'a10' })
      .part('D1', 'led-red', { anode: 'b10', cathode: 'b12' })
      .wire('c12', 'top-:10')
      .build(),
    seconds: 600,
    step: 1,
    judge(events, last) {
      const heat = last.parts['D1']?.heat ?? NaN;
      return events.length === 0 && heat < 1
        ? { pass: true, detail: `no failure in 600 s; LED heat ${heat.toFixed(2)}` }
        : { pass: false, detail: `${events.length} failure(s)` };
    },
  },
  {
    id: 'F3',
    title: '9 V shorted through a 250 mA fuse: fuse blows, battery safe',
    doc: nine().part('F1', 'fuse-250ma', { '1': 'top+:5', '2': 'top-:5' }).build(),
    seconds: 1,
    step: 0.05,
    judge(events, last) {
      const fuse = events.find((x) => x.partId === 'F1');
      const battery = last.parts['B1'];
      const pass =
        fuse?.kind === 'blown' && fuse.at < 0.1 && !battery?.damage && (battery?.heat ?? 1) < 0.05;
      return {
        pass,
        detail: fuse
          ? `fuse blew at ${ms(fuse.at)}; battery heat ${(battery?.heat ?? NaN).toFixed(3)}`
          : 'fuse did not blow',
      };
    },
  },
];

export interface FailureResult {
  id: string;
  title: string;
  pass: boolean;
  detail: string;
}

export function runFailureCheck(cat: Catalog, c: FailureCheck): FailureResult {
  const e = createEngine(cat);
  e.load(c.doc, 1);
  const events: FailureEvent[] = [];
  let last = e.solve();
  for (let k = 0; k < Math.round(c.seconds / c.step); k++) {
    last = e.advance(c.step);
    events.push(...(last.events ?? []));
  }
  return { id: c.id, title: c.title, ...c.judge(events, last) };
}
