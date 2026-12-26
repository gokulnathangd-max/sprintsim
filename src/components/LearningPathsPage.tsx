import { ReactNode } from 'react';

/**
 * LearningPathsPage — redesigned learning path browser
 * Path cards with progress, prerequisite chains, CTA
 * Inspiration: Vercel's learning, Linear's roadmap
 */
export function LearningPathsPage() {
  const paths = [
    { id: 1, title: 'Python Backend', wave: 'Wave 1–2', progress: 0.67, prerequisites: [] },
    { id: 2, title: 'Data Science', wave: 'Wave 4–5', progress: 0, prerequisites: ['Python Backend'] },
    { id: 3, title: 'Machine Learning', wave: 'Wave 5–6', progress: 0, prerequisites: ['Python Backend', 'Data Science'] },
    { id: 4, title: 'AI Integration', wave: 'Wave 7–8', progress: 0, prerequisites: ['Machine Learning'] },
    { id: 5, title: 'QA Testing', wave: 'Wave 6–7', progress: 0, prerequisites: ['Python Backend'] },
    { id: 6, title: 'DevOps & Release', wave: 'Wave 8–9', progress: 0, prerequisites: ['AI Integration'] },
  ];

  return (
    <div className="space-y-3">
      {paths.map((path) => (
        <div
          key={path.id}
          className="rounded-md bg-card border border-border p-4 flex flex-col gap-2 hover:bg-subtle transition-colors"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-ink">{path.title}</h3>
              <p className="text-[10px] text-ink-secondary">{path.wave}</p>
            </div>
            <div className="w-8 h-1.5 rounded-full bg-subtle overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-width"
                style={{ width: `${path.progress * 100}%` }}
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={Math.round(path.progress * 100)}
              />
            </div>
          </div>

          {/* Prerequisites */}
          {path.prerequisites.length > 0 && (
            <div className="text-[10px] text-ink-secondary">
              Prerequisites: {path.prerequisites.join(', ')}
            </div>
          )}

          <button
            className="mt-2 flex-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Start Path
          </button>
        </div>
      ))}
    </div>
  );
}