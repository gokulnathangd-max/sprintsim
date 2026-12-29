import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import { setDbForTesting } from '../src/db.ts';
import { createApp } from '../src/index.ts';
import { buildUpstreamPath, vscodeManager } from '../src/services/vscodeManager.ts';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';

class CookieClient {
  private cookies = new Map<string, string>();
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  async request(method: string, path: string, body?: unknown): Promise<{ status: number; data: any }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.cookies.size > 0) {
      headers['Cookie'] = Array.from(this.cookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const setCookie = res.headers.getSetCookie?.() || [];
    for (const raw of setCookie) {
      const [pair] = raw.split(';');
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const k = pair.slice(0, eqIdx).trim();
        const v = pair.slice(eqIdx + 1).trim();
        if (v === '') this.cookies.delete(k);
        else this.cookies.set(k, v);
      }
    }

    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }
}

describe('SprintSim End-to-End API & State Machine Enforcement', () => {
  let server: http.Server;
  let baseUrl: string;
  let db: DatabaseSync;

  before(async () => {
    process.env.SPRINTSIM_SEED_DEMO = 'true';
    db = new DatabaseSync(':memory:');
    setDbForTesting(db);
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('loads pre-seeded demo data with 6 tickets across all stages, 1 stuck > 24h, and 1 QA-rejected ticket', async () => {
    const mentor = new CookieClient(baseUrl);
    const loginRes = await mentor.request('POST', '/api/auth/login', {
      email: 'elena.vance@sprintsim.io',
      password: 'Password123!',
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.accountType, 'MENTOR');

    const roomsRes = await mentor.request('GET', '/api/rooms');
    assert.equal(roomsRes.status, 200);
    assert.equal(roomsRes.data.rooms.length, 1);
    assert.equal(roomsRes.data.rooms[0].inviteCode, 'ACM204');
    assert.equal(roomsRes.data.rooms[0].stuckCount, 1);

    const detailRes = await mentor.request('GET', '/api/rooms/room_acme_billing');
    assert.equal(detailRes.status, 200);
    const tickets = detailRes.data.tickets;
    assert.equal(tickets.length, 6);
    assert.ok(tickets.some((t: any) => t.isStuck === true && t.stage === 'QA_TESTING'));
    assert.ok(tickets.some((t: any) => t.wasRejected === true && t.lastRejectionType === 'QA_TESTING'));
    assert.ok(tickets.some((t: any) => t.isLocked === true && t.stage === 'DONE'));
  });

  it('enforces full lifecycle, role gates, no-self-approval carryover after rotation, and badge verification', async () => {
    const mentor = new CookieClient(baseUrl);
    const devA = new CookieClient(baseUrl);
    const devB = new CookieClient(baseUrl);
    const lead = new CookieClient(baseUrl);
    const qa = new CookieClient(baseUrl);
    const devops = new CookieClient(baseUrl);
    const lateStudent = new CookieClient(baseUrl);

    await mentor.request('POST', '/api/auth/signup', {
      name: 'Mentor Test',
      email: 'mentor.test@acme.io',
      password: 'Password123!',
      accountType: 'MENTOR',
    });

    const signupStudent = async (client: CookieClient, name: string, email: string) => {
      const r = await client.request('POST', '/api/auth/signup', {
        name,
        email,
        password: 'Password123!',
        accountType: 'STUDENT',
      });
      return r.data.user.id as string;
    };

    const devAId = await signupStudent(devA, 'Dev A', 'deva@acme.io');
    const devBId = await signupStudent(devB, 'Dev B', 'devb@acme.io');
    const leadId = await signupStudent(lead, 'Lead C', 'leadc@acme.io');
    const qaId = await signupStudent(qa, 'QA D', 'qad@acme.io');
    const devopsId = await signupStudent(devops, 'DevOps E', 'devopse@acme.io');
    await signupStudent(lateStudent, 'Late Student', 'late@acme.io');

    // 1. Mentor creates room
    const createRoom = await mentor.request('POST', '/api/rooms', {
      name: 'Ledger Engine Sprint',
      scope: 'Build immutable double-entry ledger with strict release gating.',
      durationDays: 15,
    });
    assert.equal(createRoom.status, 201);
    const { id: roomId, inviteCode } = createRoom.data.room;
    assert.match(inviteCode, /^[A-Z0-9]{6}$/);

    // 2. Students join lobby
    for (const c of [devA, devB, lead, qa, devops]) {
      const j = await c.request('POST', '/api/rooms/join', { inviteCode });
      assert.equal(j.status, 201);
    }

    // Mentor assigns starting roles
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, { userId: devAId, role: 'BACKEND_DEV' });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, { userId: devBId, role: 'FRONTEND_DEV' });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, { userId: leadId, role: 'TECH_LEAD' });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, { userId: qaId, role: 'QA_ENGINEER' });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, { userId: devopsId, role: 'DEVOPS_ENGINEER' });

    // Create 2 tickets
    const t1Res = await mentor.request('POST', `/api/rooms/${roomId}/tickets`, {
      title: 'Double-Entry Ledger Transfer',
      userStory: 'As a finance system, I need atomic debit/credit ledger entries.',
      acceptanceCriteria: '- Debit equals credit\n- Atomic transaction rollback on error',
      priority: 'HIGH',
      roleTrack: 'BACKEND_DEV',
      assigneeId: devAId,
    });
    assert.equal(t1Res.status, 201);
    const t1Id = t1Res.data.ticketId;

    const t2Res = await mentor.request('POST', `/api/rooms/${roomId}/tickets`, {
      title: 'Ledger Export Filter UI',
      userStory: 'As an auditor, I want date filters on the ledger view.',
      acceptanceCriteria: '- Date range validated\n- Accessible table controls',
      priority: 'MEDIUM',
      roleTrack: 'FRONTEND_DEV',
      assigneeId: devBId,
    });
    assert.equal(t2Res.status, 201);
    const t2Id = t2Res.data.ticketId;

    // 3. Mentor starts workflow -> Lobby locks
    const startRes = await mentor.request('POST', `/api/rooms/${roomId}/start`);
    assert.equal(startRes.status, 200);

    // Late student CAN now join after workflow started (LOBBY restriction removed)
    const lateJoin = await lateStudent.request('POST', '/api/rooms/join', { inviteCode });
    assert.equal(lateJoin.status, 201);

    // 4. Test state-machine & role gates on Ticket 1
    // QA cannot start work
    const badStart = await qa.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'START_WORK',
    });
    assert.equal(badStart.status, 403);

    // Dev A starts work
    const goodStart = await devA.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'START_WORK',
    });
    assert.equal(goodStart.status, 200);

    // Dev A cannot submit without valid PR link + 2-line summary
    const badPr = await devA.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'SUBMIT_FOR_REVIEW',
      prLink: 'not-a-url',
      prSummary: 'Single line only',
    });
    assert.equal(badPr.status, 400);

    const goodPr = await devA.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'SUBMIT_FOR_REVIEW',
      prLink: 'https://github.com/acme/ledger/pull/1',
      prSummary: 'Line 1: Added atomic debit/credit ledger posting.\nLine 2: Added unit test for rollback on insufficient funds.',
    });
    assert.equal(goodPr.status, 200);

    // Dev A cannot approve own PR
    const devApprove = await devA.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'APPROVE_PR',
    });
    assert.equal(devApprove.status, 403);

    // Tech Lead cannot request changes without comment
    const emptyReject = await lead.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'REQUEST_CHANGES',
      reviewComment: '',
    });
    assert.equal(emptyReject.status, 400);

    // Tech Lead approves PR -> QA Testing
    const leadApprove = await lead.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'APPROVE_PR',
    });
    assert.equal(leadApprove.status, 200);

    // QA cannot reject without Steps to Reproduce & Expected vs Actual
    const badQaReject = await qa.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'REJECT_QA',
      stepsToReproduce: 'Tested it',
      expectedVsActual: '',
    });
    assert.equal(badQaReject.status, 400);

    // QA passes Ticket 1 -> Ready for Release
    const qaPass = await qa.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'PASS_QA',
    });
    assert.equal(qaPass.status, 200);

    // DevOps cannot close without all 3 checklist items
    const badDeploy = await devops.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'DEPLOY_CLOSE',
      checklist: { ciPassing: true, envVerified: false, rollbackReady: true },
    });
    assert.equal(badDeploy.status, 400);

    // DevOps deploys & closes Ticket 1 -> Done (Locked)
    const goodDeploy = await devops.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'DEPLOY_CLOSE',
      checklist: { ciPassing: true, envVerified: true, rollbackReady: true },
      releaseNotes: 'Shipped ledger v1.0.0',
    });
    assert.equal(goodDeploy.status, 200);

    // Locked ticket rejects Mentor Force Override and edits
    const overrideLocked = await mentor.request('POST', `/api/rooms/${roomId}/tickets/${t1Id}/transition`, {
      action: 'FORCE_OVERRIDE',
      targetStage: 'IN_PROGRESS',
      reason: 'Testing lock',
    });
    assert.equal(overrideLocked.status, 403);

    // 5. Test NO SELF-APPROVAL CARRYOVER after Role Rotation on Ticket 2
    await devB.request('POST', `/api/rooms/${roomId}/tickets/${t2Id}/transition`, { action: 'START_WORK' });
    await devB.request('POST', `/api/rooms/${roomId}/tickets/${t2Id}/transition`, {
      action: 'SUBMIT_FOR_REVIEW',
      prLink: 'https://github.com/acme/ledger/pull/2',
      prSummary: 'Line 1: Built date range filter component.\nLine 2: Added validation and keyboard focus management.',
    });

    // Mentor shifts team rotation -> Dev B (FRONTEND_DEV) rotates to TECH_LEAD!
    const rotateRes = await mentor.request('POST', `/api/rooms/${roomId}/rotate`, {
      note: 'Day 6 Rotation',
    });
    assert.equal(rotateRes.status, 200);

    // Verify Dev B is now TECH_LEAD AND Ticket 2 is flagged needsReassignment
    const afterRotate = await mentor.request('GET', `/api/rooms/${roomId}`);
    const devBMember = afterRotate.data.members.find((m: any) => m.userId === devBId);
    assert.equal(devBMember.currentRole, 'TECH_LEAD');
    const t2After = afterRotate.data.tickets.find((t: any) => t.id === t2Id);
    assert.equal(t2After.needsReassignment, true);

    // CRITICAL: Dev B (now TECH_LEAD) MUST BE BLOCKED from approving Ticket 2 (they are originalAuthorId)
    const selfApproveAfterRotate = await devB.request(
      'POST',
      `/api/rooms/${roomId}/tickets/${t2Id}/transition`,
      { action: 'APPROVE_PR' }
    );
    assert.equal(selfApproveAfterRotate.status, 403);
    assert.match(selfApproveAfterRotate.data.error, /original author/i);

    // Mentor can Force Override Ticket 2 to QA_TESTING
    const overrideRes = await mentor.request('POST', `/api/rooms/${roomId}/tickets/${t2Id}/transition`, {
      action: 'FORCE_OVERRIDE',
      targetStage: 'QA_TESTING',
      reason: 'Original author rotated to Tech Lead; Mentor reviewed PR directly.',
    });
    assert.equal(overrideRes.status, 200);

    // 6. Badge verification: Student with 0 handoffs (devops after rotation? Wait devops closed t1! Let's check lead or devA)
    const badgeRes = await mentor.request('POST', `/api/rooms/${roomId}/badges`, {
      studentId: devAId,
      badgeType: 'FULL_LIFECYCLE',
      mentorNote: 'Strong atomic transaction work.',
    });
    assert.equal(badgeRes.status, 201);
    const { verificationId } = badgeRes.data;

    // Public verification endpoint (unauthenticated client)
    const anon = new CookieClient(baseUrl);
    const verifyRes = await anon.request('GET', `/api/verify/${verificationId}`);
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.badge.studentName, 'Dev A');
    assert.equal(verifyRes.data.badge.statsSummary.prsSubmitted, 1);
  });

  it('enforces Guided Learning Paths, sequential task unlocking, proof-of-work flags, XP/ranks, and public profiles', async () => {
    const student = new CookieClient(baseUrl);
    const signup = await student.request('POST', '/api/auth/signup', {
      name: 'Solo Learner',
      email: 'solo@sprintsim.io',
      password: 'Password123!',
      accountType: 'STUDENT',
    });
    assert.equal(signup.status, 201);
    const userId = signup.data.user.id;
    assert.equal(signup.data.user.rank.rank, 'Intern');

    const pathsRes = await student.request('GET', '/api/paths');
    assert.equal(pathsRes.status, 200);
    assert.equal(pathsRes.data.paths.length, 4);

    // Inspect Backend Path Room 1
    const roomRes = await student.request('GET', '/api/guided-rooms/gr_backend_1');
    assert.equal(roomRes.status, 200);
    assert.equal(roomRes.data.tasks.length, 5);
    assert.equal(roomRes.data.tasks[0].unlocked, true);
    assert.equal(roomRes.data.tasks[1].unlocked, false);

    // Cannot skip ahead to Task 2 before Task 1
    const skipRes = await student.request('POST', '/api/guided-rooms/gr_backend_1/tasks/gt_be1_2/submit', {
      flag: 'SPR{missing_payload_hash_check}',
    });
    assert.equal(skipRes.status, 403);

    // Task 1 requires keyword '409'
    const badT1 = await student.request('POST', '/api/guided-rooms/gr_backend_1/tasks/gt_be1_1/submit', {
      answer: 'Acknowledged',
    });
    assert.equal(badT1.status, 400);

    const okT1 = await student.request('POST', '/api/guided-rooms/gr_backend_1/tasks/gt_be1_1/submit', {
      answer: 'Confirmed HTTP 409 Conflict requirement',
    });
    assert.equal(okT1.status, 200);
    assert.equal(okT1.data.xpAwarded, 40);
    assert.equal(okT1.data.streakDays, 1);

    // Task 2 rejects wrong flag, accepts exact flag
    const badFlag = await student.request('POST', '/api/guided-rooms/gr_backend_1/tasks/gt_be1_2/submit', {
      flag: 'SPR{wrong}',
    });
    assert.equal(badFlag.status, 400);

    const okT2 = await student.request('POST', '/api/guided-rooms/gr_backend_1/tasks/gt_be1_2/submit', {
      flag: 'SPR{missing_payload_hash_check}',
    });
    assert.equal(okT2.status, 200);

    // Task 3 PR URL + 2 lines
    const okT3 = await student.request('POST', '/api/guided-rooms/gr_backend_1/tasks/gt_be1_3/submit', {
      prLink: 'https://github.com/fintech/checkout/pull/99',
      prSummary: 'Line 1: Added SHA-256 payload check.\nLine 2: Added 409 conflict integration tests.',
    });
    assert.equal(okT3.status, 200);

    // Task 4 QA rejection response
    const okT4 = await student.request('POST', '/api/guided-rooms/gr_backend_1/tasks/gt_be1_4/submit', {
      comment: 'Fixed zero-decimal JPY handling in minor unit converter and added regression test.',
    });
    assert.equal(okT4.status, 200);

    // Task 5 Release flag -> completes Room 1 (+100 bonus XP)
    const okT5 = await student.request('POST', '/api/guided-rooms/gr_backend_1/tasks/gt_be1_5/submit', {
      flag: 'SPR{idempotency_409_verified}',
    });
    assert.equal(okT5.status, 200);
    assert.equal(okT5.data.roomCompleted, true);
    assert.equal(okT5.data.xpTotal, 350); // 40+50+60+50+50 + 100 bonus
    assert.equal(okT5.data.rank.rank, 'Junior Engineer'); // >= 300 XP

    // Public profile endpoint works unauthenticated
    const anon = new CookieClient(baseUrl);
    const profRes = await anon.request('GET', `/api/profile/${userId}`);
    assert.equal(profRes.status, 200);
    assert.equal(profRes.data.profile.name, 'Solo Learner');
    assert.equal(profRes.data.profile.xpTotal, 350);
    assert.equal(profRes.data.profile.rank.rank, 'Junior Engineer');
    assert.equal(profRes.data.profile.completedGuidedRooms, 1);
  });

  it('supports In-Website Split-Screen Ticket Workspace: role playbooks, file edits, internal PR snapshots, and inline review comments', async () => {
    const aarav = new CookieClient(baseUrl);
    const liam = new CookieClient(baseUrl);
    const maya = new CookieClient(baseUrl);
    const mentor = new CookieClient(baseUrl);

    await aarav.request('POST', '/api/auth/login', {
      email: 'aarav.sharma@sprintsim.io',
      password: 'Password123!',
    });
    await liam.request('POST', '/api/auth/login', {
      email: 'liam.oconnor@sprintsim.io',
      password: 'Password123!',
    });
    await maya.request('POST', '/api/auth/login', {
      email: 'maya.lin@sprintsim.io',
      password: 'Password123!',
    });
    await mentor.request('POST', '/api/auth/login', {
      email: 'elena.vance@sprintsim.io',
      password: 'Password123!',
    });

    // 1. Fetch seeded workspace for SPR-105 (IN_PROGRESS, assigned to Aarav BACKEND_DEV)
    const wsAarav = await aarav.request('GET', '/api/tickets/tkt_105/workspace');
    assert.equal(wsAarav.status, 200);
    assert.equal(wsAarav.data.activeRole, 'BACKEND_DEV');
    assert.equal(wsAarav.data.playbook.roleType, 'BACKEND_DEV');
    assert.equal(wsAarav.data.canEditFiles, true);
    assert.ok(wsAarav.data.files.length >= 1);

    const currencyFile =
      wsAarav.data.files.find((f: any) => f.filePath === 'server/services/currency.ts') || wsAarav.data.files[0];
    const fileId = currencyFile.id;

    // 2. Wrong role (Maya FRONTEND_DEV) cannot edit Aarav's file
    const badEdit = await maya.request('PUT', `/api/tickets/tkt_105/workspace/files/${fileId}`, {
      content: '// unauthorized edit',
    });
    assert.equal(badEdit.status, 403);

    // Aarav edits file cleanly and toggles step progress
    const updatedCode = `const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW']);\nexport function toMinorUnits(amount: number, currency: string): number {\n  return ZERO_DECIMAL_CURRENCIES.has(currency) ? Math.round(amount) : Math.round(amount * 100);\n}\nexport function roundHalfEven(value: number): number {\n  const floor = Math.floor(value);\n  const frac = value - floor;\n  if (Math.abs(frac - 0.5) < 1e-9) return floor % 2 === 0 ? floor : floor + 1;\n  return Math.round(value);\n}\n`;
    const goodEdit = await aarav.request('PUT', `/api/tickets/tkt_105/workspace/files/${fileId}`, {
      content: updatedCode,
    });
    assert.equal(goodEdit.status, 200);

    const quickCheck = await aarav.request('POST', '/api/tickets/tkt_105/workspace/quick-check');
    assert.equal(quickCheck.status, 200);
    assert.equal(quickCheck.data.allPassed, true);

    const toggleStep = await aarav.request('POST', '/api/tickets/tkt_105/workspace/steps/toggle', {
      roleType: 'BACKEND_DEV',
      stepId: 'step_1',
      completed: true,
    });
    assert.equal(toggleStep.status, 200);
    assert.equal(toggleStep.data.completed, true);

    // 3. Submit for Review using internal workspace snapshot (no external URL required)
    const submitRes = await aarav.request('POST', '/api/rooms/room_acme_billing/tickets/tkt_105/transition', {
      action: 'SUBMIT_FOR_REVIEW',
      useInternalSnapshot: true,
      prSummary: 'Line 1: Fixed JPY zero-decimal minor-unit conversion.\nLine 2: Implemented IEEE 754 round-half-to-even.',
    });
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.data.nextStage, 'CODE_REVIEW');
    assert.ok(submitRes.data.snapshotId);

    // 4. Liam (TECH_LEAD) sees TECH_LEAD playbook and can add inline review comment on snapshot
    const wsLiam = await liam.request('GET', '/api/tickets/tkt_105/workspace');
    assert.equal(wsLiam.status, 200);
    assert.equal(wsLiam.data.activeRole, 'TECH_LEAD');
    assert.equal(wsLiam.data.playbook.roleType, 'TECH_LEAD');
    assert.equal(wsLiam.data.canReviewInline, true);
    assert.ok(wsLiam.data.latestSnapshot);
    assert.match(wsLiam.data.latestSnapshot.diff[0].after, /ZERO_DECIMAL_CURRENCIES/);

    const addComment = await liam.request('POST', '/api/tickets/tkt_105/workspace/review-comments', {
      snapshotId: wsLiam.data.latestSnapshot.id,
      filePath: currencyFile.filePath,
      lineNumber: 3,
      comment: 'Clean zero-decimal guard for JPY and KRW.',
    });
    assert.equal(addComment.status, 201);

    // 5. Rotate Aarav (original author of SPR-105) to TECH_LEAD -> still blocked from inline review & self-approval!
    await mentor.request('POST', '/api/rooms/room_acme_billing/assign-role', {
      userId: 'usr_student_aarav',
      role: 'TECH_LEAD',
    });

    const aaravSelfComment = await aarav.request('POST', '/api/tickets/tkt_105/workspace/review-comments', {
      snapshotId: wsLiam.data.latestSnapshot.id,
      filePath: currencyFile.filePath,
      lineNumber: 3,
      comment: 'Looks good to me!',
    });
    assert.equal(aaravSelfComment.status, 403);

    const aaravSelfApprove = await aarav.request('POST', '/api/rooms/room_acme_billing/tickets/tkt_105/transition', {
      action: 'APPROVE_PR',
    });
    assert.equal(aaravSelfApprove.status, 403);
  });

  it('seeds shared room repo from project blueprint, enforces role-scoped writes, runs real quick-checks & flag proofs, and completes full SDLC handoff', async () => {
    const mentor = new CookieClient(baseUrl);
    const dev = new CookieClient(baseUrl);
    const lead = new CookieClient(baseUrl);
    const qa = new CookieClient(baseUrl);
    const devops = new CookieClient(baseUrl);

    await mentor.request('POST', '/api/auth/login', {
      email: 'elena.vance@sprintsim.io',
      password: 'Password123!',
    });
    await dev.request('POST', '/api/auth/login', {
      email: 'aarav.sharma@sprintsim.io',
      password: 'Password123!',
    });
    await lead.request('POST', '/api/auth/login', {
      email: 'liam.oconnor@sprintsim.io',
      password: 'Password123!',
    });
    await qa.request('POST', '/api/auth/login', {
      email: 'priya.patel@sprintsim.io',
      password: 'Password123!',
    });
    await devops.request('POST', '/api/auth/login', {
      email: 'noah.kim@sprintsim.io',
      password: 'Password123!',
    });

    // 1. Blueprint catalog & room creation with blueprintId seeds 6 shared room_files + 3 tickets
    const bpRes = await mentor.request('GET', '/api/rooms/blueprints');
    assert.equal(bpRes.status, 200);
    assert.ok(bpRes.data.blueprints.some((b: any) => b.id === 'bp_billing_portal_v2'));

    const createRoom = await mentor.request('POST', '/api/rooms', {
      name: 'Blueprint Career Lab Room',
      scope: 'Full-stack billing portal blueprint validation',
      durationDays: 15,
      blueprintId: 'bp_billing_portal_v2',
    });
    assert.equal(createRoom.status, 201);
    const roomId = createRoom.data.room.id;
    const inviteCode = createRoom.data.room.inviteCode;

    for (const c of [dev, lead, qa, devops]) {
      const jr = await c.request('POST', '/api/rooms/join', { inviteCode });
      assert.equal(jr.status, 201);
    }

    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, {
      userId: 'usr_student_aarav',
      role: 'BACKEND_DEV',
    });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, {
      userId: 'usr_student_liam',
      role: 'TECH_LEAD',
    });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, {
      userId: 'usr_student_priya',
      role: 'QA_ENGINEER',
    });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, {
      userId: 'usr_student_noah',
      role: 'DEVOPS_ENGINEER',
    });
    await mentor.request('POST', `/api/rooms/${roomId}/start`);

    const roomDetail = await mentor.request('GET', `/api/rooms/${roomId}`);
    assert.equal(roomDetail.status, 200);
    assert.equal(roomDetail.data.roomFiles.length, 6);
    assert.equal(roomDetail.data.tickets.length, 3);

    const paymentsTicket = roomDetail.data.tickets.find((t: any) =>
      (t.targetFiles || []).includes('server/routes/payments.ts')
    );
    assert.ok(paymentsTicket);

    await mentor.request('PATCH', `/api/rooms/${roomId}/tickets/${paymentsTicket.id}`, {
      assigneeId: 'usr_student_aarav',
    });

    // Dev starts work
    const startRes = await dev.request('POST', `/api/rooms/${roomId}/tickets/${paymentsTicket.id}/transition`, {
      action: 'START_WORK',
    });
    assert.equal(startRes.status, 200);

    // 2. Role-scoped permissions on shared room_files
    const wsDev = await dev.request('GET', `/api/tickets/${paymentsTicket.id}/workspace`);
    assert.equal(wsDev.status, 200);
    assert.equal(wsDev.data.room.isSharedRepo, true);
    assert.equal(wsDev.data.files.length, 6);

    const paymentsFile = wsDev.data.files.find((f: any) => f.filePath === 'server/routes/payments.ts');
    const checkoutFile = wsDev.data.files.find((f: any) => f.filePath === 'src/components/CheckoutForm.tsx');
    assert.equal(paymentsFile.editableByMe, true);
    assert.equal(checkoutFile.editableByMe, false);

    // BACKEND_DEV gets 403 trying to overwrite FRONTEND_DEV file
    const crossScopeEdit = await dev.request('PUT', `/api/tickets/${paymentsTicket.id}/workspace/files/${checkoutFile.id}`, {
      content: '// should be blocked',
    });
    assert.equal(crossScopeEdit.status, 403);

    // 3. Real Quick-Check initially fails on unpatched server/routes/payments.ts
    const failCheck = await dev.request('POST', `/api/tickets/${paymentsTicket.id}/workspace/quick-check`);
    assert.equal(failCheck.status, 200);
    assert.equal(failCheck.data.allPassed, false);

    // Patch payments.ts: remove /api/v1/legacy-status and validate amount <= 0 -> HTTP 400
    const fixedPayments = `import { Router } from 'express';
export const paymentsRouter = Router();

paymentsRouter.post('/api/v2/payments/charge', (req, res) => {
  const { amount, currency } = req.body;
  if (typeof amount !== 'number' || amount <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than zero' });
  }
  return res.status(200).json({ ok: true, charged: amount, currency });
});
`;
    const savePay = await dev.request('PUT', `/api/tickets/${paymentsTicket.id}/workspace/files/${paymentsFile.id}`, {
      content: fixedPayments,
    });
    assert.equal(savePay.status, 200);

    const passCheck = await dev.request('POST', `/api/tickets/${paymentsTicket.id}/workspace/quick-check`);
    assert.equal(passCheck.status, 200);
    assert.equal(passCheck.data.allPassed, true);

    // 4. Verify Flag Proof-of-Work
    const badFlag = await dev.request('POST', `/api/tickets/${paymentsTicket.id}/workspace/steps/verify-flag`, {
      roleType: 'BACKEND_DEV',
      stepId: 'step_3',
      flag: 'SPR{wrong_flag}',
    });
    assert.equal(badFlag.status, 400);

    const goodFlag = await dev.request('POST', `/api/tickets/${paymentsTicket.id}/workspace/steps/verify-flag`, {
      roleType: 'BACKEND_DEV',
      stepId: 'step_3',
      flag: 'SPR{payments_v2_validated}',
    });
    assert.equal(goodFlag.status, 200);
    assert.equal(goodFlag.data.verified, true);

    // 5. Full Cross-Role SDLC Handoff: Backend -> Tech Lead -> QA -> DevOps (DONE)
    const subPr = await dev.request('POST', `/api/rooms/${roomId}/tickets/${paymentsTicket.id}/transition`, {
      action: 'SUBMIT_FOR_REVIEW',
      useInternalSnapshot: true,
      prSummary: 'Line 1: Removed deprecated /api/v1/legacy-status route.\nLine 2: Added amount <= 0 HTTP 400 guard.',
    });
    assert.equal(subPr.status, 200);
    assert.equal(subPr.data.nextStage, 'CODE_REVIEW');

    const appPr = await lead.request('POST', `/api/rooms/${roomId}/tickets/${paymentsTicket.id}/transition`, {
      action: 'APPROVE_PR',
    });
    assert.equal(appPr.status, 200);
    assert.equal(appPr.data.nextStage, 'QA_TESTING');

    const passQa = await qa.request('POST', `/api/rooms/${roomId}/tickets/${paymentsTicket.id}/transition`, {
      action: 'PASS_QA',
    });
    assert.equal(passQa.status, 200);
    assert.equal(passQa.data.nextStage, 'READY_FOR_RELEASE');

    const deployClose = await devops.request('POST', `/api/rooms/${roomId}/tickets/${paymentsTicket.id}/transition`, {
      action: 'DEPLOY_CLOSE',
      checklist: { ciPassing: true, envVerified: true, rollbackReady: true },
      releaseNotes: 'Deployed billing portal v2 validated charge route.',
    });
    assert.equal(deployClose.status, 200);
    assert.equal(deployClose.data.nextStage, 'DONE');

    const finalWs = await dev.request('GET', `/api/tickets/${paymentsTicket.id}/workspace`);
    assert.equal(finalWs.status, 200);
    assert.equal(finalWs.data.ticket.isLocked, true);
  });

  it('allows original author in a solo-student room to review and approve their own PR after rotating to Tech Lead', async () => {
    const mentor = new CookieClient(baseUrl);
    const solo = new CookieClient(baseUrl);

    await mentor.request('POST', '/api/auth/login', {
      email: 'elena.vance@sprintsim.io',
      password: 'Password123!',
    });
    const soloSignup = await solo.request('POST', '/api/auth/signup', {
      name: 'Solo Student',
      email: `solo-${Date.now()}@sprintsim.io`,
      password: 'Password123!',
      accountType: 'STUDENT',
    });
    assert.equal(soloSignup.status, 201);
    const soloId = soloSignup.data.user.id;

    const createRoom = await mentor.request('POST', '/api/rooms', {
      name: 'Solo Rotation Room',
      scope: 'One student rotating across every SDLC role',
      durationDays: 15,
      blueprintId: 'bp_billing_portal_v2',
    });
    assert.equal(createRoom.status, 201);
    const roomId = createRoom.data.room.id;

    await solo.request('POST', '/api/rooms/join', { inviteCode: createRoom.data.room.inviteCode });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, {
      userId: soloId,
      role: 'BACKEND_DEV',
    });
    await mentor.request('POST', `/api/rooms/${roomId}/start`);

    const roomDetail = await mentor.request('GET', `/api/rooms/${roomId}`);
    const tkt = roomDetail.data.tickets[0];

    await solo.request('POST', `/api/rooms/${roomId}/tickets/${tkt.id}/transition`, {
      action: 'START_WORK',
    });
    const submitPr = await solo.request('POST', `/api/rooms/${roomId}/tickets/${tkt.id}/transition`, {
      action: 'SUBMIT_FOR_REVIEW',
      useInternalSnapshot: true,
      prSummary: 'Line 1: Completed backend updates.\nLine 2: Ready for solo Tech Lead review.',
    });
    assert.equal(submitPr.status, 200);
    assert.equal(submitPr.data.nextStage, 'CODE_REVIEW');

    // Rotate sole student to TECH_LEAD
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, {
      userId: soloId,
      role: 'TECH_LEAD',
    });

    const wsLead = await solo.request('GET', `/api/tickets/${tkt.id}/workspace`);
    assert.equal(wsLead.status, 200);
    assert.equal(wsLead.data.room.isSoloStudentRoom, true);
    assert.equal(wsLead.data.canReviewInline, true);
    assert.equal(wsLead.data.ticket.permissions.APPROVE_PR.allowed, true);

    const inlineComment = await solo.request('POST', `/api/tickets/${tkt.id}/workspace/review-comments`, {
      snapshotId: wsLead.data.latestSnapshot.id,
      filePath: wsLead.data.files[0].filePath,
      lineNumber: 1,
      comment: 'Verified self-review checklist in solo mode.',
    });
    assert.equal(inlineComment.status, 201);

    const approveSelf = await solo.request('POST', `/api/rooms/${roomId}/tickets/${tkt.id}/transition`, {
      action: 'APPROVE_PR',
    });
    assert.equal(approveSelf.status, 200);
    assert.equal(approveSelf.data.nextStage, 'QA_TESTING');
  });

  it('supports CivicFlow AI 70% starter blueprint, 5-room synchronized Wave Mode, S1->S2->S3->S4->S5->S1 peer pairing, 15-task certification + CSV export, and wave-aware AI Assistant', async () => {
    const mentor = new CookieClient(baseUrl);
    await mentor.request('POST', '/api/auth/login', {
      email: 'elena.vance@sprintsim.io',
      password: 'Password123!',
    });

    // 1. Verify CivicFlow AI blueprint is cataloged with 8 starter files & 5 tasks
    const bpRes = await mentor.request('GET', '/api/rooms/blueprints');
    assert.equal(bpRes.status, 200);
    const civicBp = bpRes.data.blueprints.find((b: any) => b.id === 'bp_civicflow_ai');
    assert.ok(civicBp);
    assert.equal(civicBp.fileCount, 8);
    assert.equal(civicBp.ticketCount, 5);

    // 2. Create 5-room synchronized cohort batch
    const batchRes = await mentor.request('POST', '/api/rooms', {
      name: 'CivicFlow AI Batch 01',
      scope: 'Smart City Grievance Triage & Analytics Platform 15-day cohort',
      durationDays: 15,
      blueprintId: 'bp_civicflow_ai',
      waveMode: true,
      createCohortBatch: true,
      roomCount: 5,
    });
    assert.equal(batchRes.status, 201);
    assert.ok(batchRes.data.cohortId);
    assert.equal(batchRes.data.cohortRooms.length, 5);

    const cohortId = batchRes.data.cohortId;
    const room1 = batchRes.data.cohortRooms[0];
    const room2 = batchRes.data.cohortRooms[1];

    // 3. Create 5 students (S1..S5) and join Room 1
    const students: { client: CookieClient; id: string }[] = [];
    for (let i = 1; i <= 5; i++) {
      const c = new CookieClient(baseUrl);
      const su = await c.request('POST', '/api/auth/signup', {
        name: `Cohort Student ${i}`,
        email: `cohort-s${i}-${Date.now()}@sprintsim.io`,
        password: 'Password123!',
        accountType: 'STUDENT',
      });
      assert.equal(su.status, 201);
      const jr = await c.request('POST', '/api/rooms/join', { inviteCode: room1.inviteCode });
      assert.equal(jr.status, 201);
      await mentor.request('POST', `/api/rooms/${room1.id}/assign-role`, {
        userId: su.data.user.id,
        role: 'BACKEND_DEV',
      });
      students.push({ client: c, id: su.data.user.id });
    }
    await mentor.request('POST', `/api/rooms/${room1.id}/start`);

    // 4. Verify circular peer pairing S1 -> S2 -> S3 -> S4 -> S5 -> S1
    const roomDetail = await mentor.request('GET', `/api/rooms/${room1.id}`);
    assert.equal(roomDetail.status, 200);
    assert.equal(roomDetail.data.room.waveMode, true);
    assert.equal(roomDetail.data.roomFiles.length, 8);
    assert.equal(roomDetail.data.tickets.length, 5);
    assert.equal(roomDetail.data.members[0].peerReviewerId, students[1].id);
    assert.equal(roomDetail.data.members[4].peerReviewerId, students[0].id);

    const cfgTicket = roomDetail.data.tickets.find((t: any) => t.ticketKey === 'CFG-01');
    assert.ok(cfgTicket);

    // S1 starts CFG-01 and inspects workspace
    await mentor.request('PATCH', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}`, { assigneeId: students[0].id });
    const startCfg = await students[0].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'START_WORK',
    });
    assert.equal(startCfg.status, 200);

    const wsS1 = await students[0].client.request('GET', `/api/tickets/${cfgTicket.id}/workspace`);
    assert.equal(wsS1.status, 200);
    const guidelinesFile = wsS1.data.files.find((f: any) => f.filePath === 'GUIDELINES.md');
    const rawCsvFile = wsS1.data.files.find((f: any) => f.filePath === 'data/sample_grievances.csv');
    const routesFile = wsS1.data.files.find((f: any) => f.filePath === 'app/routes.py');

    // Read-only guidelines & raw CSV reject edits (403)
    const editGuidelines = await students[0].client.request(
      'PUT',
      `/api/tickets/${cfgTicket.id}/workspace/files/${guidelinesFile.id}`,
      { content: '# modified' }
    );
    assert.equal(editGuidelines.status, 403);
    const editCsv = await students[0].client.request(
      'PUT',
      `/api/tickets/${cfgTicket.id}/workspace/files/${rawCsvFile.id}`,
      { content: 'mutated' }
    );
    assert.equal(editCsv.status, 403);

    // Initial Python Quick Check fails on unpatched app/routes.py
    const failPy = await students[0].client.request('POST', `/api/tickets/${cfgTicket.id}/workspace/quick-check`);
    assert.equal(failPy.status, 200);
    assert.equal(failPy.data.allPassed, false);

    // Patch app/routes.py: remove /api/v1/legacy-tickets and add ward_id <= 0 + blank text 400 validation
    const fixedRoutesPy = `from datetime import datetime, timezone
from flask import Blueprint, jsonify, request

grievances_bp = Blueprint("grievances", __name__)
VALID_SEVERITIES = {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
TICKET_STORE = []

@grievances_bp.post("/api/v2/grievances")
def create_grievance():
    payload = request.get_json(silent=True) or {}
    text = str(payload.get("text") or "").strip()
    severity = str(payload.get("severity", "")).upper()
    ward_id = payload.get("ward_id")
    if not text:
        return jsonify({"error": "Blank text not allowed"}), 400
    if severity not in VALID_SEVERITIES:
        return jsonify({"error": "Invalid severity"}), 400
    if not isinstance(ward_id, int) or isinstance(ward_id, bool) or ward_id <= 0:
        return jsonify({"error": "ward_id <= 0 rejected"}), 400
    return jsonify({"ok": True, "verification_flag": "SPR{civicflow_api_validated}"}), 201
`;
    const saveRoutes = await students[0].client.request(
      'PUT',
      `/api/tickets/${cfgTicket.id}/workspace/files/${routesFile.id}`,
      { content: fixedRoutesPy }
    );
    assert.equal(saveRoutes.status, 200);

    const passPy = await students[0].client.request('POST', `/api/tickets/${cfgTicket.id}/workspace/quick-check`);
    assert.equal(passPy.status, 200);
    assert.equal(passPy.data.allPassed, true);

    // Submit PR -> Code Review
    const submitCfg = await students[0].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'SUBMIT_FOR_REVIEW',
      useInternalSnapshot: true,
      prSummary: 'Line 1: Added HTTP 400 guards for blank text, severity, and ward_id <= 0.\nLine 2: Removed deprecated /api/v1/legacy-tickets and passed Quick Check.',
    });
    assert.equal(submitCfg.status, 200);

    // S1 (original author) & S3 (wrong peer) are blocked from approving; S2 (circular peer) can approve!
    const s1Self = await students[0].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'APPROVE_PR',
    });
    assert.equal(s1Self.status, 403);
    assert.match(s1Self.data.error, /No self-approval allowed/i);

    const s3Wrong = await students[2].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'APPROVE_PR',
    });
    assert.equal(s3Wrong.status, 403);

    // S2 rejects with empty comment -> 400, then approves or rejects with comment -> S1 fixes -> S2 approves + passes QA + deploys
    const s2EmptyReject = await students[1].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'REQUEST_CHANGES',
      reviewComment: '   ',
    });
    assert.equal(s2EmptyReject.status, 400);

    const s2Reject = await students[1].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'REQUEST_CHANGES',
      reviewComment: 'Please verify sla_hours overflow bound > 720 in routes.py.',
    });
    assert.equal(s2Reject.status, 200);

    await students[0].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'SUBMIT_FOR_REVIEW',
      useInternalSnapshot: true,
      prSummary: 'Line 1: Added sla_hours boundary validation.\nLine 2: Re-verified all CFG-01 assertions.',
    });

    const s2Approve = await students[1].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'APPROVE_PR',
    });
    assert.equal(s2Approve.status, 200);

    // S1 blocked from QA-passing their own ticket; S2 passes QA and deploys
    const s1SelfQa = await students[0].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'PASS_QA',
    });
    assert.equal(s1SelfQa.status, 403);
    assert.match(s1SelfQa.data.error, /No self-approval allowed/i);

    const s2Qa = await students[1].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'PASS_QA',
    });
    assert.equal(s2Qa.status, 200);

    const s1SelfRelease = await students[0].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'DEPLOY_CLOSE',
      checklist: { ciPassing: true, envVerified: true, rollbackReady: true },
    });
    assert.equal(s1SelfRelease.status, 403);

    const s2Deploy = await students[1].client.request('POST', `/api/rooms/${room1.id}/tickets/${cfgTicket.id}/transition`, {
      action: 'DEPLOY_CLOSE',
      checklist: { ciPassing: true, envVerified: true, rollbackReady: true },
      releaseNotes: 'CFG-01 shipped via S1->S2 peer ring.',
    });
    assert.equal(s2Deploy.status, 200);

    // 5. Synchronize Wave across all 5 cohort rooms & verify AI Assistant auto-switches mode + 10s cooldown
    const wave2 = await mentor.request('POST', `/api/rooms/cohorts/${cohortId}/wave`, { waveNumber: 3 }); // Days 4-5: Code Review Wave -> Mode B
    assert.equal(wave2.status, 200);
    assert.equal(wave2.data.syncedRoomCount, 5);

    const r2Check = await mentor.request('GET', `/api/rooms/${room2.id}`);
    assert.equal(r2Check.data.room.activeWaveNumber, 3);
    assert.equal(r2Check.data.room.activeWave.aiMode, 'SIMULATED_TECH_LEAD');

    const aiTechLead = await students[0].client.request('POST', `/api/rooms/${room1.id}/ai/chat`, {
      message: 'Audit my routes.py submission for review gaps.',
      ticketId: cfgTicket.id,
      filePath: 'app/routes.py',
      codeSnippet: fixedRoutesPy,
    });
    assert.equal(aiTechLead.status, 200);
    assert.equal(aiTechLead.data.mode, 'SIMULATED_TECH_LEAD');

    // Immediate second request hits 10s student cooldown (429)
    const aiSpam = await students[0].client.request('POST', `/api/rooms/${room1.id}/ai/chat`, {
      message: 'Quick second question',
    });
    assert.equal(aiSpam.status, 429);

    // Switch cohort to Wave 6 (Days 8-9: QA Testing -> Mode C Chaos QA)
    await mentor.request('POST', `/api/rooms/cohorts/${cohortId}/wave`, { waveNumber: 6 });
    const aiQa = await students[1].client.request('POST', `/api/rooms/${room1.id}/ai/chat`, {
      message: 'Give me English adversarial payloads for POST /api/v2/grievances.',
    });
    assert.equal(aiQa.status, 200);
    assert.equal(aiQa.data.mode, 'CHAOS_QA_USER');

    // 6. Certification progress & CSV export validation
    const certRes = await mentor.request('GET', `/api/rooms/${room1.id}/certification`);
    assert.equal(certRes.status, 200);
    const s1Cert = certRes.data.certification.find((c: any) => c.userId === students[0].id);
    const s2Cert = certRes.data.certification.find((c: any) => c.userId === students[1].id);
    assert.equal(s1Cert.quotas.pythonBackend, 1);
    assert.equal(s1Cert.rejectionsHandled, 1);
    assert.equal(s1Cert.eligibleVerifiedIntern, false); // Not 15/15 yet
    assert.equal(s2Cert.quotas.codeReview, 1);
    assert.equal(s2Cert.quotas.qaTesting, 1);
    assert.equal(s2Cert.quotas.devops, 1);

    // Attempting to issue VERIFIED_INTERN before 15/15 returns 400
    const prematureCert = await mentor.request('POST', `/api/rooms/${room1.id}/badges`, {
      studentId: students[0].id,
      badgeType: 'VERIFIED_INTERN',
    });
    assert.equal(prematureCert.status, 400);

    // Export Cohort CSV via fetch and verify exact 12 column headers
    const csvHeaders: Record<string, string> = {};
    // Reuse mentor cookie via raw fetch against /api/cohorts/:id/export-csv
    const loginAgain = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'elena.vance@sprintsim.io', password: 'Password123!' }),
    });
    const mentorCookie = (loginAgain.headers.getSetCookie?.() || [])[0]?.split(';')[0] || '';
    const csvResp = await fetch(`${baseUrl}/api/cohorts/${cohortId}/export-csv`, {
      headers: { Cookie: mentorCookie, ...csvHeaders },
    });
    assert.equal(csvResp.status, 200);
    const csvText = await csvResp.text();
    const firstLine = csvText.split(/\r?\n/)[0];
    assert.equal(
      firstLine,
      'Student,Room,Py (0/3),Review (0/2),DS/DA (0/3),ML (0/2),QA (0/2),AI (0/2),DevOps (0/1),Rejections Handled,Stuck > 24h,Cert Status'
    );
  });

  it('computes Reactive State-on-Save for bp_civicflow_ai: detects ward_id<=0 guard, flips step to NEEDS_FIX on regression, warns, and blocks submit', async () => {
    const mentor = new CookieClient(baseUrl);
    const dev = new CookieClient(baseUrl);
    await mentor.request('POST', '/api/auth/login', {
      email: 'elena.vance@sprintsim.io',
      password: 'Password123!',
    });

    const devSignup = await dev.request('POST', '/api/auth/signup', {
      name: 'Reactive Dev',
      email: `reactive-${Date.now()}@sprintsim.io`,
      password: 'Password123!',
      accountType: 'STUDENT',
    });
    assert.equal(devSignup.status, 201);

    const createRoom = await mentor.request('POST', '/api/rooms', {
      name: 'Reactive CivicFlow Room',
      scope: 'Test reactive state-on-save and regression detection',
      durationDays: 15,
      blueprintId: 'bp_civicflow_ai',
    });
    assert.equal(createRoom.status, 201);
    const roomId = createRoom.data.room.id;

    await dev.request('POST', '/api/rooms/join', { inviteCode: createRoom.data.room.inviteCode });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, {
      userId: devSignup.data.user.id,
      role: 'BACKEND_DEV',
    });
    await mentor.request('POST', `/api/rooms/${roomId}/start`);

    const detail = await mentor.request('GET', `/api/rooms/${roomId}`);
    const cfg = detail.data.tickets.find((t: any) => t.ticketKey === 'CFG-01');
    assert.ok(cfg);

    await mentor.request('PATCH', `/api/rooms/${roomId}/tickets/${cfg.id}`, {
      assigneeId: devSignup.data.user.id,
    });
    await dev.request('POST', `/api/rooms/${roomId}/tickets/${cfg.id}/transition`, {
      action: 'START_WORK',
    });

    const wsInit = await dev.request('GET', `/api/tickets/${cfg.id}/workspace`);
    assert.equal(wsInit.status, 200);
    assert.ok(wsInit.data.reactiveState);
    assert.equal(wsInit.data.reactiveState.preview.wardValidationActive, false);
    assert.equal(wsInit.data.reactiveState.canSubmitForReview, false);

    const routesFile = wsInit.data.files.find((f: any) => f.filePath === 'app/routes.py');

    // 1. Add ward_id <= 0 guard and remove legacy route -> wardValidationActive becomes true & canSubmitForReview becomes true
    const fixedRoutes = `from flask import Blueprint, jsonify, request
grievances_bp = Blueprint("grievances", __name__)

@grievances_bp.post("/api/v2/grievances")
def create_grievance():
    payload = request.get_json(silent=True) or {}
    ward_id = payload.get("ward_id")
    if not isinstance(ward_id, int) or ward_id <= 0:
        return jsonify({"error": "ward_id <= 0 rejected"}), 400
    return jsonify({"ok": True}), 201
`;
    const saveGood = await dev.request('PUT', `/api/tickets/${cfg.id}/workspace/files/${routesFile.id}`, {
      content: fixedRoutes,
    });
    assert.equal(saveGood.status, 200);
    assert.equal(saveGood.data.saved, true);
    assert.equal(saveGood.data.reactiveState.preview.wardValidationActive, true);
    assert.equal(saveGood.data.reactiveState.stepStatuses.step_2, 'PASSED');
    assert.equal(saveGood.data.reactiveState.canSubmitForReview, true);

    // 2. Regression: remove ward_id <= 0 guard -> flips step to NEEDS_FIX, adds regressionWarnings, sets canSubmitForReview = false
    const regressedRoutes = `from flask import Blueprint, jsonify, request
grievances_bp = Blueprint("grievances", __name__)

@grievances_bp.post("/api/v2/grievances")
def create_grievance():
    return jsonify({"ok": True}), 201
`;
    const saveRegressed = await dev.request('PUT', `/api/tickets/${cfg.id}/workspace/files/${routesFile.id}`, {
      content: regressedRoutes,
    });
    assert.equal(saveRegressed.status, 200);
    assert.equal(saveRegressed.data.reactiveState.preview.wardValidationActive, false);
    assert.equal(saveRegressed.data.reactiveState.stepStatuses.step_2, 'NEEDS_FIX');
    assert.ok(saveRegressed.data.reactiveState.regressionWarnings.some((w: string) => /ward_id <= 0/i.test(w)));
    assert.equal(saveRegressed.data.reactiveState.canSubmitForReview, false);
  });

  it('names the 5 synchronized batch rooms Team Chrono..Team Quanta and supports Day Theory curriculum, completion, and Mentor edits', async () => {
    const mentor = new CookieClient(baseUrl);
    const student = new CookieClient(baseUrl);
    await mentor.request('POST', '/api/auth/login', {
      email: 'elena.vance@sprintsim.io',
      password: 'Password123!',
    });
    const stuSignup = await student.request('POST', '/api/auth/signup', {
      name: 'Theory Learner',
      email: `theory-${Date.now()}@sprintsim.io`,
      password: 'Password123!',
      accountType: 'STUDENT',
    });
    assert.equal(stuSignup.status, 201);

    const batchRes = await mentor.request('POST', '/api/rooms', {
      name: 'CivicFlow 2026',
      scope: 'Test Team Chrono..Quanta batch naming and 11-wave Day Theory curriculum',
      durationDays: 15,
      blueprintId: 'bp_civicflow_ai',
      waveMode: true,
      createCohortBatch: true,
      roomCount: 5,
    });
    assert.equal(batchRes.status, 201);
    const names = batchRes.data.cohortRooms.map((r: any) => r.name);
    assert.ok(names[0].startsWith('Team Chrono'));
    assert.ok(names[1].startsWith('Team Stratos'));
    assert.ok(names[2].startsWith('Team Cipher'));
    assert.ok(names[3].startsWith('Team Zenith'));
    assert.ok(names[4].startsWith('Team Quanta'));

    const r1 = batchRes.data.cohortRooms[0];
    await student.request('POST', '/api/rooms/join', { inviteCode: r1.inviteCode });

    const theoryRes = await student.request('GET', `/api/rooms/${r1.id}/theory`);
    assert.equal(theoryRes.status, 200);
    assert.equal(theoryRes.data.lessons.length, 11);
    assert.ok(theoryRes.data.lessons[0].basicsFromScratch.length >= 3);

    const markDone = await student.request('POST', `/api/rooms/${r1.id}/theory/2/complete`, { completed: true });
    assert.equal(markDone.status, 200);
    assert.equal(markDone.data.completed, true);

    const mentorEdit = await mentor.request('PUT', `/api/rooms/${r1.id}/theory/2`, {
      title: 'Wave 1 — Python & HTTP 400 Fundamentals',
    });
    assert.equal(mentorEdit.status, 200);

    const verifyTheory = await student.request('GET', `/api/rooms/${r1.id}/theory`);
    assert.equal(verifyTheory.data.completedWaves[2], true);
    const wave2Lesson = verifyTheory.data.lessons.find((l: any) => l.waveNumber === 2);
    assert.equal(wave2Lesson.title, 'Wave 1 — Python & HTTP 400 Fundamentals');
    assert.equal(wave2Lesson.customizedByMentor, true);
  });

  it('allows Mentor to remove students from a room and delete rooms or cohort batches cleanly', async () => {
    const mentor = new CookieClient(baseUrl);
    const s1 = new CookieClient(baseUrl);
    const s2 = new CookieClient(baseUrl);
    const s3 = new CookieClient(baseUrl);

    await mentor.request('POST', '/api/auth/login', {
      email: 'elena.vance@sprintsim.io',
      password: 'Password123!',
    });

    const ts = Date.now();
    const s1Res = await s1.request('POST', '/api/auth/signup', {
      name: 'Removable Solo',
      email: `rem1-${ts}@sprintsim.io`,
      password: 'Password123!',
      accountType: 'STUDENT',
    });
    const s2Res = await s2.request('POST', '/api/auth/signup', {
      name: 'Shared Student',
      email: `rem2-${ts}@sprintsim.io`,
      password: 'Password123!',
      accountType: 'STUDENT',
    });
    const s3Res = await s3.request('POST', '/api/auth/signup', {
      name: 'Batch Exclusive',
      email: `rem3-${ts}@sprintsim.io`,
      password: 'Password123!',
      accountType: 'STUDENT',
    });

    // Create single room + start it with s1 & s2
    const roomCreate = await mentor.request('POST', '/api/rooms', {
      name: 'Cleanup Test Room',
      scope: 'Verify member removal and room deletion.',
      durationDays: 15,
      blueprintId: 'bp_billing_v2',
    });
    assert.equal(roomCreate.status, 201);
    const roomId = roomCreate.data.room.id;
    const inviteCode = roomCreate.data.room.inviteCode;

    // Create a second room for s2 so s2 is NOT exclusive to Cleanup Test Room
    const otherRoom = await mentor.request('POST', '/api/rooms', {
      name: 'Other Shared Room',
      scope: 'Keeps s2 enrolled elsewhere.',
      durationDays: 15,
    });
    await s2.request('POST', '/api/rooms/join', { inviteCode: otherRoom.data.room.inviteCode });

    await s1.request('POST', '/api/rooms/join', { inviteCode });
    await s2.request('POST', '/api/rooms/join', { inviteCode });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, {
      userId: s1Res.data.user.id,
      role: 'BACKEND_DEV',
    });
    await mentor.request('POST', `/api/rooms/${roomId}/assign-role`, {
      userId: s2Res.data.user.id,
      role: 'TECH_LEAD',
    });
    await mentor.request('POST', `/api/rooms/${roomId}/start`);

    // Student cannot delete room or remove members
    const stuDelMember = await s2.request('DELETE', `/api/rooms/${roomId}/members/${s1Res.data.user.id}`);
    assert.equal(stuDelMember.status, 403);
    const stuDelRoom = await s2.request('DELETE', `/api/rooms/${roomId}`);
    assert.equal(stuDelRoom.status, 403);

    // Mentor removes s1 with deleteAccount=true (s1 is only in this room -> deleted)
    const remS1 = await mentor.request(
      'DELETE',
      `/api/rooms/${roomId}/members/${s1Res.data.user.id}?deleteAccount=true`
    );
    assert.equal(remS1.status, 200);
    assert.equal(remS1.data.deletedAccount, true);

    const s1AccessAfter = await s1.request('GET', `/api/rooms/${roomId}`);
    assert.ok(s1AccessAfter.status === 401 || s1AccessAfter.status === 403);

    // Mentor deletes Cleanup Test Room with deleteStudents=true (s2 is kept because enrolled in Other Shared Room)
    const delRoom = await mentor.request('DELETE', `/api/rooms/${roomId}?deleteStudents=true`);
    assert.equal(delRoom.status, 200);
    assert.equal(delRoom.data.deletedStudentCount, 0);

    const getDeletedRoom = await mentor.request('GET', `/api/rooms/${roomId}`);
    assert.equal(getDeletedRoom.status, 404);

    // s2 still exists and can access Other Shared Room
    const s2OtherAccess = await s2.request('GET', `/api/rooms/${otherRoom.data.room.id}`);
    assert.equal(s2OtherAccess.status, 200);

    // Create 5-room cohort batch, enroll s3, then delete the whole cohort with deleteStudents=true
    const batch = await mentor.request('POST', '/api/rooms', {
      name: 'Disposable Batch',
      scope: 'Test deleting cohort batch + exclusive students.',
      durationDays: 15,
      blueprintId: 'bp_civicflow_ai',
      waveMode: true,
      createCohortBatch: true,
      roomCount: 5,
    });
    assert.equal(batch.status, 201);
    await s3.request('POST', '/api/rooms/join', { inviteCode: batch.data.cohortRooms[0].inviteCode });

    const delBatch = await mentor.request(
      'DELETE',
      `/api/rooms/cohorts/${batch.data.cohortId}?deleteStudents=true`
    );
    assert.equal(delBatch.status, 200);
    assert.equal(delBatch.data.deletedRoomCount, 5);
    assert.equal(delBatch.data.deletedStudentCount, 1);

    const checkDeletedBatchRoom = await mentor.request('GET', `/api/rooms/${batch.data.cohortRooms[0].id}`);
    assert.equal(checkDeletedBatchRoom.status, 404);

    // Cleanup Other Shared Room
    await mentor.request('DELETE', `/api/rooms/${otherRoom.data.room.id}?deleteStudents=true`);
  });

  it('supports Virtual Lab workspace files, Python gate evaluation, VS Code proxy auth, and 15m idle cleanup', async () => {
    try {
      fs.rmSync(path.join(process.cwd(), 'workspaces', 'room_acme_billing', 'usr_student_aarav'), {
        recursive: true,
        force: true,
      });
    } catch {
      // Ignore cleanup errors
    }

    const anon = new CookieClient(baseUrl);
    const unauthVscode = await anon.request('GET', '/api/vscode/room_acme_billing/1/');
    assert.equal(unauthVscode.status, 401);

    const outsider = new CookieClient(baseUrl);
    await outsider.request('POST', '/api/auth/signup', {
      name: 'Lab Outsider',
      email: 'lab.outsider@sprintsim.io',
      password: 'Password123!',
      accountType: 'STUDENT',
    });
    const forbiddenVscode = await outsider.request('GET', '/api/vscode/room_acme_billing/1/');
    assert.equal(forbiddenVscode.status, 403);

    const aarav = new CookieClient(baseUrl);
    await aarav.request('POST', '/api/auth/demo-login', { userId: 'usr_student_aarav' });

    const content = await aarav.request('GET', '/api/rooms/room_acme_billing/lab-content/1');
    assert.equal(content.status, 200);
    assert.ok(content.data.readmeMarkdown.includes('git init'));

    const files = await aarav.request('GET', '/api/rooms/room_acme_billing/lab-workspace/files?dayNumber=1');
    assert.equal(files.status, 200);
    assert.ok(Array.isArray(files.data.files));
    assert.ok(!files.data.files.some((f: { name: string }) => f.name === 'starter.py'));

    // 1.1 Environment Setup: create venv binary and requirements.txt
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 1,
      filePath: 'venv/bin/python',
      content: '',
    });
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 1,
      filePath: 'requirements.txt',
      content: 'pytest\n',
    });

    // 1.2 Project Scaffolding: app/__init__.py, app/main.py, tests/test_main.py, README.md, .gitignore
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 1,
      filePath: 'app/__init__.py',
      content: '',
    });
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 1,
      filePath: 'app/main.py',
      content: `def format_ticket_id(prefix: str, number: int) -> str:
    if not isinstance(prefix, str) or not prefix.strip():
        raise ValueError("prefix must be a non-empty string")
    if isinstance(number, bool) or not isinstance(number, int) or number < 0:
        raise ValueError("number must be a non-negative integer")
    return f"{prefix.strip().upper()}-{number:03d}"
`,
    });
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 1,
      filePath: 'tests/test_main.py',
      content: `import pytest
from app.main import format_ticket_id

def test_format_ticket_id_valid():
    assert format_ticket_id("SPR", 1) == "SPR-001"
    assert format_ticket_id("civic", 42) == "CIVIC-042"

def test_format_ticket_id_invalid():
    with pytest.raises(ValueError):
        format_ticket_id("", 1)
    with pytest.raises(ValueError):
        format_ticket_id("SPR", -1)
`,
    });
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 1,
      filePath: '.gitignore',
      content: 'venv/\n__pycache__/\n.pytest_cache/\n',
    });

    const readRes = await aarav.request(
      'GET',
      '/api/rooms/room_acme_billing/lab-workspace/read?dayNumber=1&filePath=app%2Fmain.py'
    );
    assert.equal(readRes.status, 200);
    assert.ok(readRes.data.content.includes('format_ticket_id'));

    // 1.3 Git Initialization + clean commit without tracking venv/
    const gitRes = await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/exec', {
      dayNumber: 1,
      command:
        'git init && git config user.email "aarav@sprintsim.io" && git config user.name "Aarav" && git add . && git commit -m "chore: initial scaffold"',
    });
    assert.equal(gitRes.status, 200);
    assert.equal(gitRes.data.ok, true);

    const gateRes = await aarav.request('POST', '/api/rooms/room_acme_billing/lab-gate/1', {});
    assert.equal(gateRes.status, 200);
    assert.equal(gateRes.data.passed, true, gateRes.data.output);
    assert.equal(gateRes.data.score, 20);
    assert.equal(gateRes.data.maxScore, 20);
    assert.ok(Array.isArray(gateRes.data.checks) && gateRes.data.checks.length >= 7);
    assert.ok(gateRes.data.checks.every((c: { passed: boolean }) => c.passed));
    assert.ok(Array.isArray(gateRes.data.exercises) && gateRes.data.exercises.length === 3);
    assert.ok(gateRes.data.exercises.every((e: { completed: boolean; unlocked: boolean }) => e.completed && e.unlocked));

    // Verify file creation + rename + deletion endpoints
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/create', {
      dayNumber: 1,
      filePath: 'temp_note.txt',
      type: 'file',
      content: 'scratch',
    });
    const renameRes = await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/rename', {
      dayNumber: 1,
      oldPath: 'temp_note.txt',
      newPath: 'renamed_note.txt',
    });
    assert.equal(renameRes.status, 200);
    const delRes = await aarav.request(
      'DELETE',
      '/api/rooms/room_acme_billing/lab-workspace/file?dayNumber=1&filePath=renamed_note.txt'
    );
    assert.equal(delRes.status, 200);

    // Verify progress persisted in room_lab_progress
    const progRes = await aarav.request('GET', '/api/rooms/room_acme_billing/lab-progress/my');
    assert.equal(progRes.status, 200);
    assert.ok(
      progRes.data.labProgress.some(
        (p: { day_number?: number; dayNumber?: number; status: string; best_score?: number; bestScore?: number }) =>
          (p.dayNumber ?? p.day_number) === 1 && p.status === 'CLEARED' && (p.bestScore ?? p.best_score) === 20
      )
    );

    // Verify buildUpstreamPath strips /api/vscode/:roomId/:dayNumber cleanly
    assert.equal(buildUpstreamPath('/api/vscode/room_acme_billing/1/', '/api/vscode/room_acme_billing/1'), '/');
    assert.equal(
      buildUpstreamPath('/api/vscode/room_acme_billing/1/static/main.js?v=1', '/api/vscode/room_acme_billing/1'),
      '/static/main.js?v=1'
    );

    // Verify 15-minute idle cleanup terminates stale sessions while keeping active ones
    const mockProcIdle = Object.assign(new EventEmitter(), {
      killed: false,
      exitCode: null as number | null,
      kill: () => {
        mockProcIdle.killed = true;
        return true;
      },
    }) as any;
    const mockProcActive = Object.assign(new EventEmitter(), {
      killed: false,
      exitCode: null as number | null,
      kill: () => {
        mockProcActive.killed = true;
        return true;
      },
    }) as any;

    const now = Date.now();
    vscodeManager.registerSessionForTesting({
      key: 'usr_idle::room_1::1',
      userId: 'usr_idle',
      roomId: 'room_1',
      dayNumber: 1,
      port: 10001,
      workspaceDir: path.join(process.cwd(), 'workspaces', 'room_1', 'usr_idle', 'day_01'),
      userDataDir: path.join(process.cwd(), 'workspaces', '.vscode-userdata', 'room_1', 'usr_idle'),
      process: mockProcIdle,
      createdAt: now - 10 * 60 * 1000,
      lastActivityAt: now - 6 * 60 * 1000,
      ready: true,
    });
    vscodeManager.registerSessionForTesting({
      key: 'usr_active::room_1::1',
      userId: 'usr_active',
      roomId: 'room_1',
      dayNumber: 1,
      port: 10002,
      workspaceDir: path.join(process.cwd(), 'workspaces', 'room_1', 'usr_active', 'day_01'),
      userDataDir: path.join(process.cwd(), 'workspaces', '.vscode-userdata', 'room_1', 'usr_active'),
      process: mockProcActive,
      createdAt: now - 5 * 60 * 1000,
      lastActivityAt: now - 2 * 60 * 1000,
      ready: true,
    });

    const evicted = vscodeManager.cleanupIdleSessions(now);
    assert.ok(evicted.includes('usr_idle::room_1::1'));
    assert.ok(!evicted.includes('usr_active::room_1::1'));
    assert.equal(mockProcIdle.killed, true);
    assert.equal(mockProcActive.killed, false);
    vscodeManager.stopAllSessions();

    // Verify one code-server process per student (keyed by userId) + prewarm + ?folder= URL
    assert.equal(vscodeManager.makeKey('usr_1', 'room_1', 1), 'usr_1');
    assert.equal(vscodeManager.makeKey('usr_1', 'room_1', 2), 'usr_1');
    assert.equal(vscodeManager.makeKey('usr_1', 'room_1', 3), 'usr_1');

    const prewarmRes = await aarav.request('POST', '/api/rooms/room_acme_billing/vscode-prewarm', { dayNumber: 1 });
    assert.equal(prewarmRes.status, 200);
    assert.equal(prewarmRes.data.ok, true);

    const hbRes = await aarav.request('POST', '/api/rooms/room_acme_billing/lab-vscode/1/heartbeat');
    assert.equal(hbRes.status, 200);
    assert.equal(hbRes.data.ok, true);

    const statusDay2 = await aarav.request('GET', '/api/rooms/room_acme_billing/lab-vscode/2/status');
    assert.equal(statusDay2.status, 200);
    assert.equal(statusDay2.data.available, true);
    assert.ok(String(statusDay2.data.iframeUrl).includes('?folder='));
    assert.ok(decodeURIComponent(String(statusDay2.data.iframeUrl)).endsWith('project'));

    // Verify strict ?folder= isolation: blocks other student's folder and parent /workspaces root with 403
    const otherStudentFolder = path.join(process.cwd(), 'workspaces', 'room_acme_billing', 'usr_student_maya', 'project');
    const crossStudentRes = await aarav.request(
      'GET',
      `/api/vscode/room_acme_billing/1/?folder=${encodeURIComponent(otherStudentFolder)}`
    );
    assert.equal(crossStudentRes.status, 403);

    const parentRootFolder = path.join(process.cwd(), 'workspaces');
    const parentRootRes = await aarav.request(
      'GET',
      `/api/vscode/room_acme_billing/1/?folder=${encodeURIComponent(parentRootFolder)}`
    );
    assert.equal(parentRootRes.status, 403);

    // Verify per-student terminal.integrated.cwd & GIT_CONFIG_GLOBAL seeded in .vscode/settings.json
    const settingsRes = await aarav.request(
      'GET',
      '/api/rooms/room_acme_billing/lab-workspace/read?dayNumber=1&filePath=.vscode%2Fsettings.json'
    );
    assert.equal(settingsRes.status, 200);
    const parsedSettings = JSON.parse(settingsRes.data.content);
    assert.ok(String(parsedSettings['terminal.integrated.cwd']).includes('usr_student_aarav'));
    assert.ok(String(parsedSettings['terminal.integrated.env.linux']?.HOME).includes('usr_student_aarav'));

    // Verify Day 2 (2.1 -> 2.3) builds directly inside Day 1's project/ (reusing venv & .git)
    const day2Content = await aarav.request('GET', '/api/rooms/room_acme_billing/lab-content/2');
    assert.equal(day2Content.status, 200);
    assert.equal(day2Content.data.curriculum.moduleKey, 'DAY_02_GIT_SCHEMA_VALIDATION');
    assert.equal(day2Content.data.curriculum.exercises.length, 3);
    assert.equal(day2Content.data.curriculum.exercises[0].id, '2.1');

    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/exec', {
      dayNumber: 2,
      command: 'git checkout -b feat/hello',
    });
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 2,
      filePath: 'app/hello.py',
      content: 'def greet(name: str) -> str:\n    return f"Hello, {name}"\n',
    });
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 2,
      filePath: 'tests/test_hello.py',
      content: 'from app.hello import greet\n\ndef test_greet():\n    assert greet("Aarav") == "Hello, Aarav"\n',
    });
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/exec', {
      dayNumber: 2,
      command: 'git add . && git commit -m "feat: add greet function and test"',
    });
    const day2Gate = await aarav.request('POST', '/api/rooms/room_acme_billing/lab-gate/2', {});
    assert.equal(day2Gate.status, 200);
    assert.equal(day2Gate.data.passed, true, day2Gate.data.output);
    assert.equal(day2Gate.data.exercises.length, 3);
    assert.equal(day2Gate.data.exercises[0].id, '2.1');
    assert.equal(day2Gate.data.exercises[2].id, '2.3');

    // Verify Day 3 (3.1 -> 3.3) builds inside the same project/ alongside Day 1 & Day 2 files
    const day3Content = await aarav.request('GET', '/api/rooms/room_acme_billing/lab-content/3');
    assert.equal(day3Content.status, 200);
    assert.equal(day3Content.data.curriculum.moduleKey, 'DAY_03_LOG_PARSER_TRIAGE');
    assert.equal(day3Content.data.curriculum.exercises.length, 3);
    assert.equal(day3Content.data.curriculum.exercises[0].id, '3.1');

    const day3Files = await aarav.request('GET', '/api/rooms/room_acme_billing/lab-workspace/files?dayNumber=3');
    assert.equal(day3Files.status, 200);
    assert.ok(
      day3Files.data.files.some((f: { path: string }) => f.path.replace(/\\/g, '/') === 'notes.txt'),
      'Expected notes.txt to be additively seeded in unified project/ workspace'
    );
    assert.ok(
      day3Files.data.files.some((f: { path: string }) => f.path.replace(/\\/g, '/') === 'app/hello.py'),
      'Expected Day 2 app/hello.py to remain intact in unified project/ workspace'
    );

    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 3,
      filePath: 'app/counter.py',
      content: 'def count_lines(text: str) -> int:\n    return len([l for l in text.splitlines() if l.strip()])\n',
    });
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 3,
      filePath: 'tests/test_counter.py',
      content: 'from app.counter import count_lines\n\ndef test_count_lines():\n    assert count_lines("one\\ntwo") == 2\n',
    });
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/exec', {
      dayNumber: 3,
      command: 'git add . && git commit -m "feat: add count_lines and test"',
    });
    const day3Gate = await aarav.request('POST', '/api/rooms/room_acme_billing/lab-gate/3', {});
    assert.equal(day3Gate.status, 200);
    assert.equal(day3Gate.data.passed, true, day3Gate.data.output);
    assert.equal(day3Gate.data.exercises.length, 3);

    // Verify idempotent reopening + unified SQLite snapshot/restore across container restarts
    await aarav.request('POST', '/api/rooms/room_acme_billing/lab-workspace/save', {
      dayNumber: 1,
      filePath: 'README.md',
      content: '# Custom Student Notes\nDo not overwrite me.\n',
    });
    await aarav.request('GET', '/api/rooms/room_acme_billing/lab-content/2');
    const reopenedStatus = await aarav.request('GET', '/api/rooms/room_acme_billing/lab-vscode/3/status');
    assert.equal(reopenedStatus.status, 200);
    const readmeAfterReopen = await aarav.request(
      'GET',
      '/api/rooms/room_acme_billing/lab-workspace/read?dayNumber=1&filePath=README.md'
    );
    assert.equal(readmeAfterReopen.data.content, '# Custom Student Notes\nDo not overwrite me.\n');

    // Simulate Railway container restart: delete the unified project/ directory from disk
    const projectDiskDir = path.join(process.cwd(), 'workspaces', 'room_acme_billing', 'usr_student_aarav', 'project');
    fs.rmSync(projectDiskDir, { recursive: true, force: true });
    assert.equal(fs.existsSync(projectDiskDir), false);

    // Reopen lab: should auto-restore entire cumulative project/ (Day 1 + Day 2 + Day 3) from SQLite
    const restoredFiles = await aarav.request('GET', '/api/rooms/room_acme_billing/lab-workspace/files?dayNumber=3');
    assert.equal(restoredFiles.status, 200);
    const restoredMain = await aarav.request(
      'GET',
      '/api/rooms/room_acme_billing/lab-workspace/read?dayNumber=1&filePath=app%2Fmain.py'
    );
    assert.equal(restoredMain.status, 200);
    assert.ok(restoredMain.data.content.includes('format_ticket_id'));
    const restoredHello = await aarav.request(
      'GET',
      '/api/rooms/room_acme_billing/lab-workspace/read?dayNumber=2&filePath=app%2Fhello.py'
    );
    assert.equal(restoredHello.status, 200);
    assert.ok(restoredHello.data.content.includes('greet'));
    const restoredCounter = await aarav.request(
      'GET',
      '/api/rooms/room_acme_billing/lab-workspace/read?dayNumber=3&filePath=app%2Fcounter.py'
    );
    assert.equal(restoredCounter.status, 200);
    assert.ok(restoredCounter.data.content.includes('count_lines'));
    const restoredReadme = await aarav.request(
      'GET',
      '/api/rooms/room_acme_billing/lab-workspace/read?dayNumber=1&filePath=README.md'
    );
    assert.equal(restoredReadme.data.content, '# Custom Student Notes\nDo not overwrite me.\n');

    // Cleanup generated workspace directory for Aarav
    try {
      fs.rmSync(path.join(process.cwd(), 'workspaces', 'room_acme_billing', 'usr_student_aarav'), {
        recursive: true,
        force: true,
      });
    } catch {
      // Ignore cleanup errors
    }
  });
});
