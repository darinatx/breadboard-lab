/** Parts bin: one compact row per part, search, value menus, info, tap or drag to place (REQ-INT-001…004). */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PartDef } from '../catalog/define.ts';
import { useDragToBoard } from '../interact/useDragToBoard.ts';
import type { AppStore } from '../store/appStore.ts';
import { binFitLevel, type BinFitLevel } from './binFit.ts';
import { binGroups, binName } from './binGroups.ts';
import { PartIcon } from './PartIcon.tsx';
import { partFacts } from './partFacts.ts';
import { Row } from './kit/kit.tsx';
import { searchParts } from './search.ts';
import { ValueMenu } from './ValueMenu.tsx';

export function PartsBin(props: { store: AppStore }) {
  const { store } = props;
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Record<string, string>>({});
  // A lesson offers only its own parts (REQ-LES-010).
  const allow = store.editor.allowance();
  const offered = (def: PartDef): PartDef =>
    allow
      ? {
          ...def,
          variants: def.variants.filter((v) => allow.parts.some((p) => p.defId === v.defId)),
        }
      : def;
  const hits = searchParts(store.catalog.kinds(), query)
    .map((h) => ({ ...h, def: offered(h.def) }))
    .filter((h) => h.def.variants.length > 0);
  const variantOf = (def: PartDef, preselect: string | null) => {
    const ids = def.variants.map((v) => v.defId);
    const pick = [preselect, chosen[def.kind], def.defaultVariant].find(
      (x): x is string => !!x && ids.includes(x),
    );
    return pick ?? ids[0] ?? '';
  };

  return (
    <div class="bin" data-testid="parts-bin">
      <input
        class="bin__search"
        type="search"
        placeholder="Search parts"
        aria-label="Search parts"
        value={query}
        onInput={(e) => setQuery(e.currentTarget.value)}
      />
      {hits.length === 0 && <p class="bin__empty">No parts match</p>}
      {binGroups(hits).map((g) => {
        return (
          <section key={g.title} class="bin__group" aria-label={g.title}>
            <h3 class="bin__group-title">{g.title}</h3>
            <ul class="bin__list">
              {g.hits.map((h) => (
                <BinEntry
                  key={h.def.kind}
                  store={store}
                  def={h.def}
                  defId={variantOf(h.def, h.variant?.defId ?? null)}
                  onChoose={(id) => setChosen({ ...chosen, [h.def.kind]: id })}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function BinEntry(props: {
  store: AppStore;
  def: PartDef;
  defId: string;
  onChoose: (defId: string) => void;
}) {
  const { store, def, defId } = props;
  const [info, setInfo] = useState(false);
  const entry = useRef<HTMLLIElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const drag = useDragToBoard(
    store,
    () => ({ kind: 'new-part', defId }),
    () => store.editor.startPlacing(defId),
    () => setInfo(true),
  );
  useEffect(() => () => clearTimeout(hoverTimer.current), []);
  // Touch info closes on a tap elsewhere or Escape.
  useEffect(() => {
    if (!info) return;
    const away = (e: PointerEvent) => {
      if (!entry.current?.contains(e.target as Node)) setInfo(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setInfo(false);
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', esc);
    };
  }, [info]);
  const variant = def.variants.find((v) => v.defId === defId) ?? def.variants[0];
  const left = store.editor.allowance() ? store.editor.left(defId) : null;
  const fit = useBinFit(entry, [defId, left, binName(def)]);
  return (
    <li
      ref={entry}
      class="bin__entry"
      data-kind={def.kind}
      data-def-id={defId}
      data-fit={fit}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') hoverTimer.current = setTimeout(() => setInfo(true), 500);
      }}
      onPointerLeave={(e) => {
        clearTimeout(hoverTimer.current);
        if (e.pointerType === 'mouse') setInfo(false);
      }}
    >
      <button
        type="button"
        class="bin__pick"
        aria-label={`Place ${variant?.name ?? def.name}`}
        aria-describedby={info ? `info-${def.kind}` : undefined}
        {...drag}
      >
        <PartIcon kind={def.kind} swatch={variant?.swatch} text={variant?.icon} />
        <span class="bin__name">{binName(def)}</span>
      </button>
      <ValueMenu def={def} defId={defId} onChoose={props.onChoose} swatch={false} />
      {left !== null && (
        <span class={`bin__left${left === 0 ? ' bin__left--none' : ''}`} data-testid="bin-left">
          {left} left
        </span>
      )}
      {info && variant && (
        <div class="bin__popover" role="tooltip" id={`info-${def.kind}`} data-testid="part-info">
          <p class="bin__description">{def.description}</p>
          <div class="bin__facts">
            {partFacts(def, variant).map((f) => (
              <Row key={f.label} label={f.label}>
                {f.value}
              </Row>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

/** How far the row's last item runs past its content box (px), popover aside. */
function overflow(row: HTMLElement): number {
  const r = row.getBoundingClientRect();
  const edge =
    r.left + row.clientLeft + row.clientWidth - parseFloat(getComputedStyle(row).paddingRight);
  let right = -Infinity;
  for (const c of row.children)
    if (!c.classList.contains('bin__popover'))
      right = Math.max(right, c.getBoundingClientRect().right);
  return right - edge;
}

/**
 * The row's fit level (guidelines: Bin row), measured before paint from full size each time:
 * on mount, when `deps` change (value, count, name), when the row's size changes and once
 * fonts are ready. A row with no width (hidden panel) keeps its level.
 */
function useBinFit(row: { current: HTMLElement | null }, deps: unknown[]): BinFitLevel {
  const [level, setLevel] = useState<BinFitLevel>(0);
  const measure = useRef(() => {});
  measure.current = () => {
    const el = row.current;
    if (!el || el.clientWidth === 0) return;
    const next = binFitLevel((l) => {
      el.dataset['fit'] = String(l);
      return overflow(el);
    });
    el.dataset['fit'] = String(next);
    setLevel(next);
  };
  useLayoutEffect(() => measure.current(), deps);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    let width = -1;
    const ro = new ResizeObserver(() => {
      // Only a change of width can change the fit; the row's own height follows its level.
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      measure.current();
    });
    ro.observe(el);
    let live = true;
    void document.fonts?.ready.then(() => live && measure.current());
    return () => {
      live = false;
      ro.disconnect();
    };
  }, []);
  return level;
}
