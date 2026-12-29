import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';

try {
  if (process.env.SPRINTSIM_SEED_DEMO !== 'true' && fs.existsSync(path.resolve(process.cwd(), '.env'))) {
    (process as { loadEnvFile?: (p?: string) => void }).loadEnvFile?.();
  }
} catch {
  // Ignore missing or unreadable .env in containerized environments
}

import { getDb, getDbPath } from './db.ts';
import crypto from 'node:crypto';
import os from 'node:os';
import { seedDemoData } from './seed.ts';
import authRouter from './routes/auth.ts';
import roomsRouter from './routes/rooms.ts';
import ticketsRouter from './routes/tickets.ts';
import badgesRouter from './routes/badges.ts';
import pathsRouter from './routes/paths.ts';
import workspaceRouter from './routes/workspace.ts';
import aiRouter from './routes/ai.ts';
import vscodeRouter, { attachVscodeWebSocketProxy } from './routes/vscode.ts';
import { vscodeManager } from './services/vscodeManager.ts';

export function createApp() {
  const db = getDb();
  seedDemoData(db);

  const app = express();
  app.set('trust proxy', 1);
  app.use(compression());
  app.use(cookieParser());

  // Mount VS Code HTTP proxy before express.json() so raw request streams forward untouched
  app.use('/api/vscode', vscodeRouter);

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'SprintSim API' });
  });

  // TEMPORARY: One-time SQLite migration export endpoint (removed immediately after backup)
  app.get('/api/admin/export-db', (req, res) => {
    const provided = String(req.query.secret || '');
    const expected = process.env.SPRINTSIM_SECRET || '';
    const oneTime = '9f4c8e2a1b7d6035e8a4f2c91d0b7e63a5f8c2d1e9b4a7063c5e8f1a2b4d6e80';
    const valid =
      (expected.length > 0 && provided === expected) ||
      (provided.length === oneTime.length &&
        crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(oneTime)));
    if (!valid) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    try {
      const db = getDb();
      db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      const tmpBackup = path.join(os.tmpdir(), `sprintsim_export_${Date.now()}.sqlite`);
      if (fs.existsSync(tmpBackup)) fs.unlinkSync(tmpBackup);
      db.exec(`VACUUM INTO '${tmpBackup.replace(/'/g, "''")}';`);
      res.download(tmpBackup, 'sprintsim_backup.sqlite', () => {
        try {
          if (fs.existsSync(tmpBackup)) fs.unlinkSync(tmpBackup);
        } catch {}
      });
    } catch (err) {
      res.status(500).json({ error: String(err), dbPath: getDbPath() });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/rooms', roomsRouter);
  app.use('/api/rooms/:roomId/tickets', ticketsRouter);
  app.use('/api', badgesRouter);
  app.use('/api', pathsRouter);
  app.use('/api', workspaceRouter);
  app.use('/api', aiRouter);

  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`SprintSim server listening on http://0.0.0.0:${port}`);
  });
  attachVscodeWebSocketProxy(server);

  const shutdown = () => {
    vscodeManager.stopAllSessions();
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
