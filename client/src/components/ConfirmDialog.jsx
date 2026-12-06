import { useEffect, useRef } from 'react';
import { Button } from './ui.jsx';

/** Native <dialog>: focus trapping, Esc to close and backdrop come for free. */
export default function ConfirmDialog({ open, eyebrow, title, children, confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone = 'danger', onConfirm, onCancel }) {
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => e.target === ref.current && onCancel()}
      aria-labelledby="confirm-title"
      className="sheet m-auto w-[min(92vw,24rem)] rounded-[1.6rem] bg-surface-2 p-0 text-ink shadow-2xl shadow-black/50 ring-1 ring-line"
    >
      <div className="space-y-4 p-6">
        <div>
          {eyebrow && <p className="eyebrow mb-2 text-label-3">{eyebrow}</p>}
          <h2 id="confirm-title" className="text-heading">
            {title}
          </h2>
        </div>
        <div className="text-label-2">{children}</div>
        <div className="flex justify-end gap-2 pt-2">
          {/* For risky actions the safe choice gets focus, so a stray Enter can't do damage. */}
          <Button variant="secondary" onClick={onCancel} autoFocus={tone === 'danger'}>
            {cancelLabel}
          </Button>
          <Button variant={tone} onClick={onConfirm} autoFocus={tone !== 'danger'}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
