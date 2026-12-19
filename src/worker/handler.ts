/**
 * Pure message handler used by the worker entry (and by in-process tests).
 * Validates each message, applies it to the engine, solves and replies. Never throws.
 */
import type { Engine } from '../sim/engine.ts';
import type { SimSnapshot } from '../sim/snapshot.ts';
import { MAX_SPEED, MIN_SPEED, PROTOCOL_VERSION, STEP_SIZES, type FromWorker } from './protocol.ts';

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const isRevision = (x: unknown): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= 0;

/**
 * What the handler needs of the clock: setPowered starts and stops it (Phase 4 design §8);
 * Pause, Step and speed (Phase 7a design §5.5).
 */
export interface ClockControl {
  start(): void;
  stop(): void;
  setPaused(on: boolean): void;
  setSpeed(speed: number): void;
  step(seconds: number): SimSnapshot;
}

const isHole = (h: unknown) => h === null || typeof h === 'string';
const TIME_PER_DIV_MIN = 1e-4;
const TIME_PER_DIV_MAX = 10;

/** A well-formed scope configuration (design §3.2). */
function validScope(x: unknown): boolean {
  if (x === null) return true;
  if (!isObject(x)) return false;
  const chs = x['channels'];
  const t = x['trigger'];
  const tpd = x['timePerDiv'];
  return (
    Array.isArray(chs) &&
    chs.length === 2 &&
    chs.every((c) => isObject(c) && isHole(c['probe']) && typeof c['on'] === 'boolean') &&
    isHole(x['ground']) &&
    typeof tpd === 'number' &&
    tpd >= TIME_PER_DIV_MIN &&
    tpd <= TIME_PER_DIV_MAX &&
    isObject(t) &&
    ['off', 'auto', 'single'].includes(String(t['mode'])) &&
    (t['source'] === 0 || t['source'] === 1) &&
    (t['edge'] === 'rise' || t['edge'] === 'fall') &&
    typeof t['level'] === 'number' &&
    Number.isFinite(t['level']) &&
    typeof x['armed'] === 'number'
  );
}

const DAMAGE_KINDS = ['burned-out', 'overheated', 'blown', 'vented'];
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
      ? { v: 4, type: 'error', message }
      : { v: 4, type: 'error', revision, message };

  // Messages without their own engine revision still answer for theirs.
  const snap = (s: SimSnapshot, revision: number): FromWorker => ({
    v: 4,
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
      // Clock snapshots after this message carry its revision, so the host keeps them.
      engine.setRevision(revision);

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
        return [{ v: 4, type: 'snapshot', snapshot: engine.solve() }];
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
          ? [{ v: 4, type: 'snapshot', snapshot }]
          : [
              error(`setInput rejected: ${r.error.code}`, revision),
              { v: 4, type: 'snapshot', snapshot },
            ];
      }

      if (msg['type'] === 'setPowered') {
        if (typeof msg['on'] !== 'boolean') return [error('invalid setPowered', revision)];
        engine.setPowered(msg['on'], revision);
        if (msg['on']) clock?.start();
        else clock?.stop();
        return [{ v: 4, type: 'snapshot', snapshot: engine.solve() }];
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
        return [{ v: 4, type: 'snapshot', snapshot: engine.solve() }];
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

      if (msg['type'] === 'setPaused') {
        if (typeof msg['on'] !== 'boolean') return [error('invalid setPaused', revision)];
        clock?.setPaused(msg['on']);
        return [snap(engine.solve(), revision)];
      }

      if (msg['type'] === 'step') {
        const seconds = msg['seconds'];
        if (!STEP_SIZES.includes(seconds as never)) return [error('invalid step', revision)];
        return [
          snap(clock ? clock.step(seconds as number) : engine.advance(seconds as number), revision),
        ];
      }

      if (msg['type'] === 'setSpeed') {
        const speed = msg['speed'];
        if (typeof speed !== 'number' || !(speed >= MIN_SPEED && speed <= MAX_SPEED))
          return [error('invalid setSpeed', revision)];
        clock?.setSpeed(speed);
        return [snap(engine.solve(), revision)];
      }

      if (msg['type'] === 'setScope') {
        if (!validScope(msg['scope'])) return [error('invalid setScope', revision)];
        engine.setScope(msg['scope'] as never);
        return [snap(engine.solve(), revision)];
      }

      return [error(`unknown message type ${String(msg['type'])}`, revision)];
    } catch (e) {
      // A bug, not a user-data problem: report it and keep running (design §10).
      return [error(`internal error: ${e instanceof Error ? e.message : String(e)}`)];
    }
  };
}
