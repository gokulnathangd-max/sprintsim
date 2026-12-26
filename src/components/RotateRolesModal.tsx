import { ReactNode } from 'react';

/**
 * RotateRolesModal — redesigned role rotation modal
 * Selector with role cards, consistent pill styling
 * Inspiration: Linear's role selector, Stripe's feature picker
 */
export function RotateRolesModal({ isOpen, onClose, onSelect }: {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (role: string) => void;
}) {
  const roles = [
    { id: 1, name: 'Backend Dev', color: 'primary' },
    { id: 2, name: 'Frontend Dev', color: 'emerald' },
    { id: 3, name: 'Tech Lead', color: 'amber' },
    { id: 4, name: 'QA Engineer', color: 'emerald' },
    { id: 5, name: 'DevOps Engineer', color: 'amber' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      {isOpen && (
        <div className="bg-card border border-border w-full max-w-lg rounded-lg shadow-lg p-6">
          <h2 className="text-lg font-semibold text-ink mb-4">Rotate Roles</h2>

          <div className="grid grid-cols-2 gap-2">
            {roles.map((role) => (
              <div
                key={role.id}
                className={`p-3 rounded-md transition-colors cursor-pointer ${
                  role.color === 'primary'
                    ? 'bg-primary text-primary-foreground'
                    : role.color === 'emerald'
                    ? 'bg-emerald text-emerald-foreground'
                    : 'bg-amber text-amber-foreground'
                }`}
                onClick={() => onSelect(role.name)}
              >
                <span className="font-medium">{role.name}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button onClick={onClose} className="px-3 py-1.5 rounded-md bg-subtle border border-border text-[10px] font-medium text-ink hover:bg-subtle">
              Cancel
            </button>
            <button onClick={() => onSelect(roles[0].name)} className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground">
              Assign
            </button>
          </div>
        </div>
      )}
    </div>
  );
}