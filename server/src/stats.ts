import type { DatabaseSync } from 'node:sqlite';
import { ROLE_META, type EngineeringRole } from './constants.ts';

export interface RoleStats {
  prsSubmitted: number;
  reviewsCompleted: number;
  reviewsApproved: number;
  changesRequested: number;
  qaPassed: number;
  bugsCaught: number;
  releasesClosed: number;
  totalHandoffs: number;
}

export interface RoleHistoryEntry {
  id: string;
  role: EngineeringRole;
  label: string;
  startedAt: string;
  endedAt: string | null;
  note: string | null;
  stats: RoleStats;
  summaryText: string;
}

export interface StudentPerformance {
  userId: string;
  name: string;
  email: string;
  currentRole: EngineeringRole | null;
  rolesCompleted: RoleHistoryEntry[];
  totals: RoleStats;
  eligibleFullLifecycle: boolean;
  issuedBadges: {
    id: string;
    verificationId: string;
    badgeType: string;
    badgeTitle: string;
    issuedAt: string;
  }[];
}

function emptyStats(): RoleStats {
  return {
    prsSubmitted: 0,
    reviewsCompleted: 0,
    reviewsApproved: 0,
    changesRequested: 0,
    qaPassed: 0,
    bugsCaught: 0,
    releasesClosed: 0,
    totalHandoffs: 0,
  };
}

function applyAuditToStats(stats: RoleStats, actionType: string): void {
  switch (actionType) {
    case 'PR_SUBMITTED':
      stats.prsSubmitted += 1;
      stats.totalHandoffs += 1;
      break;
    case 'PR_APPROVED':
      stats.reviewsApproved += 1;
      stats.reviewsCompleted += 1;
      stats.totalHandoffs += 1;
      break;
    case 'PR_REJECTED':
      stats.changesRequested += 1;
      stats.reviewsCompleted += 1;
      stats.totalHandoffs += 1;
      break;
    case 'QA_PASSED':
      stats.qaPassed += 1;
      stats.totalHandoffs += 1;
      break;
    case 'QA_REJECTED':
      stats.bugsCaught += 1;
      stats.totalHandoffs += 1;
      break;
    case 'DEPLOYED_CLOSED':
      stats.releasesClosed += 1;
      stats.totalHandoffs += 1;
      break;
    case 'WORK_STARTED':
      stats.totalHandoffs += 1;
      break;
  }
}

function formatRoleStatsSummary(role: EngineeringRole, s: RoleStats): string {
  const parts: string[] = [];
  if (role === 'BACKEND_DEV' || role === 'FRONTEND_DEV') {
    if (s.prsSubmitted > 0) parts.push(`${s.prsSubmitted} PR${s.prsSubmitted === 1 ? '' : 's'} submitted`);
  }
  if (role === 'TECH_LEAD') {
    if (s.reviewsCompleted > 0) {
      parts.push(
        `${s.reviewsCompleted} review${s.reviewsCompleted === 1 ? '' : 's'} (${s.reviewsApproved} approved, ${s.changesRequested} changes requested)`
      );
    }
  }
  if (role === 'QA_ENGINEER') {
    if (s.bugsCaught > 0) parts.push(`${s.bugsCaught} bug${s.bugsCaught === 1 ? '' : 's'} filed`);
    if (s.qaPassed > 0) parts.push(`${s.qaPassed} passed`);
  }
  if (role === 'DEVOPS_ENGINEER') {
    if (s.releasesClosed > 0) parts.push(`${s.releasesClosed} release${s.releasesClosed === 1 ? '' : 's'} closed`);
  }
  if (parts.length === 0) {
    return s.totalHandoffs > 0 ? `${s.totalHandoffs} handoff${s.totalHandoffs === 1 ? '' : 's'}` : 'No recorded handoffs yet';
  }
  return parts.join(', ');
}

export function computeRoomPerformance(db: DatabaseSync, roomId: string): StudentPerformance[] {
  const members = db
    .prepare(
      `SELECT rm.user_id, rm.current_role, u.name, u.email
       FROM room_members rm
       JOIN users u ON u.id = rm.user_id
       WHERE rm.room_id = ?
       ORDER BY rm.joined_at ASC`
    )
    .all(roomId) as {
    user_id: string;
    current_role: EngineeringRole | null;
    name: string;
    email: string;
  }[];

  const historyRows = db
    .prepare(
      `SELECT id, user_id, role, started_at, ended_at, note
       FROM role_history
       WHERE room_id = ?
       ORDER BY started_at ASC`
    )
    .all(roomId) as {
    id: string;
    user_id: string;
    role: EngineeringRole;
    started_at: string;
    ended_at: string | null;
    note: string | null;
  }[];

  const logs = db
    .prepare(
      `SELECT actor_id, actor_role, action_type, created_at
       FROM audit_logs
       WHERE room_id = ?
       ORDER BY created_at ASC`
    )
    .all(roomId) as {
    actor_id: string;
    actor_role: string | null;
    action_type: string;
    created_at: string;
  }[];

  const badgeRows = db
    .prepare(
      `SELECT id, verification_id, student_id, badge_type, badge_title, issued_at
       FROM badges
       WHERE room_id = ?
       ORDER BY issued_at DESC`
    )
    .all(roomId) as {
    id: string;
    verification_id: string;
    student_id: string;
    badge_type: string;
    badge_title: string;
    issued_at: string;
  }[];

  return members.map((m) => {
    const userHistory = historyRows.filter((h) => h.user_id === m.user_id);
    const userLogs = logs.filter((l) => l.actor_id === m.user_id);
    const totals = emptyStats();

    for (const log of userLogs) {
      applyAuditToStats(totals, log.action_type);
    }

    const rolesCompleted: RoleHistoryEntry[] = userHistory.map((h) => {
      const roleStats = emptyStats();
      const startMs = Date.parse(h.started_at);
      const endMs = h.ended_at ? Date.parse(h.ended_at) : Number.MAX_SAFE_INTEGER;

      for (const log of userLogs) {
        const logMs = Date.parse(log.created_at);
        if (log.actor_role === h.role && logMs >= startMs - 1000 && logMs <= endMs + 1000) {
          applyAuditToStats(roleStats, log.action_type);
        }
      }

      return {
        id: h.id,
        role: h.role,
        label: ROLE_META[h.role].label,
        startedAt: h.started_at,
        endedAt: h.ended_at,
        note: h.note,
        stats: roleStats,
        summaryText: formatRoleStatsSummary(h.role, roleStats),
      };
    });

    const userBadges = badgeRows
      .filter((b) => b.student_id === m.user_id)
      .map((b) => ({
        id: b.id,
        verificationId: b.verification_id,
        badgeType: b.badge_type,
        badgeTitle: b.badge_title,
        issuedAt: b.issued_at,
      }));

    return {
      userId: m.user_id,
      name: m.name,
      email: m.email,
      currentRole: m.current_role,
      rolesCompleted,
      totals,
      eligibleFullLifecycle: totals.totalHandoffs > 0 && rolesCompleted.length >= 1,
      issuedBadges: userBadges,
    };
  });
}
