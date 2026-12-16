/** A yes/no question before something costly or final (Phase 5 design §5.7). */
import type { ComponentChildren } from 'preact';
import { Dialog } from '../kit/Dialog.tsx';

export function ConfirmDialog(props: {
  title: string;
  confirm: string;
  children: ComponentChildren;
  onConfirm: () => void;
  onCancel: () => void;
  phone?: boolean | undefined;
}) {
  return (
    <Dialog
      title={props.title}
      onClose={props.onCancel}
      phone={props.phone}
      testId="confirm-dialog"
      actions={
        <>
          <button type="button" class="button" onClick={props.onCancel}>
            Cancel
          </button>
          <button type="button" class="button button--primary" onClick={props.onConfirm}>
            {props.confirm}
          </button>
        </>
      }
    >
      <p class="dialog__text">{props.children}</p>
    </Dialog>
  );
}
