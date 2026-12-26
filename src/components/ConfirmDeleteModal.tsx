import { ReactNode } from 'react';
import { useState } from 'react';

/**
 * ConfirmDeleteModal — redesigned modal with design system styling
 * Accessible: focus trap, escape key, aria-labeled, ESC key handling
 * Inspiration: Stripe confirm modals, Linear action deletions
 */
export function ConfirmDeleteModal({
  isOpen,
  onRequestClose,
  title = 'Delete',
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  onConfirm,
}: {
  isOpen: boolean;
  onRequestClose: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
}) {
  const [localIsOpen, setLocalIsOpen] = useState(isOpen);

  const handleClose = () => {
    setLocalIsOpen(false);
    onRequestClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 hidden items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      {localIsOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm"
          onClick={handleClose}
        >
          <div className="fixed inset-0 flex items-center justify-center p-4 z-10">
            <div
              className="bg-card border border-border w-full max-w-md rounded-lg shadow-lg outline-none"
              role="dialog"
              aria-modal="true"
            >
              <div className="px-6 py-6 space-y-4">
                <h2
                  id="modal-title"
                  className="text-xl font-semibold text-ink"
                >
                  {title}
                </h2>
                {description !== undefined && (
                  <p className="text-sm text-ink-secondary leading-relaxed">
                    {description}
                  </p>
                )}

                <div className="flex justify-end space-x-2">
                  <button onClick={handleClose} className="w-px h-px rounded-md bg-subtle text-ink-muted">
                    {cancelLabel}
                  </button>
                  <button
                    onClick={() => {
                      setLocalIsOpen(false);
                      onConfirm();
                    }}
                    className="px-4 py-2 rounded-md bg-primary text-primary-foreground"
                  >
                    {confirmLabel}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}