import { ReactNode } from 'react';

/**
 * PublicProfilePage — redesigned public intern profile
 * Avatar, stats, skills, follow actions
 * Inspiration: Linear's user profiles, Vercel's showcase
 */
export function PublicProfilePage() {
  return (
    <div className="max-w-md mx-auto p-4">
      {/* Avatar */}
      <div className="rounded-full w-24 h-24 mx-auto mb-4 bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
        <span className="text-2xl font-bold text-primary-foreground">U</span>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2 mb-4 text-center">
        <div>
          <p className="text-2xl font-bold text-primary">15</p>
          <p className="text-[10px] text-ink-secondary">Tickets Completed</p>
        </div>
        <div>
          <p className="text-2xl font-bold text-primary">8</p>
          <p className="text-[10px] text-ink-secondary">Certifications</p>
        </div>
      </div>

      {/* Skills */}
      <div className="grid grid-cols-2 gap-1 mb-4">
        <span className="px-2 py-1 rounded-md bg-primary/10 text-primary text-[10px] font-medium">Python</span>
        <span className="px-2 py-1 rounded-md bg-subtle/50 text-ink-secondary text-[10px] font-medium">React</span>
        <span className="px-2 py-1 rounded-md bg-subtle/50 text-ink-secondary text-[10px] font-medium">SQL</span>
        <span className="px-2 py-1 rounded-md bg-subtle/50 text-ink-secondary text-[10px] font-medium">Docker</span>
      </div>

      {/* Action buttons */}
      <div className="mt-4 flex gap-2">
        <button
          className="flex-1 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          Message
        </button>
        <button
          className="flex-1 rounded-md bg-subtle border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-subtle transition-colors"
        >
          Connect
        </button>
      </div>
    </div>
  );
}