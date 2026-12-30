import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import {
  VscodeUnavailableError,
  ensureStudentWorkspace,
  getLabEnvDir,
  getStudentWorkspaceDir,
  isCodeServerEnabled,
  isSafeIdentifier,
  saveWorkspaceSnapshot,
  vscodeManager,
} from '../services/vscodeManager.ts';
import { getDb } from '../db.ts';
import { requireAuth, requireMentor, type AuthedRequest } from '../auth.ts';
import {
  COHORT_WAVES,
  ROLE_META,
  ROLES,
  ROTATION_ORDER,
  getWaveDefinition,
  type EngineeringRole,
} from '../constants.ts';
import {
  getTicketPermissions,
  isTicketStuck,
  type RoomRow,
  type TicketRow,
} from '../stateMachine.ts';
import { computeRoomPerformance } from '../stats.ts';
import { ensureLiveRoomGuidedMission } from '../pathsData.ts';
import { seedBlueprints, seedRoomFilesFromBlueprint } from '../blueprintData.ts';
import { ensureDefaultTicketWorkspace } from '../workspaceData.ts';
import { buildPeerPermissionContext, getRoomActiveWave, syncCircularPeerPairs } from '../cohorts.ts';
import { inferTicketSkillCategory } from '../certification.ts';
import { DAY_THEORY_LESSONS, getDefaultTheoryForWave, type DayTheoryLesson } from '../theoryData.ts';

const router = Router();
router.use(requireAuth);

function generateInviteCode(db: ReturnType<typeof getDb>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[crypto.randomInt(0, chars.length)];
    }
    const exists = db.prepare('SELECT id FROM rooms WHERE invite_code = ?').get(code);
    if (!exists) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function computeSprintDay(room: RoomRow): number {
  if (room.status === 'LOBBY' || !room.started_at) return 0;
  const startMs = Date.parse(room.started_at);
  const endMs = room.completed_at ? Date.parse(room.completed_at) : Date.now();
  if (Number.isNaN(startMs)) return 1;
  const diffDays = Math.floor((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1;
  return Math.max(1, Math.min(room.duration_days, diffDays));
}

function verifyRoomAccess(db: ReturnType<typeof getDb>, roomId: string, userId: string, accountType: 'MENTOR' | 'STUDENT') {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room) return { errorStatus: 404, error: 'Room not found.' };

  if (accountType === 'MENTOR') {
    if (room.mentor_id !== userId) {
      return { errorStatus: 403, error: 'You do not have Mentor access to this room.' };
    }
    return { room, memberRole: null as EngineeringRole | null };
  }

  const membership = db
    .prepare('SELECT * FROM room_members WHERE room_id = ? AND user_id = ?')
    .get(roomId, userId) as
    | {
        id: string;
        current_role: EngineeringRole | null;
        last_role_change_from: EngineeringRole | null;
        last_role_change_to: EngineeringRole | null;
        last_role_change_at: string | null;
        role_change_ack: number;
      }
    | undefined;

  if (!membership) {
    return { errorStatus: 403, error: 'You are not a member of this room.' };
  }
  return { room, memberRole: membership.current_role, membership };
}

router.get('/', (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();

  let rooms: (RoomRow & { my_role?: EngineeringRole | null; mentor_name?: string })[];
  if (user.accountType === 'MENTOR') {
    rooms = db
      .prepare(
        `SELECT r.*, u.name as mentor_name
         FROM rooms r
         JOIN users u ON u.id = r.mentor_id
         WHERE r.mentor_id = ?
         ORDER BY r.created_at DESC`
      )
      .all(user.id) as unknown as typeof rooms;
  } else {
    rooms = db
      .prepare(
        `SELECT r.*, rm.current_role as my_role, u.name as mentor_name
         FROM rooms r
         JOIN room_members rm ON rm.room_id = r.id
         JOIN users u ON u.id = r.mentor_id
         WHERE rm.user_id = ?
         ORDER BY r.created_at DESC`
      )
      .all(user.id) as unknown as typeof rooms;
  }

  const enriched = rooms.map((r) => {
    const memberCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM room_members WHERE room_id = ?').get(r.id) as { cnt: number }
    ).cnt;
    const tickets = db
      .prepare('SELECT stage, stage_entered_at FROM tickets WHERE room_id = ?')
      .all(r.id) as Pick<TicketRow, 'stage' | 'stage_entered_at'>[];
    const stuckCount = tickets.filter((t) => isTicketStuck(t)).length;
    const doneCount = tickets.filter((t) => t.stage === 'DONE').length;
    const waveInfo = getRoomActiveWave(db, r);

    return {
      id: r.id,
      name: r.name,
      scope: r.scope,
      inviteCode: r.invite_code,
      durationDays: r.duration_days,
      status: r.status,
      mentorId: r.mentor_id,
      mentorName: r.mentor_name,
      createdAt: r.created_at,
      startedAt: r.started_at,
      completedAt: r.completed_at,
      sprintDay: computeSprintDay(r),
      studentCount: memberCount,
      ticketCount: tickets.length,
      doneCount,
      stuckCount,
      myRole: r.my_role ?? null,
      cohortId: r.cohort_id || null,
      cohortName: waveInfo.cohortName,
      waveMode: waveInfo.waveMode,
      activeWaveNumber: waveInfo.waveNumber,
      activeWave: waveInfo.wave,
    };
  });

  res.json({ rooms: enriched });
});

router.get('/cohorts', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();

  const cohortRows = db
    .prepare('SELECT * FROM cohorts WHERE mentor_id = ? ORDER BY created_at DESC')
    .all(user.id) as {
    id: string;
    name: string;
    mentor_id: string;
    blueprint_id: string | null;
    active_wave_number: number;
    wave_mode_enabled: number;
    created_at: string;
  }[];

  const cohorts = cohortRows.map((c) => {
    const linkedRooms = db
      .prepare('SELECT id, name, invite_code, status, duration_days FROM rooms WHERE cohort_id = ? ORDER BY created_at ASC')
      .all(c.id) as { id: string; name: string; invite_code: string; status: string; duration_days: number }[];
    const studentCount = linkedRooms.reduce((sum, r) => {
      const cnt = (db.prepare('SELECT COUNT(*) as cnt FROM room_members WHERE room_id = ?').get(r.id) as { cnt: number }).cnt;
      return sum + cnt;
    }, 0);

    return {
      id: c.id,
      name: c.name,
      blueprintId: c.blueprint_id,
      activeWaveNumber: c.active_wave_number,
      activeWave: getWaveDefinition(c.active_wave_number),
      waveModeEnabled: c.wave_mode_enabled === 1,
      createdAt: c.created_at,
      studentCount,
      rooms: linkedRooms.map((r) => ({
        id: r.id,
        name: r.name,
        inviteCode: r.invite_code,
        status: r.status,
        durationDays: r.duration_days,
      })),
    };
  });

  res.json({ cohorts, waves: COHORT_WAVES });
});

router.post('/cohorts/:cohortId/wave', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const cohortId = String(req.params.cohortId);
  const waveNum = Number(req.body?.waveNumber);
  if (!Number.isInteger(waveNum) || waveNum < 1 || waveNum > COHORT_WAVES.length) {
    res.status(400).json({ error: `waveNumber must be between 1 and ${COHORT_WAVES.length}.` });
    return;
  }

  const db = getDb();
  const cohort = db.prepare('SELECT * FROM cohorts WHERE id = ?').get(cohortId) as
    | { id: string; mentor_id: string; name: string }
    | undefined;
  if (!cohort || cohort.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the cohort Mentor can update the active wave.' });
    return;
  }

  const wave = getWaveDefinition(waveNum);
  const now = new Date().toISOString();

  db.prepare('UPDATE cohorts SET active_wave_number = ? WHERE id = ?').run(waveNum, cohortId);
  db.prepare('UPDATE rooms SET active_wave_number = ?, wave_mode = 1 WHERE cohort_id = ?').run(waveNum, cohortId);

  const cohortRooms = db.prepare('SELECT id FROM rooms WHERE cohort_id = ?').all(cohortId) as { id: string }[];
  const logIns = db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, metadata_json, created_at)
     VALUES (?, ?, NULL, ?, 'MENTOR', 'WAVE_CHANGED', ?, ?, ?)`
  );
  for (const r of cohortRooms) {
    logIns.run(
      `log_${crypto.randomUUID().slice(0, 12)}`,
      r.id,
      user.id,
      `${user.name} switched synchronized cohort wave to ${wave.daysLabel}: ${wave.title}.`,
      JSON.stringify({ cohortId, waveNumber: waveNum }),
      now
    );
  }

  res.json({ ok: true, waveNumber: waveNum, activeWave: wave, syncedRoomCount: cohortRooms.length });
});

router.delete('/cohorts/:cohortId', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const cohortId = String(req.params.cohortId);
  const deleteStudents = req.query.deleteStudents === 'true' || req.body?.deleteStudents === true;
  const db = getDb();

  const cohort = db.prepare('SELECT * FROM cohorts WHERE id = ?').get(cohortId) as
    | { id: string; mentor_id: string; name: string }
    | undefined;
  if (!cohort) {
    res.status(404).json({ error: 'Cohort batch not found.' });
    return;
  }
  if (cohort.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the cohort Mentor can delete this batch.' });
    return;
  }

  const cohortRooms = db.prepare('SELECT id FROM rooms WHERE cohort_id = ?').all(cohortId) as { id: string }[];
  const roomIds = cohortRooms.map((r) => r.id);

  let candidateStudentIds: string[] = [];
  if (deleteStudents && roomIds.length > 0) {
    const placeholders = roomIds.map(() => '?').join(',');
    candidateStudentIds = (
      db
        .prepare(`SELECT DISTINCT user_id FROM room_members WHERE room_id IN (${placeholders})`)
        .all(...roomIds) as { user_id: string }[]
    ).map((r) => r.user_id);
  }

  let deletedStudentCount = 0;
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM rooms WHERE cohort_id = ? AND mentor_id = ?').run(cohortId, user.id);
    db.prepare('DELETE FROM cohorts WHERE id = ? AND mentor_id = ?').run(cohortId, user.id);
    if (deleteStudents && candidateStudentIds.length > 0) {
      deletedStudentCount = safelyDeleteExclusiveStudents(db, candidateStudentIds);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({
    ok: true,
    deletedCohortId: cohortId,
    deletedRoomCount: roomIds.length,
    deletedStudentCount,
  });
});

function safelyDeleteExclusiveStudents(db: ReturnType<typeof getDb>, candidateIds: string[]): number {
  let deleted = 0;
  const uniqueIds = Array.from(new Set(candidateIds));

  for (const uid of uniqueIds) {
    const userRow = db
      .prepare("SELECT id, account_type FROM users WHERE id = ? AND account_type = 'STUDENT'")
      .get(uid) as { id: string; account_type: string } | undefined;
    if (!userRow) continue;

    const otherRooms = (
      db.prepare('SELECT COUNT(*) as cnt FROM room_members WHERE user_id = ?').get(uid) as { cnt: number }
    ).cnt;
    if (otherRooms > 0) continue;

    db.prepare('UPDATE tickets SET assignee_id = NULL WHERE assignee_id = ?').run(uid);
    db.prepare('UPDATE tickets SET original_author_id = NULL WHERE original_author_id = ?').run(uid);
    db.prepare('UPDATE room_files SET last_edited_by = NULL WHERE last_edited_by = ?').run(uid);
    db.prepare('UPDATE ticket_workspace_files SET updated_by = NULL WHERE updated_by = ?').run(uid);
    db.prepare('UPDATE room_theory_lessons SET updated_by = NULL WHERE updated_by = ?').run(uid);
    db.prepare('DELETE FROM ticket_review_comments WHERE author_id = ?').run(uid);
    db.prepare('DELETE FROM ticket_pr_snapshots WHERE submitted_by = ?').run(uid);
    db.prepare('DELETE FROM audit_logs WHERE actor_id = ?').run(uid);
    const result = db.prepare("DELETE FROM users WHERE id = ? AND account_type = 'STUDENT'").run(uid);
    if (result.changes > 0) deleted += 1;
  }

  return deleted;
}

router.patch('/:roomId/wave', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const { waveNumber, waveMode } = req.body || {};

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can update Wave Mode.' });
    return;
  }

  const nextWaveMode = typeof waveMode === 'boolean' ? (waveMode ? 1 : 0) : room.wave_mode ?? 0;
  const nextWaveNum =
    waveNumber !== undefined
      ? Math.max(1, Math.min(COHORT_WAVES.length, Math.round(Number(waveNumber) || 1)))
      : room.active_wave_number || 1;
  const wave = getWaveDefinition(nextWaveNum);
  const now = new Date().toISOString();

  if (room.cohort_id) {
    db.prepare('UPDATE cohorts SET active_wave_number = ?, wave_mode_enabled = ? WHERE id = ?').run(
      nextWaveNum,
      nextWaveMode,
      room.cohort_id
    );
    db.prepare('UPDATE rooms SET active_wave_number = ?, wave_mode = ? WHERE cohort_id = ?').run(
      nextWaveNum,
      nextWaveMode,
      room.cohort_id
    );
    const siblingRooms = db.prepare('SELECT id FROM rooms WHERE cohort_id = ?').all(room.cohort_id) as { id: string }[];
    const logIns = db.prepare(
      `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, metadata_json, created_at)
       VALUES (?, ?, NULL, ?, 'MENTOR', 'WAVE_CHANGED', ?, ?, ?)`
    );
    for (const sr of siblingRooms) {
      syncCircularPeerPairs(db, sr.id);
      logIns.run(
        `log_${crypto.randomUUID().slice(0, 12)}`,
        sr.id,
        user.id,
        `${user.name} synced cohort wave to ${wave.daysLabel}: ${wave.title}.`,
        JSON.stringify({ cohortId: room.cohort_id, waveNumber: nextWaveNum, waveMode: nextWaveMode === 1 }),
        now
      );
    }
  } else {
    db.prepare('UPDATE rooms SET active_wave_number = ?, wave_mode = ? WHERE id = ?').run(
      nextWaveNum,
      nextWaveMode,
      roomId
    );
    syncCircularPeerPairs(db, roomId);
    db.prepare(
      `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, metadata_json, created_at)
       VALUES (?, ?, NULL, ?, 'MENTOR', 'WAVE_CHANGED', ?, ?, ?)`
    ).run(
      `log_${crypto.randomUUID().slice(0, 12)}`,
      roomId,
      user.id,
      `${user.name} updated Active Wave to ${wave.daysLabel}: ${wave.title}.`,
      JSON.stringify({ waveNumber: nextWaveNum, waveMode: nextWaveMode === 1 }),
      now
    );
  }

  res.json({ ok: true, waveMode: nextWaveMode === 1, activeWaveNumber: nextWaveNum, activeWave: wave });
});

router.get('/blueprints', (_req, res) => {
  const db = getDb();
  seedBlueprints(db);
  const rows = db
    .prepare('SELECT id, slug, title, description, difficulty, tech_stack, files_json, seed_tickets_json FROM project_blueprints ORDER BY title ASC')
    .all() as {
    id: string;
    slug: string;
    title: string;
    description: string;
    difficulty: string;
    tech_stack: string;
    files_json: string;
    seed_tickets_json: string;
  }[];

  res.json({
    blueprints: rows.map((b) => ({
      id: b.id,
      slug: b.slug,
      title: b.title,
      description: b.description,
      difficulty: b.difficulty,
      techStack: b.tech_stack,
      fileCount: (JSON.parse(b.files_json) as unknown[]).length,
      ticketCount: (JSON.parse(b.seed_tickets_json) as unknown[]).length,
    })),
  });
});

function createSingleRoomWithBlueprint(
  db: ReturnType<typeof getDb>,
  params: {
    name: string;
    scope: string;
    durationDays: number;
    mentorId: string;
    mentorName: string;
    blueprintId: string | null;
    cohortId: string | null;
    waveMode: boolean;
    activeWaveNumber: number;
  }
) {
  const id = `room_${crypto.randomUUID().slice(0, 12)}`;
  const inviteCode = generateInviteCode(db);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO rooms (id, name, scope, invite_code, duration_days, status, mentor_id, blueprint_id, cohort_id, wave_mode, active_wave_number, created_at)
     VALUES (?, ?, ?, ?, ?, 'LOBBY', ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.name,
    params.scope,
    inviteCode,
    params.durationDays,
    params.mentorId,
    params.blueprintId,
    params.cohortId,
    params.waveMode ? 1 : 0,
    params.activeWaveNumber,
    now
  );

  if (params.blueprintId) {
    const { seeded, blueprint } = seedRoomFilesFromBlueprint(db, id, params.blueprintId, params.mentorId);
    if (seeded && blueprint) {
      const insTkt = db.prepare(
        `INSERT INTO tickets (
          id, room_id, ticket_key, title, user_story, acceptance_criteria, stage, priority, role_track,
          skill_category, target_files_json, needs_reassignment, is_change_request, is_locked, stage_entered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'TODO', ?, ?, ?, ?, 0, 0, 0, ?, ?, ?)`
      );
      blueprint.seed_tickets.forEach((st, idx) => {
        const tId = `tkt_${crypto.randomUUID().slice(0, 12)}`;
        const tKey = st.ticket_key || `SPR-${101 + idx}`;
        const skillCat = inferTicketSkillCategory({
          ticketKey: tKey,
          title: st.title,
          roleTrack: st.role_track,
          targetFiles: st.target_files,
          skillCategory: st.skill_category,
        });
        insTkt.run(
          tId,
          id,
          tKey,
          st.title,
          st.user_story,
          st.acceptance_criteria,
          st.priority,
          st.role_track,
          skillCat,
          JSON.stringify(st.target_files),
          now,
          now,
          now
        );
        ensureDefaultTicketWorkspace(
          db,
          {
            id: tId,
            ticket_key: tKey,
            title: st.title,
            user_story: st.user_story,
            acceptance_criteria: st.acceptance_criteria,
            role_track: st.role_track,
          },
          params.mentorId
        );
      });
    }
  }

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, created_at)
     VALUES (?, ?, NULL, ?, 'MENTOR', 'ROOM_CREATED', ?, ?)`
  ).run(`log_${crypto.randomUUID().slice(0, 12)}`, id, params.mentorId, `${params.mentorName} created room "${params.name}" (${inviteCode}).`, now);

  ensureLiveRoomGuidedMission(db, id, params.name, params.scope);

  return {
    id,
    name: params.name,
    scope: params.scope,
    inviteCode,
    durationDays: params.durationDays,
    status: 'LOBBY' as const,
    blueprintId: params.blueprintId,
    cohortId: params.cohortId,
    waveMode: params.waveMode,
    activeWaveNumber: params.activeWaveNumber,
  };
}

router.post('/', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const { name, scope, durationDays, blueprintId, waveMode, createCohortBatch, roomCount } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanScope = typeof scope === 'string' ? scope.trim() : '';
  const days = Number.isFinite(Number(durationDays)) ? Math.max(1, Math.min(60, Math.round(Number(durationDays)))) : 15;
  const cleanBlueprintId = typeof blueprintId === 'string' && blueprintId.trim() ? blueprintId.trim() : null;
  const enableWave = Boolean(waveMode || createCohortBatch);

  if (cleanName.length < 3) {
    res.status(400).json({ error: 'Room name must be at least 3 characters.' });
    return;
  }
  if (cleanScope.length < 10) {
    res.status(400).json({ error: 'Project scope/brief must be at least 10 characters.' });
    return;
  }

  const db = getDb();
  seedBlueprints(db);
  const now = new Date().toISOString();

  if (createCohortBatch) {
    const count = Number.isFinite(Number(roomCount)) ? Math.max(2, Math.min(10, Math.round(Number(roomCount)))) : 5;
    const cohortId = `coh_${crypto.randomUUID().slice(0, 12)}`;
    db.prepare(
      `INSERT INTO cohorts (id, name, mentor_id, blueprint_id, active_wave_number, wave_mode_enabled, created_at)
       VALUES (?, ?, ?, ?, 1, 1, ?)`
    ).run(cohortId, cleanName, user.id, cleanBlueprintId, now);

    const squadLabels = [
      'Team Chrono',
      'Team Stratos',
      'Team Cipher',
      'Team Zenith',
      'Team Quanta',
      'Team Nova',
      'Team Apex',
      'Team Pulse',
      'Team Orbit',
      'Team Nexus',
    ];
    const cohortRooms = [];
    for (let i = 0; i < count; i++) {
      const teamLabel = squadLabels[i] || `Team ${i + 1}`;
      const room = createSingleRoomWithBlueprint(db, {
        name: `${teamLabel} — ${cleanName}`,
        scope: cleanScope,
        durationDays: days,
        mentorId: user.id,
        mentorName: user.name,
        blueprintId: cleanBlueprintId,
        cohortId,
        waveMode: true,
        activeWaveNumber: 1,
      });
      cohortRooms.push(room);
    }

    res.status(201).json({
      room: cohortRooms[0],
      cohortId,
      cohortRooms,
    });
    return;
  }

  let cohortId: string | null = null;
  if (enableWave) {
    cohortId = `coh_${crypto.randomUUID().slice(0, 12)}`;
    db.prepare(
      `INSERT INTO cohorts (id, name, mentor_id, blueprint_id, active_wave_number, wave_mode_enabled, created_at)
       VALUES (?, ?, ?, ?, 1, 1, ?)`
    ).run(cohortId, cleanName, user.id, cleanBlueprintId, now);
  }

  const room = createSingleRoomWithBlueprint(db, {
    name: cleanName,
    scope: cleanScope,
    durationDays: days,
    mentorId: user.id,
    mentorName: user.name,
    blueprintId: cleanBlueprintId,
    cohortId,
    waveMode: enableWave,
    activeWaveNumber: 1,
  });

  res.status(201).json({ room, cohortId });
});

router.post('/join', (req: AuthedRequest, res) => {
  const user = req.user!;
  if (user.accountType !== 'STUDENT') {
    res.status(403).json({ error: 'Only Student accounts can join a room via invite code.' });
    return;
  }
  const code = typeof req.body?.inviteCode === 'string' ? req.body.inviteCode.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    res.status(400).json({ error: 'Enter a valid 6-character alphanumeric invite code.' });
    return;
  }

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE invite_code = ?').get(code) as RoomRow | undefined;
  if (!room) {
    res.status(404).json({ error: `No room found with invite code "${code}".` });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM room_members WHERE room_id = ? AND user_id = ?')
    .get(room.id, user.id);

  if (existing) {
    res.json({ roomId: room.id, status: room.status, alreadyMember: true });
    return;
  }

  if (room.status === 'COMPLETED') {
    res.status(403).json({
      error: 'This room sprint has already been completed.',
    });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO room_members (id, room_id, user_id, current_role, joined_at, role_change_ack)
     VALUES (?, ?, ?, NULL, ?, 1)`
  ).run(`rm_${crypto.randomUUID().slice(0, 12)}`, room.id, user.id, now);

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, created_at)
     VALUES (?, ?, NULL, ?, NULL, 'MEMBER_JOINED', ?, ?)`
  ).run(`log_${crypto.randomUUID().slice(0, 12)}`, room.id, user.id, `${user.name} joined the room lobby.`, now);

  syncCircularPeerPairs(db, room.id);

  res.status(201).json({ roomId: room.id, status: room.status, alreadyMember: false });
});

router.get('/mentor/lab-matrix', requireMentor, (req: AuthedRequest, res) => {
  const mentor = req.user!;
  const db = getDb();

  const availableDays = listAvailableLabDays();
  const days = availableDays.map((d) => {
    const curriculum = loadDayCurriculum(d.dayNumber);
    return {
      dayNumber: d.dayNumber,
      title: curriculum.title || d.title,
      moduleKey: curriculum.moduleKey,
      steps: curriculum.exercises.map((ex) => ({ id: ex.id, title: ex.title })),
    };
  });

  const roomRows = db
    .prepare(
      `SELECT id, name, invite_code, status, active_wave_number
       FROM rooms
       WHERE mentor_id = ?
       ORDER BY created_at DESC`
    )
    .all(mentor.id) as {
      id: string;
      name: string;
      invite_code: string;
      status: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
      active_wave_number: number | null;
    }[];

  const rooms = roomRows.map((room) => {
    const memberRows = db
      .prepare(
        `SELECT rm.user_id, rm.current_role, u.name, u.email
         FROM room_members rm
         JOIN users u ON u.id = rm.user_id
         WHERE rm.room_id = ?
         ORDER BY u.name ASC`
      )
      .all(room.id) as {
        user_id: string;
        current_role: EngineeringRole | null;
        name: string;
        email: string;
      }[];

    const progRows = db
      .prepare(
        `SELECT user_id, day_number, module_key, status, attempts, best_score, cleared_at, updated_at
         FROM room_lab_progress
         WHERE room_id = ?`
      )
      .all(room.id) as {
        user_id: string;
        day_number: number;
        module_key: string;
        status: 'LOCKED' | 'IN_PROGRESS' | 'CLEARED';
        attempts: number;
        best_score: number;
        cleared_at: string | null;
        updated_at: string;
      }[];

    const snapRows = db
      .prepare(`SELECT user_id, updated_at FROM workspace_snapshots WHERE room_id = ?`)
      .all(room.id) as { user_id: string; updated_at: string }[];
    const snapMap = new Map(snapRows.map((s) => [s.user_id, s.updated_at]));

    const students = memberRows.map((m) => {
      const userProg = progRows.filter((p) => p.user_id === m.user_id);
      const dayProgress: Record<
        number,
        {
          status: 'CLEARED' | 'IN_PROGRESS' | 'NOT_STARTED';
          score: number;
          attempts: number;
          clearedAt: string | null;
          updatedAt: string | null;
          steps: { id: string; status: 'CLEARED' | 'IN_PROGRESS' | 'LOCKED' }[];
        }
      > = {};

      let lastActiveAt: string | null = snapMap.get(m.user_id) || null;

      for (const day of days) {
        const dayRows = userProg.filter((p) => p.day_number === day.dayNumber);
        const dayPrefix = `DAY_${String(day.dayNumber).padStart(2, '0')}_STEP_${day.dayNumber}_`;
        const mainRow =
          dayRows.find((r) => r.module_key === day.moduleKey) ||
          dayRows.find((r) => !r.module_key.startsWith('DAY_'));

        const steps = day.steps.map((st, idx) => {
          const stepKey = `${dayPrefix}${idx + 1}`;
          const row = dayRows.find((r) => r.module_key === stepKey);
          return {
            id: st.id,
            status: (row?.status || 'LOCKED') as 'CLEARED' | 'IN_PROGRESS' | 'LOCKED',
          };
        });

        const clearedSteps = steps.filter((s) => s.status === 'CLEARED').length;
        const anyActivity = dayRows.length > 0;
        const overallStatus: 'CLEARED' | 'IN_PROGRESS' | 'NOT_STARTED' =
          mainRow?.status === 'CLEARED' || (steps.length > 0 && clearedSteps === steps.length)
            ? 'CLEARED'
            : anyActivity
            ? 'IN_PROGRESS'
            : 'NOT_STARTED';

        const maxScore = Math.max(
          mainRow?.best_score || 0,
          ...dayRows.map((r) => r.best_score || 0)
        );
        const totalAttempts = mainRow?.attempts || Math.max(0, ...dayRows.map((r) => r.attempts || 0));
        const latestUpdate = dayRows.reduce<string | null>(
          (acc, r) => (!acc || r.updated_at > acc ? r.updated_at : acc),
          null
        );
        if (latestUpdate && (!lastActiveAt || latestUpdate > lastActiveAt)) {
          lastActiveAt = latestUpdate;
        }

        dayProgress[day.dayNumber] = {
          status: overallStatus,
          score: overallStatus === 'CLEARED' ? Math.max(20, maxScore) : maxScore,
          attempts: totalAttempts,
          clearedAt: mainRow?.cleared_at || null,
          updatedAt: latestUpdate,
          steps,
        };
      }

      return {
        userId: m.user_id,
        name: m.name,
        email: m.email,
        currentRole: m.current_role,
        hasSnapshot: snapMap.has(m.user_id),
        lastActiveAt,
        days: dayProgress,
      };
    });

    return {
      id: room.id,
      name: room.name,
      inviteCode: room.invite_code,
      status: room.status,
      activeWaveNumber: room.active_wave_number || 1,
      students,
    };
  });

  res.json({ days, rooms });
});

router.get('/:roomId', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();
  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  const { room, memberRole, membership } = access;
  const mentor = db.prepare('SELECT id, name, email, title FROM users WHERE id = ?').get(room.mentor_id) as {
    id: string;
    name: string;
    email: string;
    title: string;
  };

  const memberRows = db
    .prepare(
      `SELECT rm.*, u.name, u.email, u.title
       FROM room_members rm
       JOIN users u ON u.id = rm.user_id
       WHERE rm.room_id = ?
       ORDER BY rm.joined_at ASC, rm.id ASC`
    )
    .all(roomId) as {
    id: string;
    user_id: string;
    current_role: EngineeringRole | null;
    peer_reviewer_id: string | null;
    joined_at: string;
    last_role_change_from: EngineeringRole | null;
    last_role_change_to: EngineeringRole | null;
    last_role_change_at: string | null;
    role_change_ack: number;
    name: string;
    email: string;
    title: string;
  }[];

  if (memberRows.length >= 2 && memberRows.some((m) => !m.peer_reviewer_id)) {
    const synced = syncCircularPeerPairs(db, roomId);
    const pairMap = new Map(synced.map((p) => [p.userId, p.peerReviewerId]));
    for (const m of memberRows) {
      m.peer_reviewer_id = pairMap.get(m.user_id) || null;
    }
  }

  const userNameMap = new Map<string, string>();
  userNameMap.set(mentor.id, mentor.name);
  for (const m of memberRows) {
    userNameMap.set(m.user_id, m.name);
  }

  const ticketRows = db
    .prepare('SELECT * FROM tickets WHERE room_id = ? ORDER BY created_at ASC')
    .all(roomId) as unknown as TicketRow[];

  const auditRows = db
    .prepare(
      `SELECT al.*, u.name as actor_name
       FROM audit_logs al
       JOIN users u ON u.id = al.actor_id
       WHERE al.room_id = ?
       ORDER BY al.created_at DESC`
    )
    .all(roomId) as {
    id: string;
    room_id: string;
    ticket_id: string | null;
    actor_id: string;
    actor_name: string;
    actor_role: string | null;
    action_type: string;
    from_stage: string | null;
    to_stage: string | null;
    summary: string;
    metadata_json: string | null;
    created_at: string;
  }[];

  const parsedAuditLogs = auditRows.map((a) => ({
    id: a.id,
    roomId: a.room_id,
    ticketId: a.ticket_id,
    actorId: a.actor_id,
    actorName: a.actor_name,
    actorRole: a.actor_role,
    actionType: a.action_type,
    fromStage: a.from_stage,
    toStage: a.to_stage,
    summary: a.summary,
    metadata: a.metadata_json ? JSON.parse(a.metadata_json) : null,
    createdAt: a.created_at,
  }));

  const waveInfo = getRoomActiveWave(db, room);
  const effectiveRoom: RoomRow = { ...room, wave_mode: waveInfo.waveMode ? 1 : 0, active_wave_number: waveInfo.waveNumber };

  const tickets = ticketRows.map((t) => {
    const assigneeName = t.assignee_id ? userNameMap.get(t.assignee_id) || 'Unknown' : null;
    const originalAuthorName = t.original_author_id ? userNameMap.get(t.original_author_id) || 'Unknown' : null;
    const peerCtx = buildPeerPermissionContext(db, effectiveRoom, t, memberRows.length);
    const permissions = getTicketPermissions(t, effectiveRoom, user, memberRole, assigneeName, peerCtx);
    const stuck = isTicketStuck(t);
    const ticketLogs = parsedAuditLogs
      .filter((l) => l.ticketId === t.id)
      .slice()
      .reverse();

    return {
      id: t.id,
      roomId: t.room_id,
      ticketKey: t.ticket_key,
      title: t.title,
      userStory: t.user_story,
      acceptanceCriteria: t.acceptance_criteria,
      stage: t.stage,
      priority: t.priority,
      roleTrack: t.role_track,
      skillCategory: t.skill_category || inferTicketSkillCategory({ ticketKey: t.ticket_key, title: t.title, roleTrack: t.role_track }),
      assigneeId: t.assignee_id,
      assigneeName,
      originalAuthorId: t.original_author_id,
      originalAuthorName,
      prLink: t.pr_link,
      prSummary: t.pr_summary,
      releaseNotes: t.release_notes,
      wasRejected: t.was_rejected === 1,
      rejectionCount: t.rejection_count,
      lastRejectionType: t.last_rejection_type,
      lastRejectionNote: t.last_rejection_note,
      needsReassignment: t.needs_reassignment === 1,
      isChangeRequest: t.is_change_request === 1,
      isLocked: t.is_locked === 1,
      isStuck: stuck,
      targetFiles: (t as TicketRow & { target_files_json?: string | null }).target_files_json
        ? (JSON.parse((t as TicketRow & { target_files_json?: string | null }).target_files_json!) as string[])
        : [],
      stageEnteredAt: t.stage_entered_at,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
      permissions,
      auditLogs: ticketLogs,
    };
  });

  const roomFileRows = db
    .prepare(
      `SELECT id, file_path, language, role_scope
       FROM room_files
       WHERE room_id = ?
       ORDER BY file_path ASC`
    )
    .all(roomId) as { id: string; file_path: string; language: string; role_scope: string }[];

  const performance = computeRoomPerformance(db, roomId);
  const perfByUser = new Map(performance.map((p) => [p.userId, p]));

  const members = memberRows.map((m) => ({
    userId: m.user_id,
    name: m.name,
    email: m.email,
    title: m.title,
    currentRole: m.current_role,
    peerReviewerId: m.peer_reviewer_id || null,
    peerReviewerName: m.peer_reviewer_id ? userNameMap.get(m.peer_reviewer_id) || null : null,
    joinedAt: m.joined_at,
    roleHistory: perfByUser.get(m.user_id)?.rolesCompleted || [],
    totals: perfByUser.get(m.user_id)?.totals || null,
  }));

  const stuckCount = tickets.filter((t) => t.isStuck).length;
  const guidedMission = db
    .prepare('SELECT id FROM guided_rooms WHERE live_room_id = ?')
    .get(room.id) as { id: string } | undefined;

  res.json({
    room: {
      id: room.id,
      name: room.name,
      scope: room.scope,
      inviteCode: room.invite_code,
      durationDays: room.duration_days,
      status: room.status,
      mentorId: room.mentor_id,
      mentorName: mentor.name,
      createdAt: room.created_at,
      startedAt: room.started_at,
      completedAt: room.completed_at,
      sprintDay: computeSprintDay(room),
      stuckCount,
      guidedRoomId: guidedMission?.id || null,
      cohortId: room.cohort_id || null,
      cohortName: waveInfo.cohortName,
      waveMode: waveInfo.waveMode,
      activeWaveNumber: waveInfo.waveNumber,
      activeWave: waveInfo.wave,
    },
    myMembership: membership
      ? {
          currentRole: membership.current_role,
          roleChangeAck: membership.role_change_ack === 1,
          lastRoleChangeFrom: membership.last_role_change_from,
          lastRoleChangeTo: membership.last_role_change_to,
          lastRoleChangeAt: membership.last_role_change_at,
        }
      : null,
    members,
    tickets,
    roomFiles: roomFileRows.map((rf) => ({
      id: rf.id,
      filePath: rf.file_path,
      language: rf.language,
      roleScope: rf.role_scope,
    })),
    auditLogs: parsedAuditLogs,
  });
});

router.post('/:roomId/ack-role-change', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();
  db.prepare('UPDATE room_members SET role_change_ack = 1 WHERE room_id = ? AND user_id = ?').run(roomId, user.id);
  res.json({ ok: true });
});

/**
 * Mentor adds an existing student to this room, even after the sprint has started.
 * Bypasses the LOBBY-only restriction on /api/rooms/join.
 */
router.post('/:roomId/members', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const { userId, role } = req.body || {};

  if (!userId || typeof userId !== 'string') {
    res.status(400).json({ error: 'student userId is required.' });
    return;
  }

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can add students to this room.' });
    return;
  }

  const student = db
    .prepare('SELECT id, account_type FROM users WHERE id = ?')
    .get(userId) as { id: string; account_type: string } | undefined;
  if (!student || student.account_type !== 'STUDENT') {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM room_members WHERE room_id = ? AND user_id = ?')
    .get(roomId, userId);
  if (existing) {
    res.status(409).json({ error: 'Student is already a member of this room.' });
    return;
  }

  const now = new Date().toISOString();
  const cleanRole =
    role && ROLES.includes(role as (typeof ROLES)[number]) ? (role as EngineeringRole) : null;

  db.prepare(
    `INSERT INTO room_members (id, room_id, user_id, current_role, joined_at, role_change_ack)
     VALUES (?, ?, ?, ?, ?, 1)`
  ).run(`rm_${crypto.randomUUID().slice(0, 12)}`, room.id, userId, cleanRole, now);

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, metadata_json, created_at)
     VALUES (?, ?, NULL, ?, 'MENTOR', 'MEMBER_ADDED', ?, ?, ?)`
  ).run(
    `log_${crypto.randomUUID().slice(0, 12)}`,
    roomId,
    user.id,
    `${user.name} added ${student.id} to the room.`,
    JSON.stringify({ addedUserId: userId, role: cleanRole }),
    now
  );

  syncCircularPeerPairs(db, roomId);

  res.status(201).json({ ok: true, userId, role: cleanRole });
});

router.post('/:roomId/assign-role', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const { userId, role, note } = req.body || {};

  if (!userId || !ROLES.includes(role)) {
    res.status(400).json({ error: 'Valid student userId and engineering role are required.' });
    return;
  }

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can assign roles.' });
    return;
  }
  if (room.status === 'COMPLETED') {
    res.status(400).json({ error: 'Cannot change roles in a completed sprint.' });
    return;
  }

  const member = db
    .prepare(
      `SELECT rm.*, u.name
       FROM room_members rm
       JOIN users u ON u.id = rm.user_id
       WHERE rm.room_id = ? AND rm.user_id = ?`
    )
    .get(roomId, userId) as { id: string; current_role: EngineeringRole | null; name: string } | undefined;

  if (!member) {
    res.status(404).json({ error: 'Student is not a member of this room.' });
    return;
  }

  const oldRole = member.current_role;
  if (oldRole === role) {
    res.json({ ok: true, unchanged: true });
    return;
  }

  const now = new Date().toISOString();
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim() : null;

  if (room.status === 'LOBBY') {
    db.prepare('UPDATE room_members SET current_role = ? WHERE room_id = ? AND user_id = ?').run(role, roomId, userId);
    db.prepare(
      `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, metadata_json, created_at)
       VALUES (?, ?, NULL, ?, 'MENTOR', 'ROLE_ASSIGNED', ?, ?, ?)`
    ).run(
      `log_${crypto.randomUUID().slice(0, 12)}`,
      roomId,
      user.id,
      `${user.name} assigned ${member.name} starting role: ${ROLE_META[role as EngineeringRole].label}.`,
      JSON.stringify({ targetUserId: userId, oldRole, newRole: role, note: cleanNote }),
      now
    );
  } else {
    db.prepare('UPDATE role_history SET ended_at = ? WHERE room_id = ? AND user_id = ? AND ended_at IS NULL').run(
      now,
      roomId,
      userId
    );
    db.prepare(
      `INSERT INTO role_history (id, room_id, user_id, role, started_at, ended_at, note)
       VALUES (?, ?, ?, ?, ?, NULL, ?)`
    ).run(`rh_${crypto.randomUUID().slice(0, 12)}`, roomId, userId, role, now, cleanNote || 'Mentor Role Rotation');

    db.prepare(
      `UPDATE room_members
       SET current_role = ?, last_role_change_from = ?, last_role_change_to = ?, last_role_change_at = ?, role_change_ack = 0
       WHERE room_id = ? AND user_id = ?`
    ).run(role, oldRole, role, now, roomId, userId);

    // Flag any unfinished tickets assigned to this rotated student
    db.prepare(
      `UPDATE tickets
       SET needs_reassignment = 1, updated_at = ?
       WHERE room_id = ? AND assignee_id = ? AND stage != 'DONE'`
    ).run(now, roomId, userId);

    const oldLabel = oldRole ? ROLE_META[oldRole].label : 'Unassigned';
    const newLabel = ROLE_META[role as EngineeringRole].label;
    db.prepare(
      `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, metadata_json, created_at)
       VALUES (?, ?, NULL, ?, 'MENTOR', 'ROLE_ROTATED', ?, ?, ?)`
    ).run(
      `log_${crypto.randomUUID().slice(0, 12)}`,
      roomId,
      user.id,
      `${user.name} rotated ${member.name}: ${oldLabel} -> ${newLabel}${cleanNote ? ` (${cleanNote})` : ''}.`,
      JSON.stringify({ targetUserId: userId, oldRole, newRole: role, rotationNote: cleanNote }),
      now
    );
  }

  res.json({ ok: true });
});

router.post('/:roomId/rotate', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const cleanNote = typeof req.body?.note === 'string' && req.body.note.trim() ? req.body.note.trim() : null;

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can rotate the team.' });
    return;
  }
  if (room.status !== 'ACTIVE') {
    res.status(400).json({ error: 'Team shift rotation is available while the sprint is active.' });
    return;
  }

  const members = db
    .prepare(
      `SELECT rm.user_id, rm.current_role, u.name
       FROM room_members rm
       JOIN users u ON u.id = rm.user_id
       WHERE rm.room_id = ?`
    )
    .all(roomId) as { user_id: string; current_role: EngineeringRole | null; name: string }[];

  if (members.length === 0) {
    res.status(400).json({ error: 'No students in this room to rotate.' });
    return;
  }

  const now = new Date().toISOString();
  const changes: { userId: string; name: string; oldRole: EngineeringRole | null; newRole: EngineeringRole }[] = [];

  for (const m of members) {
    const idx = m.current_role ? ROTATION_ORDER.indexOf(m.current_role) : -1;
    const nextRole = ROTATION_ORDER[(idx + 1) % ROTATION_ORDER.length];

    db.prepare('UPDATE role_history SET ended_at = ? WHERE room_id = ? AND user_id = ? AND ended_at IS NULL').run(
      now,
      roomId,
      m.user_id
    );
    db.prepare(
      `INSERT INTO role_history (id, room_id, user_id, role, started_at, ended_at, note)
       VALUES (?, ?, ?, ?, ?, NULL, ?)`
    ).run(`rh_${crypto.randomUUID().slice(0, 12)}`, roomId, m.user_id, nextRole, now, cleanNote || 'Shift Team Rotation');

    db.prepare(
      `UPDATE room_members
       SET current_role = ?, last_role_change_from = ?, last_role_change_to = ?, last_role_change_at = ?, role_change_ack = 0
       WHERE room_id = ? AND user_id = ?`
    ).run(nextRole, m.current_role, nextRole, now, roomId, m.user_id);

    db.prepare(
      `UPDATE tickets
       SET needs_reassignment = 1, updated_at = ?
       WHERE room_id = ? AND assignee_id = ? AND stage != 'DONE'`
    ).run(now, roomId, m.user_id);

    changes.push({ userId: m.user_id, name: m.name, oldRole: m.current_role, newRole: nextRole });
  }

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, metadata_json, created_at)
     VALUES (?, ?, NULL, ?, 'MENTOR', 'ROLE_ROTATED', ?, ?, ?)`
  ).run(
    `log_${crypto.randomUUID().slice(0, 12)}`,
    roomId,
    user.id,
    `${user.name} shifted team rotation forward (+1 slot)${cleanNote ? ` — Note: ${cleanNote}` : ''}.`,
    JSON.stringify({ rotationNote: cleanNote, changes }),
    now
  );

  res.json({ ok: true, changes });
});

router.post('/:roomId/start', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can start the workflow.' });
    return;
  }
  if (room.status !== 'LOBBY') {
    res.status(400).json({ error: 'Room workflow has already been started.' });
    return;
  }

  const members = db
    .prepare('SELECT user_id, current_role FROM room_members WHERE room_id = ?')
    .all(roomId) as { user_id: string; current_role: EngineeringRole | null }[];

  if (members.length === 0) {
    res.status(400).json({ error: 'At least one student must join the lobby before starting the workflow.' });
    return;
  }
  const unassigned = members.filter((m) => !m.current_role);
  if (unassigned.length > 0) {
    res.status(400).json({ error: 'Assign starting roles to all joined students before starting the workflow.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`UPDATE rooms SET status = 'ACTIVE', started_at = ? WHERE id = ?`).run(now, roomId);
  syncCircularPeerPairs(db, roomId);

  for (const m of members) {
    db.prepare(
      `INSERT INTO role_history (id, room_id, user_id, role, started_at, ended_at, note)
       VALUES (?, ?, ?, ?, ?, NULL, 'Sprint Kickoff Assignment')`
    ).run(`rh_${crypto.randomUUID().slice(0, 12)}`, roomId, m.user_id, m.current_role!, now);
  }

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, created_at)
     VALUES (?, ?, NULL, ?, 'MENTOR', 'ROOM_STARTED', ?, ?)`
  ).run(
    `log_${crypto.randomUUID().slice(0, 12)}`,
    roomId,
    user.id,
    `${user.name} locked the lobby and started the ${room.duration_days}-day sprint workflow.`,
    now
  );

  res.json({ ok: true });
});

router.post('/:roomId/complete', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can complete the sprint.' });
    return;
  }
  if (room.status !== 'ACTIVE') {
    res.status(400).json({ error: 'Only an active sprint room can be marked completed.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`UPDATE rooms SET status = 'COMPLETED', completed_at = ? WHERE id = ?`).run(now, roomId);
  db.prepare('UPDATE role_history SET ended_at = ? WHERE room_id = ? AND ended_at IS NULL').run(now, roomId);
  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, created_at)
     VALUES (?, ?, NULL, ?, 'MENTOR', 'ROOM_COMPLETED', ?, ?)`
  ).run(`log_${crypto.randomUUID().slice(0, 12)}`, roomId, user.id, `${user.name} closed and completed the sprint.`, now);

  res.json({ ok: true });
});

router.get('/:roomId/theory', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  const { room } = access;
  const waveInfo = getRoomActiveWave(db, room);

  const customRows = db
    .prepare('SELECT * FROM room_theory_lessons WHERE room_id = ?')
    .all(roomId) as {
    wave_number: number;
    title: string;
    summary: string;
    why_it_matters: string;
    basics_json: string;
    code_example_json: string | null;
    mistakes_json: string;
    checklist_json: string;
  }[];
  const customByWave = new Map(customRows.map((r) => [r.wave_number, r]));

  const progressRows = db
    .prepare('SELECT wave_number, completed FROM room_theory_progress WHERE room_id = ? AND user_id = ?')
    .all(roomId, user.id) as { wave_number: number; completed: number }[];
  const completedWaves: Record<number, boolean> = {};
  for (const p of progressRows) {
    if (p.completed === 1) completedWaves[p.wave_number] = true;
  }

  const lessons: DayTheoryLesson[] = DAY_THEORY_LESSONS.map((base) => {
    const custom = customByWave.get(base.waveNumber);
    if (!custom) return base;
    return {
      ...base,
      title: custom.title || base.title,
      summary: custom.summary || base.summary,
      whyItMatters: custom.why_it_matters || base.whyItMatters,
      basicsFromScratch: JSON.parse(custom.basics_json),
      codeExample: custom.code_example_json ? JSON.parse(custom.code_example_json) : base.codeExample,
      commonMistakes: JSON.parse(custom.mistakes_json),
      actionChecklist: JSON.parse(custom.checklist_json),
      customizedByMentor: true,
    };
  });

  res.json({
    activeWaveNumber: waveInfo.waveNumber,
    lessons,
    completedWaves,
  });
});

router.post('/:roomId/theory/:waveNumber/complete', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const waveNumber = Number(req.params.waveNumber);
  if (!Number.isInteger(waveNumber) || waveNumber < 1 || waveNumber > DAY_THEORY_LESSONS.length) {
    res.status(400).json({ error: 'Invalid waveNumber.' });
    return;
  }

  const db = getDb();
  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  const nextCompleted = req.body?.completed === false ? 0 : 1;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO room_theory_progress (id, room_id, user_id, wave_number, completed, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(room_id, user_id, wave_number)
     DO UPDATE SET completed = excluded.completed, updated_at = excluded.updated_at`
  ).run(`rtp_${crypto.randomUUID().slice(0, 12)}`, roomId, user.id, waveNumber, nextCompleted, now);

  res.json({ ok: true, waveNumber, completed: nextCompleted === 1 });
});

router.put('/:roomId/theory/:waveNumber', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const waveNumber = Number(req.params.waveNumber);
  if (!Number.isInteger(waveNumber) || waveNumber < 1 || waveNumber > DAY_THEORY_LESSONS.length) {
    res.status(400).json({ error: 'Invalid waveNumber.' });
    return;
  }

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can customize day theory lessons.' });
    return;
  }

  const base = getDefaultTheoryForWave(waveNumber);
  const { title, summary, whyItMatters, basicsFromScratch, codeExample, commonMistakes, actionChecklist } =
    req.body || {};

  const nextTitle = typeof title === 'string' && title.trim() ? title.trim() : base.title;
  const nextSummary = typeof summary === 'string' && summary.trim() ? summary.trim() : base.summary;
  const nextWhy = typeof whyItMatters === 'string' && whyItMatters.trim() ? whyItMatters.trim() : base.whyItMatters;
  const nextBasics = Array.isArray(basicsFromScratch) && basicsFromScratch.length > 0 ? basicsFromScratch : base.basicsFromScratch;
  const nextCode = codeExample !== undefined ? codeExample : base.codeExample || null;
  const nextMistakes = Array.isArray(commonMistakes) ? commonMistakes : base.commonMistakes;
  const nextChecklist = Array.isArray(actionChecklist) ? actionChecklist : base.actionChecklist;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO room_theory_lessons (
      id, room_id, wave_number, title, summary, why_it_matters, basics_json, code_example_json, mistakes_json, checklist_json, updated_by, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(room_id, wave_number) DO UPDATE SET
      title = excluded.title,
      summary = excluded.summary,
      why_it_matters = excluded.why_it_matters,
      basics_json = excluded.basics_json,
      code_example_json = excluded.code_example_json,
      mistakes_json = excluded.mistakes_json,
      checklist_json = excluded.checklist_json,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at`
  ).run(
    `rtl_${crypto.randomUUID().slice(0, 12)}`,
    roomId,
    waveNumber,
    nextTitle,
    nextSummary,
    nextWhy,
    JSON.stringify(nextBasics),
    nextCode ? JSON.stringify(nextCode) : null,
    JSON.stringify(nextMistakes),
    JSON.stringify(nextChecklist),
    user.id,
    now
  );

  res.json({ ok: true, waveNumber });
});

router.delete('/:roomId/members/:userId', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const targetUserId = String(req.params.userId);
  const deleteAccount = req.query.deleteAccount === 'true' || req.body?.deleteAccount === true;
  const db = getDb();

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }
  if (room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can remove students from this room.' });
    return;
  }

  const member = db
    .prepare(
      `SELECT rm.id, u.name, u.account_type
       FROM room_members rm
       JOIN users u ON u.id = rm.user_id
       WHERE rm.room_id = ? AND rm.user_id = ?`
    )
    .get(roomId, targetUserId) as { id: string; name: string; account_type: string } | undefined;

  if (!member) {
    res.status(404).json({ error: 'Student is not a member of this room.' });
    return;
  }

  const now = new Date().toISOString();
  let deletedAccount = false;

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE role_history SET ended_at = ? WHERE room_id = ? AND user_id = ? AND ended_at IS NULL').run(
      now,
      roomId,
      targetUserId
    );
    db.prepare('DELETE FROM room_members WHERE room_id = ? AND user_id = ?').run(roomId, targetUserId);
    db.prepare(
      `UPDATE tickets
       SET assignee_id = NULL, needs_reassignment = 1, updated_at = ?
       WHERE room_id = ? AND assignee_id = ? AND stage != 'DONE'`
    ).run(now, roomId, targetUserId);

    syncCircularPeerPairs(db, roomId);

    db.prepare(
      `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, metadata_json, created_at)
       VALUES (?, ?, NULL, ?, 'MENTOR', 'MEMBER_REMOVED', ?, ?, ?)`
    ).run(
      `log_${crypto.randomUUID().slice(0, 12)}`,
      roomId,
      user.id,
      `${user.name} removed ${member.name} from the room.${deleteAccount ? ' Student account deletion requested.' : ''}`,
      JSON.stringify({ removedUserId: targetUserId, removedUserName: member.name, deleteAccount }),
      now
    );

    if (deleteAccount) {
      deletedAccount = safelyDeleteExclusiveStudents(db, [targetUserId]) > 0;
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ ok: true, removedUserId: targetUserId, deletedAccount });
});

router.delete('/:roomId', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const deleteStudents = req.query.deleteStudents === 'true' || req.body?.deleteStudents === true;
  const db = getDb();

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }
  if (room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can delete this room.' });
    return;
  }

  const memberIds = deleteStudents
    ? (
        db.prepare('SELECT user_id FROM room_members WHERE room_id = ?').all(roomId) as { user_id: string }[]
      ).map((m) => m.user_id)
    : [];

  let deletedStudentCount = 0;
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM rooms WHERE id = ? AND mentor_id = ?').run(roomId, user.id);

    if (room.cohort_id) {
      const remaining = (
        db.prepare('SELECT COUNT(*) as cnt FROM rooms WHERE cohort_id = ?').get(room.cohort_id) as { cnt: number }
      ).cnt;
      if (remaining === 0) {
        db.prepare('DELETE FROM cohorts WHERE id = ? AND mentor_id = ?').run(room.cohort_id, user.id);
      }
    }

    if (deleteStudents && memberIds.length > 0) {
      deletedStudentCount = safelyDeleteExclusiveStudents(db, memberIds);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ ok: true, deletedRoomId: roomId, deletedStudentCount });
});

/* ── Virtual Lab Progress Routes ── */

router.get('/:roomId/lab-progress', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  const rows = db
    .prepare(
      `SELECT rlp.*, u.name, u.email FROM room_lab_progress rlp
       JOIN users u ON u.id = rlp.user_id
       WHERE rlp.room_id = ?
       ORDER BY rlp.day_number, rlp.module_key, u.name`
    )
    .all(roomId) as {
      id: string;
      room_id: string;
      user_id: string;
      name: string;
      email: string;
      day_number: number;
      module_key: string;
      status: string;
      attempts: number;
      best_score: number;
      cleared_at: string | null;
      updated_at: string;
    }[];

  res.json({ labProgress: rows });
});

router.get('/:roomId/lab-snapshot/:studentId', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const studentId = String(req.params.studentId);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  const snap = db
    .prepare(`SELECT files_json, updated_at FROM workspace_snapshots WHERE room_id = ? AND user_id = ?`)
    .get(roomId, studentId) as { files_json: string; updated_at: string } | undefined;

  if (!snap) {
    res.json({ files: {}, updatedAt: null });
    return;
  }

  try {
    const files = JSON.parse(snap.files_json) as Record<string, string>;
    res.json({ files, updatedAt: snap.updated_at });
  } catch {
    res.json({ files: {}, updatedAt: snap.updated_at });
  }
});

router.get('/:roomId/lab-progress/my', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  const rows = db
    .prepare(
      `SELECT * FROM room_lab_progress WHERE room_id = ? AND user_id = ?
       ORDER BY day_number, module_key`
    )
    .all(roomId, user.id) as {
      id: string;
      room_id: string;
      user_id: string;
      day_number: number;
      module_key: string;
      status: string;
      attempts: number;
      best_score: number;
      cleared_at: string | null;
      updated_at: string;
    }[];

  res.json({ labProgress: rows });
});

router.get('/:roomId/lab-snapshot/:studentId', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const studentId = String(req.params.studentId);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  const snap = db
    .prepare(`SELECT files_json, updated_at FROM workspace_snapshots WHERE room_id = ? AND user_id = ?`)
    .get(roomId, studentId) as { files_json: string; updated_at: string } | undefined;

  if (!snap) {
    res.json({ files: {}, updatedAt: null });
    return;
  }

  try {
    const files = JSON.parse(snap.files_json) as Record<string, string>;
    res.json({ files, updatedAt: snap.updated_at });
  } catch {
    res.json({ files: {}, updatedAt: snap.updated_at });
  }
});

router.post('/:roomId/lab-progress/:dayNumber/:moduleKey', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.params.dayNumber);
  const moduleKey = String(req.params.moduleKey);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!Number.isInteger(dayNumber) || dayNumber < 1) {
    res.status(400).json({ error: 'Invalid dayNumber.' });
    return;
  }

  const { status, attempts, bestScore } = req.body || {};
  const now = new Date().toISOString();

  const existing = db
    .prepare(
      `SELECT * FROM room_lab_progress WHERE room_id = ? AND user_id = ? AND day_number = ? AND module_key = ?`
    )
    .get(roomId, user.id, dayNumber, moduleKey) as {
      id: string;
      status: string;
      attempts: number;
      best_score: number;
      cleared_at: string | null;
    } | undefined;

  if (existing) {
    const nextStatus = typeof status === 'string' ? status : existing.status;
    const nextAttempts = typeof attempts === 'number' ? attempts : existing.attempts;
    const nextBestScore = typeof bestScore === 'number' ? bestScore : existing.best_score;
    const clearedAt = nextStatus === 'CLEARED' && existing.status !== 'CLEARED' ? now : existing.cleared_at;

    db.prepare(
      `UPDATE room_lab_progress
       SET status = ?, attempts = ?, best_score = ?, cleared_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextStatus, nextAttempts, nextBestScore, clearedAt, now, existing.id);

    res.json({
      ok: true,
      dayNumber,
      moduleKey,
      status: nextStatus,
      attempts: nextAttempts,
      bestScore: nextBestScore,
      cleared: nextStatus === 'CLEARED',
    });
  } else {
    const nextStatus = typeof status === 'string' ? status : 'IN_PROGRESS';
    const nextAttempts = typeof attempts === 'number' ? attempts : 1;
    const nextBestScore = typeof bestScore === 'number' ? bestScore : 0;
    const clearedAt = nextStatus === 'CLEARED' ? now : null;
    const id = `rlp_${crypto.randomUUID().slice(0, 12)}`;

    db.prepare(
      `INSERT INTO room_lab_progress
       (id, room_id, user_id, day_number, module_key, status, attempts, best_score, cleared_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, roomId, user.id, dayNumber, moduleKey, nextStatus, nextAttempts, nextBestScore, clearedAt, now);

    res.json({
      ok: true,
      dayNumber,
      moduleKey,
      status: nextStatus,
      attempts: nextAttempts,
      bestScore: nextBestScore,
      cleared: nextStatus === 'CLEARED',
    });
  }
});

/* ── Virtual Lab Content & Gate Routes ── */

function getLabEnvPath(dayNumber: number): string {
  return getLabEnvDir(dayNumber);
}

function getLabWorkspacePath(roomId: string, userId: string, dayNumber: number): string {
  return getStudentWorkspaceDir(roomId, userId, dayNumber);
}

function isSafeFileName(filePath: string): boolean {
  const normalized = path.normalize(filePath);
  return (
    !normalized.startsWith('..') &&
    !normalized.includes('../') &&
    !normalized.includes('..\\') &&
    !path.isAbsolute(normalized) &&
    !normalized.match(/^[A-Za-z]:/)
  );
}

function copyLabEnvToWorkspace(roomId: string, userId: string, dayNumber: number): void {
  ensureStudentWorkspace(roomId, userId, dayNumber);
}

function runPythonGateCommand(
  args: string[],
  cwd: string,
  timeoutMs: number,
  maxBuffer: number,
  extraEnv: Record<string, string> = {}
) {
  const candidates = process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python'];
  let lastResult: ReturnType<typeof spawnSync> | null = null;
  for (const bin of candidates) {
    const result = spawnSync(bin, args, {
      cwd,
      encoding: 'utf-8',
      timeout: timeoutMs,
      env: { ...process.env, PYTHONPATH: cwd, ...extraEnv },
      maxBuffer,
    });
    lastResult = result;
    const err = result.error as NodeJS.ErrnoException | undefined;
    if (!err || err.code !== 'ENOENT') {
      return result;
    }
  }
  return lastResult!;
}

export interface LabExerciseSpec {
  id: string;
  key: string;
  shortLabel: string;
  title: string;
  objective: string;
  rationale: string;
  acceptanceCriteria: string[];
  commands: string[];
  targetFile?: string;
}

export interface LabDayCurriculum {
  dayNumber: number;
  moduleKey: string;
  title: string;
  exercises: LabExerciseSpec[];
}

function loadDayCurriculum(dayNumber: number): LabDayCurriculum {
  const exPath = path.join(getLabEnvPath(dayNumber), 'exercises.json');
  if (fs.existsSync(exPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(exPath, 'utf-8')) as LabDayCurriculum;
      if (parsed && Array.isArray(parsed.exercises)) {
        return parsed;
      }
    } catch {
      // Fall back to default curriculum shape
    }
  }
  const dayStr = String(dayNumber).padStart(2, '0');
  return {
    dayNumber,
    moduleKey: `DAY_${dayStr}_PROJECT_INIT`,
    title: `Day ${dayNumber} Engineering Lab`,
    exercises: [
      {
        id: `${dayNumber}.1`,
        key: 'env_setup',
        shortLabel: `${dayNumber}.1 Setup`,
        title: `${dayNumber}.1 — Environment Setup`,
        objective: `Set up your isolated Day ${dayNumber} Python environment and inspect README.md.`,
        rationale: 'Reproducible environments prevent dependency drift across sprints.',
        acceptanceCriteria: ['Create venv/ and requirements.txt.'],
        commands: ['python3 -m venv venv'],
        targetFile: 'README.md',
      },
    ],
  };
}

function listAvailableLabDays(): Array<{ dayNumber: number; moduleKey: string; title: string }> {
  const labRoot = path.dirname(getLabEnvPath(1));
  if (!fs.existsSync(labRoot)) return [];
  const entries = fs.readdirSync(labRoot, { withFileTypes: true });
  const days: Array<{ dayNumber: number; moduleKey: string; title: string }> = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const m = entry.name.match(/^day_(\d{2})$/);
    if (!m) continue;
    const dayNum = Number(m[1]);
    const curr = loadDayCurriculum(dayNum);
    days.push({
      dayNumber: dayNum,
      moduleKey: curr.moduleKey,
      title: curr.title,
    });
  }
  days.sort((a, b) => a.dayNumber - b.dayNumber);
  return days;
}

export interface LabGateCheck {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
  hint?: string;
}

export interface LabExerciseStatus {
  id: string;
  key: string;
  title: string;
  completed: boolean;
  unlocked: boolean;
  detail: string;
}

function parseGateChecks(output: string): LabGateCheck[] {
  const checks: LabGateCheck[] = [];
  const lines = output.split(/\r?\n/);
  let idx = 1;
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^\[(PASS|FAIL)\]\s+(.+)$/);
    if (match) {
      const passed = match[1] === 'PASS';
      const detail = match[2].trim();
      let hint: string | undefined;
      const nextLine = lines[i + 1];
      if (!passed && nextLine) {
        const hintMatch = nextLine.match(/^\s+HINT:\s+(.+)$/);
        if (hintMatch) {
          hint = hintMatch[1].trim();
        }
      }
      checks.push({
        id: `chk_${idx++}`,
        name: detail.split(':')[0].slice(0, 72),
        passed,
        detail,
        hint,
      });
    }
  }
  return checks;
}

router.post('/:roomId/vscode-prewarm', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Math.min(15, Math.max(1, Number(req.body?.dayNumber || 1) || 1));
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId)) {
    res.status(400).json({ error: 'Invalid roomId.' });
    return;
  }

  const workspacePath = ensureStudentWorkspace(roomId, user.id, dayNumber);
  if (!isCodeServerEnabled()) {
    res.json({ ok: true, running: false, warming: false, disabled: true, workspacePath });
    return;
  }

  const existing = vscodeManager.getSession(user.id);
  if (existing && !existing.process.killed && existing.process.exitCode === null) {
    vscodeManager.touchSession(user.id);
    res.json({ ok: true, running: true, warming: false, port: existing.port, workspacePath });
    return;
  }

  // Trigger background boot without blocking RoomView load
  void vscodeManager.ensureSession(user.id, roomId, dayNumber).catch(() => {});
  res.json({ ok: true, running: false, warming: true, workspacePath });
});

router.post('/:roomId/lab-vscode/:dayNumber/heartbeat', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  const existing = vscodeManager.getSession(user.id);
  const running = Boolean(existing && !existing.process.killed && existing.process.exitCode === null);
  if (running) {
    vscodeManager.touchSession(user.id);
  }
  res.json({ ok: true, running });
});

router.get('/:roomId/lab-vscode/:dayNumber/status', async (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.params.dayNumber);
  const warm = req.query.warm === 'true';
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid roomId or dayNumber (1-15).' });
    return;
  }

  const workspacePath = ensureStudentWorkspace(roomId, user.id, dayNumber);
  const iframeUrl = `/api/vscode/${encodeURIComponent(roomId)}/${dayNumber}/?folder=${encodeURIComponent(workspacePath)}`;
  if (!isCodeServerEnabled()) {
    res.json({
      available: false,
      running: false,
      workspacePath,
      iframeUrl,
      idleTimeoutMinutes: Math.round(vscodeManager.getIdleTimeoutMs() / 60000),
    });
    return;
  }

  const existing = vscodeManager.getSession(user.id);
  if (existing && !existing.process.killed && existing.process.exitCode === null) {
    vscodeManager.touchSession(user.id);
    res.json({
      available: true,
      running: true,
      port: existing.port,
      workspacePath,
      iframeUrl,
      idleTimeoutMinutes: Math.round(vscodeManager.getIdleTimeoutMs() / 60000),
    });
    return;
  }

  if (!warm) {
    res.json({
      available: true,
      running: false,
      workspacePath,
      iframeUrl,
      idleTimeoutMinutes: Math.round(vscodeManager.getIdleTimeoutMs() / 60000),
    });
    return;
  }

  try {
    await vscodeManager.ensureSession(user.id, roomId, dayNumber);
    const session = vscodeManager.getSession(user.id)!;
    res.json({
      available: true,
      running: true,
      port: session.port,
      workspacePath,
      iframeUrl,
      idleTimeoutMinutes: Math.round(vscodeManager.getIdleTimeoutMs() / 60000),
    });
  } catch (err) {
    if (err instanceof VscodeUnavailableError) {
      res.json({
        available: false,
        running: false,
        workspacePath,
        iframeUrl,
        error: err.message,
        idleTimeoutMinutes: Math.round(vscodeManager.getIdleTimeoutMs() / 60000),
      });
      return;
    }
    res.status(500).json({ error: 'Unable to check VS Code session status.' });
  }
});

router.get('/:roomId/lab-content/:dayNumber', async (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.params.dayNumber);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }

  let readFromWorkspace = false;
  let workspacePath: string | null = null;
  if (user.accountType === 'STUDENT') {
    workspacePath = getLabWorkspacePath(roomId, user.id, dayNumber);
    copyLabEnvToWorkspace(roomId, user.id, dayNumber);
    readFromWorkspace = fs.existsSync(workspacePath);
  }

  const labPath = readFromWorkspace && workspacePath ? workspacePath : getLabEnvPath(dayNumber);

  try {
    const readmePath = path.join(labPath, 'README.md');
    const starterPath = path.join(labPath, 'starter.py');
    const gatePath = path.join(labPath, 'test_gate.py');
    const fixturesDir = path.join(labPath, 'fixtures');

    const readmeMarkdown = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, 'utf-8') : '';
    const starterCode = fs.existsSync(starterPath) ? fs.readFileSync(starterPath, 'utf-8') : '';
    const testGateOutput = fs.existsSync(gatePath) ? fs.readFileSync(gatePath, 'utf-8') : '';

    const fixtures: Record<string, string> = {};
    if (fs.existsSync(fixturesDir)) {
      const fixtureFiles = fs.readdirSync(fixturesDir);
      for (const f of fixtureFiles) {
        const fp = path.join(fixturesDir, f);
        if (fs.statSync(fp).isFile()) {
          fixtures[f] = fs.readFileSync(fp, 'utf-8');
        }
      }
    }

    const readmeHtml = await marked.parse(readmeMarkdown);
    const curriculum = loadDayCurriculum(dayNumber);
    const days = listAvailableLabDays();

    res.json({
      readme: readmeHtml,
      readmeMarkdown,
      starterCode,
      testGateOutput,
      fixtures,
      curriculum,
      days,
      workspacePath: readFromWorkspace ? workspacePath : null,
    });
  } catch (err) {
    console.error('Failed to load lab content:', err);
    res.status(500).json({ error: 'Failed to load lab content.' });
  }
});

/**
 * POST /:roomId/lab-content/:dayNumber
 * Mentor-only: save/update official lab files (README.md, starter.py, test_gate.py, fixtures)
 * in lab_env/day_NN for all students in the room.
 */
router.post('/:roomId/lab-content/:dayNumber', requireMentor, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.params.dayNumber);
  const db = getDb();

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can update lab content.' });
    return;
  }

  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }

  const { readme, starterCode, testGateOutput, fixtures } = req.body || {};

  const labPath = getLabEnvPath(dayNumber);
  fs.mkdirSync(labPath, { recursive: true });

  try {
    if (typeof readme === 'string') {
      fs.writeFileSync(path.join(labPath, 'README.md'), readme, 'utf-8');
    }
    if (typeof starterCode === 'string') {
      fs.writeFileSync(path.join(labPath, 'starter.py'), starterCode, 'utf-8');
    }
    if (typeof testGateOutput === 'string') {
      fs.writeFileSync(path.join(labPath, 'test_gate.py'), testGateOutput, 'utf-8');
    }
    if (fixtures && typeof fixtures === 'object') {
      const fixturesDir = path.join(labPath, 'fixtures');
      fs.mkdirSync(fixturesDir, { recursive: true });
      for (const [name, content] of Object.entries(fixtures)) {
        if (!isSafeFileName(name)) continue;
        fs.writeFileSync(
          path.join(fixturesDir, name),
          typeof content === 'string' ? content : String(content),
          'utf-8'
        );
      }
    }

    res.json({ ok: true, dayNumber, message: 'Lab content saved successfully.' });
  } catch (err) {
    console.error('Failed to save lab content:', err);
    res.status(500).json({ error: 'Failed to save lab content.' });
  }
});

/**
 * GET /:roomId/lab-workspace/files
 * List files in the student's isolated lab workspace.
 */
router.get('/:roomId/lab-workspace/files', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.query.dayNumber);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }

  const workspacePath = getLabWorkspacePath(roomId, user.id, dayNumber);
  copyLabEnvToWorkspace(roomId, user.id, dayNumber);

  const files: { name: string; path: string; type: 'file' | 'directory'; size: number }[] = [];

  if (fs.existsSync(workspacePath)) {
    function scanDir(dir: string, base: string): void {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (
          entry.name === '.git' ||
          entry.name === 'venv' ||
          entry.name === '.venv' ||
          entry.name === '__pycache__' ||
          entry.name === '.pytest_cache'
        ) {
          continue;
        }
        const fullPath = path.join(dir, entry.name);
        const relPath = base ? path.posix.join(base, entry.name) : entry.name;
        if (entry.isDirectory()) {
          files.push({ name: entry.name, path: relPath, type: 'directory', size: 0 });
          scanDir(fullPath, relPath);
        } else {
          const stat = fs.statSync(fullPath);
          files.push({ name: entry.name, path: relPath, type: 'file', size: stat.size });
        }
      }
    }
    scanDir(workspacePath, '');
  }

  res.json({ files, workspacePath });
});

/**
 * GET /:roomId/lab-workspace/read
 * Read a single file from the student's isolated lab workspace.
 */
router.get('/:roomId/lab-workspace/read', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.query.dayNumber);
  const filePath = String(req.query.filePath || '');
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }
  if (!filePath || !isSafeFileName(filePath)) {
    res.status(400).json({ error: 'Invalid or unsafe filePath.' });
    return;
  }

  const workspacePath = ensureStudentWorkspace(roomId, user.id, dayNumber);
  fs.mkdirSync(workspacePath, { recursive: true });
  const targetPath = path.resolve(path.join(workspacePath, filePath));
  const resolvedWorkspace = path.resolve(workspacePath);
  if (!targetPath.startsWith(resolvedWorkspace + path.sep)) {
    res.status(403).json({ error: 'File path escapes workspace boundary.' });
    return;
  }
  if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }

  res.json({ filePath, content: fs.readFileSync(targetPath, 'utf-8') });
});

/**
 * POST /:roomId/lab-workspace/create
 * Create a new file or folder in the student's isolated lab workspace.
 */
router.post('/:roomId/lab-workspace/create', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.body?.dayNumber);
  const filePath = String(req.body?.filePath || '').trim();
  const type = req.body?.type === 'directory' ? 'directory' : 'file';
  const content = typeof req.body?.content === 'string' ? req.body.content : '';

  const db = getDb();
  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }
  if (!filePath || !isSafeFileName(filePath)) {
    res.status(400).json({ error: 'Invalid or unsafe filePath.' });
    return;
  }

  const workspacePath = ensureStudentWorkspace(roomId, user.id, dayNumber);
  const resolvedWorkspace = path.resolve(workspacePath);
  const targetPath = path.resolve(path.join(workspacePath, filePath));
  if (!targetPath.startsWith(resolvedWorkspace + path.sep)) {
    res.status(403).json({ error: 'File path escapes workspace boundary.' });
    return;
  }

  if (type === 'directory') {
    fs.mkdirSync(targetPath, { recursive: true });
  } else {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    if (!fs.existsSync(targetPath)) {
      fs.writeFileSync(targetPath, content, 'utf-8');
    }
  }
  saveWorkspaceSnapshot(user.id, roomId, dayNumber, workspacePath);

  res.json({ ok: true, filePath, type });
});

/**
 * POST /:roomId/lab-workspace/rename
 * Rename a file or directory inside the student's isolated lab workspace.
 */
router.post('/:roomId/lab-workspace/rename', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.body?.dayNumber);
  const oldPath = String(req.body?.oldPath || '').trim();
  const newPath = String(req.body?.newPath || '').trim();

  const db = getDb();
  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }
  if (!oldPath || !newPath || !isSafeFileName(oldPath) || !isSafeFileName(newPath)) {
    res.status(400).json({ error: 'Invalid or unsafe file path.' });
    return;
  }

  const workspacePath = ensureStudentWorkspace(roomId, user.id, dayNumber);
  fs.mkdirSync(workspacePath, { recursive: true });
  const resolvedWorkspace = path.resolve(workspacePath);
  const srcTarget = path.resolve(path.join(workspacePath, oldPath));
  const destTarget = path.resolve(path.join(workspacePath, newPath));

  if (
    !srcTarget.startsWith(resolvedWorkspace + path.sep) ||
    !destTarget.startsWith(resolvedWorkspace + path.sep)
  ) {
    res.status(403).json({ error: 'File path escapes workspace boundary.' });
    return;
  }
  if (!fs.existsSync(srcTarget)) {
    res.status(404).json({ error: 'Source file or directory not found.' });
    return;
  }
  if (fs.existsSync(destTarget)) {
    res.status(409).json({ error: 'Destination path already exists.' });
    return;
  }

  fs.mkdirSync(path.dirname(destTarget), { recursive: true });
  fs.renameSync(srcTarget, destTarget);
  saveWorkspaceSnapshot(user.id, roomId, dayNumber, workspacePath);

  res.json({ ok: true, oldPath, newPath });
});

/**
 * DELETE /:roomId/lab-workspace/file
 * Delete a file or directory from the student's isolated lab workspace.
 */
router.delete('/:roomId/lab-workspace/file', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.query.dayNumber);
  const filePath = String(req.query.filePath || '').trim();

  const db = getDb();
  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }
  if (!filePath || !isSafeFileName(filePath)) {
    res.status(400).json({ error: 'Invalid or unsafe filePath.' });
    return;
  }

  const workspacePath = ensureStudentWorkspace(roomId, user.id, dayNumber);
  fs.mkdirSync(workspacePath, { recursive: true });
  const resolvedWorkspace = path.resolve(workspacePath);
  const targetPath = path.resolve(path.join(workspacePath, filePath));
  if (!targetPath.startsWith(resolvedWorkspace + path.sep)) {
    res.status(403).json({ error: 'File path escapes workspace boundary.' });
    return;
  }

  if (fs.existsSync(targetPath)) {
    fs.rmSync(targetPath, { recursive: true, force: true });
  }
  saveWorkspaceSnapshot(user.id, roomId, dayNumber, workspacePath);
  res.json({ ok: true, filePath });
});

/**
 * POST /:roomId/lab-workspace/exec
 * Execute a shell command inside the student's isolated lab workspace.
 */
router.post('/:roomId/lab-workspace/exec', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.body?.dayNumber);
  const command = typeof req.body?.command === 'string' ? req.body.command.trim() : '';

  const db = getDb();
  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }
  if (!command || command.length > 500) {
    res.status(400).json({ error: 'Command must be between 1 and 500 characters.' });
    return;
  }

  const workspacePath = ensureStudentWorkspace(roomId, user.id, dayNumber);
  fs.mkdirSync(workspacePath, { recursive: true });
  vscodeManager.touchSession(user.id, roomId, dayNumber);

  const result = spawnSync(command, {
    shell: process.platform === 'win32' ? true : '/bin/bash',
    cwd: workspacePath,
    encoding: 'utf-8',
    timeout: 15000,
    maxBuffer: 50 * 1024,
    env: {
      ...process.env,
      PYTHONPATH: workspacePath,
    },
  });

  saveWorkspaceSnapshot(user.id, roomId, dayNumber, workspacePath);

  const stdout = result.stdout || '';
  const stderr = result.stderr || '';
  const output = [stdout, stderr].filter(Boolean).join('\n').trim();

  res.json({
    ok: result.status === 0,
    exitCode: result.status ?? -1,
    stdout,
    stderr,
    output: output || (result.status === 0 ? '' : `Command exited with code ${result.status}`),
    cwd: workspacePath,
  });
});

/**
 * POST /:roomId/lab-workspace/save
 * Student saves a file atomically to their isolated lab workspace.
 */
router.post('/:roomId/lab-workspace/save', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.body?.dayNumber);
  const filePath = String(req.body?.filePath || '');
  const content = req.body?.content;

  const db = getDb();
  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }
  if (!filePath || !isSafeFileName(filePath)) {
    res.status(400).json({ error: 'Invalid or unsafe filePath.' });
    return;
  }
  if (typeof content !== 'string') {
    res.status(400).json({ error: 'File content string is required.' });
    return;
  }

  const workspacePath = ensureStudentWorkspace(roomId, user.id, dayNumber);
  fs.mkdirSync(workspacePath, { recursive: true });

  const targetPath = path.join(workspacePath, filePath);
  const resolvedTarget = path.resolve(targetPath);
  const resolvedWorkspace = path.resolve(workspacePath);
  if (!resolvedTarget.startsWith(resolvedWorkspace + path.sep) && resolvedTarget !== resolvedWorkspace) {
    res.status(403).json({ error: 'File path escapes workspace boundary.' });
    return;
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tempWritePath = `${targetPath}.${crypto.randomUUID().slice(0, 8)}.tmp`;
  fs.writeFileSync(tempWritePath, content, 'utf-8');
  fs.renameSync(tempWritePath, targetPath);
  saveWorkspaceSnapshot(user.id, roomId, dayNumber, workspacePath);

  res.json({ ok: true, filePath, dayNumber, message: 'File saved to workspace.' });
});

router.post('/:roomId/lab-gate/:dayNumber', async (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const dayNumber = Number(req.params.dayNumber);
  const db = getDb();

  const access = verifyRoomAccess(db, roomId, user.id, user.accountType);
  if ('errorStatus' in access) {
    res.status(access.errorStatus!).json({ error: access.error });
    return;
  }

  if (!isSafeIdentifier(roomId) || !Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    res.status(400).json({ error: 'Invalid dayNumber (1-15).' });
    return;
  }

  const LAB_GATE_TIMEOUT_MS = 30000;
  const LAB_GATE_OUTPUT_MAX = 50 * 1024;
  const MAX_SCORE = 20;

  try {
    const workspacePath = ensureStudentWorkspace(roomId, user.id, dayNumber);
    vscodeManager.touchSession(user.id, roomId, dayNumber);
    saveWorkspaceSnapshot(user.id, roomId, dayNumber, workspacePath);

    const gatePath = path.join(getLabEnvPath(dayNumber), 'test_gate.py');
    if (!fs.existsSync(gatePath)) {
      res.status(500).json({ error: 'test_gate.py not found for this day.' });
      return;
    }

    const runId = crypto.randomUUID().slice(0, 8);
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `lab_${dayNumber}_${user.id}_${runId}_`));
    const gateCode = fs.readFileSync(gatePath, 'utf-8');
    const tempGate = path.join(tempDir, 'test_gate.py');
    fs.writeFileSync(tempGate, gateCode, 'utf-8');

    const usesPytest = /^def\s+test_/m.test(gateCode);
    const gateArgs = usesPytest ? ['-m', 'pytest', tempGate, '-v', '--tb=short', '-q'] : [tempGate];
    const result = runPythonGateCommand(gateArgs, workspacePath, LAB_GATE_TIMEOUT_MS, LAB_GATE_OUTPUT_MAX, {
      LAB_WORKSPACE_DIR: workspacePath,
    });

    let output = [result.stdout || '', result.stderr || ''].filter(Boolean).join('\n').trim() || 'No output';
    if (output.length > LAB_GATE_OUTPUT_MAX) {
      output = output.slice(0, LAB_GATE_OUTPUT_MAX) + '\n...[output truncated]';
    }

    if (result.status === null && result.signal === 'SIGTERM') {
      output = `Gate execution timed out after ${LAB_GATE_TIMEOUT_MS / 1000}s.\n${output}`;
    }

    const passed = result.status === 0;
    const checks = parseGateChecks(output);

    let score = 0;
    if (passed) {
      score = MAX_SCORE;
    } else {
      const match = output.match(/=== Gate Result: (\d+)\/(\d+) checks passed ===/);
      if (match && Number(match[2]) > 0) {
        score = Math.round((Number(match[1]) / Number(match[2])) * MAX_SCORE);
      } else if (checks.length > 0) {
        const passCount = checks.filter((c) => c.passed).length;
        score = Math.round((passCount / checks.length) * MAX_SCORE);
      }
    }

    const curriculum = loadDayCurriculum(dayNumber);
    const checkPassed = (prefix: string) =>
      checks.filter((c) => c.detail.startsWith(prefix)).every((c) => c.passed) &&
      checks.some((c) => c.detail.startsWith(prefix));

    let prevDone = true;
    const exercises: LabExerciseStatus[] = curriculum.exercises.map((ex, idx) => {
      const unlocked = idx === 0 || prevDone;
      const stepPassed = checkPassed(ex.id) && (idx < curriculum.exercises.length - 1 || passed);
      const completed = unlocked && stepPassed;
      prevDone = completed;
      return {
        id: ex.id,
        key: ex.key,
        title: ex.title,
        completed,
        unlocked,
        detail: completed ? `${ex.title} verified.` : ex.objective,
      };
    });

    const now = new Date().toISOString();
    const upsertLabProgress = (mKey: string, isCleared: boolean, mScore: number) => {
      const existingProg = db
        .prepare(
          `SELECT id, status, attempts, best_score, cleared_at FROM room_lab_progress
           WHERE room_id = ? AND user_id = ? AND day_number = ? AND module_key = ?`
        )
        .get(roomId, user.id, dayNumber, mKey) as
        | { id: string; status: string; attempts: number; best_score: number; cleared_at: string | null }
        | undefined;

      const nextStatus = isCleared || existingProg?.status === 'CLEARED' ? 'CLEARED' : 'IN_PROGRESS';
      if (existingProg) {
        db.prepare(
          `UPDATE room_lab_progress
           SET status = ?, attempts = ?, best_score = ?, cleared_at = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          nextStatus,
          (existingProg.attempts || 0) + 1,
          Math.max(existingProg.best_score || 0, mScore),
          isCleared && !existingProg.cleared_at ? now : existingProg.cleared_at,
          now,
          existingProg.id
        );
      } else {
        db.prepare(
          `INSERT INTO room_lab_progress
           (id, room_id, user_id, day_number, module_key, status, attempts, best_score, cleared_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `rlp_${crypto.randomUUID().slice(0, 12)}`,
          roomId,
          user.id,
          dayNumber,
          mKey,
          nextStatus,
          1,
          mScore,
          isCleared ? now : null,
          now
        );
      }
    };

    const dayPrefix = `DAY_${String(dayNumber).padStart(2, '0')}`;
    upsertLabProgress(curriculum.moduleKey, passed, score);
    exercises.forEach((ex, idx) => {
      if (ex.unlocked) {
        upsertLabProgress(`${dayPrefix}_STEP_${dayNumber}_${idx + 1}`, ex.completed, ex.completed ? 5 : 0);
      }
    });

    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }

    res.json({
      passed,
      output,
      score,
      maxScore: MAX_SCORE,
      checks,
      exercises,
      workspacePath,
    });
  } catch (err) {
    console.error('Lab gate execution failed:', err);
    res.status(500).json({ error: 'Gate execution failed.', output: String(err), score: 0, maxScore: MAX_SCORE });
  }
});

export default router;
