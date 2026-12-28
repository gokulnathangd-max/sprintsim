import { Router } from 'express';
import type http from 'node:http';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { getDb } from '../db.ts';
import { getUserFromCookieHeader, requireAuth, type AuthUser, type AuthedRequest } from '../auth.ts';
import type { RoomRow } from '../stateMachine.ts';
import {
  VscodeUnavailableError,
  buildUpstreamPath,
  getWorkspacesRoot,
  isSafeIdentifier,
  proxyVscodeHttp,
  proxyVscodeWebSocket,
  vscodeManager,
} from '../services/vscodeManager.ts';

export function validateRequestedFolderQuery(
  rawUrl: string,
  roomId: string,
  userId: string
): { ok: true } | { ok: false; status: number; error: string } {
  const queryIdx = rawUrl.indexOf('?');
  if (queryIdx < 0) return { ok: true };

  const params = new URLSearchParams(rawUrl.slice(queryIdx + 1));
  const folderParam = params.get('folder') || params.get('workspace');
  if (!folderParam) return { ok: true };

  const allowedRoot = path.resolve(getWorkspacesRoot(), roomId, userId);
  const requestedResolved = path.resolve(folderParam);

  // Must be strictly inside /workspaces/<roomId>/<userId>/day_NN (never parent root or another student)
  if (!requestedResolved.startsWith(allowedRoot + path.sep)) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: folder path must belong to your own isolated student workspace.',
    };
  }
  return { ok: true };
}

export function verifyVscodeRoomAccess(
  roomId: string,
  dayNumber: number,
  user: AuthUser
): { ok: true } | { ok: false; status: number; error: string } {
  if (!isSafeIdentifier(roomId) || !isSafeIdentifier(user.id)) {
    return { ok: false, status: 400, error: 'Invalid roomId or userId.' };
  }
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 15) {
    return { ok: false, status: 400, error: 'Invalid dayNumber (1-15).' };
  }

  const db = getDb();
  const room = db.prepare('SELECT id, mentor_id FROM rooms WHERE id = ?').get(roomId) as
    | Pick<RoomRow, 'id' | 'mentor_id'>
    | undefined;
  if (!room) {
    return { ok: false, status: 404, error: 'Room not found.' };
  }

  if (user.accountType === 'MENTOR') {
    if (room.mentor_id !== user.id) {
      return { ok: false, status: 403, error: 'You do not have Mentor access to this room.' };
    }
    return { ok: true };
  }

  const member = db
    .prepare('SELECT id FROM room_members WHERE room_id = ? AND user_id = ?')
    .get(roomId, user.id);
  if (!member) {
    return { ok: false, status: 403, error: 'You are not a member of this room.' };
  }
  return { ok: true };
}

const router = Router();
router.use(requireAuth);

router.use('/:roomId/:dayNumber', async (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId || '');
  const dayNumber = Number(req.params.dayNumber);

  const access = verifyVscodeRoomAccess(roomId, dayNumber, user);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }

  const folderCheck = validateRequestedFolderQuery(req.originalUrl, roomId, user.id);
  if (!folderCheck.ok) {
    res.status(folderCheck.status).json({ error: folderCheck.error });
    return;
  }

  const mountPrefix = `/api/vscode/${encodeURIComponent(roomId)}/${dayNumber}`;
  const rawPrefix = `/api/vscode/${roomId}/${dayNumber}`;
  const originalPath = req.originalUrl.split('?')[0];
  if (originalPath === rawPrefix || originalPath === mountPrefix) {
    const queryIdx = req.originalUrl.indexOf('?');
    const query = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
    res.redirect(302, `${originalPath}/${query}`);
    return;
  }

  try {
    const session = await vscodeManager.ensureSession(user.id, roomId, dayNumber);
    const activePrefix = req.originalUrl.startsWith(mountPrefix) ? mountPrefix : rawPrefix;
    const upstreamPath = buildUpstreamPath(req.originalUrl, activePrefix);
    proxyVscodeHttp(req, res, session, upstreamPath);
  } catch (err) {
    if (err instanceof VscodeUnavailableError) {
      const acceptsHtml = (req.headers.accept || '').includes('text/html');
      if (acceptsHtml) {
        res.status(503).send(`<!doctype html>
<html>
  <head><meta charset="utf-8"><title>VS Code Unavailable</title></head>
  <body style="font-family:Inter,system-ui,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
    <div style="max-width:520px;background:#1e293b;border:1px solid #334155;border-radius:12px;padding:24px;">
      <h2 style="margin:0 0 8px;font-size:16px;color:#f8fafc;">Embedded VS Code (code-server) Unavailable</h2>
      <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#cbd5e1;">${err.message}</p>
      <p style="margin:0;font-size:12px;color:#94a3b8;">Your workspace is ready on disk, and you can still run test evaluations from the panel below.</p>
    </div>
  </body>
</html>`);
      } else {
        res.status(503).json({ error: err.message, code: 'CODE_SERVER_UNAVAILABLE' });
      }
      return;
    }
    res.status(500).json({ error: 'Failed to start or proxy code-server session.' });
  }
});

function rejectUpgrade(socket: Duplex, statusCode: number, message: string): void {
  if (socket.destroyed) return;
  socket.write(
    `HTTP/1.1 ${statusCode} ${message}\r\nConnection: close\r\nContent-Type: text/plain\r\n\r\n${message}`
  );
  socket.destroy();
}

export function attachVscodeWebSocketProxy(server: http.Server): void {
  server.on('upgrade', async (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    const rawUrl = req.url || '/';
    const urlPath = rawUrl.split('?')[0];
    const match = urlPath.match(/^\/api\/vscode\/([^/]+)\/(\d+)(\/.*)?$/);
    if (!match) {
      rejectUpgrade(socket, 404, 'Not Found');
      return;
    }

    const roomId = decodeURIComponent(match[1]);
    const dayNumber = Number(match[2]);
    const user = getUserFromCookieHeader(req.headers.cookie);
    if (!user) {
      rejectUpgrade(socket, 401, 'Unauthorized');
      return;
    }

    const access = verifyVscodeRoomAccess(roomId, dayNumber, user);
    if (!access.ok) {
      rejectUpgrade(socket, access.status, access.error);
      return;
    }

    const folderCheck = validateRequestedFolderQuery(rawUrl, roomId, user.id);
    if (!folderCheck.ok) {
      rejectUpgrade(socket, folderCheck.status, folderCheck.error);
      return;
    }

    try {
      const session = await vscodeManager.ensureSession(user.id, roomId, dayNumber);
      const rawPrefix = `/api/vscode/${match[1]}/${match[2]}`;
      const upstreamPath = buildUpstreamPath(rawUrl, rawPrefix);
      proxyVscodeWebSocket(req, socket, head, session, upstreamPath);
    } catch {
      rejectUpgrade(socket, 503, 'Service Unavailable');
    }
  });
}

export default router;
