/** Phone bottom sheet: peek / half / full, draggable handle, close (REQ-MOB-009). */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { AppStore } from '../store/appStore.ts';
import type { Editor, SheetHeight, SheetName } from '../store/editor.ts';

const PEEK_PX = 88;
const FRACTION: Record<Exclude<SheetHeight, 'peek'>, number> = { half: 0.5, full: 0.9 };
const ORDER: SheetHeight[] = ['peek', 'half', 'full'];
/** The most a half snap grows to show kept content, so the top of the board stays in view. */
export const HALF_MAX = 0.75;

/**
 * The half snap in px for a stage `stageH` tall (above the selection bar): half of it, or, when
 * that is too short to show the kept content whole, what it needs, up to `HALF_MAX` (guidelines:
 * Scope card; the Instruments sheet's Scope tab keeps its screen).
 */
export function halfSnapPx(stageH: number, need: number): number {
  return Math.max(FRACTION.half * stageH, Math.min(need, HALF_MAX * stageH));
}

/** The sheet height that shows kept content whole: its bottom below the sheet's top, unscrolled. */
export function keepNeed(
  m: { sheetTop: number; keepBottom: number; scrollTop: number; padBottom: number } | null,
): number {
  return m ? m.keepBottom - m.sheetTop + m.scrollTop + m.padBottom : 0;
}

/** Measures what the sheet needs to show `keep` whole; 0 when it isn't showing. */
function measureKeep(shell: HTMLElement, keep: string | undefined): number {
  const el = keep ? shell.querySelector<HTMLElement>(keep) : null;
  const body = shell.querySelector<HTMLElement>('.bottom-sheet__body');
  if (!el || !body) return 0;
  const r = el.getBoundingClientRect();
  if (r.height === 0) return 0;
  return Math.ceil(
    keepNeed({
      sheetTop: shell.getBoundingClientRect().top,
      keepBottom: r.bottom,
      scrollTop: body.scrollTop,
      padBottom: parseFloat(getComputedStyle(body).paddingBottom) || 0,
    }),
  );
}

/** What decides whether the phone's selection bar shows (controls.tsx SelectionBar). */
export const selectionBarDeps = (e: Editor): unknown[] => [
  e.selection.value,
  e.group.value,
  e.tool.value.kind,
  e.clipboard.value,
];

/** The phone's selection bar, which floats over the stage's bottom edge, or null. */
export const selectionBarOf = (stage: Element | null | undefined): HTMLElement | null =>
  stage?.parentElement?.querySelector<HTMLElement>('.toolbar .selection-bar') ?? null;

/**
 * How far a sheet sits above the stage's bottom edge: up to the selection bar's top while it
 * shows, so the bar never covers the sheet's content (guidelines: Sheet; Phase 7a design §2).
 */
export function sheetClearance(stage: Element | null | undefined): number {
  const bar = selectionBarOf(stage);
  if (!stage || !bar) return 0;
  return Math.max(0, stage.getBoundingClientRect().bottom - bar.getBoundingClientRect().top);
}

export function BottomSheet(props: {
  store: AppStore;
  name: SheetName;
  title: string;
  children: ComponentChildren;
  /** Sized to its content (no resize handle), for short sheets like the meter (REQ-UI-006). */
  fit?: boolean;
  /**
   * A selector for content the half snap shows whole (the scope screen): the half snap grows to
   * it where half the stage is too short, up to `HALF_MAX` (guidelines: Scope card).
   */
  keep?: string | undefined;
}) {
  const { store, name } = props;
  const e = store.editor;
  const shellRef = useRef<HTMLDivElement>(null);
  const [dragPx, setDragPx] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number } | null>(null);
  const [keepPx, setKeepPx] = useState(0);
  const open = e.sheet.value === name;
  const bar = selectionBarDeps(e);
  // Sit on the selection bar while it shows, measured before paint (guidelines: Sheet).
  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!open || !shell) return;
    const place = () =>
      shell.style.setProperty('--sheet-clear', `${sheetClearance(shell.parentElement)}px`);
    place();
    const el = selectionBarOf(shell.parentElement);
    if (!el) return;
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, ...bar]);
  // What the kept content needs, measured before paint and again whenever the sheet or the
  // content changes size (a tab switch, a rotation). It doesn't depend on the sheet's height.
  const keep = props.keep;
  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!open || !shell || !keep) return setKeepPx(0);
    const measure = () => setKeepPx(measureKeep(shell, keep));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(shell);
    const el = shell.querySelector(keep);
    if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [open, keep, props.fit]);
  if (!open) return null;
  /** The stage's height above the selection bar: what the snaps are fractions of. */
  const parentH = () =>
    (shellRef.current?.parentElement?.clientHeight ?? window.innerHeight) -
    sheetClearance(shellRef.current?.parentElement);
  const px = (h: SheetHeight) =>
    h === 'peek' ? PEEK_PX : h === 'half' ? halfSnapPx(parentH(), keepPx) : FRACTION[h] * parentH();
  const height = e.sheetHeight.value;
  return (
    <section
      ref={shellRef}
      class={`bottom-sheet${props.fit ? ' bottom-sheet--fit' : ''}`}
      role="dialog"
      aria-label={props.title}
      data-testid={`sheet-${name}`}
      data-height={props.fit && height !== 'peek' ? 'fit' : height}
      style={{
        // A fitted sheet still drops to peek while something is dragged onto the board.
        height: props.fit
          ? height === 'peek'
            ? `${PEEK_PX}px`
            : undefined
          : dragPx !== null
            ? `${dragPx}px`
            : height === 'peek'
              ? `${PEEK_PX}px`
              : height === 'half' && keepPx > 0
                ? `max(calc((100% - var(--sheet-clear, 0px)) * ${FRACTION.half}), min(${keepPx}px, calc((100% - var(--sheet-clear, 0px)) * ${HALF_MAX})))`
                : `calc((100% - var(--sheet-clear, 0px)) * ${FRACTION[height]})`,
      }}
      onKeyDown={(ev) => ev.key === 'Escape' && e.openSheet(null)}
    >
      <div class="bottom-sheet__head">
        {!props.fit && (
          <button
            type="button"
            class="bottom-sheet__handle"
            aria-label={`Resize ${props.title.toLowerCase()} (now ${height})`}
            data-testid="sheet-handle"
            onPointerDown={(ev) => {
              ev.currentTarget.setPointerCapture?.(ev.pointerId);
              start.current = { y: ev.clientY, h: px(height) };
            }}
            onPointerMove={(ev) => {
              if (!start.current) return;
              setDragPx(
                Math.max(
                  PEEK_PX,
                  Math.min(parentH() * 0.9, start.current.h + start.current.y - ev.clientY),
                ),
              );
            }}
            onPointerUp={() => {
              const s = start.current;
              start.current = null;
              if (s === null || dragPx === null) {
                setDragPx(null);
                return;
              }
              const nearest = ORDER.reduce((a, b) =>
                Math.abs(px(b) - dragPx) < Math.abs(px(a) - dragPx) ? b : a,
              );
              setDragPx(null);
              e.setSheetHeight(nearest);
            }}
            onKeyDown={(ev) => {
              if (ev.key !== 'Enter') return;
              ev.preventDefault();
              e.setSheetHeight(ORDER[(ORDER.indexOf(height) + 1) % ORDER.length] ?? 'half');
            }}
          >
            <span aria-hidden="true" />
          </button>
        )}
        <h2 class="bottom-sheet__title">{props.title}</h2>
        <button
          type="button"
          class="icon-button"
          aria-label={`Close ${props.title.toLowerCase()}`}
          onClick={() => e.openSheet(null)}
        >
          ×
        </button>
      </div>
      <div class="bottom-sheet__body">{props.children}</div>
    </section>
  );
}
