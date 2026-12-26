import { ReactNode } from 'react';

/**
 * GuidedRoomPage — redesigned guided room flow
 * Step progress, room list, CTA — clean card layout
 * Inspiration: Linear's project flow, Notion's page layout
 */
export function GuidedRoomPage() {
  const rooms = [
    { id: 1, name: 'Room 1: API Design', wave: 'Wave 1', status: 'in-progress' },
    { id: 2, name: 'Room 2: Data Pipeline', wave: 'Wave 2', status: 'review' },
    { id: 3, name: 'Room 3: ML Baseline', wave: 'Wave 3', status: 'completed' },
    { id: 4, name: 'Room 4: AI Integration', wave: 'Wave 4', status: 'planning' },
  ];

  return (
    <div className="space-y-4">
      {/* Room cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {rooms.map((room) => (
          <div
            key={room.id}
            className="rounded-md bg-card border border-border p-4 hover:bg-subtle transition-colors"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-medium text-ink">{room.name}</h3>
                <p className="text-[10px] text-ink-secondary">{room.wave}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-medium ${
                  room.status === 'completed'
                    ? 'bg-success text-success-foreground'
                    : room.status === 'in-progress'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-warning text-warning-foreground'
                }`}
              >
                {room.status}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* CTA */}
      <div className="rounded-md bg-subtle border border-border p-4 text-center">
        <p className="text-sm text-ink-secondary mb-2">Get Started</p>
        <button
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          Create Your First Room
        </button>
      </div>
    </div>
  );
}