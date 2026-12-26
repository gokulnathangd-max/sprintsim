import { ReactNode } from 'react';

/**
 * PerformanceView — redesigned performance metrics
 * Key metrics cards, trend sparklines, consistent styling
 * Inspiration: Linear's metrics, Stripe's dashboard
 */
export function PerformanceView() {
  const metrics = [
    { label: 'API Latency', value: '124ms', sparkline: [67, 89, 45, 120, 78, 92, 55], trend: 'up' },
    { label: 'Error Rate', value: '0.8%', sparkline: [1.2, 0.9, 0.5, 0.8, 0.6, 0.7, 0.3], trend: 'down' },
    { label: 'Build Time', value: '47s', sparkline: [62, 55, 48, 51, 44, 53, 47], trend: 'down' },
    { label: 'Test Coverage', value: '89%', sparkline: [76, 82, 85, 88, 89, 85, 87], trend: 'up' },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {metrics.map((metric) => (
        <div
          key={metric.label}
          className="rounded-md bg-card border border-border p-3"
        >
          <div className="flex items-between justify-between">
            <span className="text-[10px] text-ink-secondary">{metric.label}</span>
            <span className="text-xs font-medium text-ink-secondary">
              {metric.trend === 'up' ? '▲' : '▼'}
            </span>
          </div>

          <p className="text-xl font-semibold text-ink">{metric.value}</p>

          {/* Simple sparkline container */}
          <div className="h-5 rounded-md bg-subtle overflow-hidden mt-2">
            <div
              className="h-full rounded-md bg-gradient-to-r from-primary to-primary/60"
              style={{
                width: '100%', // simplified — real sparkline would need a chart lib
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}