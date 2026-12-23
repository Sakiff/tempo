import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { HttpError, pagination, parse } from '../http.js';
import { hashPassword, hashToken, matchesPassword } from './credentials.js';

const hour = 60 * 60 * 1000;
export const emailAddress = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().min(1).max(128);
const loginFields = z.strictObject({ email: emailAddress, password });
const registerFields = loginFields.extend({
  name: z.string().trim().min(1).max(80),
  password: password.min(15),
});

function publicUser(user) {
  return { id: user._id.toHexString(), name: user.name, email: user.email, role: user.role };
}

function unauthenticated() {
  return new HttpError(401, 'UNAUTHENTICATED', 'A valid session token is required.');
}

export function requireAdmin(request, _response, next) {
  if (request.auth.user.role !== 'admin') {
    throw new HttpError(403, 'FORBIDDEN', 'This action requires the admin role.');
  }
  next();
}

export function createAccounts(db) {
  const users = db.collection('users');
  const sessions = db.collection('sessions');
  const authRouter = Router();
  const usersRouter = Router();
  let indexes;

  function ensureIndexes() {
    indexes ??= Promise.all([
      users.createIndex({ email: 1 }, { unique: true }),
      sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ]).catch((error) => {
      indexes = undefined;
      throw error;
    });
    return indexes;
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: { code: 'TOO_MANY_REQUESTS', message: 'Try again in a few minutes.' },
    },
  });

  async function authenticate(request, response, next) {
    const match = /^Bearer ([\da-f]{64})$/i.exec(request.get('Authorization') ?? '');
    if (!match) throw unauthenticated();

    const sessionId = hashToken(match[1]);
    const session = await sessions.findOne({ _id: sessionId, expiresAt: { $gt: new Date() } });
    if (!session) throw unauthenticated();

    const user = await users.findOne({ _id: session.userId }, { projection: { password: 0 } });
    if (!user) throw unauthenticated();

    response.set('Cache-Control', 'no-store');
    request.auth = { user, sessionId };
    next();
  }

  authRouter.post('/register', authLimiter, async (request, response) => {
    const fields = parse(registerFields, request.body);
    await ensureIndexes();
    const user = {
      name: fields.name,
      email: fields.email,
      password: await hashPassword(fields.password),
      role: 'member',
      createdAt: new Date(),
    };

    try {
      const result = await users.insertOne(user);
      response.status(201).json({ user: publicUser({ ...user, _id: result.insertedId }) });
    } catch (error) {
      if (error.code !== 11000) throw error;
      throw new HttpError(409, 'EMAIL_EXISTS', 'This email is already registered.');
    }
  });

  authRouter.post('/login', authLimiter, async (request, response) => {
    const fields = parse(loginFields, request.body);
    const user = await users.findOne({ email: fields.email });
    const valid = await matchesPassword(fields.password, user?.password);
    if (!user || !valid) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }

    await ensureIndexes();
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * hour);
    await sessions.insertOne({ _id: hashToken(token), userId: user._id, expiresAt });
    response.set('Cache-Control', 'no-store').json({ token, expiresAt, user: publicUser(user) });
  });

  authRouter.get('/me', authenticate, (request, response) => {
    response.json({ user: publicUser(request.auth.user) });
  });

  authRouter.post('/logout', authenticate, async (request, response) => {
    await sessions.deleteOne({ _id: request.auth.sessionId });
    response.status(204).end();
  });

  usersRouter.get('/', authenticate, requireAdmin, async (request, response) => {
    const { offset = 0, limit = 50 } = parse(pagination, request.query);
    const items = await users.find({}, { projection: { password: 0 } })
      .sort({ _id: 1 }).skip(offset).limit(limit).toArray();
    response.json({ items: items.map(publicUser), offset, limit });
  });

  async function isUser(id) {
    return Boolean(await users.findOne({ _id: id }, { projection: { _id: 1 } }));
  }

  return { authRouter, usersRouter, authenticate, isUser };
}
