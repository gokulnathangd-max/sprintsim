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
      className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium tabular-nums"
      style={{ color, backgroundColor: bg }}
    >
      {meta.label}
    </span>
  );
}

export function RolePill({ role }: { role: EngineeringRole | null | undefined }) {
  if (!role) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-subtle text-ink-muted">
        Unassigned
      </span>
    );
  }
  const meta = ROLE_META[role];
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#EFF6FF] text-[#1D4ED8]">
      {meta.label}
    </span>
  );
}

export function CrimsonPill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-[#FEF2F2] text-[#B91C1C]">
      {label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: 'HIGH' | 'MEDIUM' | 'LOW' }) {
  const styles =
    priority === 'HIGH'
      ? 'text-[#B91C1C] bg-[#FEF2F2]'
      : priority === 'MEDIUM'
      ? 'text-[#B45309] bg-[#FFFBEB]'
      : 'text-[#64748B] bg-subtle';
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium ${styles}`}>
      {priority}
    </span>
  );
}
