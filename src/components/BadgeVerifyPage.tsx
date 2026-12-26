import { ReactNode } from 'react';

/**
 * BadgeVerifyPage — redesigned verification flow
 * Stepper pattern with design system progress styling
 * Inspiration: Linear's progress steps, Stripe's checkout flow
 */
export function BadgeVerifyPage() {
  const steps = [
    { id: 1, label: 'Submit', description: 'Submit your ticket for review' },
    { id: 2, label: 'Review', description: 'Tech Lead reviews and approves' },
    { id: 3, label: 'QA', description: 'QA Engineer validates acceptance criteria' },
    { id: 4, label: 'Release', description: 'DevOps deploys to production' },
  ];

  return (
    <div className="space-y-6">
      {/* Stepper */}
      <div className="grid grid-cols-4 gap-2 rounded-md bg-subtle p-3">
        {steps.map((step) => (
          <div
            key={step.id}
            className={`flex flex-col items-center gap-1.5 px-2 py-2 rounded-md text-xs font-medium ${
              step.id === 4 ? 'bg-primary text-primary-foreground' : 'text-ink-muted hover:bg-subtle transition-colors'
            }`}
          >
            <span className="w-3 h-3 rounded-full border border-border bg-background">{step.id}</span>
            <span className="text-[9px]">{step.label}</span>
            <p className="text-[8px] text-ink-secondary">{step.description}</p>
          </div>
        ))}
      </div>

      {/* Status indicator */}
      <div className="rounded-md bg-card border border-border p-4">
        <p className="text-sm text-ink-secondary mb-2">Verification Status</p>
        <div className="flex gap-2">
          <span className="w-3 h-3 rounded-full bg-primary"></span>
          <span className="w-3 h-3 rounded-full bg-success"></span>
          <span className="w-3 h-3 rounded-full bg-warning"></span>
          <span className="w-3 h-3 rounded-full bg-subtle"></span>
        </div>
        <p className="mt-2 text-xs text-ink-secondary">3 of 4 steps completed</p>
      </div>

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button className="flex-1 rounded-md bg-subtle border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle transition-colors">
          Mark as Draft
        </button>
        <button className="flex-1 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors">
          Submit for Review
        </button>
      </div>
    </div>
  );
}