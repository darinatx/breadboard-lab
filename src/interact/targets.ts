/** Resolves what a pointer is over (Phase 3 design §9.1). DOM-reading but store-free. */
import type { HoleKey } from '../board/keys.ts';
import type { ProbeId } from '../circuit/layout.ts';
import type { DragTarget } from '../store/editor.ts';
import type { AreaTarget, ItemTarget, Target, ToolKind } from './gestures.ts';

const PROBES: readonly string[] = ['red', 'black', 'ch1', 'ch2', 'ground'] satisfies ProbeId[];
const isProbeId = (s: string | null): s is ProbeId => s !== null && PROBES.includes(s);

/** Target from the element under the pointer and the nearest hole. */
export function resolveTarget(el: Element | null, hole: HoleKey | null, tool: ToolKind): Target {
  // In wire mode holes come first, even ones with legs in them (the editor refuses those).
  if (tool === 'wiring' && hole) return { kind: 'hole', key: hole };
  const probe = el?.closest('[data-probe]');
  if (probe) {
    const id = probe.getAttribute('data-probe');
    if (isProbeId(id)) return { kind: 'probe', probe: id };
  }
  // A one-sided body's bend handle (REQ-LAY-006).
  const dome = el?.closest('[data-dome-of]');
  if (dome) return { kind: 'part', id: dome.getAttribute('data-dome-of') ?? '', region: 'dome' };
  const regionEl = el?.closest('[data-region]');
  const region = regionEl?.getAttribute('data-region') ?? null;
  const part = el?.closest('[data-part-id]');
  if (part) {
    const id = part.getAttribute('data-part-id') ?? '';
    const r =
      region === 'actuator' || region === 'dome' || region === 'knob' || region?.startsWith('leg:')
        ? (region as `leg:${string}` | 'actuator' | 'dome' | 'knob')
        : 'body';
    return { kind: 'part', id, region: r };
  }
  const wire = el?.closest('[data-wire-id]');
  if (wire) {
    const id = wire.getAttribute('data-wire-id') ?? '';
    const r =
      region === 'end:from' || region === 'end:to' || region?.startsWith('bend:')
        ? (region as 'end:from' | 'end:to' | `bend:${number}`)
        : 'line';
    return { kind: 'wire', id, region: r };
  }
  return hole ? { kind: 'hole', key: hole } : { kind: 'empty' };
}

/** The editor's drag target for a pressed item. */
export function dragTargetOf(
  t: ItemTarget | { kind: 'new-wire'; from: HoleKey } | AreaTarget | { kind: 'paste' },
): DragTarget {
  switch (t.kind) {
    case 'area':
      return { kind: 'area', shape: t.shape, add: t.add };
    case 'paste':
      return { kind: 'paste' };
    case 'new-wire':
      return { kind: 'new-wire', from: t.from };
    case 'probe':
      return { kind: 'probe', probe: t.probe };
    case 'part':
      // The dome's bend handle moves only the body (REQ-LAY-006).
      if (t.region === 'dome') return { kind: 'body', partId: t.id };
      return t.region.startsWith('leg:')
        ? { kind: 'leg', partId: t.id, pinId: t.region.slice(4) }
        : { kind: 'part', partId: t.id };
    case 'wire':
      if (t.region === 'end:from' || t.region === 'end:to') {
        return { kind: 'wire-end', wireId: t.id, end: t.region === 'end:from' ? 'from' : 'to' };
      }
      if (t.region.startsWith('bend:'))
        return { kind: 'bend', wireId: t.id, index: Number(t.region.slice(5)) };
      return { kind: 'wire-middle', wireId: t.id };
  }
}
