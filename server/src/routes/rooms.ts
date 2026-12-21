import { Router } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.ts';
import { requireAuth, requireMentor, type AuthedRequest } from '../auth.ts';
import {
  ROLE_META,
  ROLES,
  ROTATION_ORDER,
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
    };
  });

  res.json({ rooms: enriched });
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

router.post('/', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const { name, scope, durationDays, blueprintId } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanScope = typeof scope === 'string' ? scope.trim() : '';
  const days = Number.isFinite(Number(durationDays)) ? Math.max(1, Math.min(60, Math.round(Number(durationDays)))) : 15;
  const cleanBlueprintId = typeof blueprintId === 'string' && blueprintId.trim() ? blueprintId.trim() : null;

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
  const id = `room_${crypto.randomUUID().slice(0, 12)}`;
  const inviteCode = generateInviteCode(db);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO rooms (id, name, scope, invite_code, duration_days, status, mentor_id, blueprint_id, created_at)
     VALUES (?, ?, ?, ?, ?, 'LOBBY', ?, ?, ?)`
  ).run(id, cleanName, cleanScope, inviteCode, days, user.id, cleanBlueprintId, now);

  if (cleanBlueprintId) {
    const { seeded, blueprint } = seedRoomFilesFromBlueprint(db, id, cleanBlueprintId, user.id);
    if (seeded && blueprint) {
      const insTkt = db.prepare(
        `INSERT INTO tickets (
          id, room_id, ticket_key, title, user_story, acceptance_criteria, stage, priority, role_track,
          target_files_json, needs_reassignment, is_change_request, is_locked, stage_entered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'TODO', ?, ?, ?, 0, 0, 0, ?, ?, ?)`
      );
      blueprint.seed_tickets.forEach((st, idx) => {
        const tId = `tkt_${crypto.randomUUID().slice(0, 12)}`;
        const tKey = `SPR-${101 + idx}`;
        insTkt.run(
          tId,
          id,
          tKey,
          st.title,
          st.user_story,
          st.acceptance_criteria,
          st.priority,
          st.role_track,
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
          user.id
        );
      });
    }
  }

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, created_at)
     VALUES (?, ?, NULL, ?, 'MENTOR', 'ROOM_CREATED', ?, ?)`
  ).run(`log_${crypto.randomUUID().slice(0, 12)}`, id, user.id, `${user.name} created room "${cleanName}" (${inviteCode}).`, now);

  ensureLiveRoomGuidedMission(db, id, cleanName, cleanScope);

  res.status(201).json({
    room: {
      id,
      name: cleanName,
      scope: cleanScope,
      inviteCode,
      durationDays: days,
      status: 'LOBBY',
      blueprintId: cleanBlueprintId,
    },
  });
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

  if (room.status !== 'LOBBY') {
    res.status(403).json({
      error:
        room.status === 'ACTIVE'
          ? 'This room lobby is locked because the sprint workflow has already started.'
          : 'This room sprint has already been completed.',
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

  res.status(201).json({ roomId: room.id, status: room.status, alreadyMember: false });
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
       ORDER BY rm.joined_at ASC`
    )
    .all(roomId) as {
    id: string;
    user_id: string;
    current_role: EngineeringRole | null;
    joined_at: string;
    last_role_change_from: EngineeringRole | null;
    last_role_change_to: EngineeringRole | null;
    last_role_change_at: string | null;
    role_change_ack: number;
    name: string;
    email: string;
    title: string;
  }[];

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

  const isSoloStudentRoom = memberRows.length <= 1;

  const tickets = ticketRows.map((t) => {
    const assigneeName = t.assignee_id ? userNameMap.get(t.assignee_id) || 'Unknown' : null;
    const originalAuthorName = t.original_author_id ? userNameMap.get(t.original_author_id) || 'Unknown' : null;
    const permissions = getTicketPermissions(t, room, user, memberRole, assigneeName, isSoloStudentRoom);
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

export default router;
