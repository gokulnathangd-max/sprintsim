import {
  ROLE_META,
  STAGE_META,
  STAGES,
  STUCK_THRESHOLD_MS,
  type EngineeringRole,
  type SkillCategory,
  type Stage,
  type TransitionAction,
} from './constants.ts';
import type { AuthUser } from './auth.ts';

export interface TicketRow {
  id: string;
  room_id: string;
  ticket_key: string;
  title: string;
  user_story: string;
  acceptance_criteria: string;
  stage: Stage;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  role_track: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
  skill_category?: SkillCategory;
  assignee_id: string | null;
  original_author_id: string | null;
  target_files_json?: string | null;
  pr_link: string | null;
  pr_summary: string | null;
  release_notes: string | null;
  was_rejected: number;
  rejection_count: number;
  last_rejection_type: string | null;
  last_rejection_note: string | null;
  needs_reassignment: number;
  is_change_request: number;
  is_locked: number;
  stage_entered_at: string;
  created_at: string;
  updated_at: string;
}

export interface RoomRow {
  id: string;
  name: string;
  scope: string;
  invite_code: string;
  duration_days: number;
  status: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
  mentor_id: string;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  cohort_id?: string | null;
  blueprint_id?: string | null;
  wave_mode?: number;
  active_wave_number?: number;
}

export interface PeerPermissionContext {
  allowAuthorSelfReview?: boolean;
  peerReviewerId?: string | null;
  peerReviewerName?: string | null;
}

export interface ActionPermission {
  allowed: boolean;
  reason?: string;
}

export type TicketPermissions = Record<TransitionAction, ActionPermission>;

export interface TransitionPayload {
  prLink?: string;
  prSummary?: string;
  useInternalSnapshot?: boolean;
  reviewComment?: string;
  qaNotes?: string;
  stepsToReproduce?: string;
  expectedVsActual?: string;
  releaseNotes?: string;
  checklist?: {
    ciPassing?: boolean;
    envVerified?: boolean;
    rollbackReady?: boolean;
  };
  targetStage?: Stage;
  reason?: string;
}

export function isTicketStuck(ticket: Pick<TicketRow, 'stage' | 'stage_entered_at'>, nowMs = Date.now()): boolean {
  if (ticket.stage !== 'CODE_REVIEW' && ticket.stage !== 'QA_TESTING') {
    return false;
  }
  const enteredMs = Date.parse(ticket.stage_entered_at);
  if (Number.isNaN(enteredMs)) return false;
  return nowMs - enteredMs > STUCK_THRESHOLD_MS;
}

export function isDevRole(role: EngineeringRole | null | undefined): boolean {
  return role === 'BACKEND_DEV' || role === 'FRONTEND_DEV';
}

export function getTicketPermissions(
  ticket: TicketRow,
  room: RoomRow,
  user: AuthUser,
  memberRole: EngineeringRole | null,
  assigneeName?: string | null,
  peerContext: boolean | PeerPermissionContext = false
): TicketPermissions {
  const denied = (reason: string): ActionPermission => ({ allowed: false, reason });
  const allowed: ActionPermission = { allowed: true };

  const isWaveMode = room.wave_mode === 1;
  const allowAuthorSelfReview =
    typeof peerContext === 'boolean'
      ? peerContext && !isWaveMode
      : Boolean(peerContext.allowAuthorSelfReview && !isWaveMode);
  const peerReviewerId = typeof peerContext === 'object' ? peerContext.peerReviewerId || null : null;
  const peerReviewerName = typeof peerContext === 'object' ? peerContext.peerReviewerName || null : null;
  const selfApprovalDeniedMsg = peerReviewerName
    ? `No self-approval allowed: assigned to peer reviewer (${peerReviewerName}) — original authors cannot approve their own ticket.`
    : 'No self-approval allowed: assigned to peer reviewer — original authors cannot approve their own ticket.';

  const perms: TicketPermissions = {
    START_WORK: denied('Only available for tickets in To Do.'),
    SUBMIT_FOR_REVIEW: denied('Only available for tickets in In Progress.'),
    APPROVE_PR: denied('Only available for tickets in Code Review.'),
    REQUEST_CHANGES: denied('Only available for tickets in Code Review.'),
    PASS_QA: denied('Only available for tickets in QA Testing.'),
    REJECT_QA: denied('Only available for tickets in QA Testing.'),
    DEPLOY_CLOSE: denied('Only available for tickets in Ready for Release.'),
    FORCE_OVERRIDE: denied('Only the room Mentor can run a Force Override.'),
  };

  if (room.status !== 'ACTIVE') {
    const msg =
      room.status === 'LOBBY'
        ? 'Room is still in Lobby. Mentor must start the workflow first.'
        : 'Sprint is completed and the board is frozen.';
    for (const k of Object.keys(perms) as TransitionAction[]) {
      perms[k] = denied(msg);
    }
    return perms;
  }

  if (ticket.stage === 'DONE' || ticket.is_locked === 1) {
    const lockedMsg = 'This ticket is Done and permanently locked.';
    for (const k of Object.keys(perms) as TransitionAction[]) {
      perms[k] = denied(lockedMsg);
    }
    return perms;
  }

  const isRoomMentor = user.accountType === 'MENTOR' && room.mentor_id === user.id;
  if (isRoomMentor) {
    perms.FORCE_OVERRIDE = allowed;
  }

  if (user.accountType === 'MENTOR') {
    const mentorMsg = 'Mentors oversee via Force Override; stage transitions are performed by assigned student roles.';
    perms.START_WORK = denied(mentorMsg);
    perms.SUBMIT_FOR_REVIEW = denied(mentorMsg);
    perms.APPROVE_PR = denied(mentorMsg);
    perms.REQUEST_CHANGES = denied(mentorMsg);
    perms.PASS_QA = denied(mentorMsg);
    perms.REJECT_QA = denied(mentorMsg);
    perms.DEPLOY_CLOSE = denied(mentorMsg);
    return perms;
  }

  if (!memberRole) {
    const noRoleMsg = 'You have not been assigned an engineering role in this room yet.';
    for (const k of Object.keys(perms) as TransitionAction[]) {
      if (k !== 'FORCE_OVERRIDE') perms[k] = denied(noRoleMsg);
    }
    return perms;
  }

  const roleLabel = ROLE_META[memberRole].label;
  const isAssignee = ticket.assignee_id === user.id;
  const isOriginalAuthor = ticket.original_author_id === user.id;

  if (ticket.stage === 'TODO') {
    if (!isWaveMode && !isDevRole(memberRole)) {
      perms.START_WORK = denied(`Only Backend Dev or Frontend Dev can start work (your role: ${roleLabel}).`);
    } else if (ticket.assignee_id && !isAssignee) {
      perms.START_WORK = denied(`Assigned to ${assigneeName || 'another engineer'}. Ask your Mentor to reassign.`);
    } else if (
      !isWaveMode &&
      !ticket.assignee_id &&
      ticket.role_track !== 'FULLSTACK' &&
      ticket.role_track !== memberRole
    ) {
      perms.START_WORK = denied(`This ticket requires ${ROLE_META[ticket.role_track].label}.`);
    } else {
      perms.START_WORK = allowed;
    }
  }

  if (ticket.stage === 'IN_PROGRESS') {
    if (!isWaveMode && !isDevRole(memberRole)) {
      perms.SUBMIT_FOR_REVIEW = denied(
        `Only the assigned Developer can submit for review (your role: ${roleLabel}).`
      );
    } else if (!isAssignee) {
      perms.SUBMIT_FOR_REVIEW = denied(
        ticket.assignee_id
          ? `Assigned to ${assigneeName || 'another engineer'}.`
          : 'Ticket must be assigned to you before submitting for review.'
      );
    } else {
      perms.SUBMIT_FOR_REVIEW = allowed;
    }
  }

  if (ticket.stage === 'CODE_REVIEW') {
    if (isOriginalAuthor && !allowAuthorSelfReview) {
      perms.APPROVE_PR = denied(selfApprovalDeniedMsg);
      perms.REQUEST_CHANGES = denied(selfApprovalDeniedMsg);
    } else if (isWaveMode && peerReviewerId) {
      if (user.id === peerReviewerId || memberRole === 'TECH_LEAD') {
        perms.APPROVE_PR = allowed;
        perms.REQUEST_CHANGES = allowed;
      } else {
        const msg = peerReviewerName
          ? `No self-approval allowed: assigned to peer reviewer (${peerReviewerName})`
          : 'No self-approval allowed: assigned to peer reviewer';
        perms.APPROVE_PR = denied(msg);
        perms.REQUEST_CHANGES = denied(msg);
      }
    } else if (memberRole !== 'TECH_LEAD') {
      const msg = 'Only the Tech Lead can approve or request changes in Code Review.';
      perms.APPROVE_PR = denied(msg);
      perms.REQUEST_CHANGES = denied(msg);
    } else {
      perms.APPROVE_PR = allowed;
      perms.REQUEST_CHANGES = allowed;
    }
  }

  if (ticket.stage === 'QA_TESTING') {
    if (isOriginalAuthor && !allowAuthorSelfReview) {
      perms.PASS_QA = denied(selfApprovalDeniedMsg);
      perms.REJECT_QA = denied(selfApprovalDeniedMsg);
    } else if (isWaveMode && peerReviewerId) {
      if (user.id === peerReviewerId || memberRole === 'QA_ENGINEER') {
        perms.PASS_QA = allowed;
        perms.REJECT_QA = allowed;
      } else {
        const msg = peerReviewerName
          ? `No self-approval allowed: assigned to peer reviewer (${peerReviewerName})`
          : 'No self-approval allowed: assigned to peer reviewer';
        perms.PASS_QA = denied(msg);
        perms.REJECT_QA = denied(msg);
      }
    } else if (memberRole !== 'QA_ENGINEER') {
      const msg = 'Only the QA Engineer can pass QA or file bug rejections.';
      perms.PASS_QA = denied(msg);
      perms.REJECT_QA = denied(msg);
    } else {
      perms.PASS_QA = allowed;
      perms.REJECT_QA = allowed;
    }
  }

  if (ticket.stage === 'READY_FOR_RELEASE') {
    if (isOriginalAuthor && !allowAuthorSelfReview) {
      perms.DEPLOY_CLOSE = denied(selfApprovalDeniedMsg);
    } else if (isWaveMode && peerReviewerId) {
      if (user.id === peerReviewerId || memberRole === 'DEVOPS_ENGINEER') {
        perms.DEPLOY_CLOSE = allowed;
      } else {
        const msg = peerReviewerName
          ? `No self-approval allowed: assigned to peer reviewer (${peerReviewerName})`
          : 'No self-approval allowed: assigned to peer reviewer';
        perms.DEPLOY_CLOSE = denied(msg);
      }
    } else if (memberRole !== 'DEVOPS_ENGINEER') {
      perms.DEPLOY_CLOSE = denied('Only the DevOps Engineer can deploy and close releases.');
    } else {
      perms.DEPLOY_CLOSE = allowed;
    }
  }

  return perms;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface TransitionComputation {
  ok: boolean;
  statusCode?: number;
  error?: string;
  nextStage?: Stage;
  actionType?: string;
  summary?: string;
  metadata?: Record<string, unknown>;
  updates?: Partial<TicketRow>;
}

export function computeTransition(
  action: TransitionAction,
  payload: TransitionPayload,
  ticket: TicketRow,
  room: RoomRow,
  user: AuthUser,
  memberRole: EngineeringRole | null,
  assigneeName?: string | null,
  assigneeCurrentRole?: EngineeringRole | null,
  peerContext: boolean | PeerPermissionContext = false
): TransitionComputation {
  const perms = getTicketPermissions(ticket, room, user, memberRole, assigneeName, peerContext);
  const perm = perms[action];
  if (!perm || !perm.allowed) {
    return {
      ok: false,
      statusCode: 403,
      error: perm?.reason || 'Action is not permitted in this stage.',
    };
  }

  switch (action) {
    case 'START_WORK': {
      return {
        ok: true,
        nextStage: 'IN_PROGRESS',
        actionType: 'WORK_STARTED',
        summary: `${user.name} started work on ${ticket.ticket_key} (To Do -> In Progress).`,
        updates: {
          stage: 'IN_PROGRESS',
          assignee_id: ticket.assignee_id || user.id,
          original_author_id: ticket.original_author_id || user.id,
          needs_reassignment: 0,
        },
      };
    }

    case 'SUBMIT_FOR_REVIEW': {
      const prLink = (payload.prLink || '').trim();
      const prSummary = (payload.prSummary || '').trim();
      const useInternal = Boolean(payload.useInternalSnapshot) && !prLink;

      if (!useInternal && (!prLink || !isValidHttpUrl(prLink))) {
        return {
          ok: false,
          statusCode: 400,
          error: 'A valid HTTP/HTTPS Pull Request link or internal workspace snapshot is required before submitting for review.',
        };
      }
      const nonEmptyLines = prSummary
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      if (nonEmptyLines.length < 2) {
        return {
          ok: false,
          statusCode: 400,
          error: 'A 2-line change summary (at least 2 non-empty lines) is required.',
        };
      }
      const resolvedLink = useInternal ? `workspace://${ticket.ticket_key}` : prLink;
      return {
        ok: true,
        nextStage: 'CODE_REVIEW',
        actionType: 'PR_SUBMITTED',
        summary: `${user.name} submitted ${useInternal ? 'internal PR snapshot' : 'PR'} for ${ticket.ticket_key} (In Progress -> Code Review).`,
        metadata: { prLink: resolvedLink, prSummary, internalSnapshot: useInternal },
        updates: {
          stage: 'CODE_REVIEW',
          original_author_id: ticket.original_author_id || user.id,
          pr_link: resolvedLink,
          pr_summary: prSummary,
          needs_reassignment: 0,
        },
      };
    }

    case 'APPROVE_PR': {
      const reviewComment = (payload.reviewComment || '').trim();
      return {
        ok: true,
        nextStage: 'QA_TESTING',
        actionType: 'PR_APPROVED',
        summary: `${user.name} (Tech Lead) approved PR for ${ticket.ticket_key} (Code Review -> QA Testing).`,
        metadata: reviewComment ? { reviewComment } : undefined,
        updates: {
          stage: 'QA_TESTING',
        },
      };
    }

    case 'REQUEST_CHANGES': {
      const reviewComment = (payload.reviewComment || '').trim();
      if (reviewComment.length < 5) {
        return {
          ok: false,
          statusCode: 400,
          error: 'A mandatory review comment (at least 5 characters) is required when requesting changes.',
        };
      }
      const assigneeStillDev = isDevRole(assigneeCurrentRole);
      return {
        ok: true,
        nextStage: 'IN_PROGRESS',
        actionType: 'PR_REJECTED',
        summary: `${user.name} (Tech Lead) requested changes on ${ticket.ticket_key}: "${reviewComment}"`,
        metadata: { reviewComment },
        updates: {
          stage: 'IN_PROGRESS',
          was_rejected: 1,
          rejection_count: ticket.rejection_count + 1,
          last_rejection_type: 'CODE_REVIEW',
          last_rejection_note: reviewComment,
          needs_reassignment: room.wave_mode !== 1 && ticket.assignee_id && !assigneeStillDev ? 1 : 0,
        },
      };
    }

    case 'PASS_QA': {
      const qaNotes = (payload.qaNotes || '').trim();
      return {
        ok: true,
        nextStage: 'READY_FOR_RELEASE',
        actionType: 'QA_PASSED',
        summary: `${user.name} (QA Engineer) passed QA for ${ticket.ticket_key} (QA Testing -> Ready for Release).`,
        metadata: qaNotes ? { qaNotes } : undefined,
        updates: {
          stage: 'READY_FOR_RELEASE',
        },
      };
    }

    case 'REJECT_QA': {
      const stepsToReproduce = (payload.stepsToReproduce || '').trim();
      const expectedVsActual = (payload.expectedVsActual || '').trim();
      if (stepsToReproduce.length < 5 || expectedVsActual.length < 5) {
        return {
          ok: false,
          statusCode: 400,
          error: 'Both "Steps to Reproduce" and "Expected vs. Actual Behavior" are required to file a QA rejection.',
        };
      }
      const combinedNote = `Steps to Reproduce: ${stepsToReproduce} | Expected vs Actual: ${expectedVsActual}`;
      const assigneeStillDev = isDevRole(assigneeCurrentRole);
      return {
        ok: true,
        nextStage: 'IN_PROGRESS',
        actionType: 'QA_REJECTED',
        summary: `${user.name} (QA Engineer) rejected ${ticket.ticket_key} back to In Progress.`,
        metadata: { stepsToReproduce, expectedVsActual },
        updates: {
          stage: 'IN_PROGRESS',
          was_rejected: 1,
          rejection_count: ticket.rejection_count + 1,
          last_rejection_type: 'QA_TESTING',
          last_rejection_note: combinedNote,
          needs_reassignment: room.wave_mode !== 1 && ticket.assignee_id && !assigneeStillDev ? 1 : 0,
        },
      };
    }

    case 'DEPLOY_CLOSE': {
      const checklist = payload.checklist;
      if (!checklist?.ciPassing || !checklist?.envVerified || !checklist?.rollbackReady) {
        return {
          ok: false,
          statusCode: 400,
          error: 'All 3 DevOps release checklist items must be verified before deploying and closing.',
        };
      }
      const releaseNotes = (payload.releaseNotes || '').trim();
      return {
        ok: true,
        nextStage: 'DONE',
        actionType: 'DEPLOYED_CLOSED',
        summary: `${user.name} (DevOps) deployed & closed ${ticket.ticket_key}. Ticket is now locked.`,
        metadata: { checklist, releaseNotes },
        updates: {
          stage: 'DONE',
          is_locked: 1,
          needs_reassignment: 0,
          release_notes: releaseNotes || ticket.release_notes || 'Deployed and verified in production.',
        },
      };
    }

    case 'FORCE_OVERRIDE': {
      const targetStage = payload.targetStage;
      const reason = (payload.reason || '').trim();
      if (!targetStage || !STAGES.includes(targetStage)) {
        return {
          ok: false,
          statusCode: 400,
          error: 'A valid target stage is required for Force Override.',
        };
      }
      if (targetStage === ticket.stage) {
        return {
          ok: false,
          statusCode: 400,
          error: 'Target stage must differ from the current stage.',
        };
      }
      if (reason.length < 5) {
        return {
          ok: false,
          statusCode: 400,
          error: 'A mandatory reason note (at least 5 characters) is required for Force Override.',
        };
      }
      return {
        ok: true,
        nextStage: targetStage,
        actionType: 'FORCE_OVERRIDE',
        summary: `Mentor ${user.name} forced ${ticket.ticket_key} from ${STAGE_META[ticket.stage].label} -> ${STAGE_META[targetStage].label}. Reason: ${reason}`,
        metadata: { overrideReason: reason, fromStage: ticket.stage, toStage: targetStage },
        updates: {
          stage: targetStage,
          is_locked: targetStage === 'DONE' ? 1 : 0,
          needs_reassignment: targetStage === 'DONE' ? 0 : ticket.needs_reassignment,
        },
      };
    }
  }
}
