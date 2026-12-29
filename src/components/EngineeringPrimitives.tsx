import { useEffect, useState } from 'react';
import { Activity, GitCommitHorizontal } from 'lucide-react';

export function AnimatedCounter({
  value,
  suffix = '',
  durationMs = 420,
  className = '',
}: {
  value: number;
  suffix?: string;
  durationMs?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const start = display;
    const diff = value - start;
    if (diff === 0) return;

    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + diff * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);

  return (
    <span className={`tabular-nums font-mono ${className}`}>
      {display}
      {suffix}
    </span>
  );
}

interface SprintPulseHeatmapProps {
  title?: string;
  subtitle?: string;
  activeDays: number;
  velocityValue: number;
  velocityLabel: string;
  cells?: { day: number; level: 0 | 1 | 2 | 3; label: string }[];
}

export function SprintPulseHeatmap({
  title = 'Live Sprint Pulse',
  subtitle = '15-Day Commit & Lab Activity Matrix',
  activeDays,
  velocityValue,
  velocityLabel,
  cells,
}: SprintPulseHeatmapProps) {
  const matrix =
    cells ||
    Array.from({ length: 15 }, (_, idx) => {
      const day = idx + 1;
      const level: 0 | 1 | 2 | 3 =
        day <= activeDays ? (day % 3 === 0 ? 3 : day % 2 === 0 ? 2 : 1) : 0;
      return {
        day,
        level,
        label: `Day ${day}: ${level === 0 ? 'Pending' : `${level * 2} actions`}`,
      };
    });

  const cellColor = (level: 0 | 1 | 2 | 3) => {
    if (level === 0) return 'bg-subtle border-hairline';
    if (level === 1) return 'bg-[#16A34A]/30 border-[#16A34A]/40';
    if (level === 2) return 'bg-[#16A34A]/65 border-[#16A34A]/70';
    return 'bg-[#16A34A] border-[#16A34A]';
  };

  return (
    <div className="bg-surface border border-hairline rounded-md p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-8 h-8 rounded bg-subtle border border-hairline flex items-center justify-center shrink-0">
          <Activity className="w-4 h-4 text-[#16A34A]" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold text-ink tracking-tight">{title}</h2>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#16A34A]/10 text-[#16A34A] text-[10px] font-mono font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
              LIVE
            </span>
          </div>
          <p className="text-[11px] text-ink-muted truncate">{subtitle}</p>
        </div>
      </div>

      {/* 15-Day Contribution Matrix */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {matrix.map((c) => (
          <div
            key={c.day}
            title={c.label}
            className={`w-6 h-6 rounded-[3px] border flex items-center justify-center text-[9px] font-mono tabular-nums spring-transition ${cellColor(
              c.level
            )} ${c.level >= 2 ? 'text-white font-semibold' : 'text-ink-muted'}`}
          >
            {String(c.day).padStart(2, '0')}
          </div>
        ))}
      </div>

      {/* Velocity Ticker */}
      <div className="flex items-center gap-2.5 pl-0 lg:pl-4 lg:border-l border-hairline shrink-0">
        <GitCommitHorizontal className="w-4 h-4 text-ink-muted shrink-0" />
        <div>
          <div className="text-sm font-bold text-ink leading-none">
            <AnimatedCounter value={velocityValue} suffix="%" />
          </div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mt-0.5">
            {velocityLabel}
          </div>
        </div>
      </div>
    </div>
  );
}
