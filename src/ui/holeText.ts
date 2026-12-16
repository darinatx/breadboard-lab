/** Hole readout text (design §8; REQ-BB-016). Pure. */
import type { Board } from '../board/board.ts';
import { parseHoleKey, type HoleKey } from '../board/keys.ts';
import { railX } from '../board/geometry.ts';
import type { Rotation } from '../render/viewport.ts';

const connected = (n: number) => `${n} hole${n === 1 ? '' : 's'} connected`;

/**
 * Rails are named by color, sign and the screen side they are drawn on, never "top" alone:
 * upright (90°), the top rails are on the right and the bottom rails on the left.
 */
export function describeHole(
  board: Board,
  key: HoleKey,
  rotation: Rotation = 0,
  /** Holes the highlight shows (strips plus wires); defaults to the board's own strip or rail. */
  connectedCount?: number,
): string {
  const addr = parseHoleKey(key);
  const net = board.boardNetOf(key);
  if (!addr.ok || !net.ok) return '';
  const members = board.holesInBoardNet(net.value);
  const count = connectedCount ?? (members.ok ? members.value.length : 0);
  const a = addr.value;
  if (a.kind === 'strip') {
    const side = 'abcde'.includes(a.col) ? 'a–e' : 'f–j';
    return `${key} — row ${a.row}, ${side} (${connected(count)})`;
  }
  const top = a.rail.startsWith('top');
  const plus = a.rail.endsWith('+');
  const side = rotation === 90 ? (top ? 'right' : 'left') : top ? 'top' : 'bottom';
  const name = plus ? 'Red + rail' : 'Blue − rail';
  return `${name} (${side}), hole ${a.index} (${connected(count)})`;
}

/**
 * A short hole name as the player sees it (guidelines §5): a strip hole by its key ("c12"),
 * a rail hole by its sign and the row it sits beside ("+ rail, row 7"). Never an internal key.
 */
export function holeName(key: HoleKey): string {
  const addr = parseHoleKey(key);
  if (!addr.ok) return key;
  const a = addr.value;
  if (a.kind === 'strip') return key;
  return `${a.rail.endsWith('+') ? '+' : '−'} rail, row ${railX(a.index)}`;
}
