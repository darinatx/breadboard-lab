/**
 * Board overlays for overloads and failures (Phase 4 design §10; ADR-001): the pulsing
 * stress outline (REQ-FAIL-017) and the flash and smoke when a part fails (REQ-FAIL-004,
 * 007). No part code: positions come from the part's pins and body.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PlacedPart, Point } from '../circuit/document.ts';
import { pinPoints } from '../circuit/placement.ts';
import type { AppStore } from '../store/appStore.ts';
import { stressMark } from './stress.ts';
import { fmt } from './visual.ts';

const pointsOf = (part: PlacedPart): Point[] => [
  ...Object.values(pinPoints(part)),
  ...(part.body ? [part.body] : []),
];

export function StressLayer(props: { store: AppStore }) {
  const { store } = props;
  if (!store.sim.running.value) return null;
  const snap = store.sim.snapshot.value;
  if (!snap) return null;
  const parts = store.editor.doc.value.parts;
  return (
    <g class="stress" aria-hidden="true">
      {Object.values(parts).map((part) => {
        const r = snap.parts[part.id];
        if (!r || store.sim.damage.value[part.id]) return null;
        const m = stressMark(pointsOf(part), { load: r.load ?? 0, heat: r.heat ?? 0 });
        if (!m) return null;
        return (
          <rect
            key={part.id}
            class={`stress__outline stress__outline--${m.level}`}
            data-stress={part.id}
            data-level={m.level}
            x={fmt(m.x)}
            y={fmt(m.y)}
            width={fmt(m.width)}
            height={fmt(m.height)}
            rx={0.6}
          />
        );
      })}
    </g>
  );
}

interface Burst {
  key: number;
  at: Point;
}

/** How long a failure's flash and smoke stay on the board, ms. */
const BURST_MS = 1500;
const PUFFS = [
  { dx: -0.4, delay: 0 },
  { dx: 0.3, delay: 120 },
  { dx: -0.1, delay: 260 },
  { dx: 0.5, delay: 380 },
];

export function EffectsLayer(props: { store: AppStore }) {
  const { store } = props;
  const [bursts, setBursts] = useState<Burst[]>([]);
  const seen = useRef(new Set<number>());
  const cards = store.sim.failures.value;
  useEffect(() => {
    const fresh: Burst[] = [];
    for (const c of cards) {
      if (seen.current.has(c.key)) continue;
      seen.current.add(c.key);
      if (c.event.wouldHave) continue;
      const part = store.editor.doc.peek().parts[c.event.partId];
      if (!part) continue;
      const pts = pointsOf(part);
      const at = {
        x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
        y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
      };
      fresh.push({ key: c.key, at });
    }
    if (fresh.length === 0) return;
    setBursts((b) => [...b, ...fresh]);
    const t = setTimeout(
      () => setBursts((b) => b.filter((x) => !fresh.some((f) => f.key === x.key))),
      BURST_MS,
    );
    return () => clearTimeout(t);
  }, [cards, store]);
  if (bursts.length === 0) return null;
  return (
    <g class="effects" aria-hidden="true">
      {bursts.map((b) => (
        <g key={b.key} class="burst" data-burst={b.key}>
          <circle class="burst__flash" cx={fmt(b.at.x)} cy={fmt(b.at.y)} r={1.4} />
          {PUFFS.map((p, i) => (
            <circle
              key={i}
              class="burst__smoke"
              cx={fmt(b.at.x + p.dx)}
              cy={fmt(b.at.y - 0.4)}
              r={0.55}
              style={{ animationDelay: `${p.delay}ms` }}
            />
          ))}
        </g>
      ))}
    </g>
  );
}
