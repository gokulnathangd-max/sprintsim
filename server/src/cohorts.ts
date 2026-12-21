import type { DatabaseSync } from 'node:sqlite';
import { getWaveDefinition, type WaveDefinition } from './constants.ts';
import type { PeerPermissionContext, RoomRow, TicketRow } from './stateMachine.ts';

/**
 * Assigns circular 1-step peer review/QA/release pairs (S1 -> S2 -> S3 -> S4 -> S5 -> S1)
 * ordered deterministically by join timestamp and membership id.
 */
export function syncCircularPeerPairs(db: DatabaseSync, roomId: string): { userId: string; peerReviewerId: string | null }[] {
  const members = db
    .prepare(
      `SELECT id, user_id
       FROM room_members
       WHERE room_id = ?
       ORDER BY joined_at ASC, id ASC`
    )
    .all(roomId) as { id: string; user_id: string }[];

  if (members.length === 0) return [];
  if (members.length === 1) {
    db.prepare('UPDATE room_members SET peer_reviewer_id = NULL WHERE id = ?').run(members[0].id);
    return [{ userId: members[0].user_id, peerReviewerId: null }];
  }

  const upd = db.prepare('UPDATE room_members SET peer_reviewer_id = ? WHERE id = ?');
  const pairs: { userId: string; peerReviewerId: string | null }[] = [];

  for (let i = 0; i < members.length; i++) {
    const nextMember = members[(i + 1) % members.length];
    upd.run(nextMember.user_id, members[i].id);
    pairs.push({ userId: members[i].user_id, peerReviewerId: nextMember.user_id });
  }
  return pairs;
}

export function getRoomActiveWave(db: DatabaseSync, room: Pick<RoomRow, 'id' | 'cohort_id' | 'wave_mode' | 'active_wave_number'>): {
  waveMode: boolean;
  waveNumber: number;
  wave: WaveDefinition;
  cohortName: string | null;
} {
  let waveNumber = room.active_wave_number || 1;
  let waveMode = room.wave_mode === 1;
  let cohortName: string | null = null;

  if (room.cohort_id) {
    const cohort = db
      .prepare('SELECT name, active_wave_number, wave_mode_enabled FROM cohorts WHERE id = ?')
      .get(room.cohort_id) as
      | { name: string; active_wave_number: number; wave_mode_enabled: number }
      | undefined;
    if (cohort) {
      waveNumber = cohort.active_wave_number || waveNumber;
      waveMode = cohort.wave_mode_enabled === 1 || waveMode;
      cohortName = cohort.name;
    }
  }

  return {
    waveMode,
    waveNumber,
    wave: getWaveDefinition(waveNumber),
    cohortName,
  };
}

export function buildPeerPermissionContext(
  db: DatabaseSync,
  room: RoomRow,
  ticket: Pick<TicketRow, 'original_author_id' | 'assignee_id'>,
  memberCount?: number
): PeerPermissionContext {
  const count =
    memberCount ??
    (db.prepare('SELECT COUNT(*) as cnt FROM room_members WHERE room_id = ?').get(room.id) as { cnt: number }).cnt;
  const allowAuthorSelfReview = count <= 1 && room.wave_mode !== 1;

  const authorId = ticket.original_author_id || ticket.assignee_id;
  if (!authorId || count <= 1) {
    return { allowAuthorSelfReview, peerReviewerId: null, peerReviewerName: null };
  }

  const row = db
    .prepare(
      `SELECT rm.peer_reviewer_id, u.name as peer_name
       FROM room_members rm
       LEFT JOIN users u ON u.id = rm.peer_reviewer_id
       WHERE rm.room_id = ? AND rm.user_id = ?`
    )
    .get(room.id, authorId) as { peer_reviewer_id: string | null; peer_name: string | null } | undefined;

  return {
    allowAuthorSelfReview,
    peerReviewerId: row?.peer_reviewer_id || null,
    peerReviewerName: row?.peer_name || null,
  };
}
