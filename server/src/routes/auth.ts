import { Router } from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.ts';
import {
  clearSessionCookie,
  getUserFromRequest,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from '../auth.ts';
import { computeRank } from '../gamification.ts';

const router = Router();

function formatUserPayload(row: {
  id: string;
  name: string;
  email: string;
  account_type: 'MENTOR' | 'STUDENT';
  title: string;
  xp_total?: number;
  streak_days?: number;
}) {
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

router.get('/me', (req, res) => {
  const user = getUserFromRequest(req);
  res.json({ user });
});

router.get('/demo-accounts', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.account_type, u.title, rm.current_role
       FROM users u
       LEFT JOIN room_members rm ON rm.user_id = u.id AND rm.room_id = 'room_acme_billing'
       WHERE u.id IN (
         'usr_mentor_elena',
         'usr_student_aarav',
         'usr_student_maya',
         'usr_student_liam',
         'usr_student_priya',
         'usr_student_noah'
       )
       ORDER BY CASE u.account_type WHEN 'MENTOR' THEN 0 ELSE 1 END, u.name ASC`
    )
    .all();
  res.json({ accounts: rows });
});

router.post('/demo-login', (req, res) => {
  const { userId } = req.body || {};
  if (!userId || typeof userId !== 'string' || !userId.startsWith('usr_')) {
    res.status(400).json({ error: 'Invalid demo account selection.' });
    return;
  }
  const db = getDb();
  const user = db
    .prepare('SELECT id, name, email, account_type, title, xp_total, streak_days FROM users WHERE id = ?')
    .get(userId) as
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

  if (!user) {
    res.status(404).json({ error: 'Demo account not found.' });
    return;
  }

  setSessionCookie(res, user.id, req.secure);
  res.json({ user: formatUserPayload(user) });
});

router.post('/signup', (req, res) => {
  const { name, email, password, accountType, title } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPassword = typeof password === 'string' ? password : '';
  const cleanType = accountType === 'MENTOR' || accountType === 'STUDENT' ? accountType : null;

  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (cleanPassword.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (!cleanType) {
    res.status(400).json({ error: 'Account type must be Mentor or Student.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
  const defaultTitle =
    typeof title === 'string' && title.trim()
      ? title.trim()
      : cleanType === 'MENTOR'
      ? 'Engineering Mentor'
      : 'Software Engineering Intern';

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, account_type, title, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, cleanName, cleanEmail, hashPassword(cleanPassword), cleanType, defaultTitle, new Date().toISOString());

  setSessionCookie(res, id, req.secure);
  res.status(201).json({
    user: formatUserPayload({
      id,
      name: cleanName,
      email: cleanEmail,
      account_type: cleanType,
      title: defaultTitle,
      xp_total: 0,
      streak_days: 0,
    }),
  });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPassword = typeof password === 'string' ? password : '';

  if (!cleanEmail || !cleanPassword) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, name, email, password_hash, account_type, title, xp_total, streak_days FROM users WHERE email = ?')
    .get(cleanEmail) as
    | {
        id: string;
        name: string;
        email: string;
        password_hash: string;
        account_type: 'MENTOR' | 'STUDENT';
        title: string;
        xp_total: number;
        streak_days: number;
      }
    | undefined;

  if (!row || !verifyPassword(cleanPassword, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  setSessionCookie(res, row.id, req.secure);
  res.json({ user: formatUserPayload(row) });
});

router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

export default router;
