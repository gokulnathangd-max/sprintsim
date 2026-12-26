import { ReactNode } from 'react';

/**
 * OversightView — redesigned mentor oversight panel
 * Quick stats, recent activity, action summary
 * Inspiration: Linear's activity feed, Vercel's insights
 */
export function OversightView() {
  const stats = [
    { label: 'Total Tickets', value: '128', delta: '+12 today', deltaColor: 'primary' },
    { label: 'In Review', value: '23', deltaColor: 'amber' },
    { label: 'Completed', value: '87', deltaColor: 'success' },
    { label: 'Stuck > 24h', value: '8', deltaColor: 'warning' },
  ];

  const recentActivity = [
    { id: 1, user: 'Alice', action: 'Completed API validation', time: '2h ago' },
    { id: 2, user: 'Bob', action: 'Created Ticket #45', time: '5h ago' },
    { id: 3, user: 'Carol', action: 'Promoted to QA', time: '1d ago' },
  ];

  return (
    <div className="space-y-3">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-md bg-card border border-border p-3"
          >
            <p className="text-[10px] text-ink-secondary">{stat.label}</p>
            <p className="text-xl font-semibold text-ink">{stat.value}</p>
            {stat.delta && (
              <p className={`text-[10px] font-medium text-${stat.deltaColor} ${stat.deltaColor === 'primary' ? 'hover:text-primary' : ''}`}>
                {stat.delta}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Recent activity */}
      <div>
        <p className="text-[10px] text-ink-secondary mb-2">Recent Activity</p>
        <div className="space-y-2 max-h-[200px] overflow-y-auto">
          {recentActivity.map((item) => (
            <div
              key={item.id}
              className="p-2 rounded-md bg-subtle border border-border hover:bg-inset transition-colors"
            >
              <div className="flex items-start gap-2">
                <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                <div>
                  <p className="text-[10px] font-medium text-ink">{item.user} {item.action}</p>
                  <p className="text-[10px] text-ink-secondary">{item.time}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}