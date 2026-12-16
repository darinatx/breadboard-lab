/** The breadboard view: one SVG under a single view transform (Phase 1 §6, Phase 3 §8; ADR-001). */
import { useRef } from 'preact/hooks';
import { useBoardInput } from '../interact/useBoardInput.ts';
import type { AppStore } from '../store/appStore.ts';
import { BoardBase, HighlightLayer, HoleGrid } from './boardLayers.tsx';
import { EffectsLayer, StressLayer } from './effects.tsx';
import { Magnifier } from './Magnifier.tsx';
import { GhostLayer, PartsLayer, ProbesLayer, WiresLayer } from './sceneLayers.tsx';
import { SolutionGhostLayer } from './SolutionGhostLayer.tsx';
import { LessonMarkers } from './LessonMarkerLayer.tsx';
import { ghostOf } from '../lessons/load.ts';
import { svgMatrix } from './viewport.ts';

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
        <g id="scene">
          <BoardBase rotation={v.rotation} splitRails={doc.board.splitRails} />
          <HoleGrid />
          <HighlightLayer holes={store.highlightedHoles.value} />
          {tool.kind === 'wiring' && tool.from !== null && <HighlightLayer holes={[tool.from]} />}
          {solution && <SolutionGhostLayer store={store} ghost={solution} />}
          <WiresLayer store={store} doc={doc} />
          <PartsLayer store={store} doc={doc} />
          {lesson?.mode === 'steps' && (
            <LessonMarkers marks={store.lessons.marks.value} doc={doc} />
          )}
          <StressLayer store={store} />
          <EffectsLayer store={store} />
          <ProbesLayer store={store} />
          <GhostLayer store={store} ghost={drag?.ghost ?? store.editor.hoverGhost.value} />
        </g>
      </g>
      <Magnifier store={store} />
    </svg>
  );
}
