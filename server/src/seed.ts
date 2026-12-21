import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.ts';
import { ensureDemoRoomBlueprintBackfill, seedBlueprints } from './blueprintData.ts';
import { ensureLiveRoomGuidedMission, seedLearningPaths } from './pathsData.ts';
import { seedSeededTicketWorkspaces } from './workspaceData.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export function purgeAllUserAndDemoDataOnce(db: DatabaseSync): void {
  const migrationId = 'purge_all_userdata_and_demo_v1';
  const applied = db
    .prepare('SELECT id FROM system_migrations WHERE id = ?')
    .get(migrationId);
  if (applied) return;

  db.exec('BEGIN');
  try {
    db.exec(`
      DELETE FROM ticket_review_comments;
      DELETE FROM ticket_pr_snapshots;
      DELETE FROM ticket_step_progress;
      DELETE FROM ticket_workspace_files;
      DELETE FROM ticket_playbooks;
      DELETE FROM audit_logs;
      DELETE FROM role_history;
      DELETE FROM room_members;
      DELETE FROM room_files;
      DELETE FROM tickets;
      DELETE FROM badges;
      DELETE FROM guided_task_submissions;
      DELETE FROM xp_events;
      DELETE FROM guided_rooms WHERE live_room_id IS NOT NULL;
      DELETE FROM rooms;
      DELETE FROM users;
    `);
    db.prepare('INSERT INTO system_migrations (id, applied_at) VALUES (?, ?)').run(
      migrationId,
      new Date().toISOString()
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function seedDemoData(db: DatabaseSync): void {
  seedLearningPaths(db);
  seedBlueprints(db);

  if (process.env.SPRINTSIM_SEED_DEMO !== 'true') {
    purgeAllUserAndDemoDataOnce(db);
    return;
  }

  const existingUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (existingUsers.cnt > 0) {
    ensureLiveRoomGuidedMission(
      db,
      'room_acme_billing',
      'Acme Billing Portal — Payments v2',
      'Build multi-currency invoice exports, idempotent Stripe charge handling, tax jurisdiction rounding, and webhook signature verification with strict production release gates.'
    );
    const aarav = db
      .prepare('SELECT xp_total FROM users WHERE id = ?')
      .get('usr_student_aarav') as { xp_total: number } | undefined;
    if (aarav && aarav.xp_total === 0) {
      seedDemoGamification(db);
    }
    ensureDemoRoomBlueprintBackfill(db);
    seedSeededTicketWorkspaces(db);
    return;
  }

  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  const passwordHash = hashPassword('Password123!');

  // 1 Mentor + 5 Students
  const mentorId = 'usr_mentor_elena';
  const students = [
    {
      id: 'usr_student_aarav',
      name: 'Aarav Sharma',
      email: 'aarav.sharma@sprintsim.io',
      title: 'Software Engineering Intern',
      prevRole: 'DEVOPS_ENGINEER',
      currRole: 'BACKEND_DEV',
    },
    {
      id: 'usr_student_maya',
      name: 'Maya Lin',
      email: 'maya.lin@sprintsim.io',
      title: 'Software Engineering Intern',
      prevRole: 'BACKEND_DEV',
      currRole: 'FRONTEND_DEV',
    },
    {
      id: 'usr_student_liam',
      name: "Liam O'Connor",
      email: 'liam.oconnor@sprintsim.io',
      title: 'Software Engineering Intern',
      prevRole: 'FRONTEND_DEV',
      currRole: 'TECH_LEAD',
    },
    {
      id: 'usr_student_priya',
      name: 'Priya Patel',
      email: 'priya.patel@sprintsim.io',
      title: 'Software Engineering Intern',
      prevRole: 'TECH_LEAD',
      currRole: 'QA_ENGINEER',
    },
    {
      id: 'usr_student_noah',
      name: 'Noah Kim',
      email: 'noah.kim@sprintsim.io',
      title: 'Software Engineering Intern',
      prevRole: 'QA_ENGINEER',
      currRole: 'DEVOPS_ENGINEER',
    },
  ] as const;

  const insertUser = db.prepare(
    `INSERT INTO users (id, name, email, password_hash, account_type, title, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  insertUser.run(
    mentorId,
    'Elena Vance',
    'elena.vance@sprintsim.io',
    passwordHash,
    'MENTOR',
    'Principal Engineering Mentor',
    iso(-14 * DAY_MS)
  );

  for (const s of students) {
    insertUser.run(s.id, s.name, s.email, passwordHash, 'STUDENT', s.title, iso(-14 * DAY_MS));
  }

  // 1 Active 15-day Room
  const roomId = 'room_acme_billing';
  const roomCreatedAt = iso(-8 * DAY_MS);
  const roomStartedAt = iso(-7 * DAY_MS);
  const rotationAt = iso(-3 * DAY_MS);

  db.prepare(
    `INSERT INTO rooms (id, name, scope, invite_code, duration_days, status, mentor_id, created_at, started_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    roomId,
    'Acme Billing Portal — Payments v2',
    'Build multi-currency invoice exports, idempotent Stripe charge handling, tax jurisdiction rounding, and webhook signature verification with strict production release gates.',
    'ACM204',
    15,
    'ACTIVE',
    mentorId,
    roomCreatedAt,
    roomStartedAt
  );

  const insertMember = db.prepare(
    `INSERT INTO room_members (id, room_id, user_id, current_role, joined_at, last_role_change_from, last_role_change_to, last_role_change_at, role_change_ack)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertRoleHistory = db.prepare(
    `INSERT INTO role_history (id, room_id, user_id, role, started_at, ended_at, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  students.forEach((s, idx) => {
    insertMember.run(
      `rm_${idx + 1}`,
      roomId,
      s.id,
      s.currRole,
      iso(-8 * DAY_MS + idx * HOUR_MS),
      s.prevRole,
      s.currRole,
      rotationAt,
      1
    );
    insertRoleHistory.run(
      `rh_prev_${idx + 1}`,
      roomId,
      s.id,
      s.prevRole,
      roomStartedAt,
      rotationAt,
      'Sprint Kickoff Assignment (Days 1–4)'
    );
    insertRoleHistory.run(
      `rh_curr_${idx + 1}`,
      roomId,
      s.id,
      s.currRole,
      rotationAt,
      null,
      'Day 5 Mid-Sprint Role Rotation'
    );
  });

  // 6 Realistic Tickets spread across all 6 columns
  const insertTicket = db.prepare(
    `INSERT INTO tickets (
      id, room_id, ticket_key, title, user_story, acceptance_criteria, stage, priority, role_track,
      assignee_id, original_author_id, pr_link, pr_summary, release_notes,
      was_rejected, rejection_count, last_rejection_type, last_rejection_note,
      needs_reassignment, is_change_request, is_locked, stage_entered_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // 1. DONE (Locked)
  insertTicket.run(
    'tkt_101',
    roomId,
    'SPR-101',
    'Stripe Webhook Signature Verification',
    'As a billing platform engineer, I need incoming Stripe webhook payloads verified with HMAC-SHA256 signatures and tolerance windows so spoofed payment events are rejected.',
    '- Reject requests missing Stripe-Signature header with HTTP 400\n- Verify raw request body against webhook signing secret\n- Enforce 300s timestamp tolerance window against replay attacks\n- Log rejected attempts without leaking secret material',
    'DONE',
    'HIGH',
    'BACKEND_DEV',
    'usr_student_maya',
    'usr_student_maya',
    'https://github.com/acme-corp/billing-portal/pull/412',
    'Added raw-body signature verification middleware using crypto.timingSafeEqual.\nAdded unit tests covering expired timestamps, invalid signatures, and valid payloads.',
    'Deployed v2.4.0 webhook guard to production behind STRIPE_WEBHOOK_SECRET.',
    0,
    0,
    null,
    null,
    0,
    0,
    1,
    iso(-4 * DAY_MS),
    iso(-7 * DAY_MS),
    iso(-4 * DAY_MS)
  );

  // 2. READY FOR RELEASE (DevOps Noah can Deploy & Close)
  insertTicket.run(
    'tkt_102',
    roomId,
    'SPR-102',
    'Role-Based Invoice CSV Export',
    'As a finance admin, I want to export filtered monthly invoices as an RFC-4180 compliant CSV with formula-injection escaping so accounting teams can reconcile payouts.',
    '- Escape cells starting with =, +, -, or @ to prevent CSV injection\n- Format all currency totals in tabular decimal strings\n- Restrict export endpoint to Finance Admin and Mentor roles\n- Stream files larger than 10MB without buffering in memory',
    'READY_FOR_RELEASE',
    'MEDIUM',
    'FRONTEND_DEV',
    'usr_student_maya',
    'usr_student_maya',
    'https://github.com/acme-corp/billing-portal/pull/419',
    'Implemented streaming CSV exporter with formula-injection neutralization.\nAdded Export CSV trigger and download progress indicator in Billing Table.',
    null,
    0,
    0,
    null,
    null,
    0,
    0,
    0,
    iso(-6 * HOUR_MS),
    iso(-5 * DAY_MS),
    iso(-6 * HOUR_MS)
  );

  // 3. QA TESTING — STUCK > 24H (31 hours idle in QA_TESTING)
  insertTicket.run(
    'tkt_103',
    roomId,
    'SPR-103',
    'Idempotency Key Middleware for /charges',
    'As a payments API consumer, I need POST /api/charges to deduplicate retries sharing an Idempotency-Key header so network timeouts never double-charge a customer.',
    '- Require Idempotency-Key UUID header on POST /api/charges\n- Return cached response if key matches identical payload hash within 24h\n- Return HTTP 409 Conflict if same key is reused with different body\n- Handle concurrent in-flight requests atomically',
    'QA_TESTING',
    'HIGH',
    'BACKEND_DEV',
    'usr_student_aarav',
    'usr_student_aarav',
    'https://github.com/acme-corp/billing-portal/pull/421',
    'Implemented SQLite-backed idempotency key store with SHA-256 request body fingerprinting.\nAdded concurrency lock test verifying duplicate charge retries return original status.',
    null,
    0,
    0,
    null,
    null,
    0,
    0,
    0,
    iso(-31 * HOUR_MS),
    iso(-4 * DAY_MS),
    iso(-31 * HOUR_MS)
  );

  // 4. CODE REVIEW (Authored by Maya, waiting for Tech Lead Liam)
  insertTicket.run(
    'tkt_104',
    roomId,
    'SPR-104',
    'Checkout Retry Modal & Error Banner',
    'As a customer whose card is declined, I need a clear inline retry banner and accessible error summary so I can update my payment method without losing cart state.',
    '- Display actionable decline reason mapped from payment gateway codes\n- Preserve billing address and coupon state across retries\n- Disable submit button during in-flight request to prevent double clicks\n- Meet WCAG AA contrast and keyboard focus trapping inside retry modal',
    'CODE_REVIEW',
    'MEDIUM',
    'FRONTEND_DEV',
    'usr_student_maya',
    'usr_student_maya',
    'https://github.com/acme-corp/billing-portal/pull/425',
    'Built CheckoutRetryModal with focus trap and gateway error code mapping.\nAdded optimistic button locking and preserved form state on HTTP 402 responses.',
    null,
    0,
    0,
    null,
    null,
    0,
    0,
    0,
    iso(-4 * HOUR_MS),
    iso(-2 * DAY_MS),
    iso(-4 * HOUR_MS)
  );

  // 5. IN PROGRESS — PREVIOUSLY REJECTED BY QA (Assigned to Aarav)
  insertTicket.run(
    'tkt_105',
    roomId,
    'SPR-105',
    'Tax Jurisdiction Rounding Fix',
    'As a billing engine, I must calculate VAT and state sales tax in integer minor units (cents) using half-even rounding so multi-line invoices balance to the penny.',
    '- Compute line-item tax in integer cents before summing invoice total\n- Apply IEEE 754 round-half-to-even for fractional cent boundaries\n- Support zero-decimal currencies such as JPY without multiplying by 100\n- Match Stripe Tax API totals across 50 test fixtures',
    'IN_PROGRESS',
    'HIGH',
    'BACKEND_DEV',
    'usr_student_aarav',
    'usr_student_aarav',
    'https://github.com/acme-corp/billing-portal/pull/422',
    'Switched tax calculator from floating-point dollars to integer minor-unit arithmetic.\nAdded regression suite for multi-line VAT and US sales tax invoices.',
    null,
    1,
    1,
    'QA_TESTING',
    'Steps to Reproduce: Create invoice with 3 items at $3.33 each with 8.25% tax and currency=JPY. | Expected vs Actual: Expected JPY subtotal 1000 to stay integer without decimal shift; actual multiplied by 100 producing 100000.',
    0,
    0,
    0,
    iso(-5 * HOUR_MS),
    iso(-3 * DAY_MS),
    iso(-5 * HOUR_MS)
  );

  // 6. TO DO (Assigned to Aarav, ready to Start Work)
  insertTicket.run(
    'tkt_106',
    roomId,
    'SPR-106',
    'Audit Log Pagination & Date Range Filter',
    'As a compliance auditor, I need cursor-based pagination and ISO date range filtering on the billing audit endpoint so large enterprise accounts load under 150ms.',
    '- Support ?cursor=<id>&limit=50 (max 100) on GET /api/billing/audit\n- Filter inclusively by fromDate and toDate query parameters\n- Return nextCursor and totalEstimate metadata\n- Validate malformed dates with HTTP 400 error details',
    'TODO',
    'LOW',
    'BACKEND_DEV',
    'usr_student_aarav',
    null,
    null,
    null,
    null,
    0,
    0,
    null,
    null,
    0,
    0,
    0,
    iso(-1 * DAY_MS),
    iso(-1 * DAY_MS),
    iso(-1 * DAY_MS)
  );

  // Audit Logs matching all historical activity accurately
  const insertLog = db.prepare(
    `INSERT INTO audit_logs (id, room_id, ticket_id, actor_id, actor_role, action_type, from_stage, to_stage, summary, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const logs: [string, string | null, string, string, string, string | null, string | null, string, string | null, string][] = [
    ['log_01', null, mentorId, 'MENTOR', 'ROOM_CREATED', null, null, 'Elena Vance created room "Acme Billing Portal — Payments v2" (ACM204).', null, roomCreatedAt],
    ['log_02', null, mentorId, 'MENTOR', 'ROOM_STARTED', null, null, 'Elena Vance locked the lobby and started the 15-day sprint workflow.', null, roomStartedAt],
    // SPR-101 full lifecycle (Days 1-4 roles)
    ['log_03', 'tkt_101', 'usr_student_maya', 'BACKEND_DEV', 'WORK_STARTED', 'TODO', 'IN_PROGRESS', 'Maya Lin started work on SPR-101 (To Do -> In Progress).', null, iso(-6.5 * DAY_MS)],
    ['log_04', 'tkt_101', 'usr_student_maya', 'BACKEND_DEV', 'PR_SUBMITTED', 'IN_PROGRESS', 'CODE_REVIEW', 'Maya Lin submitted PR for SPR-101 (In Progress -> Code Review).', JSON.stringify({ prLink: 'https://github.com/acme-corp/billing-portal/pull/412' }), iso(-5.5 * DAY_MS)],
    ['log_05', 'tkt_101', 'usr_student_priya', 'TECH_LEAD', 'PR_APPROVED', 'CODE_REVIEW', 'QA_TESTING', 'Priya Patel (Tech Lead) approved PR for SPR-101 (Code Review -> QA Testing).', null, iso(-5 * DAY_MS)],
    ['log_06', 'tkt_101', 'usr_student_noah', 'QA_ENGINEER', 'QA_PASSED', 'QA_TESTING', 'READY_FOR_RELEASE', 'Noah Kim (QA Engineer) passed QA for SPR-101 (QA Testing -> Ready for Release).', null, iso(-4.5 * DAY_MS)],
    ['log_07', 'tkt_101', 'usr_student_aarav', 'DEVOPS_ENGINEER', 'DEPLOYED_CLOSED', 'READY_FOR_RELEASE', 'DONE', 'Aarav Sharma (DevOps) deployed & closed SPR-101. Ticket is now locked.', JSON.stringify({ releaseNotes: 'Deployed v2.4.0 webhook guard to production behind STRIPE_WEBHOOK_SECRET.' }), iso(-4 * DAY_MS)],
    // Day 5 Rotation
    ['log_08', null, mentorId, 'MENTOR', 'ROLE_ROTATED', null, null, 'Elena Vance shifted team rotation forward (+1 slot). Note: Day 5 Mid-Sprint Role Rotation', JSON.stringify({ rotationNote: 'Day 5 Mid-Sprint Role Rotation' }), rotationAt],
    // SPR-102 progression
    ['log_09', 'tkt_102', 'usr_student_maya', 'FRONTEND_DEV', 'WORK_STARTED', 'TODO', 'IN_PROGRESS', 'Maya Lin started work on SPR-102 (To Do -> In Progress).', null, iso(-2.8 * DAY_MS)],
    ['log_10', 'tkt_102', 'usr_student_maya', 'FRONTEND_DEV', 'PR_SUBMITTED', 'IN_PROGRESS', 'CODE_REVIEW', 'Maya Lin submitted PR for SPR-102 (In Progress -> Code Review).', JSON.stringify({ prLink: 'https://github.com/acme-corp/billing-portal/pull/419' }), iso(-2 * DAY_MS)],
    ['log_11', 'tkt_102', 'usr_student_liam', 'TECH_LEAD', 'PR_APPROVED', 'CODE_REVIEW', 'QA_TESTING', "Liam O'Connor (Tech Lead) approved PR for SPR-102 (Code Review -> QA Testing).", null, iso(-1.4 * DAY_MS)],
    ['log_12', 'tkt_102', 'usr_student_priya', 'QA_ENGINEER', 'QA_PASSED', 'QA_TESTING', 'READY_FOR_RELEASE', 'Priya Patel (QA Engineer) passed QA for SPR-102 (QA Testing -> Ready for Release).', null, iso(-6 * HOUR_MS)],
    // SPR-103 progression (stuck in QA > 24h)
    ['log_13', 'tkt_103', 'usr_student_aarav', 'BACKEND_DEV', 'WORK_STARTED', 'TODO', 'IN_PROGRESS', 'Aarav Sharma started work on SPR-103 (To Do -> In Progress).', null, iso(-2.6 * DAY_MS)],
    ['log_14', 'tkt_103', 'usr_student_aarav', 'BACKEND_DEV', 'PR_SUBMITTED', 'IN_PROGRESS', 'CODE_REVIEW', 'Aarav Sharma submitted PR for SPR-103 (In Progress -> Code Review).', JSON.stringify({ prLink: 'https://github.com/acme-corp/billing-portal/pull/421' }), iso(-38 * HOUR_MS)],
    ['log_15', 'tkt_103', 'usr_student_liam', 'TECH_LEAD', 'PR_APPROVED', 'CODE_REVIEW', 'QA_TESTING', "Liam O'Connor (Tech Lead) approved PR for SPR-103 (Code Review -> QA Testing).", null, iso(-31 * HOUR_MS)],
    // SPR-104 progression
    ['log_16', 'tkt_104', 'usr_student_maya', 'FRONTEND_DEV', 'WORK_STARTED', 'TODO', 'IN_PROGRESS', 'Maya Lin started work on SPR-104 (To Do -> In Progress).', null, iso(-18 * HOUR_MS)],
    ['log_17', 'tkt_104', 'usr_student_maya', 'FRONTEND_DEV', 'PR_SUBMITTED', 'IN_PROGRESS', 'CODE_REVIEW', 'Maya Lin submitted PR for SPR-104 (In Progress -> Code Review).', JSON.stringify({ prLink: 'https://github.com/acme-corp/billing-portal/pull/425' }), iso(-4 * HOUR_MS)],
    // SPR-105 progression + QA rejection
    ['log_18', 'tkt_105', 'usr_student_aarav', 'BACKEND_DEV', 'WORK_STARTED', 'TODO', 'IN_PROGRESS', 'Aarav Sharma started work on SPR-105 (To Do -> In Progress).', null, iso(-2.2 * DAY_MS)],
    ['log_19', 'tkt_105', 'usr_student_aarav', 'BACKEND_DEV', 'PR_SUBMITTED', 'IN_PROGRESS', 'CODE_REVIEW', 'Aarav Sharma submitted PR for SPR-105 (In Progress -> Code Review).', JSON.stringify({ prLink: 'https://github.com/acme-corp/billing-portal/pull/422' }), iso(-28 * HOUR_MS)],
    ['log_20', 'tkt_105', 'usr_student_liam', 'TECH_LEAD', 'PR_APPROVED', 'CODE_REVIEW', 'QA_TESTING', "Liam O'Connor (Tech Lead) approved PR for SPR-105 (Code Review -> QA Testing).", null, iso(-16 * HOUR_MS)],
    [
      'log_21',
      'tkt_105',
      'usr_student_priya',
      'QA_ENGINEER',
      'QA_REJECTED',
      'QA_TESTING',
      'IN_PROGRESS',
      'Priya Patel (QA Engineer) rejected SPR-105 back to In Progress.',
      JSON.stringify({
        stepsToReproduce: 'Create invoice with 3 items at $3.33 each with 8.25% tax and currency=JPY.',
        expectedVsActual: 'Expected JPY subtotal 1000 to stay integer without decimal shift; actual multiplied by 100 producing 100000.',
      }),
      iso(-5 * HOUR_MS),
    ],
  ];

  for (const l of logs) {
    insertLog.run(l[0], roomId, l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8], l[9]);
  }

  ensureLiveRoomGuidedMission(
    db,
    roomId,
    'Acme Billing Portal — Payments v2',
    'Build multi-currency invoice exports, idempotent Stripe charge handling, tax jurisdiction rounding, and webhook signature verification with strict production release gates.'
  );
  seedDemoGamification(db);
  ensureDemoRoomBlueprintBackfill(db);
  seedSeededTicketWorkspaces(db);
}

function seedDemoGamification(db: DatabaseSync): void {
  const today = new Date().toISOString().slice(0, 10);
  const presets: {
    id: string;
    total: number;
    be: number;
    fe: number;
    tl: number;
    qa: number;
    doXp: number;
    streak: number;
    ftr: number;
    bugs: number;
  }[] = [
    { id: 'usr_student_aarav', total: 340, be: 220, fe: 0, tl: 0, qa: 0, doXp: 120, streak: 5, ftr: 1, bugs: 0 },
    { id: 'usr_student_maya', total: 390, be: 140, fe: 250, tl: 0, qa: 0, doXp: 0, streak: 6, ftr: 2, bugs: 0 },
    { id: 'usr_student_liam', total: 310, be: 0, fe: 40, tl: 270, qa: 0, doXp: 0, streak: 4, ftr: 0, bugs: 1 },
    { id: 'usr_student_priya', total: 325, be: 0, fe: 0, tl: 115, qa: 210, doXp: 0, streak: 5, ftr: 1, bugs: 2 },
    { id: 'usr_student_noah', total: 195, be: 0, fe: 0, tl: 0, qa: 145, doXp: 50, streak: 3, ftr: 1, bugs: 0 },
  ];

  const upd = db.prepare(
    `UPDATE users
     SET xp_total = ?, xp_backend = ?, xp_frontend = ?, xp_tech_lead = ?, xp_qa = ?, xp_devops = ?,
         streak_days = ?, last_activity_date = ?, first_time_right_count = ?, bugs_caught_count = ?
     WHERE id = ?`
  );
  for (const p of presets) {
    upd.run(p.total, p.be, p.fe, p.tl, p.qa, p.doXp, p.streak, today, p.ftr, p.bugs, p.id);
  }
}
