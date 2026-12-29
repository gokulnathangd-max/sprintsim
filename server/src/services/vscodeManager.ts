import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { fileURLToPath } from 'node:url';
import type { Request, Response } from 'express';
import { signSessionToken } from '../auth.ts';
import { getDb } from '../db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');

export const VSCODE_PORT_MIN = 10000;
export const VSCODE_PORT_MAX = 10999;
export const VSCODE_IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
export const VSCODE_CLEANUP_INTERVAL_MS = 60 * 1000; // 1 minute
export const VSCODE_SNAPSHOT_INTERVAL_MS = 30 * 1000; // 30 seconds
export const CODE_SERVER_MIN_FREE_RAM_BYTES = 250 * 1024 * 1024; // 250 MB

export function isCodeServerEnabled(): boolean {
  return process.env.ENABLE_CODE_SERVER !== 'false';
}

const SNAPSHOT_SKIP_DIRS = new Set([
  'venv',
  '.venv',
  'node_modules',
  '__pycache__',
  '.pytest_cache',
  '.git',
]);
const SNAPSHOT_MAX_FILE_BYTES = 256 * 1024;

export class VscodeUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VscodeUnavailableError';
  }
}

export interface VscodeSession {
  key: string;
  userId: string;
  roomId: string;
  dayNumber: number;
  port: number;
  workspaceDir: string;
  userDataDir: string;
  process: ChildProcess;
  createdAt: number;
  lastActivityAt: number;
  ready: boolean;
}

export function getLabEnvDir(dayNumber: number): string {
  return path.join(PROJECT_ROOT, 'lab_env', `day_${String(dayNumber).padStart(2, '0')}`);
}

export function getWorkspacesRoot(): string {
  return path.join(PROJECT_ROOT, 'workspaces');
}

export function isSafeIdentifier(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,120}$/.test(value);
}

export function getStudentWorkspaceDir(roomId: string, userId: string, dayNumber = 1): string {
  if (!isSafeIdentifier(roomId) || !isSafeIdentifier(userId)) {
    throw new Error('Invalid roomId or userId.');
  }
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    throw new Error('Invalid dayNumber (1-15).');
  }
  const root = getWorkspacesRoot();
  const target = path.resolve(root, roomId, userId, 'project');
  if (!target.startsWith(root + path.sep)) {
    throw new Error('Workspace path escapes workspace root.');
  }
  return target;
}

function copyDirectoryAdditive(srcDir: string, destDir: string, skipReadme = false): void {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    // Keep server-side test_gate.py and exercises.json out of student workspaces
    if (entry.name === 'test_gate.py' || entry.name === 'exercises.json') continue;
    if (skipReadme && entry.name === 'README.md') continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryAdditive(srcPath, destPath, false);
    } else if (!fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function collectWorkspaceFiles(rootDir: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!fs.existsSync(rootDir)) return result;

  function walk(currentDir: string, relBase: string): void {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (SNAPSHOT_SKIP_DIRS.has(entry.name)) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(fullPath, relPath);
      } else if (entry.isFile()) {
        try {
          const stat = fs.statSync(fullPath);
          if (stat.size > SNAPSHOT_MAX_FILE_BYTES) continue;
          const buf = fs.readFileSync(fullPath);
          if (buf.includes(0)) continue; // skip binary files
          result[relPath] = buf.toString('utf-8');
        } catch {
          // Ignore unreadable transient files
        }
      }
    }
  }

  walk(rootDir, '');
  return result;
}

/**
 * Persists a JSON snapshot of the student's workspace files into SQLite
 * so their work survives Railway container restarts / redeploys.
 */
export function saveWorkspaceSnapshot(
  userId: string,
  roomId: string,
  _dayNumber?: number,
  workspaceDir?: string
): number {
  const targetDir = workspaceDir || getStudentWorkspaceDir(roomId, userId);
  if (!fs.existsSync(targetDir)) return 0;

  const filesMap = collectWorkspaceFiles(targetDir);
  const fileCount = Object.keys(filesMap).length;
  if (fileCount === 0) return 0;

  try {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO workspace_snapshots (user_id, room_id, files_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, room_id)
       DO UPDATE SET files_json = excluded.files_json, updated_at = excluded.updated_at`
    ).run(userId, roomId, JSON.stringify(filesMap), now);
    return fileCount;
  } catch {
    return 0;
  }
}

/**
 * Restores saved workspace files from SQLite when the workspace directory
 * is missing on disk (e.g., after a Railway redeploy).
 */
export function restoreWorkspaceSnapshot(
  userId: string,
  roomId: string,
  _dayNumber?: number,
  workspaceDir?: string
): boolean {
  const targetDir = workspaceDir || getStudentWorkspaceDir(roomId, userId);
  try {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT files_json FROM workspace_snapshots
         WHERE user_id = ? AND room_id = ?`
      )
      .get(userId, roomId) as { files_json: string } | undefined;
    if (!row?.files_json) return false;

    const filesMap = JSON.parse(row.files_json) as Record<string, string>;
    const resolvedRoot = path.resolve(targetDir);
    fs.mkdirSync(resolvedRoot, { recursive: true });

    let hasRequirements = false;
    for (const [relPath, content] of Object.entries(filesMap)) {
      if (typeof content !== 'string') continue;
      const destPath = path.resolve(resolvedRoot, relPath);
      if (!destPath.startsWith(resolvedRoot + path.sep)) continue;
      if (!fs.existsSync(destPath)) {
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.writeFileSync(destPath, content, 'utf-8');
      }
      if (relPath === 'requirements.txt') {
        hasRequirements = true;
      }
    }

    // If requirements.txt was restored and venv is missing, recreate venv in the background
    if (
      hasRequirements &&
      !fs.existsSync(path.join(resolvedRoot, 'venv')) &&
      !fs.existsSync(path.join(resolvedRoot, '.venv'))
    ) {
      const pyBin = process.platform === 'win32' ? 'python' : 'python3';
      try {
        const child = spawn(pyBin, ['-m', 'venv', 'venv'], {
          cwd: resolvedRoot,
          stdio: 'ignore',
          detached: false,
        });
        child.on('error', () => {});
        child.unref();
      } catch {
        // Ignore if python is unavailable in host environment
      }
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Ensures the student's isolated day workspace exists on disk:
 * 1) If missing on disk, restores from SQLite workspace_snapshots first.
 * 2) Idempotently seeds any missing template files from lab_env/day_NN (never overwriting existing files).
 */
export function ensureStudentWorkspace(roomId: string, userId: string, dayNumber: number): string {
  const workspaceDir = getStudentWorkspaceDir(roomId, userId, dayNumber);

  if (!fs.existsSync(workspaceDir)) {
    restoreWorkspaceSnapshot(userId, roomId, dayNumber, workspaceDir);
  }

  const labEnvDir = getLabEnvDir(dayNumber);
  if (fs.existsSync(labEnvDir)) {
    // Never overwrite existing files; on Day > 1 preserve Day 1 README.md and also write DAY_NN_BRIEF.md
    copyDirectoryAdditive(labEnvDir, workspaceDir, dayNumber > 1 && fs.existsSync(path.join(workspaceDir, 'README.md')));
    const dayReadmeSrc = path.join(labEnvDir, 'README.md');
    const dayBriefDest = path.join(workspaceDir, `DAY_${String(dayNumber).padStart(2, '0')}_BRIEF.md`);
    if (fs.existsSync(dayReadmeSrc) && !fs.existsSync(dayBriefDest)) {
      fs.copyFileSync(dayReadmeSrc, dayBriefDest);
    }
  } else {
    fs.mkdirSync(workspaceDir, { recursive: true });
  }

  // Seed/merge .vscode/settings.json for Dark+ theme & disable Copilot/GitHub/AgentHost noise
  const vscodeDir = path.join(workspaceDir, '.vscode');
  fs.mkdirSync(vscodeDir, { recursive: true });
  const wsSettingsPath = path.join(vscodeDir, 'settings.json');
  let existingWsSettings: Record<string, unknown> = {};
  if (fs.existsSync(wsSettingsPath)) {
    try {
      existingWsSettings = JSON.parse(fs.readFileSync(wsSettingsPath, 'utf-8'));
    } catch {
      existingWsSettings = {};
    }
  }
  const mergedWsSettings = {
    'workbench.colorTheme': 'Default Dark Modern',
    'workbench.startupEditor': 'none',
    'security.workspace.trust.enabled': false,
    'python.defaultInterpreterPath': 'python3',
    'files.autoSave': 'afterDelay',
    'files.autoSaveDelay': 1000,
    ...existingWsSettings,
    'chat.agent.enabled': false,
    'chat.commandCenter.enabled': false,
    'github.copilot.enable': false,
    'extensions.autoUpdate': false,
    'terminal.integrated.cwd': workspaceDir,
    'terminal.integrated.env.linux': {
      HOME: workspaceDir,
      GIT_CONFIG_GLOBAL: path.join(workspaceDir, '.gitconfig'),
    },
    'terminal.integrated.env.windows': {
      HOME: workspaceDir,
      GIT_CONFIG_GLOBAL: path.join(workspaceDir, '.gitconfig'),
    },
    'files.watcherExclude': {
      '**/.git/objects/**': true,
      '**/venv/**': true,
      '**/.venv/**': true,
      '**/__pycache__/**': true,
    },
    'search.exclude': {
      '**/venv': true,
      '**/.venv': true,
      '**/__pycache__': true,
    },
  };
  fs.writeFileSync(wsSettingsPath, JSON.stringify(mergedWsSettings, null, 2), 'utf-8');

  return workspaceDir;
}

export function getStudentRootDir(roomId: string, userId: string): string {
  if (!isSafeIdentifier(roomId) || !isSafeIdentifier(userId)) {
    throw new Error('Invalid roomId or userId.');
  }
  const root = getWorkspacesRoot();
  const target = path.resolve(root, roomId, userId);
  if (!target.startsWith(root + path.sep)) {
    throw new Error('Student workspace root escapes workspaces directory.');
  }
  fs.mkdirSync(target, { recursive: true });
  return target;
}

function ensureUserDataDir(userId: string): string {
  const baseDataDir =
    process.env.CODE_SERVER_DATA_DIR || path.resolve(getWorkspacesRoot(), '.vscode-server', 'data');
  const userDataDir = path.resolve(baseDataDir, userId);
  const userSettingsDir = path.join(userDataDir, 'User');
  fs.mkdirSync(userSettingsDir, { recursive: true });
  fs.mkdirSync(path.join(userDataDir, '.config', 'code-server'), { recursive: true });
  fs.mkdirSync(path.join(userDataDir, '.local', 'share'), { recursive: true });
  fs.mkdirSync(path.join(userDataDir, '.cache'), { recursive: true });

  const settingsPath = path.join(userSettingsDir, 'settings.json');
  let existingUserSettings: Record<string, unknown> = {};
  if (fs.existsSync(settingsPath)) {
    try {
      existingUserSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    } catch {
      existingUserSettings = {};
    }
  }
  const mergedUserSettings = {
    'workbench.colorTheme': 'Default Dark Modern',
    'telemetry.telemetryLevel': 'off',
    'workbench.startupEditor': 'none',
    'security.workspace.trust.enabled': false,
    'python.defaultInterpreterPath': 'python3',
    'files.autoSave': 'afterDelay',
    'files.autoSaveDelay': 1000,
    'terminal.integrated.defaultProfile.linux': 'bash',
    ...existingUserSettings,
    'chat.agent.enabled': false,
    'chat.commandCenter.enabled': false,
    'github.copilot.enable': false,
    'extensions.autoUpdate': false,
    'files.watcherExclude': {
      '**/.git/objects/**': true,
      '**/venv/**': true,
      '**/.venv/**': true,
      '**/__pycache__/**': true,
    },
    'search.exclude': {
      '**/venv': true,
      '**/.venv': true,
      '**/__pycache__': true,
    },
  };
  fs.writeFileSync(settingsPath, JSON.stringify(mergedUserSettings, null, 2), 'utf-8');

  return userDataDir;
}

function allocatePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();
    tester.once('error', (err) => reject(err));
    tester.listen(0, '127.0.0.1', () => {
      const addr = tester.address();
      if (!addr || typeof addr === 'string') {
        tester.close(() => reject(new Error('Failed to allocate ephemeral port.')));
        return;
      }
      const allocated = addr.port;
      tester.close((closeErr) => {
        if (closeErr) reject(closeErr);
        else resolve(allocated);
      });
    });
  });
}

function waitForPortReady(
  port: number,
  proc: ChildProcess,
  getStderr: () => string,
  timeoutMs = 20000
): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    let settled = false;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
      const fullStderr = getStderr().trim().slice(-1000);
      const detail = fullStderr ? `\n${fullStderr}` : '';
      console.error(`[vscodeManager] code-server exited prematurely (code=${code}, signal=${signal})${detail}`);
      fail(
        new VscodeUnavailableError(
          `code-server exited prematurely (code=${code}, signal=${signal}).${fullStderr ? ` stderr: ${fullStderr}` : ''}`
        )
      );
    };
    const onError = (err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') {
        fail(
          new VscodeUnavailableError(
            'code-server is not installed in this runtime environment (available in Docker/production container).'
          )
        );
      } else {
        fail(new VscodeUnavailableError(`Failed to start code-server: ${err.message}`));
      }
    };

    proc.once('exit', onExit);
    proc.once('error', onError);

    const probe = () => {
      if (settled) return;
      if (Date.now() - start > timeoutMs) {
        proc.removeListener('exit', onExit);
        proc.removeListener('error', onError);
        fail(new VscodeUnavailableError('Timed out waiting for code-server to become ready.'));
        return;
      }

      const req = http.get(`http://127.0.0.1:${port}/healthz`, (res) => {
        res.resume();
        if (!settled && res.statusCode && res.statusCode < 500) {
          settled = true;
          proc.removeListener('exit', onExit);
          proc.removeListener('error', onError);
          resolve();
        } else if (!settled) {
          setTimeout(probe, 150);
        }
      });

      req.on('error', () => {
        if (!settled) setTimeout(probe, 150);
      });
      req.setTimeout(1000, () => {
        req.destroy();
      });
    };

    probe();
  });
}

class VscodeSessionManager {
  private sessions = new Map<string, VscodeSession>();
  private starting = new Map<string, Promise<VscodeSession>>();
  private cleanupTimer: NodeJS.Timeout | null = null;
  private snapshotTimer: NodeJS.Timeout | null = null;
  private idleTimeoutMs = VSCODE_IDLE_TIMEOUT_MS;

  constructor() {
    this.cleanupOrphanedProcesses();
    this.startCleanupLoop();
    this.startSnapshotLoop();
  }

  private cleanupOrphanedProcesses(): void {
    if (process.platform === 'win32') return;
    try {
      spawnSync('pkill', ['-f', 'code-server'], { stdio: 'ignore' });
    } catch {
      // Ignore if pkill is unavailable or no matching processes exist
    }
  }

  makeKey(userId: string, _roomId?: string, _dayNumber?: number): string {
    return userId;
  }

  getIdleTimeoutMs(): number {
    return this.idleTimeoutMs;
  }

  setIdleTimeoutMsForTesting(ms: number): void {
    this.idleTimeoutMs = ms;
  }

  private startCleanupLoop(): void {
    if (this.cleanupTimer) return;
    this.cleanupTimer = setInterval(() => {
      this.cleanupIdleSessions();
    }, VSCODE_CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
  }

  private startSnapshotLoop(): void {
    if (this.snapshotTimer) return;
    this.snapshotTimer = setInterval(() => {
      for (const session of this.sessions.values()) {
        if (!session.process.killed && session.process.exitCode === null) {
          saveWorkspaceSnapshot(session.userId, session.roomId, session.dayNumber, session.workspaceDir);
        }
      }
    }, VSCODE_SNAPSHOT_INTERVAL_MS);
    this.snapshotTimer.unref();
  }

  private async allocatePort(): Promise<number> {
    const usedPorts = new Set(Array.from(this.sessions.values()).map((s) => s.port));
    for (let attempt = 0; attempt < 15; attempt++) {
      const port = await allocatePort();
      if (!usedPorts.has(port)) return port;
    }
    throw new VscodeUnavailableError('Unable to allocate an available ephemeral port for code-server.');
  }

  getSession(userId: string, _roomId?: string, _dayNumber?: number): VscodeSession | undefined {
    const key = this.makeKey(userId);
    return this.sessions.get(key);
  }

  listSessions(): VscodeSession[] {
    return Array.from(this.sessions.values());
  }

  touchSession(userId: string, _roomId?: string, _dayNumber?: number): void {
    const session = this.getSession(userId);
    if (session) {
      session.lastActivityAt = Date.now();
    }
  }

  async ensureSession(userId: string, roomId: string, dayNumber: number): Promise<VscodeSession> {
    const workspaceDir = ensureStudentWorkspace(roomId, userId, dayNumber);
    if (!isCodeServerEnabled()) {
      throw new VscodeUnavailableError(
        'code-server is disabled via ENABLE_CODE_SERVER=false.'
      );
    }

    const key = this.makeKey(userId);
    const existing = this.sessions.get(key);
    if (existing && !existing.process.killed && existing.process.exitCode === null) {
      existing.roomId = roomId;
      existing.dayNumber = dayNumber;
      existing.workspaceDir = workspaceDir;
      existing.lastActivityAt = Date.now();
      return existing;
    }
    if (existing) {
      this.sessions.delete(key);
    }

    const pending = this.starting.get(key);
    if (pending) {
      return pending;
    }

    const freeMem = os.freemem();
    if (freeMem > 0 && freeMem < CODE_SERVER_MIN_FREE_RAM_BYTES) {
      const freeMb = Math.round(freeMem / (1024 * 1024));
      throw new VscodeUnavailableError(
        `Container free RAM (${freeMb} MB) is below 250 MB; falling back to built-in VS Code Workbench.`
      );
    }

    const startPromise = this.spawnSession(key, userId, roomId, dayNumber).finally(() => {
      this.starting.delete(key);
    });
    this.starting.set(key, startPromise);
    return startPromise;
  }

  private async spawnSession(
    key: string,
    userId: string,
    roomId: string,
    dayNumber: number
  ): Promise<VscodeSession> {
    const workspaceDir = ensureStudentWorkspace(roomId, userId, dayNumber);
    const studentRootDir = getStudentRootDir(roomId, userId);
    const userDataDir = ensureUserDataDir(userId);
    const port = await this.allocatePort();

    const codeServerBin = process.env.CODE_SERVER_BIN || 'code-server';
    const extensionsDir =
      process.env.CODE_SERVER_EXTENSIONS_DIR || '/app/.vscode-server/extensions';

    const configDir = path.join(userDataDir, '.config', 'code-server');
    const dataHome = path.join(userDataDir, '.local', 'share');
    const cacheHome = path.join(userDataDir, '.cache');
    const runtimeDir =
      process.platform === 'win32'
        ? path.join(os.tmpdir(), `vscode-runtime-${userId}`)
        : `/tmp/vscode-runtime-${userId}`;

    fs.mkdirSync(configDir, { recursive: true });
    fs.mkdirSync(dataHome, { recursive: true });
    fs.mkdirSync(cacheHome, { recursive: true });
    fs.mkdirSync(extensionsDir, { recursive: true });
    fs.mkdirSync(studentRootDir, { recursive: true });
    fs.mkdirSync(workspaceDir, { recursive: true });
    fs.mkdirSync(runtimeDir, { recursive: true, mode: 0o700 });
    try {
      fs.chmodSync(runtimeDir, 0o700);
    } catch {
      // Ignore chmod issues on non-POSIX filesystems
    }

    const configPath = path.join(configDir, 'config.yaml');
    fs.writeFileSync(
      configPath,
      `bind-addr: 127.0.0.1:${port}\nauth: none\ncert: false\n`,
      'utf-8'
    );

    const args = [
      '--config',
      configPath,
      '--bind-addr',
      `127.0.0.1:${port}`,
      '--auth',
      'none',
      '--disable-telemetry',
      '--ignore-last-opened',
      '--disable-workspace-trust',
      '--user-data-dir',
      userDataDir,
      '--extensions-dir',
      extensionsDir,
      workspaceDir,
    ];

    const internalPort = Number(process.env.PORT) || 3001;
    const childEnv: NodeJS.ProcessEnv = { ...process.env };
    delete childEnv.PORT;
    delete childEnv.ADDRESS;
    delete childEnv.BIND_ADDR;
    delete childEnv.NODE_OPTIONS;
    for (const key of Object.keys(childEnv)) {
      if (key.startsWith('CODE_SERVER_')) {
        delete childEnv[key];
      }
    }

    const proc = spawn(codeServerBin, args, {
      cwd: workspaceDir,
      env: {
        ...childEnv,
        HOME: userDataDir,
        GIT_CONFIG_GLOBAL: path.join(studentRootDir, '.gitconfig'),
        XDG_CONFIG_HOME: path.join(userDataDir, '.config'),
        XDG_DATA_HOME: dataHome,
        XDG_CACHE_HOME: cacheHome,
        XDG_RUNTIME_DIR: runtimeDir,
        SPRINTSIM_API_URL: `http://127.0.0.1:${internalPort}`,
        SPRINTSIM_ROOM_ID: roomId,
        SPRINTSIM_DAY_NUMBER: String(dayNumber),
        SPRINTSIM_USER_ID: userId,
        SPRINTSIM_SESSION_TOKEN: signSessionToken(userId),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderrBuffer = '';
    proc.stderr?.on('data', (chunk) => {
      stderrBuffer = (stderrBuffer + chunk.toString()).slice(-16384);
    });
    proc.stdout?.on('data', (chunk) => {
      stderrBuffer = (stderrBuffer + chunk.toString()).slice(-16384);
    });

    const now = Date.now();
    const session: VscodeSession = {
      key,
      userId,
      roomId,
      dayNumber,
      port,
      workspaceDir,
      userDataDir,
      process: proc,
      createdAt: now,
      lastActivityAt: now,
      ready: false,
    };

    proc.on('exit', () => {
      const current = this.sessions.get(key);
      if (current?.process === proc) {
        this.sessions.delete(key);
      }
    });

    try {
      await waitForPortReady(port, proc, () => stderrBuffer);
      session.ready = true;
      session.lastActivityAt = Date.now();
      this.sessions.set(key, session);
      return session;
    } catch (err) {
      this.terminateProcess(proc);
      this.sessions.delete(key);
      throw err;
    }
  }

  private terminateProcess(proc: ChildProcess): void {
    if (proc.killed || proc.exitCode !== null) return;
    try {
      proc.kill('SIGTERM');
    } catch {
      return;
    }
    const forceTimer = setTimeout(() => {
      if (!proc.killed && proc.exitCode === null) {
        try {
          proc.kill('SIGKILL');
        } catch {
          // Ignore already exited process
        }
      }
    }, 3000);
    forceTimer.unref();
  }

  stopSession(userId: string, roomId: string, dayNumber: number): boolean {
    const key = this.makeKey(userId, roomId, dayNumber);
    const session = this.sessions.get(key);
    if (!session) return false;
    saveWorkspaceSnapshot(session.userId, session.roomId, session.dayNumber, session.workspaceDir);
    this.sessions.delete(key);
    this.terminateProcess(session.process);
    return true;
  }

  /**
   * Idle Auto-Shutdown (Memory Protection):
   * Terminates any student's code-server process inactive for > 15 minutes
   * while preserving all files on disk in workspaces/<roomId>/<userId>/day_NN/ and SQLite.
   */
  cleanupIdleSessions(now = Date.now()): string[] {
    const evictedKeys: string[] = [];
    for (const [key, session] of this.sessions.entries()) {
      if (now - session.lastActivityAt >= this.idleTimeoutMs) {
        saveWorkspaceSnapshot(session.userId, session.roomId, session.dayNumber, session.workspaceDir);
        this.sessions.delete(key);
        this.terminateProcess(session.process);
        evictedKeys.push(key);
      }
    }
    return evictedKeys;
  }

  stopAllSessions(): void {
    for (const [key, session] of this.sessions.entries()) {
      saveWorkspaceSnapshot(session.userId, session.roomId, session.dayNumber, session.workspaceDir);
      this.sessions.delete(key);
      this.terminateProcess(session.process);
    }
  }

  /**
   * Registers a pre-built/mocked session for unit testing idle cleanup or proxy behavior.
   */
  registerSessionForTesting(session: VscodeSession): void {
    this.sessions.set(session.key, session);
  }
}

export const vscodeManager = new VscodeSessionManager();

export function buildUpstreamPath(originalUrl: string, mountPrefix: string): string {
  const withoutPrefix = originalUrl.startsWith(mountPrefix)
    ? originalUrl.slice(mountPrefix.length)
    : originalUrl;
  if (!withoutPrefix || withoutPrefix.startsWith('?')) {
    return `/${withoutPrefix}`;
  }
  return withoutPrefix.startsWith('/') ? withoutPrefix : `/${withoutPrefix}`;
}

export function proxyVscodeHttp(
  req: Request,
  res: Response,
  session: VscodeSession,
  upstreamPath: string
): void {
  session.lastActivityAt = Date.now();

  const headers: http.OutgoingHttpHeaders = { ...req.headers };
  const originalHost = req.headers.host || `127.0.0.1:${session.port}`;
  headers.host = `127.0.0.1:${session.port}`;
  headers['x-forwarded-host'] = originalHost;
  headers['x-forwarded-proto'] = req.protocol || 'http';
  delete headers['content-length'];
  if (req.headers['content-length']) {
    headers['content-length'] = req.headers['content-length'];
  }

  const upstreamReq = http.request(
    {
      hostname: '127.0.0.1',
      port: session.port,
      path: upstreamPath,
      method: req.method,
      headers,
    },
    (upstreamRes) => {
      const respHeaders: http.OutgoingHttpHeaders = { ...upstreamRes.headers };
      delete respHeaders['x-frame-options'];
      if (typeof respHeaders['content-security-policy'] === 'string') {
        respHeaders['content-security-policy'] = respHeaders['content-security-policy'].replace(
          /frame-ancestors[^;]*(;|$)/gi,
          ''
        );
      }
      res.writeHead(upstreamRes.statusCode || 502, respHeaders);
      upstreamRes.pipe(res);
    }
  );

  upstreamReq.on('error', (err) => {
    if (!res.headersSent) {
      res.status(502).json({ error: `VS Code upstream proxy error: ${err.message}` });
    } else {
      res.end();
    }
  });

  req.pipe(upstreamReq);
}

export function proxyVscodeWebSocket(
  req: http.IncomingMessage,
  clientSocket: Duplex,
  head: Buffer,
  session: VscodeSession,
  upstreamPath: string
): void {
  session.lastActivityAt = Date.now();

  if ('setKeepAlive' in clientSocket && typeof (clientSocket as net.Socket).setKeepAlive === 'function') {
    (clientSocket as net.Socket).setKeepAlive(true, 30000);
    (clientSocket as net.Socket).setTimeout(0);
  }

  const upstreamSocket = net.connect(session.port, '127.0.0.1', () => {
    upstreamSocket.setKeepAlive(true, 30000);
    upstreamSocket.setTimeout(0);
    const lines: string[] = [`${req.method || 'GET'} ${upstreamPath} HTTP/${req.httpVersion || '1.1'}`];
    const rawHeaders = req.rawHeaders;
    let hasForwardedHost = false;
    let hasForwardedProto = false;

    for (let i = 0; i < rawHeaders.length; i += 2) {
      const name = rawHeaders[i];
      const value = rawHeaders[i + 1];
      const lower = name.toLowerCase();
      if (lower === 'host') {
        lines.push(`Host: 127.0.0.1:${session.port}`);
        continue;
      }
      if (lower === 'x-forwarded-host') hasForwardedHost = true;
      if (lower === 'x-forwarded-proto') hasForwardedProto = true;
      lines.push(`${name}: ${value}`);
    }

    if (!hasForwardedHost && req.headers.host) {
      lines.push(`X-Forwarded-Host: ${req.headers.host}`);
    }
    if (!hasForwardedProto) {
      lines.push('X-Forwarded-Proto: http');
    }

    upstreamSocket.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head.length > 0) {
      upstreamSocket.write(head);
    }

    let lastTouch = Date.now();
    const touchThrottled = () => {
      const now = Date.now();
      if (now - lastTouch > 15_000) {
        lastTouch = now;
        session.lastActivityAt = now;
      }
    };

    clientSocket.on('data', touchThrottled);
    upstreamSocket.on('data', touchThrottled);

    clientSocket.pipe(upstreamSocket);
    upstreamSocket.pipe(clientSocket);
  });

  const cleanup = () => {
    if (!clientSocket.destroyed) clientSocket.destroy();
    if (!upstreamSocket.destroyed) upstreamSocket.destroy();
  };

  upstreamSocket.on('error', cleanup);
  clientSocket.on('error', cleanup);
  upstreamSocket.on('close', cleanup);
  clientSocket.on('close', cleanup);
}
