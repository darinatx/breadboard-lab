/**
 * Pure message handler used by the worker entry (and by in-process tests).
 * Validates each message, applies it to the engine, solves and replies. Never throws.
 */
import type { Engine } from '../sim/engine.ts';
import type { SimSnapshot } from '../sim/snapshot.ts';
import { PROTOCOL_VERSION, type FromWorker } from './protocol.ts';

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const isRevision = (x: unknown): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= 0;

/** What the handler needs of the clock: setPowered starts and stops it (Phase 4 design §8). */
export interface ClockControl {
  start(): void;
  stop(): void;
}

const DAMAGE_KINDS = ['burned-out', 'overheated', 'blown'];
const validDamage = (x: unknown): boolean =>
  isObject(x) &&
  Object.values(x).every(
    (d) =>
      isObject(d) &&
      DAMAGE_KINDS.includes(String(d['kind'])) &&
      typeof d['at'] === 'number' &&
      Number.isFinite(d['at']),
  );

export function createHandler(
  engine: Engine,
  clock?: ClockControl,
): (msg: unknown) => FromWorker[] {
  const error = (message: string, revision?: number): FromWorker =>
    revision === undefined
      ? { v: 3, type: 'error', message }
      : { v: 3, type: 'error', revision, message };

  // Messages without their own engine revision still answer for theirs.
  const snap = (s: SimSnapshot, revision: number): FromWorker => ({
    v: 3,
    type: 'snapshot',
    snapshot: { ...s, revision },
  });

  return (msg) => {
    try {
      if (!isObject(msg)) return [error('message is not an object')];
      if (msg['v'] !== PROTOCOL_VERSION)
        return [error(`unsupported protocol version ${String(msg['v'])}`)];
      const revision = msg['revision'];
      if (!isRevision(revision)) return [error('missing or invalid revision')];

      if (msg['type'] === 'load') {
        const doc = msg['doc'];
        if (
          !isObject(doc) ||
          !isObject(doc['parts']) ||
          !isObject(doc['wires']) ||
          !isObject(doc['board'])
        ) {
          return [error('invalid document', revision)];
        }
        engine.load(doc as never, revision);
        return [{ v: 3, type: 'snapshot', snapshot: engine.solve() }];
      }

      if (msg['type'] === 'setInput') {
        const { partId, key, value } = msg;
        if (typeof partId !== 'string' || typeof key !== 'string')
          return [error('invalid setInput', revision)];
        if (typeof value !== 'boolean' && typeof value !== 'string' && typeof value !== 'number') {
          return [error('invalid input value', revision)];
        }
        const r = engine.setInput(partId, key, value, revision);
        // Always answer with a snapshot for this revision so the host never waits on it.
        const snapshot = { ...engine.solve(), revision };
        return r.ok
          ? [{ v: 3, type: 'snapshot', snapshot }]
          : [
              error(`setInput rejected: ${r.error.code}`, revision),
              { v: 3, type: 'snapshot', snapshot },
            ];
      }

      if (msg['type'] === 'setPowered') {
        if (typeof msg['on'] !== 'boolean') return [error('invalid setPowered', revision)];
        engine.setPowered(msg['on'], revision);
        if (msg['on']) clock?.start();
        else clock?.stop();
        return [{ v: 3, type: 'snapshot', snapshot: engine.solve() }];
      }

      if (msg['type'] === 'setMeter') {
        const m = msg['meter'];
        const hole = (h: unknown) => h === null || typeof h === 'string';
        const modes = ['off', 'V', 'A', 'ohm', 'continuity'];
        if (
          m !== null &&
          (!isObject(m) ||
            !modes.includes(String(m['mode'])) ||
            !hole(m['red']) ||
            !hole(m['black']))
        ) {
          return [error('invalid setMeter', revision)];
        }
        engine.setMeter(m as never, revision);
        return [{ v: 3, type: 'snapshot', snapshot: engine.solve() }];
      }

      if (msg['type'] === 'reset') return [snap(engine.reset(), revision)];

      if (msg['type'] === 'setDamageEnabled') {
        if (typeof msg['on'] !== 'boolean') return [error('invalid setDamageEnabled', revision)];
        engine.setDamageEnabled(msg['on']);
        return [snap(engine.solve(), revision)];
      }

      if (msg['type'] === 'setDamage') {
        if (!validDamage(msg['damage'])) return [error('invalid setDamage', revision)];
        engine.setDamage(msg['damage'] as never);
        return [snap(engine.solve(), revision)];
      }

      if (msg['type'] === 'replaceMeterFuse') {
        engine.replaceMeterFuse();
        return [snap(engine.solve(), revision)];
      }

      return [error(`unknown message type ${String(msg['type'])}`, revision)];
    } catch (e) {
      // A bug, not a user-data problem: report it and keep running (design §10).
      return [error(`internal error: ${e instanceof Error ? e.message : String(e)}`)];
    }
  };
}
