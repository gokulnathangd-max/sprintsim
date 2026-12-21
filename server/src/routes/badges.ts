import { Router } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.ts';
import { requireAuth, requireMentor, type AuthedRequest } from '../auth.ts';
import { ROLE_META, ROLES, type EngineeringRole } from '../constants.ts';
import { computeRoomPerformance } from '../stats.ts';
import { certificationRowsToCsv, computeRoomCertification } from '../certification.ts';
import type { RoomRow } from '../stateMachine.ts';

const router = Router();

const VALID_BADGE_TYPES = ['FULL_LIFECYCLE', 'VERIFIED_INTERN', 'WITH_DISTINCTION', ...ROLES] as const;

router.get('/rooms/:roomId/performance', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }

  if (user.accountType === 'MENTOR') {
    if (room.mentor_id !== user.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  } else {
    const member = db.prepare('SELECT id FROM room_members WHERE room_id = ? AND user_id = ?').get(roomId, user.id);
    if (!member) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }

  const performance = computeRoomPerformance(db, roomId);
  const certification = computeRoomCertification(db, roomId);
  res.json({ performance, certification });
});

router.get('/rooms/:roomId/certification', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }
  if (user.accountType === 'MENTOR') {
    if (room.mentor_id !== user.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  } else {
    const member = db.prepare('SELECT id FROM room_members WHERE room_id = ? AND user_id = ?').get(roomId, user.id);
    if (!member) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }

  const certification = computeRoomCertification(db, roomId);
  res.json({ certification });
});

router.get('/rooms/:roomId/certification/export-csv', requireAuth, requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can export certification CSVs.' });
    return;
  }

  const rows = computeRoomCertification(db, roomId);
  const csv = certificationRowsToCsv(rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="sprintsim-cert-${room.invite_code}.csv"`);
  res.send(csv);
});

router.get('/cohorts/:cohortId/certification', requireAuth, requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const cohortId = String(req.params.cohortId);
  const db = getDb();

  const cohort = db.prepare('SELECT * FROM cohorts WHERE id = ?').get(cohortId) as
    | { id: string; name: string; mentor_id: string; active_wave_number: number }
    | undefined;
  if (!cohort || cohort.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the cohort Mentor can view cohort certification.' });
    return;
  }

  const rooms = db.prepare('SELECT id FROM rooms WHERE cohort_id = ? ORDER BY created_at ASC').all(cohortId) as { id: string }[];
  const rows = rooms.flatMap((r) => computeRoomCertification(db, r.id));
  res.json({ cohort, certification: rows });
});

router.get('/cohorts/:cohortId/export-csv', requireAuth, requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const cohortId = String(req.params.cohortId);
  const db = getDb();

  const cohort = db.prepare('SELECT * FROM cohorts WHERE id = ?').get(cohortId) as
    | { id: string; name: string; mentor_id: string }
    | undefined;
  if (!cohort || cohort.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the cohort Mentor can export cohort CSV.' });
    return;
  }

  const rooms = db.prepare('SELECT id FROM rooms WHERE cohort_id = ? ORDER BY created_at ASC').all(cohortId) as { id: string }[];
  const rows = rooms.flatMap((r) => computeRoomCertification(db, r.id));
  const csv = certificationRowsToCsv(rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="sprintsim-cohort-${cohortId}.csv"`);
  res.send(csv);
});

router.post('/rooms/:roomId/badges', requireAuth, requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const { studentId, badgeType, mentorNote } = req.body || {};

  if (!studentId || !VALID_BADGE_TYPES.includes(badgeType)) {
    res.status(400).json({ error: 'Valid studentId and badgeType are required.' });
    return;
  }

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can issue verified badges.' });
    return;
  }

  const performance = computeRoomPerformance(db, roomId);
  const studentPerf = performance.find((p) => p.userId === studentId);
  if (!studentPerf) {
    res.status(404).json({ error: 'Student is not a member of this room.' });
    return;
  }

  if (studentPerf.totals.totalHandoffs === 0) {
    res.status(400).json({
      error: `${studentPerf.name} has 0 recorded handoffs. Attendance alone does not earn a badge.`,
    });
    return;
  }

  if (badgeType === 'VERIFIED_INTERN' || badgeType === 'WITH_DISTINCTION') {
    const certList = computeRoomCertification(db, roomId);
    const cert = certList.find((c) => c.userId === studentId);
    if (!cert || !cert.eligibleVerifiedIntern) {
      res.status(400).json({
        error: `${studentPerf.name} has ${cert?.totalCompleted || 0}/15 verified tasks and ${cert?.rejectionsHandled || 0} rejection(s) handled. 15/15 peer-reviewed tasks and at least 1 rejection caught or fixed are required.`,
      });
      return;
    }
    if (badgeType === 'WITH_DISTINCTION' && cert.unresolvedStuckCount > 0) {
      res.status(400).json({
        error: `${studentPerf.name} has ${cert.unresolvedStuckCount} unresolved Stuck > 24h ticket(s) and is ineligible for With Distinction.`,
      });
      return;
    }
  } else if (badgeType !== 'FULL_LIFECYCLE') {
    const playedRole = studentPerf.rolesCompleted.some((r) => r.role === badgeType);
    if (!playedRole) {
      res.status(400).json({
        error: `${studentPerf.name} did not hold the ${ROLE_META[badgeType as EngineeringRole].label} role in this sprint.`,
      });
      return;
    }
  }

  const existingSame = db
    .prepare('SELECT verification_id FROM badges WHERE room_id = ? AND student_id = ? AND badge_type = ?')
    .get(roomId, studentId, badgeType) as { verification_id: string } | undefined;

  if (existingSame) {
    res.status(409).json({
      error: `${studentPerf.name} has already been issued this badge (${existingSame.verification_id}).`,
    });
    return;
  }

  const badgeTitle =
    badgeType === 'WITH_DISTINCTION'
      ? 'With Distinction'
      : badgeType === 'VERIFIED_INTERN'
      ? 'Verified Intern'
      : badgeType === 'FULL_LIFECYCLE'
      ? 'Verified Full-Lifecycle Engineer'
      : `Verified ${ROLE_META[badgeType as EngineeringRole].label}`;

  const id = `bdg_${crypto.randomUUID().slice(0, 12)}`;
  const verificationId = `SPR-VRF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  const cleanNote = typeof mentorNote === 'string' && mentorNote.trim() ? mentorNote.trim() : null;

  db.prepare(
    `INSERT INTO badges (
      id, verification_id, room_id, student_id, mentor_id, badge_type, badge_title,
      roles_completed_json, stats_summary_json, mentor_note, issued_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    verificationId,
    roomId,
    studentId,
    user.id,
    badgeType,
    badgeTitle,
    JSON.stringify(studentPerf.rolesCompleted),
    JSON.stringify(studentPerf.totals),
    cleanNote,
    now
  );

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, metadata_json, created_at)
     VALUES (?, ?, NULL, ?, 'MENTOR', 'BADGE_ISSUED', ?, ?, ?)`
  ).run(
    `log_${crypto.randomUUID().slice(0, 12)}`,
    roomId,
    user.id,
    `${user.name} issued "${badgeTitle}" badge to ${studentPerf.name} (${verificationId}).`,
    JSON.stringify({ studentId, badgeType, verificationId }),
    now
  );

  res.status(201).json({ id, verificationId, badgeTitle });
});

router.get('/badges/mine', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();

  const rows = db
    .prepare(
      `SELECT b.*,
              COALESCE(r.name, lp.title, 'SprintSim Path') as project_title,
              COALESCE(r.duration_days, 1) as duration_days,
              COALESCE(u.name, 'SprintSim Automated Verification') as mentor_name
       FROM badges b
       LEFT JOIN rooms r ON r.id = b.room_id
       LEFT JOIN learning_paths lp ON lp.id = b.path_id
       LEFT JOIN users u ON u.id = b.mentor_id
       WHERE b.student_id = ?
       ORDER BY b.issued_at DESC`
    )
    .all(user.id) as {
    id: string;
    verification_id: string;
    room_id: string;
    badge_type: string;
    badge_title: string;
    roles_completed_json: string;
    stats_summary_json: string;
    mentor_note: string | null;
    issued_at: string;
    project_title: string;
    duration_days: number;
    mentor_name: string;
  }[];

  res.json({
    badges: rows.map((b) => ({
      id: b.id,
      verificationId: b.verification_id,
      roomId: b.room_id,
      badgeType: b.badge_type,
      badgeTitle: b.badge_title,
      projectTitle: b.project_title,
      durationDays: b.duration_days,
      mentorName: b.mentor_name,
      mentorNote: b.mentor_note,
      issuedAt: b.issued_at,
      rolesCompleted: JSON.parse(b.roles_completed_json),
      statsSummary: JSON.parse(b.stats_summary_json),
    })),
  });
});

// Public verification endpoint (no auth required)
router.get('/verify/:verificationId', (req, res) => {
  const verificationId = String(req.params.verificationId).trim().toUpperCase();
  const db = getDb();

  const row = db
    .prepare(
      `SELECT b.*,
              s.name as student_name, s.email as student_email,
              COALESCE(m.name, 'SprintSim Automated Verifier') as mentor_name,
              COALESCE(m.title, 'Role Mastery Path Engine') as mentor_title,
              COALESCE(r.name, lp.title, 'SprintSim Mastery Path') as project_title,
              COALESCE(r.scope, lp.description, '') as project_scope,
              COALESCE(r.duration_days, 1) as duration_days,
              COALESCE(r.invite_code, lp.slug, 'SOLO') as invite_code
       FROM badges b
       JOIN users s ON s.id = b.student_id
       LEFT JOIN users m ON m.id = b.mentor_id
       LEFT JOIN rooms r ON r.id = b.room_id
       LEFT JOIN learning_paths lp ON lp.id = b.path_id
       WHERE UPPER(b.verification_id) = ?`
    )
    .get(verificationId) as
    | {
        id: string;
        verification_id: string;
        badge_type: string;
        badge_title: string;
        roles_completed_json: string;
        stats_summary_json: string;
        mentor_note: string | null;
        issued_at: string;
        student_name: string;
        student_email: string;
        mentor_name: string;
        mentor_title: string;
        project_title: string;
        project_scope: string;
        duration_days: number;
        invite_code: string;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Verification record not found.' });
    return;
  }

  res.json({
    badge: {
      verificationId: row.verification_id,
      badgeType: row.badge_type,
      badgeTitle: row.badge_title,
      studentName: row.student_name,
      studentEmail: row.student_email,
      mentorName: row.mentor_name,
      mentorTitle: row.mentor_title,
      projectTitle: row.project_title,
      projectScope: row.project_scope,
      durationDays: row.duration_days,
      inviteCode: row.invite_code,
      mentorNote: row.mentor_note,
      issuedAt: row.issued_at,
      rolesCompleted: JSON.parse(row.roles_completed_json),
      statsSummary: JSON.parse(row.stats_summary_json),
    },
  });
});

export default router;
