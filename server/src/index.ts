import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import { spawn } from 'node:child_process';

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

export function createApp() {
  const db = getDb();
  seedDemoData(db);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use(cookieParser());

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

/**
 * WebSocket terminal for Virtual Lab.
 * Clients connect to /api/lab/terminal/:roomId/:userId/:dayNumber
 * and get an interactive bash shell scoped to the student's workspace directory.
 */
function setupLabTerminalWebSocket(server: import('http').Server): void {
  const wss = new WebSocketServer({ server, path: '/api/lab/terminal' });

  wss.on('connection', (ws: WebSocket, req: import('http').IncomingMessage) => {
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const parts = url.pathname.split('/');
    const roomId = parts[parts.length - 1] || '';
    const userId = parts[parts.length - 3] || '';
    const dayNumber = Number(parts[parts.length - 2] || 1);

    // Resolve the student's workspace directory
    const workspaceRoot = path.resolve(process.cwd(), 'workspaces', roomId, userId, `day_${String(dayNumber).padStart(2, '0')}`);
    try {
      fs.mkdirSync(workspaceRoot, { recursive: true });
    } catch {
      ws.close();
      return;
    }

    let shell: ReturnType<typeof spawn> | null = null;
    let pendingOutput = '';

    const flushOutput = () => {
      if (!pendingOutput) return;
      const chunk = pendingOutput;
      pendingOutput = '';
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'output', data: chunk }));
    };

    const sendOutput = (data: string) => {
      pendingOutput += data;
      if (pendingOutput.length > 256) flushOutput();
    };

    shell = spawn('bash', [], {
      cwd: workspaceRoot,
      env: { ...process.env, HOME: workspaceRoot },
    });

    const stdout = shell.stdout;
    const stderr = shell.stderr;
    const stdin = shell.stdin;

    if (stdout) stdout.on('data', (data) => sendOutput(data.toString()));
    if (stderr) stderr.on('data', (data) => sendOutput(data.toString()));

    shell.on('exit', () => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'exit' }));
      shell = null;
    });

    shell.on('error', (err: Error) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'error', data: `Terminal error: ${err.message}\n` }));
    });

    ws.on('message', (raw: Buffer | string) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'input' && shell && stdin) {
          stdin.write(msg.data);
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      if (shell) {
        try { stdin?.end(); } catch {}
        try { shell.kill(); } catch {}
        shell = null;
      }
    });

    ws.send(JSON.stringify({ type: 'init', cwd: workspaceRoot }));

    // Periodic flush to ensure output is sent even if below threshold
    const flushInterval = setInterval(flushOutput, 100);
    ws.on('close', () => clearInterval(flushInterval));
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`SprintSim server listening on http://0.0.0.0:${port}`);
  });
  setupLabTerminalWebSocket(server);
}
