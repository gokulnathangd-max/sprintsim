import { ReactNode } from 'react';

/**
 * TransitionModals — redesigned transition/flow modals
 * Consistent styling for all transition actions
 * Inspiration: Linear's transition modals, Stripe's confirmation flows
 */
export const transitionModalVariants = {
  submitForReview: {
    bg: 'bg-primary/10 text-primary',
    label: 'Submit for Review',
    accent: 'bg-primary/20',
  },
  requestChanges: {
    bg: 'bg-amber/10 text-amber',
    label: 'Request Changes',
    accent: 'bg-amber/20',
  },
  rejectQa: {
    bg: 'bg-red-100 text-red-600',
    label: 'Reject QA',
    accent: 'bg-red-200',
  },
  deployClose: {
    bg: 'bg-green-100 text-green-600',
    label: 'Deploy & Close',
    accent: 'bg-green-200',
  },
};

export function TransitionModals({ onAction }: { onAction: (action: string) => void }) {
  const actions = [
    { key: 'submitForReview', label: 'Submit for Review' },
    { key: 'requestChanges', label: 'Request Changes' },
    { key: 'rejectQa', label: 'Reject QA' },
    { key: 'deployClose', label: 'Deploy & Close' },
  ];

  return (
    <div className="space-y-2">
      {actions.map((action) => (
        <div
          key={action.key}
          className="rounded-md px-4 py-2.5 hover:bg-subtle transition-colors cursor-pointer"
          onClick={() => onAction(action.key)}
        >
          <span className="font-medium">{action.label}</span>
        </div>
      ))}
    </div>
  );
}