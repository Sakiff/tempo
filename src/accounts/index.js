import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { createAccountIndexes } from '../migrations.js';
import { HttpError, objectId, pagination, parse } from '../http.js';
import { hashPassword, hashToken, matchesPassword } from './credentials.js';
import { createWorkspaces } from './workspaces.js';

const hour = 60 * 60 * 1000;
export const emailAddress = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().min(1).max(128);
const loginFields = z.strictObject({ email: emailAddress, password });
const registerFields = loginFields.extend({
  name: z.string().trim().min(1).max(80),
  password: password.min(8),
});

function isInTeam(user) {
  return Boolean(user && (user.role === 'admin' || user.teamMember !== false));
}

function publicUser(user) {
  return {
    id: user._id.toHexString(),
    name: user.name,
    email: user.email,
    role: user.role,
    teamId: user.teamId ?? null,
    teamMember: isInTeam(user),
    teamInvitePending: !isInTeam(user) && user.teamInvitePending === true,
  };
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
  const workspaces = createWorkspaces(db);
  const users = db.collection('users');
  const sessions = db.collection('sessions');
  const authRouter = Router();
  const usersRouter = Router();
  let indexes;

  function ensureIndexes() {
    indexes ??= createAccountIndexes(db).catch((error) => {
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

  async function authenticateIdentity(request, response, next) {
    const match = /^Bearer ([\da-f]{64})$/i.exec(request.get('Authorization') ?? '');
    if (!match) throw unauthenticated();

    const sessionId = hashToken(match[1]);
    const session = await sessions.findOne({ _id: sessionId, expiresAt: { $gt: new Date() } });
    if (!session) throw unauthenticated();

    const user = await users.findOne({ _id: session.userId }, { projection: { password: 0 } });
    if (!user) throw unauthenticated();

    response.set('Cache-Control', 'no-store');
    request.auth = { user, sessionId };
    return next();
  }

  async function authenticate(request, response, next) {
    await authenticateIdentity(request, response, async () => {
      const value = request.get('X-Tempo-Team');
      if (value) {
        const teamId = parse(objectId, value).toHexString();
        const profile = await workspaces.access(teamId, request.auth.user._id);
        request.auth.user = {
          ...request.auth.user,
          teamId,
          role: profile.role,
          teamMember: true,
          teamInvitePending: false,
        };
      }
      next();
    });
  }

  authRouter.post('/register', authLimiter, async (request, response) => {
    const fields = parse(registerFields, request.body);
    await ensureIndexes();
    const user = {
      name: fields.name,
      email: fields.email,
      password: await hashPassword(fields.password),
      role: 'member',
      teamMember: false,
      teamInvitePending: false,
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

  authRouter.post('/logout', authenticateIdentity, async (request, response) => {
    await sessions.deleteOne({ _id: request.auth.sessionId });
    response.status(204).end();
  });

  usersRouter.get('/', authenticate, requireAdmin, async (request, response) => {
    const { offset = 0, limit = 50 } = parse(pagination, request.query);
    if (request.auth.user.teamId) {
      const roster = await workspaces.roster(request.auth.user.teamId, true);
      response.json({ items: roster.slice(offset, offset + limit), offset, limit });
      return;
    }
    const items = await users
      .find({}, { projection: { password: 0 } })
      .sort({ _id: 1 })
      .skip(offset)
      .limit(limit)
      .toArray();
    response.json({ items: items.map(publicUser), offset, limit });
  });

  async function findTeamAccount(id) {
    return users.findOne({ _id: id }, { projection: { role: 1, teamMember: 1 } });
  }

  async function isTeamMember(id, teamId) {
    if (teamId) return workspaces.isMember(teamId, id);
    return isInTeam(await findTeamAccount(id));
  }

  async function listTeam(user) {
    if (user.teamId) return workspaces.roster(user.teamId);
    if (!isInTeam(user)) {
      throw new HttpError(403, 'NOT_ON_TEAM', 'Accept an invitation to view the team.');
    }
    const people = await users
      .find({}, { projection: { name: 1, role: 1, teamMember: 1 } })
      .sort({ _id: 1 })
      .toArray();
    return people.filter(isInTeam).map(({ _id, name, role }) => ({ id: _id.toHexString(), name, role }));
  }

  async function invite(id) {
    const result = await users.updateOne(
      { _id: id, role: 'member', teamMember: false },
      { $set: { teamInvitePending: true } },
    );
    if (result.matchedCount) return;
    const user = await findTeamAccount(id);
    if (!user) throw new HttpError(404, 'USER_NOT_FOUND', 'This account does not exist.');
    throw new HttpError(409, 'ALREADY_ON_TEAM', 'This account is already on the team.');
  }

  async function acceptInvitation(id) {
    const result = await users.updateOne(
      { _id: id, teamMember: false, teamInvitePending: true },
      { $set: { teamMember: true, teamInvitePending: false } },
    );
    if (result.matchedCount || (await isTeamMember(id))) return;
    throw new HttpError(409, 'NO_TEAM_INVITATION', 'There is no invitation to accept.');
  }

  async function removeFromTeam(id) {
    const user = await findTeamAccount(id);
    if (!user) throw new HttpError(404, 'USER_NOT_FOUND', 'This account does not exist.');
    if (user.role === 'admin') {
      throw new HttpError(409, 'CANNOT_REMOVE_ADMIN', 'Admins are always on the team.');
    }
    if (!isInTeam(user)) return;
    await users.updateOne({ _id: id }, { $set: { teamMember: false, teamInvitePending: false } });
  }

  return {
    authRouter,
    usersRouter,
    authenticate,
    authenticateIdentity,
    workspaces,
    isTeamMember,
    listTeam,
    invite,
    acceptInvitation,
    removeFromTeam,
  };
}
