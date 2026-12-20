import { Router } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.ts';
import { requireAuth, type AuthedRequest } from '../auth.ts';
import { computeRank, awardUserXp } from '../gamification.ts';
import { isValidHttpUrl } from '../stateMachine.ts';
import type { ValidationRule } from '../pathsData.ts';

const router = Router();

function validateTaskSubmission(
  rule: ValidationRule,
  body: Record<string, unknown>
): { ok: true; stored: Record<string, unknown> } | { ok: false; error: string } {
  if (rule.type === 'BRIEFING_ACK') {
    const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
    const minLen = rule.minLength ?? 2;
    if (answer.length < minLen) {
      return { ok: false, error: `Please enter your briefing acknowledgment (at least ${minLen} characters).` };
    }
    if (rule.requiredKeywords) {
      const lower = answer.toLowerCase();
      for (const kw of rule.requiredKeywords) {
        if (!lower.includes(kw.toLowerCase())) {
          return {
            ok: false,
            error: `Verification failed: include "${kw}" from the briefing requirements in your confirmation.`,
          };
        }
      }
    }
    return { ok: true, stored: { answer } };
  }

  if (rule.type === 'FLAG') {
    const flag = typeof body.flag === 'string' ? body.flag.trim() : '';
    const accepted = rule.acceptedFlags || [];
    const matched = accepted.some((f) => f.toLowerCase() === flag.toLowerCase());
    if (!matched) {
      return {
        ok: false,
        error: 'Incorrect verification flag. Inspect the scenario artifact carefully and submit the exact SPR{...} flag.',
      };
    }
    return { ok: true, stored: { flag } };
  }

  if (rule.type === 'PR_URL') {
    const prLink = typeof body.prLink === 'string' ? body.prLink.trim() : '';
    const prSummary = typeof body.prSummary === 'string' ? body.prSummary.trim() : '';
    if (!prLink || !isValidHttpUrl(prLink)) {
      return { ok: false, error: 'A valid HTTP/HTTPS Pull Request URL is required.' };
    }
    const lines = prSummary
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const minLines = rule.minLines ?? 2;
    if (lines.length < minLines) {
      return { ok: false, error: `A ${minLines}-line change summary is required.` };
    }
    return { ok: true, stored: { prLink, prSummary } };
  }

  if (rule.type === 'REVIEW_COMMENT') {
    const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
    const minLen = rule.minLength ?? 15;
    if (comment.length < minLen) {
      return { ok: false, error: `Please provide a detailed response (at least ${minLen} characters).` };
    }
    if (rule.requiredKeywords) {
      const lower = comment.toLowerCase();
      for (const kw of rule.requiredKeywords) {
        if (!lower.includes(kw.toLowerCase())) {
          return {
            ok: false,
            error: `Review submission incomplete: address "${kw}" in your engineering response.`,
          };
        }
      }
    }
    return { ok: true, stored: { comment } };
  }

  if (rule.type === 'BUG_REPORT') {
    const stepsToReproduce = typeof body.stepsToReproduce === 'string' ? body.stepsToReproduce.trim() : '';
    const expectedVsActual = typeof body.expectedVsActual === 'string' ? body.expectedVsActual.trim() : '';
    if (stepsToReproduce.length < 8 || expectedVsActual.length < 8) {
      return {
        ok: false,
        error: 'Both Steps to Reproduce and Expected vs. Actual Behavior (min 8 chars each) are required.',
      };
    }
    if (rule.requiredKeywords) {
      const combined = `${stepsToReproduce} ${expectedVsActual}`.toLowerCase();
      for (const kw of rule.requiredKeywords) {
        if (!combined.includes(kw.toLowerCase())) {
          return {
            ok: false,
            error: `Bug report incomplete: verify your Expected vs. Actual includes "${kw}".`,
          };
        }
      }
    }
    return { ok: true, stored: { stepsToReproduce, expectedVsActual } };
  }

  return { ok: false, error: 'Unsupported task validation type.' };
}

router.get('/paths', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();

  const paths = db.prepare('SELECT * FROM learning_paths ORDER BY sort_order ASC').all() as {
    id: string;
    slug: string;
    title: string;
    role: string;
    description: string;
    difficulty: string;
    estimated_minutes: number;
    sort_order: number;
  }[];

  const rooms = db
    .prepare('SELECT * FROM guided_rooms WHERE path_id IS NOT NULL ORDER BY sort_order ASC')
    .all() as {
    id: string;
    path_id: string;
    title: string;
    company_name: string;
    role: string;
    scenario_summary: string;
    xp_reward: number;
    sort_order: number;
  }[];

  const taskCounts = db
    .prepare('SELECT guided_room_id, COUNT(*) as cnt FROM guided_tasks GROUP BY guided_room_id')
    .all() as { guided_room_id: string; cnt: number }[];
  const taskCountMap = new Map(taskCounts.map((t) => [t.guided_room_id, t.cnt]));

  const subCounts = db
    .prepare(
      'SELECT guided_room_id, COUNT(*) as cnt FROM guided_task_submissions WHERE user_id = ? GROUP BY guided_room_id'
    )
    .all(user.id) as { guided_room_id: string; cnt: number }[];
  const subCountMap = new Map(subCounts.map((s) => [s.guided_room_id, s.cnt]));

  const pathBadges = db
    .prepare('SELECT path_id, verification_id FROM badges WHERE student_id = ? AND path_id IS NOT NULL')
    .all(user.id) as { path_id: string; verification_id: string }[];
  const pathBadgeMap = new Map(pathBadges.map((b) => [b.path_id, b.verification_id]));

  const enrichedPaths = paths.map((p) => {
    const pRooms = rooms
      .filter((r) => r.path_id === p.id)
      .map((r) => {
        const totalTasks = taskCountMap.get(r.id) || 0;
        const completedTasks = subCountMap.get(r.id) || 0;
        return {
          id: r.id,
          pathId: r.path_id,
          title: r.title,
          companyName: r.company_name,
          role: r.role,
          scenarioSummary: r.scenario_summary,
          xpReward: r.xp_reward,
          totalTasks,
          completedTasks,
          completed: totalTasks > 0 && completedTasks >= totalTasks,
        };
      });

    const totalTasks = pRooms.reduce((acc, r) => acc + r.totalTasks, 0);
    const completedTasks = pRooms.reduce((acc, r) => acc + r.completedTasks, 0);

    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      role: p.role,
      description: p.description,
      difficulty: p.difficulty,
      estimatedMinutes: p.estimated_minutes,
      totalTasks,
      completedTasks,
      completed: totalTasks > 0 && completedTasks >= totalTasks,
      verificationId: pathBadgeMap.get(p.id) || null,
      rooms: pRooms,
    };
  });

  res.json({ paths: enrichedPaths });
});

router.get('/guided-rooms/:guidedRoomId', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const guidedRoomId = String(req.params.guidedRoomId);
  const db = getDb();

  const room = db.prepare('SELECT * FROM guided_rooms WHERE id = ?').get(guidedRoomId) as
    | {
        id: string;
        path_id: string | null;
        live_room_id: string | null;
        title: string;
        company_name: string;
        role: string;
        scenario_summary: string;
        xp_reward: number;
      }
    | undefined;

  if (!room) {
    res.status(404).json({ error: 'Guided room not found.' });
    return;
  }

  let pathInfo: { id: string; title: string; slug: string } | null = null;
  if (room.path_id) {
    const p = db
      .prepare('SELECT id, title, slug FROM learning_paths WHERE id = ?')
      .get(room.path_id) as { id: string; title: string; slug: string } | undefined;
    if (p) pathInfo = p;
  }

  const tasks = db
    .prepare('SELECT * FROM guided_tasks WHERE guided_room_id = ? ORDER BY task_number ASC')
    .all(guidedRoomId) as {
    id: string;
    task_number: number;
    title: string;
    task_type: string;
    instructions: string;
    artifact_snippet: string | null;
    prompt_label: string;
    hint: string | null;
    validation_rule_json: string;
    xp_reward: number;
  }[];

  const submissions = db
    .prepare('SELECT * FROM guided_task_submissions WHERE user_id = ? AND guided_room_id = ?')
    .all(user.id, guidedRoomId) as {
    task_id: string;
    submission_json: string;
    xp_awarded: number;
    completed_at: string;
  }[];
  const subMap = new Map(submissions.map((s) => [s.task_id, s]));

  let previousCompleted = true;
  const enrichedTasks = tasks.map((t) => {
    const sub = subMap.get(t.id);
    const completed = Boolean(sub);
    const unlocked = completed || previousCompleted;
    previousCompleted = completed;

    return {
      id: t.id,
      taskNumber: t.task_number,
      title: t.title,
      taskType: t.task_type,
      instructions: t.instructions,
      artifactSnippet: t.artifact_snippet,
      promptLabel: t.prompt_label,
      hint: t.hint,
      xpReward: t.xp_reward,
      completed,
      unlocked,
      submission: sub ? JSON.parse(sub.submission_json) : null,
      completedAt: sub ? sub.completed_at : null,
    };
  });

  res.json({
    room: {
      id: room.id,
      pathId: room.path_id,
      liveRoomId: room.live_room_id,
      title: room.title,
      companyName: room.company_name,
      role: room.role,
      scenarioSummary: room.scenario_summary,
      xpReward: room.xp_reward,
      path: pathInfo,
    },
    tasks: enrichedTasks,
  });
});

router.post('/guided-rooms/:guidedRoomId/tasks/:taskId/submit', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const guidedRoomId = String(req.params.guidedRoomId);
  const taskId = String(req.params.taskId);
  const db = getDb();

  const room = db.prepare('SELECT * FROM guided_rooms WHERE id = ?').get(guidedRoomId) as
    | { id: string; path_id: string | null; title: string; role: string; xp_reward: number }
    | undefined;
  if (!room) {
    res.status(404).json({ error: 'Guided room not found.' });
    return;
  }

  const task = db
    .prepare('SELECT * FROM guided_tasks WHERE id = ? AND guided_room_id = ?')
    .get(taskId, guidedRoomId) as
    | {
        id: string;
        task_number: number;
        title: string;
        validation_rule_json: string;
        xp_reward: number;
      }
    | undefined;

  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }

  const existingSub = db
    .prepare('SELECT id FROM guided_task_submissions WHERE user_id = ? AND task_id = ?')
    .get(user.id, taskId);
  if (existingSub) {
    res.status(409).json({ error: 'This task has already been completed and verified.' });
    return;
  }

  // Enforce sequential task unlocking (Task N requires Task N-1 completed)
  if (task.task_number > 1) {
    const prevTask = db
      .prepare('SELECT id FROM guided_tasks WHERE guided_room_id = ? AND task_number = ?')
      .get(guidedRoomId, task.task_number - 1) as { id: string } | undefined;
    if (prevTask) {
      const prevSub = db
        .prepare('SELECT id FROM guided_task_submissions WHERE user_id = ? AND task_id = ?')
        .get(user.id, prevTask.id);
      if (!prevSub) {
        res.status(403).json({
          error: `Task locked: Complete Task ${task.task_number - 1} first to unlock this task.`,
        });
        return;
      }
    }
  }

  const rule = JSON.parse(task.validation_rule_json) as ValidationRule;
  const validation = validateTaskSubmission(rule, (req.body || {}) as Record<string, unknown>);
  if (!validation.ok) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO guided_task_submissions (id, user_id, guided_room_id, task_id, submission_json, xp_awarded, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `gsub_${crypto.randomUUID().slice(0, 12)}`,
    user.id,
    guidedRoomId,
    taskId,
    JSON.stringify(validation.stored),
    task.xp_reward,
    now
  );

  const xpRole = room.role !== 'FULLSTACK' ? room.role : 'BACKEND_DEV';
  awardUserXp(db, {
    userId: user.id,
    role: xpRole,
    eventType: 'TASK_COMPLETED',
    xpAmount: task.xp_reward,
    description: `Completed "${task.title}" in ${room.title}`,
  });

  // Check if all tasks in this guided room are now complete -> Room Bonus + Path Completion Badge!
  const totalRoomTasks = (
    db.prepare('SELECT COUNT(*) as cnt FROM guided_tasks WHERE guided_room_id = ?').get(guidedRoomId) as {
      cnt: number;
    }
  ).cnt;
  const userRoomSubs = (
    db
      .prepare('SELECT COUNT(*) as cnt FROM guided_task_submissions WHERE user_id = ? AND guided_room_id = ?')
      .get(user.id, guidedRoomId) as { cnt: number }
  ).cnt;

  let roomCompleted = false;
  let pathCompleted = false;
  let mintedVerificationId: string | null = null;

  if (totalRoomTasks > 0 && userRoomSubs >= totalRoomTasks) {
    roomCompleted = true;
    awardUserXp(db, {
      userId: user.id,
      role: xpRole,
      eventType: 'ROOM_COMPLETED',
      xpAmount: 100,
      description: `Completed Guided Room "${room.title}" (+100 bonus XP)`,
    });

    if (room.path_id) {
      const pathRow = db
        .prepare('SELECT * FROM learning_paths WHERE id = ?')
        .get(room.path_id) as { id: string; title: string; role: string } | undefined;

      if (pathRow) {
        const pathTaskCount = (
          db
            .prepare(
              `SELECT COUNT(*) as cnt
               FROM guided_tasks gt
               JOIN guided_rooms gr ON gr.id = gt.guided_room_id
               WHERE gr.path_id = ?`
            )
            .get(pathRow.id) as { cnt: number }
        ).cnt;

        const userPathSubs = (
          db
            .prepare(
              `SELECT COUNT(*) as cnt
               FROM guided_task_submissions gts
               JOIN guided_rooms gr ON gr.id = gts.guided_room_id
               WHERE gts.user_id = ? AND gr.path_id = ?`
            )
            .get(user.id, pathRow.id) as { cnt: number }
        ).cnt;

        if (pathTaskCount > 0 && userPathSubs >= pathTaskCount) {
          pathCompleted = true;
          const existingBadge = db
            .prepare('SELECT verification_id FROM badges WHERE student_id = ? AND path_id = ?')
            .get(user.id, pathRow.id) as { verification_id: string } | undefined;

          if (!existingBadge) {
            awardUserXp(db, {
              userId: user.id,
              role: pathRow.role,
              eventType: 'PATH_COMPLETED',
              xpAmount: 200,
              description: `Completed entire ${pathRow.title} (+200 Path Mastery XP)`,
            });

            mintedVerificationId = `SPR-VRF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
            db.prepare(
              `INSERT INTO badges (
                id, verification_id, room_id, path_id, source_type, student_id, mentor_id,
                badge_type, badge_title, roles_completed_json, stats_summary_json, mentor_note, issued_at
              ) VALUES (?, ?, NULL, ?, 'SOLO_PATH', ?, NULL, ?, ?, ?, ?, ?, ?)`
            ).run(
              `bdg_${crypto.randomUUID().slice(0, 12)}`,
              mintedVerificationId,
              pathRow.id,
              user.id,
              pathRow.role,
              `${pathRow.title} Mastery`,
              JSON.stringify([
                {
                  id: `path_${pathRow.id}`,
                  role: pathRow.role,
                  label: pathRow.title,
                  startedAt: now,
                  endedAt: now,
                  note: 'Self-Paced Mastery Path',
                  stats: { totalHandoffs: pathTaskCount },
                  summaryText: `${pathTaskCount}/${pathTaskCount} verified artifacts & flags submitted`,
                },
              ]),
              JSON.stringify({
                prsSubmitted: 0,
                reviewsCompleted: 0,
                reviewsApproved: 0,
                changesRequested: 0,
                qaPassed: 0,
                bugsCaught: 0,
                releasesClosed: 0,
                totalHandoffs: pathTaskCount,
              }),
              `Completed all guided scenarios and proof-of-work flags in ${pathRow.title}.`,
              now
            );
          } else {
            mintedVerificationId = existingBadge.verification_id;
          }
        }
      }
    }
  }

  const updatedUser = db
    .prepare('SELECT xp_total, streak_days FROM users WHERE id = ?')
    .get(user.id) as { xp_total: number; streak_days: number };

  res.json({
    ok: true,
    xpAwarded: task.xp_reward,
    roomCompleted,
    pathCompleted,
    verificationId: mintedVerificationId,
    xpTotal: updatedUser.xp_total,
    streakDays: updatedUser.streak_days,
    rank: computeRank(updatedUser.xp_total),
  });
});

// Public Engineer Profile endpoint (no auth required — shareable on LinkedIn / Resume / GitHub README)
router.get('/profile/:userId', (req, res) => {
  const userId = String(req.params.userId);
  const db = getDb();

  const u = db
    .prepare(
      `SELECT id, name, email, account_type, title,
              xp_total, xp_backend, xp_frontend, xp_tech_lead, xp_qa, xp_devops,
              streak_days, first_time_right_count, bugs_caught_count, created_at
       FROM users
       WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        name: string;
        email: string;
        account_type: string;
        title: string;
        xp_total: number;
        xp_backend: number;
        xp_frontend: number;
        xp_tech_lead: number;
        xp_qa: number;
        xp_devops: number;
        streak_days: number;
        first_time_right_count: number;
        bugs_caught_count: number;
        created_at: string;
      }
    | undefined;

  if (!u) {
    res.status(404).json({ error: 'Engineer profile not found.' });
    return;
  }

  const badges = db
    .prepare(
      `SELECT b.id, b.verification_id, b.badge_type, b.badge_title, b.source_type, b.issued_at,
              COALESCE(r.name, lp.title, 'SprintSim Path') as project_title,
              m.name as mentor_name
       FROM badges b
       LEFT JOIN rooms r ON r.id = b.room_id
       LEFT JOIN learning_paths lp ON lp.id = b.path_id
       LEFT JOIN users m ON m.id = b.mentor_id
       WHERE b.student_id = ?
       ORDER BY b.issued_at DESC`
    )
    .all(userId) as {
    id: string;
    verification_id: string;
    badge_type: string;
    badge_title: string;
    source_type: string;
    issued_at: string;
    project_title: string;
    mentor_name: string | null;
  }[];

  const recentXp = db
    .prepare(
      `SELECT id, role, event_type, xp_amount, description, created_at
       FROM xp_events
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 12`
    )
    .all(userId) as {
    id: string;
    role: string | null;
    event_type: string;
    xp_amount: number;
    description: string;
    created_at: string;
  }[];

  const completedRoomsCount = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM (
           SELECT gr.id
           FROM guided_rooms gr
           JOIN guided_tasks gt ON gt.guided_room_id = gr.id
           LEFT JOIN guided_task_submissions gts ON gts.task_id = gt.id AND gts.user_id = ?
           GROUP BY gr.id
           HAVING COUNT(gt.id) > 0 AND COUNT(gt.id) = COUNT(gts.id)
         )`
      )
      .get(userId) as { cnt: number }
  ).cnt;

  res.json({
    profile: {
      id: u.id,
      name: u.name,
      title: u.title,
      accountType: u.account_type,
      createdAt: u.created_at,
      xpTotal: u.xp_total,
      streakDays: u.streak_days,
      firstTimeRightCount: u.first_time_right_count,
      bugsCaughtCount: u.bugs_caught_count,
      completedGuidedRooms: completedRoomsCount,
      rank: computeRank(u.xp_total),
      xpByRole: {
        BACKEND_DEV: u.xp_backend,
        FRONTEND_DEV: u.xp_frontend,
        TECH_LEAD: u.xp_tech_lead,
        QA_ENGINEER: u.xp_qa,
        DEVOPS_ENGINEER: u.xp_devops,
      },
      badges: badges.map((b) => ({
        id: b.id,
        verificationId: b.verification_id,
        badgeType: b.badge_type,
        badgeTitle: b.badge_title,
        sourceType: b.source_type,
        projectTitle: b.project_title,
        mentorName: b.mentor_name,
        issuedAt: b.issued_at,
      })),
      recentXp: recentXp.map((x) => ({
        id: x.id,
        role: x.role,
        eventType: x.event_type,
        xpAmount: x.xp_amount,
        description: x.description,
        createdAt: x.created_at,
      })),
    },
  });
});

export default router;
