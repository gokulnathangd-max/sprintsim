import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { EngineeringRole } from './constants.ts';

export type EngineerRank = 'Intern' | 'Junior Engineer' | 'Mid-Level' | 'Senior / Lead';

export interface RankProgress {
  rank: EngineerRank;
  xpTotal: number;
  nextRank: EngineerRank | null;
  currentThreshold: number;
  nextThreshold: number | null;
  progressPercent: number;
}

const RANK_THRESHOLDS: { rank: EngineerRank; minXp: number }[] = [
  { rank: 'Intern', minXp: 0 },
  { rank: 'Junior Engineer', minXp: 300 },
  { rank: 'Mid-Level', minXp: 800 },
  { rank: 'Senior / Lead', minXp: 1600 },
];

export function computeRank(xpTotal: number): RankProgress {
  let current = RANK_THRESHOLDS[0];
  let next: { rank: EngineerRank; minXp: number } | null = RANK_THRESHOLDS[1];

  for (let i = 0; i < RANK_THRESHOLDS.length; i++) {
    if (xpTotal >= RANK_THRESHOLDS[i].minXp) {
      current = RANK_THRESHOLDS[i];
      next = RANK_THRESHOLDS[i + 1] ?? null;
    }
  }

  const progressPercent = next
    ? Math.min(100, Math.round(((xpTotal - current.minXp) / (next.minXp - current.minXp)) * 100))
    : 100;

  return {
    rank: current.rank,
    xpTotal,
    nextRank: next ? next.rank : null,
    currentThreshold: current.minXp,
    nextThreshold: next ? next.minXp : null,
    progressPercent,
  };
}

function roleXpColumn(role: EngineeringRole | string | null | undefined): string | null {
  switch (role) {
    case 'BACKEND_DEV':
      return 'xp_backend';
    case 'FRONTEND_DEV':
      return 'xp_frontend';
    case 'TECH_LEAD':
      return 'xp_tech_lead';
    case 'QA_ENGINEER':
      return 'xp_qa';
    case 'DEVOPS_ENGINEER':
      return 'xp_devops';
    default:
      return null;
  }
}

export function awardUserXp(
  db: DatabaseSync,
  params: {
    userId: string;
    role?: EngineeringRole | string | null;
    eventType: string;
    xpAmount: number;
    description: string;
    firstTimeRightDelta?: number;
    bugsCaughtDelta?: number;
  }
): void {
  const { userId, role, eventType, xpAmount, description, firstTimeRightDelta = 0, bugsCaughtDelta = 0 } = params;
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);

  const user = db
    .prepare('SELECT streak_days, last_activity_date FROM users WHERE id = ?')
    .get(userId) as { streak_days: number; last_activity_date: string | null } | undefined;

  if (!user) return;

  let nextStreak = user.streak_days || 0;
  if (!user.last_activity_date) {
    nextStreak = 1;
  } else if (user.last_activity_date !== today) {
    const prevMs = Date.parse(`${user.last_activity_date}T00:00:00Z`);
    const todayMs = Date.parse(`${today}T00:00:00Z`);
    const diffDays = Math.round((todayMs - prevMs) / (24 * 60 * 60 * 1000));
    nextStreak = diffDays === 1 ? nextStreak + 1 : 1;
  } else if (nextStreak === 0) {
    nextStreak = 1;
  }

  const col = roleXpColumn(role);
  const colUpdate = col ? `, ${col} = ${col} + ?` : '';
  const values: (number | string)[] = [xpAmount];
  if (col) values.push(xpAmount);
  values.push(nextStreak, today, firstTimeRightDelta, bugsCaughtDelta, userId);

  db.prepare(
    `UPDATE users
     SET xp_total = xp_total + ?${colUpdate},
         streak_days = ?,
         last_activity_date = ?,
         first_time_right_count = first_time_right_count + ?,
         bugs_caught_count = bugs_caught_count + ?
     WHERE id = ?`
  ).run(...values);

  db.prepare(
    `INSERT INTO xp_events (id, user_id, role, event_type, xp_amount, description, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(`xp_${crypto.randomUUID().slice(0, 12)}`, userId, role || null, eventType, xpAmount, description, nowIso);
}
