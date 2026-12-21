import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';

interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  checkboxLabel?: string;
  checkboxHelp?: string;
  defaultChecked?: boolean;
  onClose: () => void;
  onConfirm: (checked: boolean) => Promise<void>;
}

export function ConfirmDeleteModal({
  open,
  title,
  description,
  confirmLabel,
  checkboxLabel,
  checkboxHelp,
  defaultChecked = false,
  onClose,
  onConfirm,
}: ConfirmDeleteModalProps) {
  const [checked, setChecked] = useState(defaultChecked);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setChecked(defaultChecked);
      setError(null);
      setBusy(false);
    }
  }, [open, defaultChecked]);

  if (!open) return null;

  async function handleConfirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(checked);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete delete operation.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-surface border border-hairline rounded-xl shadow-xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-lg bg-[#FEF2F2] text-[#B91C1C]">
              <Trash2 className="w-4 h-4" />
            </span>
            <h3 className="text-base font-semibold text-ink">{title}</h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1 text-ink-muted hover:text-ink rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-ink-muted leading-relaxed mb-4">{description}</p>

        {checkboxLabel && (
          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-hairline bg-inset text-xs cursor-pointer mb-4">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 rounded"
            />
            <div>
              <div className="font-medium text-ink">{checkboxLabel}</div>
              {checkboxHelp && <div className="text-[11px] text-ink-muted mt-0.5">{checkboxHelp}</div>}
            </div>
          </label>
        )}

        {error && (
          <div className="mb-4 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-secondary hover:bg-subtle"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-medium disabled:opacity-60"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {busy ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
