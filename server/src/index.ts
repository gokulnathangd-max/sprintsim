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

import { getDb } from './db.ts';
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
