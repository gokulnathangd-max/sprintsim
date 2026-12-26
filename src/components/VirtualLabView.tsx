import { ReactNode } from 'react';

/**
 * VirtualLabView — redesigned virtual lab environment
 * Lab station cards, equipment, start experiment CTA
 * Inspiration: Linear's workspace, Figma's design tool
 */
export function VirtualLabView() {
  const stations = [
    { id: 1, name: 'Python Setup', equipment: ['venv', 'pytest', 'black'], status: 'ready' },
    { id: 2, name: 'Data Prep', equipment: ['pandas', 'numpy', 'jupyter'], status: 'ready' },
    { id: 3, name: 'ML Training', equipment: ['tensorflow', 'pytorch', 'GPU'], status: 'idle' },
    { id: 4, name: 'API Testing', equipment: ['postman', 'curl', 'requests'], status: 'ready' },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {stations.map((station) => (
        <div
          key={station.id}
          className="rounded-md bg-card border border-border p-4 flex flex-col gap-2 hover:bg-subtle transition-colors"
        >
          <div>
            <h3 className="font-medium text-ink">{station.name}</h3>
            <p className="text-[10px] text-ink-secondary">{station.equipment.join(', ')}</p>
          </div>

          <div className="w-full h-2 rounded-full bg-subtle overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-width"
              style={{ width: station.status === 'ready' ? '100%' : station.status === 'idle' ? '30%' : '60%' }}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={station.status === 'ready' ? 100 : station.status === 'idle' ? 30 : 60}
            />
          </div>

          <button
            className="mt-2 text-[10px] font-medium text-primary hover:underline"
          >
            Start Experiment
          </button>
        </div>
      ))}
    </div>
  );
}