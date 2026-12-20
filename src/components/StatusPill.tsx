import { ROLE_META, STAGE_META } from '../constants';
import { useTheme } from '../theme';
import type { EngineeringRole, Stage } from '../types';

export function StagePill({ stage }: { stage: Stage }) {
  const { theme } = useTheme();
  const meta = STAGE_META[stage];
  const color = theme === 'dark' ? meta.darkColor : meta.color;
  const bg = theme === 'dark' ? meta.darkBg : meta.bg;

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] text-[11px] font-mono font-medium uppercase tracking-wider tabular-nums border border-hairline"
      style={{ color, backgroundColor: bg }}
    >
      <span className="w-1.5 h-1.5 rounded-[1px]" style={{ backgroundColor: color }} />
      {meta.label}
    </span>
  );
}

export function RolePill({ role }: { role: EngineeringRole | null | undefined }) {
  if (!role) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] text-[11px] font-mono uppercase tracking-wider bg-subtle text-ink-muted border border-hairline">
        <span className="w-1.5 h-1.5 rounded-[1px] bg-[#8E94A0]" />
        Unassigned
      </span>
    );
  }
  const meta = ROLE_META[role];
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] text-[11px] font-mono font-medium uppercase tracking-wider bg-subtle text-ink border border-hairline">
      <span className="w-1.5 h-1.5 rounded-[1px] bg-[#1D4ED8] dark:bg-[#60A5FA]" />
      {meta.label}
    </span>
  );
}

export function CrimsonPill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] text-[11px] font-mono font-medium uppercase tracking-wider bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
      <span className="w-1.5 h-1.5 rounded-[1px] bg-[#B91C1C]" />
      {label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: 'HIGH' | 'MEDIUM' | 'LOW' }) {
  const dot =
    priority === 'HIGH'
      ? 'bg-[#B91C1C]'
      : priority === 'MEDIUM'
      ? 'bg-[#B45309]'
      : 'bg-[#64748B]';
  const text =
    priority === 'HIGH'
      ? 'text-[#B91C1C] bg-[#FEF2F2]'
      : priority === 'MEDIUM'
      ? 'text-[#B45309] bg-[#FFFBEB]'
      : 'text-[#64748B] bg-subtle';
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono font-medium tracking-wider ${text}`}
    >
      <span className={`w-1.5 h-1.5 rounded-[1px] ${dot}`} />
      {priority}
    </span>
  );
}
