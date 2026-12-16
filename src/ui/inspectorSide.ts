/** Which side the floating inspector goes so it doesn't cover the selection (design §10). Pure. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Right unless the selection is under the right-hand spot and clear of the left-hand one. */
export function inspectorSide(item: Box | null, right: Box, left: Box): 'left' | 'right' {
  if (!item || !overlaps(item, right)) return 'right';
  return overlaps(item, left) ? 'right' : 'left';
}
