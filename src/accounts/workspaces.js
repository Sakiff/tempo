import { ObjectId } from 'mongodb';
import { HttpError } from '../http.js';

const memberRow = (team, id) => team?.members.find((entry) => entry.userId === id.toHexString());
const active = (member) => member && !member.pending;
const inaccessible = () =>
  new HttpError(403, 'TEAM_ACCESS_DENIED', 'This team is unavailable to this account.');

export function createWorkspaces(db) {
  const teams = db.collection('teams');
  const users = db.collection('users');
  const get = (id) => teams.findOne({ _id: new ObjectId(id) });

  function descriptor(team, row) {
    return {
      id: team._id.toHexString(),
      name: team.name,
      role: row.role,
      founder: row.userId === team.ownerId,
      pending: row.pending,
    };
  }

  async function list(user) {
    const rows = await teams.find({ 'members.userId': user._id.toHexString() }).toArray();
    return rows.map((team) => descriptor(team, memberRow(team, user._id)));
  }

  async function create(name, id) {
    const ownerId = id.toHexString();
    const row = { userId: ownerId, role: 'admin', pending: false };
    const team = { _id: new ObjectId(), name, ownerId, members: [row], createdAt: new Date() };
    await teams.insertOne(team);
    return descriptor(team, row);
  }

  async function access(teamId, userId) {
    const team = await get(teamId);
    const row = memberRow(team, userId);
    if (!active(row)) throw inaccessible();
    return descriptor(team, row);
  }

  async function isMember(teamId, userId) {
    return Boolean(active(memberRow(await get(teamId), userId)));
  }

  async function roster(teamId, includePending = false) {
    const team = await get(teamId);
    if (!team) throw inaccessible();
    const rows = team.members.filter((entry) => includePending || active(entry));
    const accounts = await users
      .find(
        { _id: { $in: rows.map(({ userId }) => new ObjectId(userId)) } },
        {
          projection: includePending ? { name: 1, email: 1 } : { name: 1 },
        },
      )
      .toArray();
    const byId = new Map(accounts.map((user) => [user._id.toHexString(), user]));
    return rows
      .filter(({ userId }) => byId.has(userId))
      .map(({ userId, role, pending }) => ({
        id: userId,
        name: byId.get(userId).name,
        role,
        founder: userId === team.ownerId,
        ...(includePending
          ? { email: byId.get(userId).email, teamMember: !pending, teamInvitePending: pending }
          : {}),
      }));
  }

  async function requireManager(teamId, actor) {
    const team = await get(teamId);
    const row = memberRow(team, actor);
    if (!active(row) || row.role !== 'admin') throw inaccessible();
    return team;
  }

  const save = (team, members) => teams.updateOne({ _id: team._id }, { $set: { members } });

  async function invite(teamId, actor, email) {
    const team = await requireManager(teamId, actor);
    const user = await users.findOne({ email }, { projection: { _id: 1 } });
    if (!user) throw new HttpError(404, 'USER_NOT_FOUND', 'An account with that email was not found.');
    const previous = memberRow(team, user._id);
    if (active(previous)) throw new HttpError(409, 'ALREADY_ON_TEAM', 'This account is already on the team.');
    if (previous?.pending) return;
    await save(team, [...team.members, { userId: user._id.toHexString(), role: 'member', pending: true }]);
  }

  async function accept(teamId, actor) {
    const team = await get(teamId);
    const row = memberRow(team, actor);
    if (!row) throw new HttpError(409, 'NO_TEAM_INVITATION', 'There is no invitation to accept.');
    if (!row.pending) return;
    await save(
      team,
      team.members.map((entry) => (entry === row ? { ...entry, pending: false } : entry)),
    );
  }

  async function manage(teamId, actor, target, role, beforeRemoval) {
    const team = await requireManager(teamId, actor);
    const row = memberRow(team, target);
    if (target.toHexString() === team.ownerId) {
      throw new HttpError(
        409,
        'TEAM_FOUNDER_PROTECTED',
        'The team founder cannot be removed or have their role changed.',
      );
    }
    if (!active(row)) throw new HttpError(404, 'USER_NOT_FOUND', 'This account is not on the team.');
    if (!role && beforeRemoval) await beforeRemoval();
    await save(
      team,
      role
        ? team.members.map((entry) => (entry === row ? { ...entry, role } : entry))
        : team.members.filter((entry) => entry !== row),
    );
  }

  return { list, create, access, isMember, roster, invite, accept, manage };
}
