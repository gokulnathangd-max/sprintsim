import { ROLE_META, STAGE_META } from '../constants';
import { useTheme } from '../theme';
import type { EngineeringRole, Stage } from '../types';

export function StagePill({ stage }: { stage: Stage }) {
  const { theme } = useTheme();
  const meta = STAGE_META[stage];
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium tracking-tight border border-transparent tabular-nums"
      style={{
        color: theme === 'dark' ? meta.darkColor : meta.color,
        backgroundColor: theme === 'dark' ? meta.darkBg : meta.bg,
      }}
    >
      {meta.label}
    </span>
  );
}

export function RolePill({ role }: { role: EngineeringRole | null | undefined }) {
  if (!role) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-[#F1F5F9] text-[#64748B]">
        Awaiting Role
      </span>
    );
  }
  const meta = ROLE_META[role];
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-[#F1F5F9] text-[#0F172A] border border-[#E2E8F0]">
      {meta.label}
    </span>
  );
}

export function CrimsonPill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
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
      : 'text-[#64748B] bg-[#F1F5F9]';
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium ${styles}`}>
      {priority}
    </span>
  );
}
