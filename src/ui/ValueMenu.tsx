/**
 * A part's value: a quiet button showing the chosen variant (swatch + short label) that opens
 * a listbox of every variant (Phase 3 design §10; REQ-INT-001, REQ-INT-018). Kinds with one
 * variant show its label as plain text. Knows nothing about specific parts (ADR-006).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { PartDef, VariantDef } from '../catalog/define.ts';

export const shortLabel = (v: VariantDef | undefined): string => v?.short ?? v?.name ?? '';

/** One color draws a dot; several draw resistor-style bands. */
export function Swatch(props: { colors: readonly string[] | undefined }) {
  const c = props.colors;
  if (!c || c.length === 0) return null;
  if (c.length === 1) return <span class="vswatch vswatch--dot" style={{ background: c[0] }} />;
  return (
    <svg
      class="vswatch vswatch--bands"
      viewBox="0 0 24 10"
      width="24"
      height="10"
      aria-hidden="true"
    >
      <rect x="0.5" y="0.5" width="23" height="9" rx="3" class="vswatch__body" />
      {c.map((color, i) => (
        <rect
          key={i}
          x={i === c.length - 1 ? 17.5 : 4 + i * 3.5}
          y="0.5"
          width="2"
          height="9"
          fill={color}
        />
      ))}
    </svg>
  );
}

interface Place {
  top: number;
  left: number;
  maxHeight: number;
}

export function ValueMenu(props: {
  def: PartDef;
  defId: string;
  onChoose: (defId: string) => void;
  /** False in the bin, where the part's icon already shows the value's colors. */
  swatch?: boolean;
}) {
  const { def, defId, onChoose } = props;
  const showSwatch = props.swatch !== false;
  const current = def.variants.find((v) => v.defId === defId) ?? def.variants[0];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<Place | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = `vm-${def.kind}`;

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const choose = (i: number) => {
    const v = def.variants[i];
    if (v) onChoose(v.defId);
    close(true);
  };

  // Position against the viewport so a scrolling panel or sheet never clips the list.
  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const r = button.current.getBoundingClientRect();
    const width = 168;
    const below = window.innerHeight - r.bottom - 8;
    const above = r.top - 8;
    const down = below >= 200 || below >= above;
    const maxHeight = Math.min(320, down ? below : above);
    const left = Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8));
    setPlace({ top: down ? r.bottom + 4 : r.top - 4 - maxHeight, left, maxHeight });
  }, [open]);

  // On opening, centre the chosen value.
  useLayoutEffect(() => {
    const l = list.current;
    const o = l?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (l && o) l.scrollTop = o.offsetTop - (l.clientHeight - o.offsetHeight) / 2;
  }, [place]);

  useLayoutEffect(() => {
    const l = list.current;
    if (!open || !place || !l) return;
    l.focus({ preventScroll: true });
    // Scroll inside the list only (scrollIntoView would also scroll the page).
    const o = l.querySelector<HTMLElement>(`[data-index="${active}"]`);
    if (!o) return;
    if (o.offsetTop < l.scrollTop) l.scrollTop = o.offsetTop;
    else if (o.offsetTop + o.offsetHeight > l.scrollTop + l.clientHeight)
      l.scrollTop = o.offsetTop + o.offsetHeight - l.clientHeight;
  }, [open, place, active]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !button.current?.contains(t)) close(false);
    };
    const away = (e: Event) => {
      if (!list.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', away);
    document.addEventListener('scroll', away, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', away);
      document.removeEventListener('scroll', away, true);
    };
  }, [open]);

  if (def.variants.length < 2)
    return (
      <span class="value value--fixed">
        {showSwatch && <Swatch colors={current?.swatch} />}
        {shortLabel(current)}
      </span>
    );

  const toggle = () => {
    if (open) return close(false);
    setActive(
      Math.max(
        0,
        def.variants.findIndex((v) => v.defId === defId),
      ),
    );
    setOpen(true);
  };
  const last = def.variants.length - 1;

  return (
    <>
      <button
        ref={button}
        type="button"
        class="value"
        data-no-drag
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${def.name} value: ${shortLabel(current)}`}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) toggle();
          }
        }}
      >
        {showSwatch && <Swatch colors={current?.swatch} />}
        <span class="value__text">{shortLabel(current)}</span>
        <svg class="value__chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M3 4.5 6 7.5 9 4.5" />
        </svg>
      </button>
      {open &&
        createPortal(
          <ul
            ref={list}
            id={listId}
            class="value-menu"
            role="listbox"
            tabIndex={-1}
            aria-label={`${def.name} value`}
            aria-activedescendant={`${listId}-${active}`}
            data-testid="value-menu"
            style={
              place
                ? { top: place.top, left: place.left, maxHeight: place.maxHeight }
                : { visibility: 'hidden' }
            }
            onKeyDown={(e) => {
              const k = e.key;
              if (k === 'Escape') close(true);
              else if (k === 'Tab') close(false);
              else if (k === 'ArrowDown') setActive(Math.min(last, active + 1));
              else if (k === 'ArrowUp') setActive(Math.max(0, active - 1));
              else if (k === 'Home') setActive(0);
              else if (k === 'End') setActive(last);
              else if (k === 'Enter' || k === ' ') choose(active);
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {def.variants.map((v, i) => (
              <li
                key={v.defId}
                id={`${listId}-${i}`}
                role="option"
                data-index={i}
                data-def-id={v.defId}
                aria-selected={v.defId === defId}
                class={`value-menu__option${i === active ? ' is-active' : ''}`}
                onPointerEnter={() => setActive(i)}
                onClick={() => choose(i)}
              >
                <Swatch colors={v.swatch} />
                <span class="value-menu__label">{shortLabel(v)}</span>
                <svg
                  class="value-menu__tick"
                  viewBox="0 0 12 12"
                  width="12"
                  height="12"
                  aria-hidden="true"
                >
                  <path d="M2.5 6.5 5 9 9.5 3.5" />
                </svg>
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
