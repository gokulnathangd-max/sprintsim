import type { DatabaseSync } from 'node:sqlite';
import { CERT_QUOTAS, type SkillCategory } from './constants.ts';
import { isTicketStuck, type TicketRow } from './stateMachine.ts';

export interface CertificationStudentProgress {
  userId: string;
  name: string;
  email: string;
  roomId: string;
  roomName: string;
  inviteCode: string;
  quotas: {
    pythonBackend: number;
    codeReview: number;
    dataScience: number;
    ml: number;
    qaTesting: number;
    aiIntegration: number;
    devops: number;
  };
  targets: {
    pythonBackend: number;
    codeReview: number;
    dataScience: number;
    ml: number;
    qaTesting: number;
    aiIntegration: number;
    devops: number;
    total: number;
  };
  totalCompleted: number;
  rejectionsHandled: number;
  unresolvedStuckCount: number;
  eligibleVerifiedIntern: boolean;
  eligibleWithDistinction: boolean;
  certStatus: 'IN_PROGRESS' | 'ELIGIBLE_VERIFIED_INTERN' | 'VERIFIED_INTERN' | 'WITH_DISTINCTION';
  issuedCertificates: {
    id: string;
    verificationId: string;
    badgeType: string;
    badgeTitle: string;
    issuedAt: string;
  }[];
}

export function inferTicketSkillCategory(input: {
  ticketKey?: string;
  title?: string;
  roleTrack?: string;
  targetFiles?: string[];
  skillCategory?: string | null;
}): SkillCategory {
  const explicit = input.skillCategory?.toUpperCase();
  if (
    explicit === 'PYTHON_BACKEND' ||
    explicit === 'CODE_REVIEW' ||
    explicit === 'DATA_SCIENCE' ||
    explicit === 'ML' ||
    explicit === 'QA_TESTING' ||
    explicit === 'AI_INTEGRATION' ||
    explicit === 'DEVOPS'
  ) {
    return explicit;
  }

  const key = (input.ticketKey || '').toUpperCase();
  const title = (input.title || '').toLowerCase();
  const files = (input.targetFiles || []).join(' ').toLowerCase();

  if (key.startsWith('DATA') || files.includes('cleaning.py') || files.includes('.csv') || title.includes('pandas') || title.includes('clean')) {
    return 'DATA_SCIENCE';
  }
  if (key.startsWith('ML') || files.includes('classifier.py') || title.includes('tf-idf') || title.includes('classifier') || title.includes('machine learning')) {
    return 'ML';
  }
  if (key.startsWith('AI') || files.includes('summarizer.py') || title.includes('summarizer') || title.includes('ai integration')) {
    return 'AI_INTEGRATION';
  }
  if (key.startsWith('QA') || files.includes('test_') || title.includes('qa') || title.includes('negative')) {
    return 'QA_TESTING';
  }
  if (key.startsWith('DEVOPS') || files.includes('release.yml') || title.includes('devops') || title.includes('deploy')) {
    return 'DEVOPS';
  }
  if (key.startsWith('CFG') || files.includes('routes.py') || files.includes('payments.ts') || files.includes('currency.ts') || input.roleTrack === 'BACKEND_DEV') {
    return 'PYTHON_BACKEND';
  }
  return 'PYTHON_BACKEND';
}

export function computeRoomCertification(db: DatabaseSync, roomId: string): CertificationStudentProgress[] {
  const room = db
    .prepare('SELECT id, name, invite_code FROM rooms WHERE id = ?')
    .get(roomId) as { id: string; name: string; invite_code: string } | undefined;
  if (!room) return [];

  const members = db
    .prepare(
      `SELECT rm.user_id, u.name, u.email
       FROM room_members rm
       JOIN users u ON u.id = rm.user_id
       WHERE rm.room_id = ?
       ORDER BY rm.joined_at ASC, rm.id ASC`
    )
    .all(roomId) as { user_id: string; name: string; email: string }[];

  const tickets = db
    .prepare('SELECT * FROM tickets WHERE room_id = ?')
    .all(roomId) as unknown as TicketRow[];

  const logs = db
    .prepare(
      `SELECT ticket_id, actor_id, action_type, summary, metadata_json
       FROM audit_logs
       WHERE room_id = ?
       ORDER BY created_at ASC`
    )
    .all(roomId) as {
    ticket_id: string | null;
    actor_id: string;
    action_type: string;
    summary: string;
    metadata_json: string | null;
  }[];

  const certBadges = db
    .prepare(
      `SELECT id, verification_id, student_id, badge_type, badge_title, issued_at
       FROM badges
       WHERE room_id = ? AND badge_type IN ('VERIFIED_INTERN', 'WITH_DISTINCTION')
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

  const ticketById = new Map(tickets.map((t) => [t.id, t]));

  return members.map((m) => {
    const pySet = new Set<string>();
    const reviewSet = new Set<string>();
    const dsSet = new Set<string>();
    const mlSet = new Set<string>();
    const qaSet = new Set<string>();
    const aiSet = new Set<string>();
    const devopsSet = new Set<string>();
    const rejectionsHandledSet = new Set<string>();

    for (const t of tickets) {
      const tLogs = logs.filter((l) => l.ticket_id === t.id);
      const targetFiles = t.target_files_json ? (JSON.parse(t.target_files_json) as string[]) : [];
      const category = inferTicketSkillCategory({
        ticketKey: t.ticket_key,
        title: t.title,
        roleTrack: t.role_track,
        targetFiles,
        skillCategory: t.skill_category,
      });

      const authoredByMe =
        t.original_author_id === m.user_id ||
        tLogs.some((l) => l.action_type === 'PR_SUBMITTED' && l.actor_id === m.user_id);

      // Anti-self-merge rule: authored coding/DS/ML/AI work ONLY counts if reviewed & approved by a DIFFERENT human peer or Mentor
      const clearedPeerGate = tLogs.some(
        (l) =>
          (l.action_type === 'PR_APPROVED' || l.action_type === 'QA_PASSED' || l.action_type === 'FORCE_OVERRIDE') &&
          l.actor_id !== m.user_id
      );

      if (authoredByMe && clearedPeerGate) {
        if (category === 'PYTHON_BACKEND') pySet.add(t.id);
        else if (category === 'DATA_SCIENCE') dsSet.add(t.id);
        else if (category === 'ML') mlSet.add(t.id);
        else if (category === 'AI_INTEGRATION') aiSet.add(t.id);
        else if (category === 'QA_TESTING') qaSet.add(t.id);
        else if (category === 'DEVOPS') devopsSet.add(t.id);
        else pySet.add(t.id);
      }

      // Peer Code Review gate (must NOT be original author of that ticket)
      if (
        t.original_author_id !== m.user_id &&
        tLogs.some((l) => (l.action_type === 'PR_APPROVED' || l.action_type === 'PR_REJECTED') && l.actor_id === m.user_id)
      ) {
        reviewSet.add(t.id);
      }

      // Peer QA gate (must NOT be original author of that ticket)
      if (
        t.original_author_id !== m.user_id &&
        tLogs.some((l) => (l.action_type === 'QA_PASSED' || l.action_type === 'QA_REJECTED') && l.actor_id === m.user_id)
      ) {
        qaSet.add(t.id);
      }

      // Peer DevOps release gate (must NOT be original author of that ticket)
      if (
        t.original_author_id !== m.user_id &&
        tLogs.some((l) => l.action_type === 'DEPLOYED_CLOSED' && l.actor_id === m.user_id)
      ) {
        devopsSet.add(t.id);
      }

      // Rejections caught with documented note
      const caughtRejection = tLogs.some(
        (l) => (l.action_type === 'PR_REJECTED' || l.action_type === 'QA_REJECTED') && l.actor_id === m.user_id
      );
      // Rejections fixed after rejection
      const hadRejection = tLogs.some((l) => l.action_type === 'PR_REJECTED' || l.action_type === 'QA_REJECTED');
      const fixedAfterRejection = authoredByMe && hadRejection && clearedPeerGate;

      if (caughtRejection || fixedAfterRejection) {
        rejectionsHandledSet.add(t.id);
      }
    }

    // Count unresolved Stuck > 24h tickets currently assigned to this student (or authored if unassigned)
    const unresolvedStuckCount = tickets.filter((t) => {
      if (!isTicketStuck(t)) return false;
      const ownerId = t.assignee_id || t.original_author_id;
      return ownerId === m.user_id;
    }).length;

    const quotas = {
      pythonBackend: Math.min(CERT_QUOTAS.PYTHON_BACKEND.target, pySet.size),
      codeReview: Math.min(CERT_QUOTAS.CODE_REVIEW.target, reviewSet.size),
      dataScience: Math.min(CERT_QUOTAS.DATA_SCIENCE.target, dsSet.size),
      ml: Math.min(CERT_QUOTAS.ML.target, mlSet.size),
      qaTesting: Math.min(CERT_QUOTAS.QA_TESTING.target, qaSet.size),
      aiIntegration: Math.min(CERT_QUOTAS.AI_INTEGRATION.target, aiSet.size),
      devops: Math.min(CERT_QUOTAS.DEVOPS.target, devopsSet.size),
    };

    const totalCompleted =
      quotas.pythonBackend +
      quotas.codeReview +
      quotas.dataScience +
      quotas.ml +
      quotas.qaTesting +
      quotas.aiIntegration +
      quotas.devops;

    const rejectionsHandled = rejectionsHandledSet.size;
    const eligibleVerifiedIntern = totalCompleted >= 15 && rejectionsHandled >= 1;
    const eligibleWithDistinction = eligibleVerifiedIntern && unresolvedStuckCount === 0;

    const studentBadges = certBadges
      .filter((b) => b.student_id === m.user_id)
      .map((b) => ({
        id: b.id,
        verificationId: b.verification_id,
        badgeType: b.badge_type,
        badgeTitle: b.badge_title,
        issuedAt: b.issued_at,
      }));

    let certStatus: CertificationStudentProgress['certStatus'] = 'IN_PROGRESS';
    if (studentBadges.some((b) => b.badgeType === 'WITH_DISTINCTION')) {
      certStatus = 'WITH_DISTINCTION';
    } else if (studentBadges.some((b) => b.badgeType === 'VERIFIED_INTERN')) {
      certStatus = 'VERIFIED_INTERN';
    } else if (eligibleVerifiedIntern) {
      certStatus = 'ELIGIBLE_VERIFIED_INTERN';
    }

    // Keep reference check clear
    void ticketById;

    return {
      userId: m.user_id,
      name: m.name,
      email: m.email,
      roomId: room.id,
      roomName: room.name,
      inviteCode: room.invite_code,
      quotas,
      targets: {
        pythonBackend: CERT_QUOTAS.PYTHON_BACKEND.target,
        codeReview: CERT_QUOTAS.CODE_REVIEW.target,
        dataScience: CERT_QUOTAS.DATA_SCIENCE.target,
        ml: CERT_QUOTAS.ML.target,
        qaTesting: CERT_QUOTAS.QA_TESTING.target,
        aiIntegration: CERT_QUOTAS.AI_INTEGRATION.target,
        devops: CERT_QUOTAS.DEVOPS.target,
        total: 15,
      },
      totalCompleted,
      rejectionsHandled,
      unresolvedStuckCount,
      eligibleVerifiedIntern,
      eligibleWithDistinction,
      certStatus,
      issuedCertificates: studentBadges,
    };
  });
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function certificationRowsToCsv(rows: CertificationStudentProgress[]): string {
  const header = [
    'Student',
    'Room',
    'Py (0/3)',
    'Review (0/2)',
    'DS/DA (0/3)',
    'ML (0/2)',
    'QA (0/2)',
    'AI (0/2)',
    'DevOps (0/1)',
    'Rejections Handled',
    'Stuck > 24h',
    'Cert Status',
  ];

  const lines = [header.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.name,
        `${r.roomName} (${r.inviteCode})`,
        `${r.quotas.pythonBackend}/3`,
        `${r.quotas.codeReview}/2`,
        `${r.quotas.dataScience}/3`,
        `${r.quotas.ml}/2`,
        `${r.quotas.qaTesting}/2`,
        `${r.quotas.aiIntegration}/2`,
        `${r.quotas.devops}/1`,
        r.rejectionsHandled,
        r.unresolvedStuckCount,
        r.certStatus,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}
