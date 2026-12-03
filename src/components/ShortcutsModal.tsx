import { useEffect, useRef } from 'react';

interface ShortcutsModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby="shortcuts-title"
      data-testid="shortcuts-modal"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-body">
        <div className="modal-header">
          <h2 id="shortcuts-title">Keyboard Shortcuts</h2>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <dl className="shortcuts-list">
          <div className="shortcut-row">
            <dt>
              <kbd>Space</kbd>
            </dt>
            <dd>Roll or reroll unheld dice</dd>
          </div>
          <div className="shortcut-row">
            <dt>
              <kbd>1</kbd> – <kbd>8</kbd>
            </dt>
            <dd>Toggle hold lock on the corresponding die</dd>
          </div>
          <div className="shortcut-row">
            <dt>
              <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>
            </dt>
            <dd>Navigate open legal scorecard cells and columns</dd>
          </div>
          <div className="shortcut-row">
            <dt>
              <kbd>Enter</kbd>
            </dt>
            <dd>Score the focused scorecard category</dd>
          </div>
          <div className="shortcut-row">
            <dt>
              <kbd>?</kbd>
            </dt>
            <dd>Open or close this keyboard help dialog</dd>
          </div>
          <div className="shortcut-row">
            <dt>
              <kbd>Esc</kbd>
            </dt>
            <dd>Close any open modal</dd>
          </div>
        </dl>

        <div className="modal-footer">
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}
