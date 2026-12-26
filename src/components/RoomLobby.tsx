import { ReactNode } from 'react';

/**
 * RoomLobby — redesigned room lobby entrance
 * Room cards with quick join, consistent styling
 * Inspiration: Linear's project sidebar, Stripe's onboarding
 */
export function RoomLobby() {
  const rooms = [
    { id: 1, name: 'Room 1: API Design', members: 3, status: 'active' },
    { id: 2, name: 'Room 2: Data Pipeline', members: 5, status: 'active' },
    { id: 3, name: 'Room 3: ML Baseline', members: 2, status: 'waiting' },
  ];

  return (
    <div className="space-y-3">
      {/* Rooms */}
      <div className="grid grid-cols-1 gap-3">
        {rooms.map((room) => (
          <div
            key={room.id}
            className="rounded-md bg-card border border-border p-4 flex items-start gap-3 hover:bg-subtle transition-colors"
          >
            <div className="w-10 h-10 rounded-md bg-primary flex items-center justify-center shrink-0">
              <span className="text-xs font-bold text-primary-foreground">
                R{room.id}
              </span>
            </div>
            <div>
              <h3 className="font-medium text-ink">{room.name}</h3>
              <p className="text-[10px] text-ink-secondary">{room.members} members</p>
            </div>
          </div>
        ))}
      </div>

      {/* Create new room */}
      <div className="rounded-md bg-subtle border border-border p-4 text-center">
        <p className="text-[10px] text-ink-secondary mb-2">Need a new room?</p>
        <button
          className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          Create Room
        </button>
      </div>
    </div>
  );
}