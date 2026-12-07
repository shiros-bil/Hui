// AI RP Studio API: accounts + per-user document sync. Secrets (provider API keys) are never accepted or stored.
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { and, eq, gt, sql } from 'drizzle-orm';
import { db, pool } from './db.js';
import { docs, resetTokens, users, MIGRATION_SQL } from './schema.js';

const JWT_SECRET = process.env.JWT_SECRET ?? '';
if (JWT_SECRET.length < 32) throw new Error('JWT_SECRET (>=32 chars) is required');
const PORT = Number(process.env.PORT ?? 8787);
const COLLS = ['characters', 'personas', 'lorebooks', 'presets', 'providers', 'chats', 'regex'] as const;

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: false }));
app.use(express.json({ limit: '25mb' }));
app.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });
if (process.env.REQUIRE_HTTPS === '1') app.use((req, res, next) => (req.secure ? next() : res.status(400).json({ error: 'HTTPS required' })));

type Authed = Request & { userId?: string };
const wrap = (fn: (req: Authed, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

function issue(u: { id: string; tokenVersion: number }) {
  return {
    accessToken: jwt.sign({ sub: u.id, typ: 'access' }, JWT_SECRET, { expiresIn: '15m' }),
    refreshToken: jwt.sign({ sub: u.id, typ: 'refresh', v: u.tokenVersion }, JWT_SECRET, { expiresIn: '60d' }),
  };
}
const pub = (u: typeof users.$inferSelect) => ({ id: u.id, email: u.email, displayName: u.displayName, avatar: u.avatar });

function auth(req: Authed, res: Response, next: NextFunction) {
  const t = req.headers.authorization?.replace(/^Bearer /, '');
  try {
    const p = jwt.verify(t ?? '', JWT_SECRET) as jwt.JwtPayload;
    if (p.typ !== 'access') throw new Error();
    req.userId = p.sub;
    next();
  } catch { res.status(401).json({ error: 'Не авторизован' }); }
}

const Email = z.string().trim().toLowerCase().email().max(254);
const Password = z.string().min(8).max(200);

app.get('/health', (_req, res) => { res.json({ ok: true }); });

app.post('/auth/register', authLimiter, wrap(async (req, res) => {
  const b = z.object({ email: Email, password: Password, displayName: z.string().trim().min(1).max(60) }).parse(req.body);
  const exists = await db.query.users.findFirst({ where: eq(users.email, b.email) });
  if (exists) return res.status(409).json({ error: 'Email уже зарегистрирован' });
  const [u] = await db.insert(users).values({ email: b.email, passwordHash: await bcrypt.hash(b.password, 12), displayName: b.displayName }).returning();
  res.json({ user: pub(u), ...issue(u) });
}));

app.post('/auth/login', authLimiter, wrap(async (req, res) => {
  const b = z.object({ email: Email, password: z.string().max(200) }).parse(req.body);
  const u = await db.query.users.findFirst({ where: eq(users.email, b.email) });
  if (!u || !(await bcrypt.compare(b.password, u.passwordHash))) return res.status(401).json({ error: 'Неверный email или пароль' });
  res.json({ user: pub(u), ...issue(u) });
}));

app.post('/auth/refresh', authLimiter, wrap(async (req, res) => {
  const { refreshToken } = z.object({ refreshToken: z.string().max(2000) }).parse(req.body);
  try {
    const p = jwt.verify(refreshToken, JWT_SECRET) as jwt.JwtPayload;
    const u = p.typ === 'refresh' && (await db.query.users.findFirst({ where: eq(users.id, String(p.sub)) }));
    if (!u || u.tokenVersion !== p.v) throw new Error();
    res.json(issue(u));
  } catch { res.status(401).json({ error: 'Сессия истекла' }); }
}));

const mailer = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
app.post('/auth/forgot', authLimiter, wrap(async (req, res) => {
  const { email } = z.object({ email: Email }).parse(req.body);
  const u = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (u) {
    const token = crypto.randomBytes(24).toString('base64url');
    await db.insert(resetTokens).values({ tokenHash: crypto.createHash('sha256').update(token).digest('hex'), userId: u.id, expiresAt: new Date(Date.now() + 30 * 60_000) });
    if (mailer) await mailer.sendMail({ from: process.env.MAIL_FROM ?? 'no-reply@localhost', to: u.email, subject: 'AI RP Studio — восстановление пароля', text: `Код для сброса пароля (действует 30 минут):\n\n${token}` });
    else console.warn('[forgot] SMTP_URL not configured; reset email not sent');
  }
  res.json({ ok: true }); // same answer whether or not the email exists
}));

app.post('/auth/reset', authLimiter, wrap(async (req, res) => {
  const b = z.object({ token: z.string().min(10).max(200), password: Password }).parse(req.body);
  const h = crypto.createHash('sha256').update(b.token).digest('hex');
  const t = await db.query.resetTokens.findFirst({ where: and(eq(resetTokens.tokenHash, h), gt(resetTokens.expiresAt, new Date())) });
  if (!t) return res.status(400).json({ error: 'Код недействителен или истёк' });
  await db.update(users).set({ passwordHash: await bcrypt.hash(b.password, 12), tokenVersion: sql`${users.tokenVersion} + 1` }).where(eq(users.id, t.userId));
  await db.delete(resetTokens).where(eq(resetTokens.userId, t.userId));
  res.json({ ok: true });
}));

app.get('/me', auth, wrap(async (req, res) => {
  const u = await db.query.users.findFirst({ where: eq(users.id, req.userId!) });
  if (!u) return res.status(404).json({ error: 'Нет пользователя' });
  res.json(pub(u));
}));

app.patch('/me', auth, wrap(async (req, res) => {
  const b = z.object({ displayName: z.string().trim().min(1).max(60).optional(), avatar: z.string().max(3_000_000).regex(/^(data:image\/(png|jpe?g|webp);base64,|https:\/\/)/).nullable().optional() }).parse(req.body);
  const [u] = await db.update(users).set(b).where(eq(users.id, req.userId!)).returning();
  res.json(pub(u));
}));

app.post('/me/password', auth, wrap(async (req, res) => {
  const b = z.object({ oldPassword: z.string().max(200), newPassword: Password }).parse(req.body);
  const u = await db.query.users.findFirst({ where: eq(users.id, req.userId!) });
  if (!u || !(await bcrypt.compare(b.oldPassword, u.passwordHash))) return res.status(401).json({ error: 'Неверный текущий пароль' });
  await db.update(users).set({ passwordHash: await bcrypt.hash(b.newPassword, 12), tokenVersion: u.tokenVersion + 1 }).where(eq(users.id, u.id));
  res.json({ ok: true });
}));

app.delete('/me', auth, wrap(async (req, res) => {
  const b = z.object({ password: z.string().max(200) }).parse(req.body);
  const u = await db.query.users.findFirst({ where: eq(users.id, req.userId!) });
  if (!u || !(await bcrypt.compare(b.password, u.passwordHash))) return res.status(401).json({ error: 'Неверный пароль' });
  await db.delete(users).where(eq(users.id, u.id)); // cascades to docs and reset tokens
  res.json({ ok: true });
}));

app.get('/sync', auth, wrap(async (req, res) => {
  const since = z.coerce.number().int().min(0).parse(req.query.since ?? 0);
  const serverTime = Date.now();
  const rows = await db.select().from(docs).where(and(eq(docs.userId, req.userId!), gt(docs.serverTime, since)));
  res.json({ serverTime, docs: rows.map((r) => ({ coll: r.coll, id: r.id, data: r.data, updatedAt: r.updatedAt, deleted: r.deleted })) });
}));

const Doc = z.object({ coll: z.enum(COLLS), id: z.string().min(1).max(100), data: z.record(z.string(), z.unknown()).nullable(), updatedAt: z.number().int().min(0), deleted: z.boolean().optional() });
app.post('/sync', auth, wrap(async (req, res) => {
  const { docs: items } = z.object({ docs: z.array(Doc).max(200) }).parse(req.body);
  const now = Date.now();
  for (const d of items) {
    // Defense in depth: never persist anything that looks like a credential.
    if (d.data) for (const k of Object.keys(d.data)) if (/^(api_?key|apikey|secret|password|token)$/i.test(k)) delete d.data[k];
    await db.insert(docs).values({ userId: req.userId!, coll: d.coll, id: d.id, data: d.data, updatedAt: d.updatedAt, serverTime: now, deleted: !!d.deleted })
      .onConflictDoUpdate({ target: [docs.userId, docs.coll, docs.id], set: { data: d.data, updatedAt: d.updatedAt, serverTime: now, deleted: !!d.deleted }, setWhere: sql`${docs.updatedAt} <= ${d.updatedAt}` });
  }
  res.json({ ok: true, serverTime: now });
}));

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof z.ZodError) return res.status(400).json({ error: 'Некорректные данные', details: err.issues.map((i) => i.path.join('.') + ': ' + i.message) });
  console.error(err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

await pool.query(MIGRATION_SQL);
app.listen(PORT, () => console.log(`AI RP Studio server on :${PORT}`));
