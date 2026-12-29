import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  if (process.env.SPRINTSIM_DB_PATH) {
    return process.env.SPRINTSIM_DB_PATH;
  }
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, 'sprintsim.db');
}

function ensureUserColumns(db: DatabaseSync): void {
  const cols = db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
  const existing = new Set(cols.map((c) => c.name));
  const additions: [string, string][] = [
    ['xp_total', 'INTEGER NOT NULL DEFAULT 0'],
    ['xp_backend', 'INTEGER NOT NULL DEFAULT 0'],
    ['xp_frontend', 'INTEGER NOT NULL DEFAULT 0'],
    ['xp_tech_lead', 'INTEGER NOT NULL DEFAULT 0'],
    ['xp_qa', 'INTEGER NOT NULL DEFAULT 0'],
    ['xp_devops', 'INTEGER NOT NULL DEFAULT 0'],
    ['streak_days', 'INTEGER NOT NULL DEFAULT 0'],
    ['last_activity_date', 'TEXT'],
    ['first_time_right_count', 'INTEGER NOT NULL DEFAULT 0'],
    ['bugs_caught_count', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [name, def] of additions) {
    if (!existing.has(name)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${name} ${def};`);
    }
  }
}

function ensureBlueprintColumns(db: DatabaseSync): void {
  const roomCols = db.prepare('PRAGMA table_info(rooms)').all() as { name: string }[];
  if (roomCols.length > 0) {
    const existing = new Set(roomCols.map((c) => c.name));
    if (!existing.has('blueprint_id')) db.exec(`ALTER TABLE rooms ADD COLUMN blueprint_id TEXT;`);
    if (!existing.has('cohort_id')) db.exec(`ALTER TABLE rooms ADD COLUMN cohort_id TEXT;`);
    if (!existing.has('wave_mode')) db.exec(`ALTER TABLE rooms ADD COLUMN wave_mode INTEGER NOT NULL DEFAULT 0;`);
    if (!existing.has('active_wave_number')) {
      db.exec(`ALTER TABLE rooms ADD COLUMN active_wave_number INTEGER NOT NULL DEFAULT 1;`);
    }
  }
  const ticketCols = db.prepare('PRAGMA table_info(tickets)').all() as { name: string }[];
  if (ticketCols.length > 0) {
    const existingT = new Set(ticketCols.map((c) => c.name));
    if (!existingT.has('target_files_json')) db.exec(`ALTER TABLE tickets ADD COLUMN target_files_json TEXT;`);
    if (!existingT.has('skill_category')) {
      db.exec(`ALTER TABLE tickets ADD COLUMN skill_category TEXT NOT NULL DEFAULT 'GENERAL';`);
    }
  }
  const memberCols = db.prepare('PRAGMA table_info(room_members)').all() as { name: string }[];
  if (memberCols.length > 0 && !memberCols.some((c) => c.name === 'peer_reviewer_id')) {
    db.exec(`ALTER TABLE room_members ADD COLUMN peer_reviewer_id TEXT;`);
  }
}

function ensureBadgesSupportsPaths(db: DatabaseSync): void {
  const cols = db.prepare('PRAGMA table_info(badges)').all() as { name: string; notnull: number }[];
  if (cols.length === 0) return;
  const hasPathId = cols.some((c) => c.name === 'path_id');
  const roomCol = cols.find((c) => c.name === 'room_id');
  if (hasPathId && roomCol && roomCol.notnull === 0) return;

  db.exec(`
    PRAGMA foreign_keys = OFF;
    CREATE TABLE badges_new (
      id TEXT PRIMARY KEY,
      verification_id TEXT NOT NULL UNIQUE,
      room_id TEXT REFERENCES rooms(id) ON DELETE CASCADE,
      path_id TEXT REFERENCES learning_paths(id) ON DELETE SET NULL,
      source_type TEXT NOT NULL DEFAULT 'MENTOR_ROOM',
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mentor_id TEXT REFERENCES users(id),
      badge_type TEXT NOT NULL,
      badge_title TEXT NOT NULL,
      roles_completed_json TEXT NOT NULL,
      stats_summary_json TEXT NOT NULL,
      mentor_note TEXT,
      issued_at TEXT NOT NULL
    );
    INSERT INTO badges_new (
      id, verification_id, room_id, path_id, source_type, student_id, mentor_id,
      badge_type, badge_title, roles_completed_json, stats_summary_json, mentor_note, issued_at
    )
    SELECT
      id, verification_id, room_id, NULL, 'MENTOR_ROOM', student_id, mentor_id,
      badge_type, badge_title, roles_completed_json, stats_summary_json, mentor_note, issued_at
    FROM badges;
    DROP TABLE badges;
    ALTER TABLE badges_new RENAME TO badges;
    CREATE INDEX IF NOT EXISTS idx_badges_verification ON badges(verification_id);
    PRAGMA foreign_keys = ON;
  `);
}

export function ensureWorkspaceSnapshotsSchema(db: DatabaseSync): void {
  const cols = db.prepare('PRAGMA table_info(workspace_snapshots)').all() as { name: string }[];
  if (cols.some((c) => c.name === 'day_number')) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS workspace_snapshots_v2 (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        files_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, room_id)
      );
      INSERT OR REPLACE INTO workspace_snapshots_v2 (user_id, room_id, files_json, updated_at)
      SELECT user_id, room_id, files_json, updated_at
      FROM workspace_snapshots
      ORDER BY updated_at ASC;
      DROP TABLE workspace_snapshots;
      ALTER TABLE workspace_snapshots_v2 RENAME TO workspace_snapshots;
    `);
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      account_type TEXT NOT NULL CHECK(account_type IN ('MENTOR', 'STUDENT')),
      title TEXT NOT NULL DEFAULT '',
      xp_total INTEGER NOT NULL DEFAULT 0,
      xp_backend INTEGER NOT NULL DEFAULT 0,
      xp_frontend INTEGER NOT NULL DEFAULT 0,
      xp_tech_lead INTEGER NOT NULL DEFAULT 0,
      xp_qa INTEGER NOT NULL DEFAULT 0,
      xp_devops INTEGER NOT NULL DEFAULT 0,
      streak_days INTEGER NOT NULL DEFAULT 0,
      last_activity_date TEXT,
      first_time_right_count INTEGER NOT NULL DEFAULT 0,
      bugs_caught_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      scope TEXT NOT NULL,
      invite_code TEXT NOT NULL UNIQUE,
      duration_days INTEGER NOT NULL DEFAULT 15,
      status TEXT NOT NULL CHECK(status IN ('LOBBY', 'ACTIVE', 'COMPLETED')) DEFAULT 'LOBBY',
      mentor_id TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      started_at TEXT,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS room_members (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      current_role TEXT CHECK(current_role IN ('BACKEND_DEV', 'FRONTEND_DEV', 'TECH_LEAD', 'QA_ENGINEER', 'DEVOPS_ENGINEER')),
      joined_at TEXT NOT NULL,
      last_role_change_from TEXT,
      last_role_change_to TEXT,
      last_role_change_at TEXT,
      role_change_ack INTEGER NOT NULL DEFAULT 1,
      UNIQUE(room_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS role_history (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('BACKEND_DEV', 'FRONTEND_DEV', 'TECH_LEAD', 'QA_ENGINEER', 'DEVOPS_ENGINEER')),
      started_at TEXT NOT NULL,
      ended_at TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      ticket_key TEXT NOT NULL,
      title TEXT NOT NULL,
      user_story TEXT NOT NULL,
      acceptance_criteria TEXT NOT NULL,
      stage TEXT NOT NULL CHECK(stage IN ('TODO', 'IN_PROGRESS', 'CODE_REVIEW', 'QA_TESTING', 'READY_FOR_RELEASE', 'DONE')) DEFAULT 'TODO',
      priority TEXT NOT NULL CHECK(priority IN ('HIGH', 'MEDIUM', 'LOW')) DEFAULT 'MEDIUM',
      role_track TEXT NOT NULL CHECK(role_track IN ('BACKEND_DEV', 'FRONTEND_DEV', 'FULLSTACK')) DEFAULT 'BACKEND_DEV',
      assignee_id TEXT REFERENCES users(id),
      original_author_id TEXT REFERENCES users(id),
      pr_link TEXT,
      pr_summary TEXT,
      release_notes TEXT,
      was_rejected INTEGER NOT NULL DEFAULT 0,
      rejection_count INTEGER NOT NULL DEFAULT 0,
      last_rejection_type TEXT,
      last_rejection_note TEXT,
      needs_reassignment INTEGER NOT NULL DEFAULT 0,
      is_change_request INTEGER NOT NULL DEFAULT 0,
      is_locked INTEGER NOT NULL DEFAULT 0,
      stage_entered_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      ticket_id TEXT REFERENCES tickets(id) ON DELETE CASCADE,
      actor_id TEXT NOT NULL REFERENCES users(id),
      actor_role TEXT,
      action_type TEXT NOT NULL,
      from_stage TEXT,
      to_stage TEXT,
      summary TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS learning_paths (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      role TEXT NOT NULL,
      description TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      estimated_minutes INTEGER NOT NULL,
      sort_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guided_rooms (
      id TEXT PRIMARY KEY,
      path_id TEXT REFERENCES learning_paths(id) ON DELETE CASCADE,
      live_room_id TEXT REFERENCES rooms(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      company_name TEXT NOT NULL,
      role TEXT NOT NULL,
      scenario_summary TEXT NOT NULL,
      xp_reward INTEGER NOT NULL DEFAULT 250,
      sort_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guided_tasks (
      id TEXT PRIMARY KEY,
      guided_room_id TEXT NOT NULL REFERENCES guided_rooms(id) ON DELETE CASCADE,
      task_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      task_type TEXT NOT NULL CHECK(task_type IN ('BRIEFING', 'PR_SUBMISSION', 'BUG_REPORT', 'REVIEW_COMMENT', 'FLAG_CHECK')),
      instructions TEXT NOT NULL,
      artifact_snippet TEXT,
      prompt_label TEXT NOT NULL,
      hint TEXT,
      validation_rule_json TEXT NOT NULL,
      xp_reward INTEGER NOT NULL DEFAULT 50
    );

    CREATE TABLE IF NOT EXISTS guided_task_submissions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      guided_room_id TEXT NOT NULL REFERENCES guided_rooms(id) ON DELETE CASCADE,
      task_id TEXT NOT NULL REFERENCES guided_tasks(id) ON DELETE CASCADE,
      submission_json TEXT NOT NULL,
      xp_awarded INTEGER NOT NULL,
      completed_at TEXT NOT NULL,
      UNIQUE(user_id, task_id)
    );

    CREATE TABLE IF NOT EXISTS xp_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT,
      event_type TEXT NOT NULL,
      xp_amount INTEGER NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS badges (
      id TEXT PRIMARY KEY,
      verification_id TEXT NOT NULL UNIQUE,
      room_id TEXT REFERENCES rooms(id) ON DELETE CASCADE,
      path_id TEXT REFERENCES learning_paths(id) ON DELETE SET NULL,
      source_type TEXT NOT NULL DEFAULT 'MENTOR_ROOM',
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mentor_id TEXT REFERENCES users(id),
      badge_type TEXT NOT NULL,
      badge_title TEXT NOT NULL,
      roles_completed_json TEXT NOT NULL,
      stats_summary_json TEXT NOT NULL,
      mentor_note TEXT,
      issued_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_playbooks (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      role_type TEXT NOT NULL CHECK(role_type IN ('BACKEND_DEV', 'FRONTEND_DEV', 'TECH_LEAD', 'QA_ENGINEER', 'DEVOPS_ENGINEER')),
      description TEXT NOT NULL,
      steps_json TEXT NOT NULL,
      definition_of_done TEXT NOT NULL,
      UNIQUE(ticket_id, role_type)
    );

    CREATE TABLE IF NOT EXISTS ticket_workspace_files (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      file_path TEXT NOT NULL,
      language TEXT NOT NULL,
      initial_content TEXT NOT NULL,
      current_content TEXT NOT NULL,
      updated_by TEXT REFERENCES users(id),
      updated_at TEXT NOT NULL,
      UNIQUE(ticket_id, file_path)
    );

    CREATE TABLE IF NOT EXISTS ticket_pr_snapshots (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      submitted_by TEXT NOT NULL REFERENCES users(id),
      summary TEXT NOT NULL,
      diff_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_review_comments (
      id TEXT PRIMARY KEY,
      snapshot_id TEXT NOT NULL REFERENCES ticket_pr_snapshots(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id),
      file_path TEXT NOT NULL,
      line_number INTEGER NOT NULL,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_step_progress (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_type TEXT NOT NULL,
      step_id TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(ticket_id, user_id, role_type, step_id)
    );

    CREATE TABLE IF NOT EXISTS project_blueprints (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      difficulty TEXT NOT NULL CHECK(difficulty IN ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')),
      tech_stack TEXT NOT NULL,
      files_json TEXT NOT NULL,
      seed_tickets_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS room_files (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      file_path TEXT NOT NULL,
      language TEXT NOT NULL,
      role_scope TEXT NOT NULL CHECK(role_scope IN ('PLANNING', 'BACKEND_DEV', 'FRONTEND_DEV', 'QA_ENGINEER', 'DEVOPS_ENGINEER', 'SHARED')),
      baseline_content TEXT NOT NULL,
      current_content TEXT NOT NULL,
      last_edited_by TEXT REFERENCES users(id),
      last_edited_at TEXT NOT NULL,
      UNIQUE(room_id, file_path)
    );

    CREATE TABLE IF NOT EXISTS cohorts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mentor_id TEXT NOT NULL REFERENCES users(id),
      blueprint_id TEXT,
      active_wave_number INTEGER NOT NULL DEFAULT 1,
      wave_mode_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS room_reactive_checks (
      room_id TEXT PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
      passed_flags_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS room_theory_lessons (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      wave_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      why_it_matters TEXT NOT NULL,
      basics_json TEXT NOT NULL,
      code_example_json TEXT,
      mistakes_json TEXT NOT NULL,
      checklist_json TEXT NOT NULL,
      updated_by TEXT REFERENCES users(id),
      updated_at TEXT NOT NULL,
      UNIQUE(room_id, wave_number)
    );

    CREATE TABLE IF NOT EXISTS room_theory_progress (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      wave_number INTEGER NOT NULL,
      completed INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      UNIQUE(room_id, user_id, wave_number)
    );

    CREATE TABLE IF NOT EXISTS system_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS room_lab_progress (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day_number INTEGER NOT NULL,
      module_key TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('LOCKED', 'IN_PROGRESS', 'CLEARED')) DEFAULT 'LOCKED',
      attempts INTEGER NOT NULL DEFAULT 0,
      best_score INTEGER NOT NULL DEFAULT 0,
      cleared_at TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(room_id, user_id, day_number, module_key)
    );

    CREATE INDEX IF NOT EXISTS idx_room_lab_progress_room_user ON room_lab_progress(room_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_room_lab_progress_user_day ON room_lab_progress(user_id, day_number);

    CREATE TABLE IF NOT EXISTS workspace_snapshots (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      files_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, room_id)
    );

    CREATE INDEX IF NOT EXISTS idx_room_members_room ON room_members(room_id);
    CREATE INDEX IF NOT EXISTS idx_room_members_user ON room_members(user_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_room ON tickets(room_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_room ON audit_logs(room_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_ticket ON audit_logs(ticket_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_badges_verification ON badges(verification_id);
    CREATE INDEX IF NOT EXISTS idx_guided_rooms_path ON guided_rooms(path_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_guided_tasks_room ON guided_tasks(guided_room_id, task_number);
    CREATE INDEX IF NOT EXISTS idx_guided_subs_user ON guided_task_submissions(user_id, guided_room_id);
    CREATE INDEX IF NOT EXISTS idx_xp_events_user ON xp_events(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_ticket_playbooks_ticket ON ticket_playbooks(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_ticket_files_ticket ON ticket_workspace_files(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_ticket_snapshots_ticket ON ticket_pr_snapshots(ticket_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_ticket_comments_snapshot ON ticket_review_comments(snapshot_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_ticket_step_progress_user ON ticket_step_progress(ticket_id, user_id, role_type);
    CREATE INDEX IF NOT EXISTS idx_room_files_room ON room_files(room_id, file_path);
  `);

  ensureUserColumns(db);
  ensureBlueprintColumns(db);
  ensureBadgesSupportsPaths(db);
  ensureWorkspaceSnapshotsSchema(db);
}

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(getDbPath());
    initSchema(dbInstance);
  }
  return dbInstance;
}

export function setDbForTesting(db: DatabaseSync): void {
  dbInstance = db;
  initSchema(dbInstance);
}
