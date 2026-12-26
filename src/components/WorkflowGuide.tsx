import { ReactNode } from 'react';

/**
 * WorkflowGuide — redesigned workflow stepper/guide
 * Progress steps with description, CTA to continue
 * Inspiration: Linear's workflow, Notion's page guide
 */
export function WorkflowGuide() {
  const steps = [
    { id: 1, title: 'Setup', description: 'Configure Python venv and install deps', completed: true },
    { id: 2, title: 'API', description: 'Implement validation rules and guards', completed: false },
    { id: 3, title: 'Review', description: 'Peer code review and feedback', completed: false },
    { id: 4, title: 'QA', description: 'Test acceptance criteria and regressions', completed: false },
    { id: 5, title: 'Release', description: 'Deploy and close completed tickets', completed: false },
  ];

  return (
    <div className="space-y-3">
      {/* Stepper */}
      <div className="grid grid-cols-5 gap-2 rounded-md bg-subtle p-3">
        {steps.map((step) => (
          <div
            key={step.id}
            className={`flex flex-col items-center gap-1.5 px-2 py-2 rounded-md text-${step.completed ? 'xs' : 'text-xs'} font-medium ${step.completed ? 'text-ink' : 'text-ink-muted'} ${step.id <= 2 ? 'bg-primary/10 text-primary' : 'text-ink-muted'}`}
          >
            <span className="w-3 h-3 rounded-full border border-border bg-background">{step.id}</span>
            <p className="text-[9px] line-clamp-1">{step.title}</p>
          </div>
        ))}
      </div>

      {/* Progress */}
      <div className="mt-3 text-xs text-ink-secondary">
        Step {steps.indexOf(steps.find((s) => !s.completed)) + 1} of {steps.length}
      </div>

      {/* CTA */}
      <div>
        {steps.every((s) => s.completed) ? (
          <button className="px-4 py-2 rounded-md bg-primary text-primary-foreground">
            All Steps Complete
          </button>
        ) : (
          <button className="px-4 py-2 rounded-md bg-primary text-primary-foreground">
            Continue Workflow
          </button>
        )}
      </div>
    </div>
  );
}