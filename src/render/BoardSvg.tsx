/** The breadboard view: one SVG under a single view transform (Phase 1 §6, Phase 3 §8; ADR-001). */
import { useRef } from 'preact/hooks';
import { useBoardInput } from '../interact/useBoardInput.ts';
import type { AppStore } from '../store/appStore.ts';
import { BoardBase, BoardLabels, HighlightLayer, HoleGrid } from './boardLayers.tsx';
import { EffectsLayer, StressLayer } from './effects.tsx';
import { Magnifier } from './Magnifier.tsx';
import { fadedBy, fadedByProbe } from './focus.ts';
import {
  EndsLayer,
  FocusLayer,
  GhostLayer,
  PartsLayer,
  ProbesLayer,
  WiresLayer,
  type Focus,
} from './sceneLayers.tsx';
import { SolutionGhostLayer } from './SolutionGhostLayer.tsx';
import { LessonMarkers } from './LessonMarkerLayer.tsx';
import { ghostOf } from '../lessons/load.ts';
import { svgMatrix } from './viewport.ts';

/** The board's layers, bottom to top (Phase 5b design §5; ADR-014). */
export const SCENE_LAYERS = [
  'base',
  'grid',
  'highlights',
  'solution',
  'wires',
  'parts',
  'markers',
  'ends',
  'labels',
  'stress',
  'effects',
  'focus',
  'probes',
  'ghost',
] as const;
type LayerName = (typeof SCENE_LAYERS)[number];

export function BoardSvg(props: { store: AppStore }) {
  const { store } = props;
  const ref = useRef<SVGSVGElement>(null);
  useBoardInput(ref, store);
  const v = store.viewport.value;
  const doc = store.editor.doc.value;
  const drag = store.editor.drag.value;
  const tool = store.editor.tool.value;
  const lesson = store.lessons.lesson.value;
  const solution = lesson && store.lessons.ghostVisible.value ? ghostOf(lesson) : null;
  // Focus: what's being dragged is already drawn as the ghost; else the selection, else hover.
  const sel = store.editor.selection.value;
  const pointed = store.groupInspect.pointed.value;
  const item =
    sel?.kind === 'part' || sel?.kind === 'wire'
      ? { kind: sel.kind, id: sel.id }
      : store.editor.hoverItem.value;
  const probeGhost = drag?.ghost?.kind === 'probe' ? drag.ghost : null;
  const focus: Focus = {
    item,
    faded: probeGhost
      ? fadedByProbe(probeGhost.point, probeGhost.color, doc, store.catalog)
      : fadedBy(item, doc, store.catalog),
  };
  const layers: Record<LayerName, preact.JSX.Element | null> = {
    base: <BoardBase key="base" splitRails={doc.board.splitRails} />,
    grid: <HoleGrid key="grid" />,
    highlights: (
      <g key="highlights">
        <HighlightLayer holes={store.highlightedHoles.value} />
        {tool.kind === 'wiring' && tool.from !== null && <HighlightLayer holes={[tool.from]} />}
      </g>
    ),
    solution: solution ? (
      <SolutionGhostLayer key="solution" store={store} ghost={solution} />
    ) : null,
    wires: <WiresLayer key="wires" store={store} doc={doc} focus={focus} />,
    parts: <PartsLayer key="parts" store={store} doc={doc} focus={focus} />,
    markers: (
      <g key="markers">
        {lesson?.mode === 'steps' ? (
          <LessonMarkers key="markers" marks={store.lessons.marks.value} doc={doc} />
        ) : null}
        {/* The part a group inspector row points at (REQ-INS-016). */}
        {pointed ? (
          <LessonMarkers
            key="row-pointer"
            kind="row-pointer"
            marks={{ holes: [], parts: [pointed] }}
            doc={doc}
          />
        ) : null}
      </g>
    ),
    ends: <EndsLayer key="ends" store={store} doc={doc} />,
    labels: <BoardLabels key="labels" rotation={v.rotation} />,
    stress: <StressLayer key="stress" store={store} />,
    effects: <EffectsLayer key="effects" store={store} />,
    focus: <FocusLayer key="focus" store={store} doc={doc} focus={focus} />,
    probes: <ProbesLayer key="probes" store={store} />,
    ghost: (
      <GhostLayer
        key="ghost"
        store={store}
        ghost={drag?.ghost ?? store.editor.pasteGhost.value ?? store.editor.hoverGhost.value}
      />
    ),
  };
  return (
    <svg
      ref={ref}
      class={`board board--tool-${tool.kind}`}
      role="img"
      aria-label="Breadboard. Use plus and minus to zoom, 0 to fit, arrow keys to move."
      tabindex={0}
      data-rotation={v.rotation}
      data-zoom={v.scale}
      data-tool={tool.kind}
      data-running={String(store.sim.running.value)}
    >
      <g class="board__view" transform={svgMatrix(v)}>
        <g id="scene">{SCENE_LAYERS.map((name) => layers[name])}</g>
      </g>
      <Magnifier store={store} />
    </svg>
  );
}
