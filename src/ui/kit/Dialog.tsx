/**
 * Modal dialog (Phase 5; guidelines §3): a centered panel on wide screens, a full-height
 * sheet on phones. Focus moves in, is trapped, and returns to the opener on close.
 */
import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact/compat';
import { useEffect, useRef } from 'preact/hooks';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog(props: {
  title: string;
  children: ComponentChildren;
  /** Buttons, primary last. */
  actions: ComponentChildren;
  /** Esc and Close; omit for a required choice. */
  onClose?: (() => void) | undefined;
  phone?: boolean | undefined;
  testId?: string | undefined;
  /** Leave the board visible behind it (completion: the circuit keeps glowing). */
  light?: boolean | undefined;
}) {
  const ref = useRef<HTMLElement>(null);
  const titleId = `dialog-${props.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // A disabled primary (Share while its link is made) can't take focus: use the dialog itself,
    // so Escape and Tab still work.
    const first = ref.current?.querySelector<HTMLElement>(
      '.dialog__actions .button--primary:not([disabled])',
    );
    // No scroll: a dialog taller than the window opens at its title, not at its buttons.
    (first ?? ref.current)?.focus({ preventScroll: true });
    return () => opener?.focus?.();
  }, []);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && props.onClose) {
      e.stopPropagation();
      props.onClose();
      return;
    }
    if (e.key !== 'Tab' || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  // On <body>, so a dialog opened from a sheet or panel isn't clipped or positioned by it.
  return createPortal(
    <div
      class={`dialog-scrim${props.light ? ' dialog-scrim--light' : ''}${props.phone ? ' dialog-scrim--sheet' : ''}`}
      {...(props.testId ? { 'data-testid': props.testId } : {})}
    >
      <section
        ref={ref}
        class="panel dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div class="panel__head">
          <h2 class="panel__title" id={titleId}>
            {props.title}
          </h2>
          {props.onClose && (
            <div class="panel__actions">
              <button
                type="button"
                class="icon-button"
                aria-label={`Close ${props.title.toLowerCase()}`}
                onClick={props.onClose}
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
          )}
        </div>
        <div class="dialog__body">{props.children}</div>
        <div class="dialog__actions">{props.actions}</div>
      </section>
    </div>,
    document.body,
  );
}
