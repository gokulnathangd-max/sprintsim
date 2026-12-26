import { ReactNode } from 'react';

/**
 * MentorDashboard — redesigned mentor oversight dashboard
 * Room cards with student progress, action buttons, consistent cards
 * Inspiration: Linear's dashboard, Notion's database layout
 */
export function MentorDashboard() {
  const rooms = [
    {
      id: 1,
      name: 'Room A — Cohort S1',
      students: 15,
      completed: 12,
      status: 'in-progress',
    },
    {
      id: 2,
      name: 'Room B — Cohort S2',
      students: 14,
      completed: 9,
      status: 'stuck',
    },
    {
      id: 3,
      name: 'Room C — Cohort S3',
      students: 16,
      completed: 15,
      status: 'completed',
    },
  ];

  return (
    <div className="space-y-3">
      {/* Rooms overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {rooms.map((room) => (
          <div
            key={room.id}
            className="rounded-md bg-card border border-border p-4 hover:bg-subtle transition-colors"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-medium text-ink">{room.name}</h3>
                <p className="text-[10px] text-ink-secondary">{room.students} students</p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-medium ${room.status === 'completed'
                  ? 'bg-success text-success-foreground'
                  : room.status === 'stuck'
                  ? 'bg-warning text-warning-foreground'
                  : 'bg-primary text-primary-foreground'}`}
              >
                {room.status}
              </span>
            </div>

            <div className="mt-2">
              <div className="text-ink">{room.completed} / {room.students} completed</div>
              <div className="h-2 rounded-full bg-subtle overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-width"
                  style={{ width: room.completed / room.students * 100 }}
                  aria-valuemin="0"
                  aria-valuemax={100}
                  aria-valuenow={Math.round(room.completed / room.students * 100)}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Action summary */}
      <div className="mt-4 rounded-md bg-subtle border border-border p-4">
        <p className="text-sm text-ink-secondary mb-2">Overall Progress</p>
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-ink">45 / 45 students</span>
          <span className="text-[10px] text-ink-secondary">55% overall completion</span>
        </div>
      </div>
    </div>
  );
}