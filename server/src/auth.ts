import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getDb } from './db.ts';
import { computeRank, type RankProgress } from './gamification.ts';

const SESSION_COOKIE = 'sprintsim_session';
const SESSION_SECRET = process.env.SPRINTSIM_SECRET || 'sprintsim-dev-corporate-hmac-secret-2026';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  accountType: 'MENTOR' | 'STUDENT';
  title: string;
  xpTotal: number;
  streakDays: number;
  rank: RankProgress;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signSessionToken(userId: string): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { uid: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, userId: string, isHttps = false): void {
  const token = signSessionToken(userId);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function getUserFromCookieHeader(cookieHeader?: string): AuthUser | null {
  if (!cookieHeader || typeof cookieHeader !== 'string') return null;
  let token: string | null = null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE) {
      try {
        token = decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        token = part.slice(idx + 1).trim();
      }
      break;
    }
  }
  if (!token) return null;
  return getUserFromSessionToken(token);
}

export function getUserFromSessionToken(token: string): AuthUser | null {
  const session = verifySessionToken(token);
  if (!session) return null;

  const db = getDb();
  const row = db
    .prepare('SELECT id, name, email, account_type, title, xp_total, streak_days FROM users WHERE id = ?')
    .get(session.uid) as
    | {
        id: string;
        name: string;
        email: string;
        account_type: 'MENTOR' | 'STUDENT';
        title: string;
        xp_total: number;
        streak_days: number;
      }
    | undefined;

  if (!row) return null;
  const xpTotal = row.xp_total || 0;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    accountType: row.account_type,
    title: row.title,
    xpTotal,
    streakDays: row.streak_days || 0,
    rank: computeRank(xpTotal),
  };
}

export function getUserFromRequest(req: Request): AuthUser | null {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== 'string') return null;
  return getUserFromSessionToken(token);
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = getUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = user;
  next();
}

export function requireMentor(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.accountType !== 'MENTOR') {
    res.status(403).json({ error: 'Mentor privileges are required for this action.' });
    return;
  }
  next();
}
