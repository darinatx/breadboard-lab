/** Phone bottom sheet: peek / half / full, draggable handle, close (REQ-MOB-009). */
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { AppStore } from '../store/appStore.ts';
import type { SheetHeight, SheetName } from '../store/editor.ts';

const PEEK_PX = 88;
const FRACTION: Record<Exclude<SheetHeight, 'peek'>, number> = { half: 0.5, full: 0.9 };
const ORDER: SheetHeight[] = ['peek', 'half', 'full'];

export function BottomSheet(props: {
  store: AppStore;
  name: SheetName;
  title: string;
  children: ComponentChildren;
  /** Sized to its content (no resize handle), for short sheets like the meter (REQ-UI-006). */
  fit?: boolean;
}) {
  const { store, name } = props;
  const e = store.editor;
  const shellRef = useRef<HTMLDivElement>(null);
  const [dragPx, setDragPx] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number } | null>(null);
  if (e.sheet.value !== name) return null;
  const parentH = () => shellRef.current?.parentElement?.clientHeight ?? window.innerHeight;
  const px = (h: SheetHeight) => (h === 'peek' ? PEEK_PX : FRACTION[h] * parentH());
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
              : `${FRACTION[height] * 100}%`,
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
