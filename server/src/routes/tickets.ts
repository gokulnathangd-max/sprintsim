import { Router } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.ts';
import { requireAuth, requireMentor, type AuthedRequest } from '../auth.ts';
import { type EngineeringRole, type TransitionAction } from '../constants.ts';
import { computeTransition, type RoomRow, type TicketRow, type TransitionPayload } from '../stateMachine.ts';
import { awardUserXp } from '../gamification.ts';
import { ensureDefaultTicketWorkspace } from '../workspaceData.ts';
import { buildPeerPermissionContext, getRoomActiveWave } from '../cohorts.ts';
import { inferTicketSkillCategory } from '../certification.ts';

const router = Router({ mergeParams: true });
router.use(requireAuth);

const VALID_ACTIONS: TransitionAction[] = [
  'START_WORK',
  'SUBMIT_FOR_REVIEW',
  'APPROVE_PR',
  'REQUEST_CHANGES',
  'PASS_QA',
  'REJECT_QA',
  'DEPLOY_CLOSE',
  'FORCE_OVERRIDE',
];

function nextTicketKey(db: ReturnType<typeof getDb>, roomId: string): string {
  const rows = db.prepare('SELECT ticket_key FROM tickets WHERE room_id = ?').all(roomId) as { ticket_key: string }[];
  let maxNum = 100;
  for (const r of rows) {
    const match = r.ticket_key.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `SPR-${maxNum + 1}`;
}

router.post('/', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const {
    title,
    userStory,
    acceptanceCriteria,
    priority,
    roleTrack,
    skillCategory,
    assigneeId,
    isChangeRequest,
    targetFiles,
    starterCode,
  } = req.body || {};

  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanStory = typeof userStory === 'string' ? userStory.trim() : '';
  const cleanAC = typeof acceptanceCriteria === 'string' ? acceptanceCriteria.trim() : '';

  if (cleanTitle.length < 3) {
    res.status(400).json({ error: 'Ticket title must be at least 3 characters.' });
    return;
  }
  if (cleanStory.length < 5) {
    res.status(400).json({ error: 'User story is required.' });
    return;
  }
  if (cleanAC.length < 5) {
    res.status(400).json({ error: 'Acceptance criteria are required.' });
    return;
  }

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can create tickets.' });
    return;
  }
  if (room.status === 'COMPLETED') {
    res.status(400).json({ error: 'Cannot create tickets in a completed sprint.' });
    return;
  }

  let validAssigneeId: string | null = null;
  if (assigneeId && typeof assigneeId === 'string') {
    const member = db
      .prepare('SELECT user_id FROM room_members WHERE room_id = ? AND user_id = ?')
      .get(roomId, assigneeId);
    if (!member) {
      res.status(400).json({ error: 'Assigned student is not a member of this room.' });
      return;
    }
    validAssigneeId = assigneeId;
  }

  const cleanPriority = priority === 'HIGH' || priority === 'MEDIUM' || priority === 'LOW' ? priority : 'MEDIUM';
  const cleanTrack =
    roleTrack === 'BACKEND_DEV' || roleTrack === 'FRONTEND_DEV' || roleTrack === 'FULLSTACK'
      ? roleTrack
      : 'BACKEND_DEV';
  const ticketId = `tkt_${crypto.randomUUID().slice(0, 12)}`;
  const ticketKey = nextTicketKey(db, roomId);
  const now = new Date().toISOString();
  const crFlag = isChangeRequest ? 1 : 0;

  const cleanTargetFiles = Array.isArray(targetFiles)
    ? targetFiles.filter((p): p is string => typeof p === 'string' && p.trim().length > 0).map((p) => p.trim())
    : [];
  const cleanStarterCode = typeof starterCode === 'string' && starterCode.trim() ? starterCode : null;
  const resolvedSkillCat = inferTicketSkillCategory({
    ticketKey,
    title: cleanTitle,
    roleTrack: cleanTrack,
    targetFiles: cleanTargetFiles,
    skillCategory,
  });

  db.prepare(
    `INSERT INTO tickets (
      id, room_id, ticket_key, title, user_story, acceptance_criteria, stage, priority, role_track,
      skill_category, assignee_id, original_author_id, target_files_json, needs_reassignment, is_change_request, is_locked,
      stage_entered_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'TODO', ?, ?, ?, ?, NULL, ?, 0, ?, 0, ?, ?, ?)`
  ).run(
    ticketId,
    roomId,
    ticketKey,
    cleanTitle,
    cleanStory,
    cleanAC,
    cleanPriority,
    cleanTrack,
    resolvedSkillCat,
    validAssigneeId,
    cleanTargetFiles.length > 0 ? JSON.stringify(cleanTargetFiles) : null,
    crFlag,
    now,
    now,
    now
  );

  if (cleanStarterCode) {
    const targetPath =
      cleanTargetFiles[0] ||
      (cleanTrack === 'FRONTEND_DEV'
        ? `src/components/${ticketKey.toLowerCase()}.tsx`
        : `server/services/${ticketKey.toLowerCase()}.ts`);
    const roleScope = cleanTrack === 'FRONTEND_DEV' ? 'FRONTEND_DEV' : cleanTrack === 'BACKEND_DEV' ? 'BACKEND_DEV' : 'SHARED';
    const existingRf = db
      .prepare('SELECT id FROM room_files WHERE room_id = ? AND file_path = ?')
      .get(roomId, targetPath) as { id: string } | undefined;

    if (existingRf) {
      db.prepare(
        `UPDATE room_files
         SET baseline_content = ?, current_content = ?, last_edited_by = ?, last_edited_at = ?
         WHERE id = ?`
      ).run(cleanStarterCode, cleanStarterCode, user.id, now, existingRf.id);
    } else {
      db.prepare(
        `INSERT INTO room_files (id, room_id, file_path, language, role_scope, baseline_content, current_content, last_edited_by, last_edited_at)
         VALUES (?, ?, ?, 'typescript', ?, ?, ?, ?, ?)`
      ).run(
        `rf_${crypto.randomUUID().slice(0, 10)}`,
        roomId,
        targetPath,
        roleScope,
        cleanStarterCode,
        cleanStarterCode,
        user.id,
        now
      );
    }
  }

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, to_stage, summary, metadata_json, created_at)
     VALUES (?, ?, ?, ?, 'MENTOR', 'TICKET_CREATED', 'TODO', ?, ?, ?)`
  ).run(
    `log_${crypto.randomUUID().slice(0, 12)}`,
    roomId,
    ticketId,
    user.id,
    `${user.name} created ${crFlag ? 'Change Request ' : ''}${ticketKey}: "${cleanTitle}".`,
    JSON.stringify({ isChangeRequest: Boolean(crFlag), priority: cleanPriority, roleTrack: cleanTrack }),
    now
  );

  ensureDefaultTicketWorkspace(
    db,
    {
      id: ticketId,
      ticket_key: ticketKey,
      title: cleanTitle,
      user_story: cleanStory,
      acceptance_criteria: cleanAC,
      role_track: cleanTrack,
    },
    user.id
  );

  res.status(201).json({ ticketId, ticketKey });
});

router.patch('/:ticketId', requireMentor, (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const ticketId = String(req.params.ticketId);
  const db = getDb();

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room || room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can edit tickets.' });
    return;
  }

  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ? AND room_id = ?').get(ticketId, roomId) as
    | TicketRow
    | undefined;
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  if (ticket.stage === 'DONE' || ticket.is_locked === 1) {
    res.status(403).json({ error: 'This ticket is Done and permanently locked.' });
    return;
  }

  const { title, userStory, acceptanceCriteria, priority, roleTrack, assigneeId } = req.body || {};
  const nextTitle = typeof title === 'string' && title.trim() ? title.trim() : ticket.title;
  const nextStory = typeof userStory === 'string' && userStory.trim() ? userStory.trim() : ticket.user_story;
  const nextAC =
    typeof acceptanceCriteria === 'string' && acceptanceCriteria.trim()
      ? acceptanceCriteria.trim()
      : ticket.acceptance_criteria;
  const nextPriority =
    priority === 'HIGH' || priority === 'MEDIUM' || priority === 'LOW' ? priority : ticket.priority;
  const nextTrack =
    roleTrack === 'BACKEND_DEV' || roleTrack === 'FRONTEND_DEV' || roleTrack === 'FULLSTACK'
      ? roleTrack
      : ticket.role_track;

  let nextAssignee = ticket.assignee_id;
  let assigneeChanged = false;
  let newAssigneeName: string | null = null;

  if (assigneeId !== undefined) {
    if (assigneeId === null || assigneeId === '') {
      nextAssignee = null;
      assigneeChanged = ticket.assignee_id !== null;
    } else {
      const member = db
        .prepare(
          `SELECT rm.user_id, u.name
           FROM room_members rm
           JOIN users u ON u.id = rm.user_id
           WHERE rm.room_id = ? AND rm.user_id = ?`
        )
        .get(roomId, assigneeId) as { user_id: string; name: string } | undefined;
      if (!member) {
        res.status(400).json({ error: 'Assignee must be a member of this room.' });
        return;
      }
      nextAssignee = member.user_id;
      newAssigneeName = member.name;
      assigneeChanged = ticket.assignee_id !== member.user_id;
    }
  }

  const now = new Date().toISOString();
  const clearReassignment = assigneeChanged ? 0 : ticket.needs_reassignment;

  db.prepare(
    `UPDATE tickets
     SET title = ?, user_story = ?, acceptance_criteria = ?, priority = ?, role_track = ?,
         assignee_id = ?, needs_reassignment = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextTitle, nextStory, nextAC, nextPriority, nextTrack, nextAssignee, clearReassignment, now, ticketId);

  const actionType = assigneeChanged ? 'TICKET_REASSIGNED' : 'TICKET_UPDATED';
  const summary = assigneeChanged
    ? `${user.name} reassigned ${ticket.ticket_key} to ${newAssigneeName || 'Unassigned'}.`
    : `${user.name} updated details/acceptance criteria on ${ticket.ticket_key}.`;

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, summary, created_at)
     VALUES (?, ?, ?, ?, 'MENTOR', ?, ?, ?)`
  ).run(`log_${crypto.randomUUID().slice(0, 12)}`, roomId, ticketId, user.id, actionType, summary, now);

  res.json({ ok: true });
});

router.post('/:ticketId/transition', (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const ticketId = String(req.params.ticketId);
  const { action, ...payload } = (req.body || {}) as { action?: TransitionAction } & TransitionPayload;

  if (!action || !VALID_ACTIONS.includes(action)) {
    res.status(400).json({ error: 'Invalid transition action.' });
    return;
  }

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }

  let memberRole: EngineeringRole | null = null;
  if (user.accountType === 'MENTOR') {
    if (room.mentor_id !== user.id) {
      res.status(403).json({ error: 'You do not have Mentor access to this room.' });
      return;
    }
  } else {
    const member = db
      .prepare('SELECT current_role FROM room_members WHERE room_id = ? AND user_id = ?')
      .get(roomId, user.id) as { current_role: EngineeringRole | null } | undefined;
    if (!member) {
      res.status(403).json({ error: 'You are not a member of this room.' });
      return;
    }
    memberRole = member.current_role;
  }

  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ? AND room_id = ?').get(ticketId, roomId) as
    | TicketRow
    | undefined;
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  let assigneeName: string | null = null;
  let assigneeCurrentRole: EngineeringRole | null = null;
  if (ticket.assignee_id) {
    const assigneeInfo = db
      .prepare(
        `SELECT u.name, rm.current_role
         FROM users u
         LEFT JOIN room_members rm ON rm.user_id = u.id AND rm.room_id = ?
         WHERE u.id = ?`
      )
      .get(roomId, ticket.assignee_id) as { name: string; current_role: EngineeringRole | null } | undefined;
    assigneeName = assigneeInfo?.name || null;
    assigneeCurrentRole = assigneeInfo?.current_role || null;
  }

  const memberCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM room_members WHERE room_id = ?')
    .get(roomId) as { cnt: number };
  const waveInfo = getRoomActiveWave(db, room);
  const effectiveRoom: RoomRow = { ...room, wave_mode: waveInfo.waveMode ? 1 : 0, active_wave_number: waveInfo.waveNumber };
  const peerCtx = buildPeerPermissionContext(db, effectiveRoom, ticket, memberCountRow.cnt);

  const result = computeTransition(
    action,
    payload,
    ticket,
    effectiveRoom,
    user,
    memberRole,
    assigneeName,
    assigneeCurrentRole,
    peerCtx
  );

  if (!result.ok) {
    res.status(result.statusCode || 403).json({ error: result.error });
    return;
  }

  const now = new Date().toISOString();
  const u = result.updates!;

  db.prepare(
    `UPDATE tickets
     SET stage = ?,
         assignee_id = ?,
         original_author_id = ?,
         pr_link = ?,
         pr_summary = ?,
         release_notes = ?,
         was_rejected = ?,
         rejection_count = ?,
         last_rejection_type = ?,
         last_rejection_note = ?,
         needs_reassignment = ?,
         is_locked = ?,
         stage_entered_at = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(
    u.stage ?? ticket.stage,
    u.assignee_id !== undefined ? u.assignee_id : ticket.assignee_id,
    u.original_author_id !== undefined ? u.original_author_id : ticket.original_author_id,
    u.pr_link !== undefined ? u.pr_link : ticket.pr_link,
    u.pr_summary !== undefined ? u.pr_summary : ticket.pr_summary,
    u.release_notes !== undefined ? u.release_notes : ticket.release_notes,
    u.was_rejected !== undefined ? u.was_rejected : ticket.was_rejected,
    u.rejection_count !== undefined ? u.rejection_count : ticket.rejection_count,
    u.last_rejection_type !== undefined ? u.last_rejection_type : ticket.last_rejection_type,
    u.last_rejection_note !== undefined ? u.last_rejection_note : ticket.last_rejection_note,
    u.needs_reassignment !== undefined ? u.needs_reassignment : ticket.needs_reassignment,
    u.is_locked !== undefined ? u.is_locked : ticket.is_locked,
    now,
    now,
    ticket.id
  );

  const actorRole = user.accountType === 'MENTOR' ? 'MENTOR' : memberRole;

  let snapshotId: string | null = null;
  if (result.actionType === 'PR_SUBMITTED') {
    const roomFiles = db
      .prepare(
        `SELECT file_path, baseline_content as before_content, current_content as after_content
         FROM room_files
         WHERE room_id = ?
         ORDER BY file_path ASC`
      )
      .all(roomId) as { file_path: string; before_content: string; after_content: string }[];

    const fallbackFiles =
      roomFiles.length > 0
        ? roomFiles
        : (db
            .prepare(
              `SELECT file_path, initial_content as before_content, current_content as after_content
               FROM ticket_workspace_files
               WHERE ticket_id = ?
               ORDER BY file_path ASC`
            )
            .all(ticket.id) as { file_path: string; before_content: string; after_content: string }[]);

    const modifiedOnly = fallbackFiles.filter((f) => f.before_content !== f.after_content);
    const filesForDiff = modifiedOnly.length > 0 ? modifiedOnly : fallbackFiles;

    snapshotId = `snap_${crypto.randomUUID().slice(0, 12)}`;
    const diffPayload = filesForDiff.map((f) => ({
      file_path: f.file_path,
      before: f.before_content,
      after: f.after_content,
    }));
    db.prepare(
      `INSERT INTO ticket_pr_snapshots (id, ticket_id, submitted_by, summary, diff_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      snapshotId,
      ticket.id,
      user.id,
      (payload.prSummary || '').trim(),
      JSON.stringify(diffPayload),
      now
    );
  }

  db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, from_stage, to_stage, summary, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `log_${crypto.randomUUID().slice(0, 12)}`,
    roomId,
    ticket.id,
    user.id,
    actorRole,
    result.actionType!,
    ticket.stage,
    result.nextStage!,
    result.summary!,
    result.metadata ? JSON.stringify({ ...result.metadata, ...(snapshotId ? { snapshotId } : {}) }) : null,
    now
  );

  // Earned Gamification XP & Habits
  if (user.accountType === 'STUDENT' && memberRole) {
    if (result.actionType === 'PR_SUBMITTED') {
      awardUserXp(db, {
        userId: user.id,
        role: memberRole,
        eventType: 'PR_SUBMITTED',
        xpAmount: 40,
        description: `Submitted PR for ${ticket.ticket_key}`,
      });
    } else if (result.actionType === 'PR_APPROVED') {
      awardUserXp(db, {
        userId: user.id,
        role: memberRole,
        eventType: 'PR_APPROVED',
        xpAmount: 35,
        description: `Approved PR for ${ticket.ticket_key}`,
      });
    } else if (result.actionType === 'PR_REJECTED') {
      awardUserXp(db, {
        userId: user.id,
        role: memberRole,
        eventType: 'BUG_CAUGHT',
        xpAmount: 50,
        description: `Caught issue in Code Review on ${ticket.ticket_key}`,
        bugsCaughtDelta: 1,
      });
    } else if (result.actionType === 'QA_PASSED') {
      awardUserXp(db, {
        userId: user.id,
        role: memberRole,
        eventType: 'QA_PASSED',
        xpAmount: 40,
        description: `Verified and passed QA for ${ticket.ticket_key}`,
      });
      if (ticket.rejection_count === 0 && ticket.original_author_id) {
        awardUserXp(db, {
          userId: ticket.original_author_id,
          role: ticket.role_track === 'FRONTEND_DEV' ? 'FRONTEND_DEV' : 'BACKEND_DEV',
          eventType: 'FIRST_TIME_RIGHT',
          xpAmount: 75,
          description: `First-Time-Right Bonus: ${ticket.ticket_key} passed QA with zero rejections`,
          firstTimeRightDelta: 1,
        });
      }
    } else if (result.actionType === 'QA_REJECTED') {
      awardUserXp(db, {
        userId: user.id,
        role: memberRole,
        eventType: 'BUG_CAUGHT',
        xpAmount: 60,
        description: `Caught bug in QA Testing on ${ticket.ticket_key}`,
        bugsCaughtDelta: 1,
      });
    } else if (result.actionType === 'DEPLOYED_CLOSED') {
      awardUserXp(db, {
        userId: user.id,
        role: memberRole,
        eventType: 'RELEASE_CLOSED',
        xpAmount: 50,
        description: `Deployed & closed release for ${ticket.ticket_key}`,
      });
    }
  }

  res.json({ ok: true, nextStage: result.nextStage, snapshotId });
});

export default router;
