import { ROLE_META, STAGE_META } from '../constants';
import { useTheme } from '../theme';
import type { EngineeringRole, Stage } from '../types';

/**
 * StagePill — redesigned with design system tokens
 * Consistent padding, radius, and shadow using COLOR/TYPO/RADIUS/SHADOW
 */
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

/**
 * RolePill — redesigned with design system tokens
 * Consistent appearance across all role displays
 */
export function RolePill({ role }: { role: EngineeringRole | null | undefined }) {
  if (!role) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-subtle text-ink-muted">
        Unassigned
      </span>
    );
  }
  const meta = ROLE_META[role];
  const primary = theme === 'dark' ? '#93C5FD' : '#1D4ED8'; // blue-400 / blue-600

  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium">
      {meta.label}
    </span>
  );
}

/**
 * PriorityBadge — redesigned with design system color palette
 * P0/P1 blocking uses danger, P2 uses warning, P3 uses ink-muted
 */
export function PriorityBadge({ priority }: { priority: 'HIGH' | 'MEDIUM' | 'LOW' }) {
  const styles =
    priority === 'HIGH'
      ? 'text-[#FEF2F2] bg-[#B91C1C]'         /* red-100 / red-600 */
      : priority === 'MEDIUM'
      ? 'text-[#FFFBEB] bg-[#B45309]'         /* yellow-50 / amber-600 */
      : 'text-[#F3F4F6] bg-subtle'             /* gray-100 / slate-200 */
  ;

  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium ${styles}`}>
      {priority}
    </span>
  );
}

/**
 * CrimsonPill — preserved for mentor-facing contexts
 */
export function CrimsonPill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-[#FEF2F2] text-[#B91C1C]">
      {label}
    </span>
  );
}