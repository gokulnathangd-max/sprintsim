import { Router } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.ts';
import { requireAuth, type AuthedRequest } from '../auth.ts';
import { ROLES, type EngineeringRole } from '../constants.ts';
import { getTicketPermissions, isDevRole, type RoomRow, type TicketRow } from '../stateMachine.ts';
import { ensureDefaultTicketWorkspace } from '../workspaceData.ts';

const router = Router();
router.use(requireAuth);

function loadTicketAndAccess(
  db: ReturnType<typeof getDb>,
  ticketId: string,
  user: NonNullable<AuthedRequest['user']>
) {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as TicketRow | undefined;
  if (!ticket) return { errorStatus: 404, error: 'Ticket not found.' };

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(ticket.room_id) as RoomRow | undefined;
  if (!room) return { errorStatus: 404, error: 'Room not found.' };

  let memberRole: EngineeringRole | null = null;
  if (user.accountType === 'MENTOR') {
    if (room.mentor_id !== user.id) {
      return { errorStatus: 403, error: 'You do not have Mentor access to this room.' };
    }
  } else {
    const member = db
      .prepare('SELECT current_role FROM room_members WHERE room_id = ? AND user_id = ?')
      .get(room.id, user.id) as { current_role: EngineeringRole | null } | undefined;
    if (!member) {
      return { errorStatus: 403, error: 'You are not a member of this room.' };
    }
    memberRole = member.current_role;
  }

  return { ticket, room, memberRole };
}

router.get('/tickets/:ticketId/workspace', (req: AuthedRequest, res) => {
  const user = req.user!;
  const ticketId = String(req.params.ticketId);
  const db = getDb();

  const ctx = loadTicketAndAccess(db, ticketId, user);
  if ('errorStatus' in ctx) {
    res.status(ctx.errorStatus!).json({ error: ctx.error });
    return;
  }

  const { ticket, room, memberRole } = ctx;
  ensureDefaultTicketWorkspace(db, ticket, user.id);

  const assigneeRow = ticket.assignee_id
    ? (db.prepare('SELECT name FROM users WHERE id = ?').get(ticket.assignee_id) as { name: string } | undefined)
    : undefined;
  const authorRow = ticket.original_author_id
    ? (db.prepare('SELECT name FROM users WHERE id = ?').get(ticket.original_author_id) as { name: string } | undefined)
    : undefined;

  const permissions = getTicketPermissions(ticket, room, user, memberRole, assigneeRow?.name || null);

  const allPlaybookRows = db
    .prepare('SELECT * FROM ticket_playbooks WHERE ticket_id = ?')
    .all(ticket.id) as {
    id: string;
    ticket_id: string;
    role_type: EngineeringRole;
    description: string;
    steps_json: string;
    definition_of_done: string;
  }[];

  const formattedPlaybooks = allPlaybookRows.map((p) => ({
    id: p.id,
    ticketId: p.ticket_id,
    roleType: p.role_type,
    description: p.description,
    steps: JSON.parse(p.steps_json),
    definitionOfDone: p.definition_of_done,
  }));

  const effectiveRole: EngineeringRole =
    user.accountType === 'STUDENT' && memberRole
      ? memberRole
      : ticket.role_track === 'FRONTEND_DEV'
      ? 'FRONTEND_DEV'
      : 'BACKEND_DEV';

  const activePlaybook =
    formattedPlaybooks.find((p) => p.roleType === effectiveRole) || formattedPlaybooks[0] || null;

  const stepProgressRows = db
    .prepare(
      `SELECT role_type, step_id, completed
       FROM ticket_step_progress
       WHERE ticket_id = ? AND user_id = ?`
    )
    .all(ticket.id, user.id) as { role_type: string; step_id: string; completed: number }[];

  const completedSteps: Record<string, boolean> = {};
  for (const r of stepProgressRows) {
    if (r.completed === 1) {
      completedSteps[`${r.role_type}:${r.step_id}`] = true;
    }
  }

  const fileRows = db
    .prepare(
      `SELECT wf.*, u.name as updated_by_name
       FROM ticket_workspace_files wf
       LEFT JOIN users u ON u.id = wf.updated_by
       WHERE wf.ticket_id = ?
       ORDER BY wf.file_path ASC`
    )
    .all(ticket.id) as {
    id: string;
    ticket_id: string;
    file_path: string;
    language: string;
    initial_content: string;
    current_content: string;
    updated_by: string | null;
    updated_by_name: string | null;
    updated_at: string;
  }[];

  const files = fileRows.map((f) => ({
    id: f.id,
    ticketId: f.ticket_id,
    filePath: f.file_path,
    language: f.language,
    initialContent: f.initial_content,
    currentContent: f.current_content,
    updatedBy: f.updated_by,
    updatedByName: f.updated_by_name,
    updatedAt: f.updated_at,
  }));

  const snapshotRow = db
    .prepare(
      `SELECT s.*, u.name as submitted_by_name
       FROM ticket_pr_snapshots s
       JOIN users u ON u.id = s.submitted_by
       WHERE s.ticket_id = ?
       ORDER BY s.created_at DESC
       LIMIT 1`
    )
    .get(ticket.id) as
    | {
        id: string;
        ticket_id: string;
        submitted_by: string;
        submitted_by_name: string;
        summary: string;
        diff_json: string;
        created_at: string;
      }
    | undefined;

  let latestSnapshot: {
    id: string;
    ticketId: string;
    submittedBy: string;
    submittedByName: string;
    summary: string;
    diff: { file_path: string; before: string; after: string }[];
    createdAt: string;
  } | null = null;

  let reviewComments: {
    id: string;
    snapshotId: string;
    authorId: string;
    authorName: string;
    filePath: string;
    lineNumber: number;
    comment: string;
    createdAt: string;
  }[] = [];

  if (snapshotRow) {
    latestSnapshot = {
      id: snapshotRow.id,
      ticketId: snapshotRow.ticket_id,
      submittedBy: snapshotRow.submitted_by,
      submittedByName: snapshotRow.submitted_by_name,
      summary: snapshotRow.summary,
      diff: JSON.parse(snapshotRow.diff_json),
      createdAt: snapshotRow.created_at,
    };

    const commentRows = db
      .prepare(
        `SELECT rc.*, u.name as author_name
         FROM ticket_review_comments rc
         JOIN users u ON u.id = rc.author_id
         WHERE rc.snapshot_id = ?
         ORDER BY rc.line_number ASC, rc.created_at ASC`
      )
      .all(snapshotRow.id) as {
      id: string;
      snapshot_id: string;
      author_id: string;
      author_name: string;
      file_path: string;
      line_number: number;
      comment: string;
      created_at: string;
    }[];

    reviewComments = commentRows.map((c) => ({
      id: c.id,
      snapshotId: c.snapshot_id,
      authorId: c.author_id,
      authorName: c.author_name,
      filePath: c.file_path,
      lineNumber: c.line_number,
      comment: c.comment,
      createdAt: c.created_at,
    }));
  }

  const canEditFiles =
    room.status === 'ACTIVE' &&
    ticket.stage === 'IN_PROGRESS' &&
    ticket.is_locked === 0 &&
    user.accountType === 'STUDENT' &&
    isDevRole(memberRole) &&
    ticket.assignee_id === user.id;

  const canReviewInline =
    room.status === 'ACTIVE' &&
    ticket.stage === 'CODE_REVIEW' &&
    ticket.is_locked === 0 &&
    user.accountType === 'STUDENT' &&
    memberRole === 'TECH_LEAD' &&
    ticket.original_author_id !== user.id &&
    latestSnapshot !== null;

  res.json({
    room: {
      id: room.id,
      name: room.name,
      inviteCode: room.invite_code,
      status: room.status,
    },
    ticket: {
      id: ticket.id,
      roomId: ticket.room_id,
      ticketKey: ticket.ticket_key,
      title: ticket.title,
      userStory: ticket.user_story,
      acceptanceCriteria: ticket.acceptance_criteria,
      stage: ticket.stage,
      priority: ticket.priority,
      roleTrack: ticket.role_track,
      assigneeId: ticket.assignee_id,
      assigneeName: assigneeRow?.name || null,
      originalAuthorId: ticket.original_author_id,
      originalAuthorName: authorRow?.name || null,
      prLink: ticket.pr_link,
      prSummary: ticket.pr_summary,
      releaseNotes: ticket.release_notes,
      wasRejected: ticket.was_rejected === 1,
      rejectionCount: ticket.rejection_count,
      lastRejectionType: ticket.last_rejection_type,
      lastRejectionNote: ticket.last_rejection_note,
      isLocked: ticket.is_locked === 1,
      permissions,
    },
    activeRole: user.accountType === 'MENTOR' ? 'MENTOR' : memberRole,
    canEditFiles,
    canReviewInline,
    playbook: activePlaybook,
    allPlaybooks: user.accountType === 'MENTOR' ? formattedPlaybooks : undefined,
    completedSteps,
    files,
    latestSnapshot,
    reviewComments,
  });
});

router.put('/tickets/:ticketId/workspace/files/:fileId', (req: AuthedRequest, res) => {
  const user = req.user!;
  const ticketId = String(req.params.ticketId);
  const fileId = String(req.params.fileId);
  const db = getDb();

  const ctx = loadTicketAndAccess(db, ticketId, user);
  if ('errorStatus' in ctx) {
    res.status(ctx.errorStatus!).json({ error: ctx.error });
    return;
  }

  const { ticket, room, memberRole } = ctx;
  if (room.status !== 'ACTIVE') {
    res.status(403).json({ error: 'Room is not active.' });
    return;
  }
  if (ticket.is_locked === 1 || ticket.stage === 'DONE') {
    res.status(403).json({ error: 'Ticket is Done and workspace files are permanently locked.' });
    return;
  }
  if (ticket.stage !== 'IN_PROGRESS') {
    res.status(403).json({ error: 'Workspace files can only be edited while the ticket is In Progress.' });
    return;
  }
  if (user.accountType !== 'STUDENT' || !isDevRole(memberRole)) {
    res.status(403).json({ error: 'Only an assigned Backend Dev or Frontend Dev can edit workspace files.' });
    return;
  }
  if (ticket.assignee_id !== user.id) {
    res.status(403).json({ error: 'Only the assigned developer on this ticket can edit workspace files.' });
    return;
  }

  const content = req.body?.content;
  if (typeof content !== 'string') {
    res.status(400).json({ error: 'File content string is required.' });
    return;
  }

  const file = db
    .prepare('SELECT id FROM ticket_workspace_files WHERE id = ? AND ticket_id = ?')
    .get(fileId, ticketId);
  if (!file) {
    res.status(404).json({ error: 'Workspace file not found.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE ticket_workspace_files
     SET current_content = ?, updated_by = ?, updated_at = ?
     WHERE id = ?`
  ).run(content, user.id, now, fileId);

  res.json({ ok: true, updatedAt: now });
});

router.post('/tickets/:ticketId/workspace/steps/toggle', (req: AuthedRequest, res) => {
  const user = req.user!;
  const ticketId = String(req.params.ticketId);
  const { roleType, stepId, completed } = req.body || {};
  const db = getDb();

  const ctx = loadTicketAndAccess(db, ticketId, user);
  if ('errorStatus' in ctx) {
    res.status(ctx.errorStatus!).json({ error: ctx.error });
    return;
  }

  const targetRole =
    typeof roleType === 'string' && ROLES.includes(roleType as EngineeringRole)
      ? roleType
      : ctx.memberRole || 'BACKEND_DEV';

  if (typeof stepId !== 'string' || !stepId.trim()) {
    res.status(400).json({ error: 'Valid stepId is required.' });
    return;
  }

  const nextCompleted = completed ? 1 : 0;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO ticket_step_progress (id, ticket_id, user_id, role_type, step_id, completed, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(ticket_id, user_id, role_type, step_id)
     DO UPDATE SET completed = excluded.completed, updated_at = excluded.updated_at`
  ).run(
    `sp_${crypto.randomUUID().slice(0, 12)}`,
    ticketId,
    user.id,
    targetRole,
    stepId.trim(),
    nextCompleted,
    now
  );

  res.json({ ok: true, completed: nextCompleted === 1 });
});

router.post('/tickets/:ticketId/workspace/review-comments', (req: AuthedRequest, res) => {
  const user = req.user!;
  const ticketId = String(req.params.ticketId);
  const { snapshotId, filePath, lineNumber, comment } = req.body || {};
  const db = getDb();

  const ctx = loadTicketAndAccess(db, ticketId, user);
  if ('errorStatus' in ctx) {
    res.status(ctx.errorStatus!).json({ error: ctx.error });
    return;
  }

  const { ticket, room, memberRole } = ctx;
  if (room.status !== 'ACTIVE') {
    res.status(403).json({ error: 'Room is not active.' });
    return;
  }
  if (ticket.is_locked === 1 || ticket.stage === 'DONE') {
    res.status(403).json({ error: 'Ticket is locked.' });
    return;
  }
  if (ticket.stage !== 'CODE_REVIEW') {
    res.status(403).json({ error: 'Inline review comments are only allowed while the ticket is in Code Review.' });
    return;
  }
  if (user.accountType !== 'STUDENT' || memberRole !== 'TECH_LEAD') {
    res.status(403).json({ error: 'Only the Tech Lead can add inline review comments.' });
    return;
  }
  if (ticket.original_author_id === user.id) {
    res.status(403).json({
      error: 'Self-review blocked: Original authors cannot review or approve their own PR.',
    });
    return;
  }

  const cleanComment = typeof comment === 'string' ? comment.trim() : '';
  const cleanFilePath = typeof filePath === 'string' ? filePath.trim() : '';
  const lineNum = Number(lineNumber);

  if (!snapshotId || typeof snapshotId !== 'string') {
    res.status(400).json({ error: 'snapshotId is required.' });
    return;
  }
  if (!cleanFilePath) {
    res.status(400).json({ error: 'filePath is required.' });
    return;
  }
  if (!Number.isInteger(lineNum) || lineNum < 1) {
    res.status(400).json({ error: 'lineNumber must be a positive integer.' });
    return;
  }
  if (cleanComment.length < 3) {
    res.status(400).json({ error: 'Review comment must be at least 3 characters.' });
    return;
  }

  const snap = db
    .prepare('SELECT id FROM ticket_pr_snapshots WHERE id = ? AND ticket_id = ?')
    .get(snapshotId, ticketId);
  if (!snap) {
    res.status(404).json({ error: 'PR snapshot not found for this ticket.' });
    return;
  }

  const id = `rc_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO ticket_review_comments (id, snapshot_id, author_id, file_path, line_number, comment, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, snapshotId, user.id, cleanFilePath, lineNum, cleanComment, now);

  res.status(201).json({
    comment: {
      id,
      snapshotId,
      authorId: user.id,
      authorName: user.name,
      filePath: cleanFilePath,
      lineNumber: lineNum,
      comment: cleanComment,
      createdAt: now,
    },
  });
});

router.put('/tickets/:ticketId/workspace/playbook', (req: AuthedRequest, res) => {
  const user = req.user!;
  const ticketId = String(req.params.ticketId);
  const { roleType, description, steps, definitionOfDone } = req.body || {};
  const db = getDb();

  const ctx = loadTicketAndAccess(db, ticketId, user);
  if ('errorStatus' in ctx) {
    res.status(ctx.errorStatus!).json({ error: ctx.error });
    return;
  }

  if (user.accountType !== 'MENTOR' || ctx.room.mentor_id !== user.id) {
    res.status(403).json({ error: 'Only the room Mentor can customize ticket playbooks.' });
    return;
  }
  if (!ROLES.includes(roleType)) {
    res.status(400).json({ error: 'Valid engineering roleType is required.' });
    return;
  }
  const cleanDesc = typeof description === 'string' ? description.trim() : '';
  const cleanDod = typeof definitionOfDone === 'string' ? definitionOfDone.trim() : '';
  if (cleanDesc.length < 5 || cleanDod.length < 5 || !Array.isArray(steps) || steps.length === 0) {
    res.status(400).json({ error: 'Description, at least 1 step, and Definition of Done are required.' });
    return;
  }

  const sanitizedSteps = steps.map((s: Record<string, unknown>, idx: number) => ({
    id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `step_${idx + 1}`,
    title: typeof s.title === 'string' ? s.title.trim() : `Step ${idx + 1}`,
    instruction: typeof s.instruction === 'string' ? s.instruction.trim() : '',
    ...(typeof s.hint === 'string' && s.hint.trim() ? { hint: s.hint.trim() } : {}),
  }));

  db.prepare(
    `INSERT INTO ticket_playbooks (id, ticket_id, role_type, description, steps_json, definition_of_done)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(ticket_id, role_type)
     DO UPDATE SET description = excluded.description, steps_json = excluded.steps_json, definition_of_done = excluded.definition_of_done`
  ).run(
    `pb_${ticketId}_${roleType}`,
    ticketId,
    roleType,
    cleanDesc,
    JSON.stringify(sanitizedSteps),
    cleanDod
  );

  res.json({ ok: true });
});

router.post('/tickets/:ticketId/workspace/quick-check', (req: AuthedRequest, res) => {
  const user = req.user!;
  const ticketId = String(req.params.ticketId);
  const db = getDb();

  const ctx = loadTicketAndAccess(db, ticketId, user);
  if ('errorStatus' in ctx) {
    res.status(ctx.errorStatus!).json({ error: ctx.error });
    return;
  }

  const files = db
    .prepare('SELECT file_path, initial_content, current_content FROM ticket_workspace_files WHERE ticket_id = ?')
    .all(ticketId) as { file_path: string; initial_content: string; current_content: string }[];

  const combined = files.map((f) => f.current_content).join('\n');
  const checks: { name: string; passed: boolean; detail: string }[] = [];

  // Basic brace/paren sanity check
  const openBraces = (combined.match(/\{/g) || []).length;
  const closeBraces = (combined.match(/\}/g) || []).length;
  checks.push({
    name: 'Balanced Syntax & Braces',
    passed: openBraces === closeBraces && combined.trim().length > 20,
    detail:
      openBraces === closeBraces
        ? `Matched ${openBraces} brace pairs cleanly.`
        : `Unbalanced braces detected (${openBraces} '{' vs ${closeBraces} '}').`,
  });

  const hasChanges = files.some((f) => f.current_content !== f.initial_content);
  checks.push({
    name: 'Code Modified from Starter Template',
    passed: hasChanges,
    detail: hasChanges
      ? 'Detected updated implementation compared to initial starter file.'
      : 'No changes made yet compared to initial starter code.',
  });

  // Ticket-specific assertions for ACM204 demo tickets
  if (ticketId === 'tkt_105') {
    const handlesJpy = /JPY|ZERO_DECIMAL/i.test(combined) && !/\/\/ TODO: Skip \* 100/.test(combined);
    const hasHalfEven = /% 2|halfEven|roundHalfEven/i.test(combined) && !/\/\/ TODO: Implement IEEE 754/.test(combined);
    checks.push({
      name: 'Zero-Decimal Currency (JPY) Guard',
      passed: handlesJpy,
      detail: handlesJpy
        ? 'JPY zero-decimal scaling guard detected.'
        : 'Still multiplying JPY by 100 — remove the TODO and skip *100 for JPY.',
    });
    checks.push({
      name: 'Round-Half-to-Even Implementation',
      passed: hasHalfEven,
      detail: hasHalfEven
        ? 'Half-even rounding guard detected.'
        : 'Implement IEEE 754 round-half-to-even instead of plain Math.round().',
    });
  } else if (ticketId === 'tkt_106') {
    const clampsLimit = /100/.test(combined) && /Math\.min|limit\s*>/.test(combined);
    const validatesDates = /400/.test(combined) && /Date\.parse|isNaN/.test(combined);
    checks.push({
      name: 'Limit Clamped to Max 100',
      passed: clampsLimit,
      detail: clampsLimit ? 'Max limit clamp (<= 100) verified.' : 'Clamp limit between 1 and 100.',
    });
    checks.push({
      name: 'HTTP 400 on Malformed ISO Dates',
      passed: validatesDates,
      detail: validatesDates ? 'ISO date validation returning 400 verified.' : 'Validate fromDate/toDate and return status 400.',
    });
  } else {
    const noTodoLeft = !/\/\/\s*TODO:/i.test(combined);
    checks.push({
      name: 'No Remaining TODO Placeholders',
      passed: noTodoLeft,
      detail: noTodoLeft ? 'All TODO markers resolved.' : 'Unresolved // TODO: comment remains in workspace.',
    });
  }

  const allPassed = checks.every((c) => c.passed);
  res.json({ allPassed, checks });
});

export default router;
