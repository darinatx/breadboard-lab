/** Board nets and connectivity queries (design §3.3; REQ-BB-003…007). */
import { err, ok, type Result } from '../core/result.ts';
import { positionOf, holeAt, type Point } from './geometry.ts';
import {
  allHoleKeys,
  parseHoleKey,
  type BoardError,
  type BoardNetId,
  type HoleAddress,
  type HoleKey,
} from './keys.ts';

export interface BoardSpec {
  splitRails: boolean;
}

export const DEFAULT_BOARD_SPEC: BoardSpec = { splitRails: false };

export interface Board {
  readonly spec: BoardSpec;
  holes(): readonly HoleKey[];
  position(h: HoleKey): Result<Point, BoardError>;
  holeAt(x: number, y: number, tol: number): HoleKey | null;
  boardNetOf(h: HoleKey): Result<BoardNetId, BoardError>;
  holesInBoardNet(n: BoardNetId): Result<readonly HoleKey[], BoardError>;
  areConnected(a: HoleKey, b: HoleKey): Result<boolean, BoardError>;
  boardNets(): readonly BoardNetId[];
}

function netFor(a: HoleAddress, spec: BoardSpec): BoardNetId {
  if (a.kind === 'strip') return `strip:${a.row}:${'abcde'.includes(a.col) ? 'ae' : 'fj'}`;
  if (!spec.splitRails) return `rail:${a.rail}`;
  return `rail:${a.rail}:${a.index <= 25 ? '1-25' : '26-50'}`;
}

export function createBoard(spec: BoardSpec = DEFAULT_BOARD_SPEC): Board {
  const frozenSpec: BoardSpec = Object.freeze({ ...spec });
  const holes = Object.freeze(allHoleKeys());
  const netOf = new Map<HoleKey, BoardNetId>();
  const members = new Map<BoardNetId, HoleKey[]>();
  for (const h of holes) {
    const r = parseHoleKey(h);
    if (!r.ok) continue;
    const net = netFor(r.value, frozenSpec);
    netOf.set(h, net);
    const list = members.get(net);
    if (list) list.push(h);
    else members.set(net, [h]);
  }
  for (const list of members.values()) Object.freeze(list);
  const nets = Object.freeze([...members.keys()]);

  const boardNetOf = (h: HoleKey): Result<BoardNetId, BoardError> => {
    const n = netOf.get(h);
    return n === undefined ? err({ code: 'invalid-hole-key', key: h }) : ok(n);
  };

  return {
    spec: frozenSpec,
    holes: () => holes,
    position(h) {
      const r = parseHoleKey(h);
      return r.ok ? ok(positionOf(r.value)) : r;
    },
    holeAt,
    boardNetOf,
    holesInBoardNet(n) {
      const list = members.get(n);
      return list ? ok(list) : err({ code: 'unknown-board-net', net: n });
    },
    areConnected(a, b) {
      const na = boardNetOf(a);
      if (!na.ok) return na;
      const nb = boardNetOf(b);
      if (!nb.ok) return nb;
      return ok(na.value === nb.value);
    },
    boardNets: () => nets,
  };
}
