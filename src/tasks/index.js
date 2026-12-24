import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { emailAddress, requireAdmin } from '../accounts/index.js';
import { HttpError, objectId, pagination, parse } from '../http.js';
import { checkDependencies, checkStatus } from './dependencies.js';
import { createWorkTime } from './work-time.js';

const status = z.enum(['todo', 'in_progress', 'done']);
const taskFields = z.strictObject({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  priority: z.enum(['low', 'medium', 'high']),
  estimateMinutes: z.int().min(1).max(1440).optional(),
  dueDate: z.iso.date().nullable().optional(),
  assigneeId: objectId,
  status: status.optional(),
  dependsOn: z.array(objectId).max(32).optional(),
});
const adminUpdate = taskFields.partial().refine((fields) => Object.keys(fields).length > 0, {
  message: 'At least one field is required.',
});
const memberUpdate = z.strictObject({ status });
const listQuery = pagination.extend({ status: status.optional() });

function taskResponse(task, user) {
  const { _id, assigneeId, dependsOn = [], completedAt = null, ...fields } = task;
  const result = {
    id: _id.toHexString(),
    assigneeId: assigneeId.toHexString(),
    ...fields,
    completedAt,
    dependencyCount: dependsOn.length,
  };
  if (user.role === 'admin') result.dependsOn = dependsOn.map((id) => id.toHexString());
  return result;
}

function visibleTasks(user) {
  return user.role === 'admin' ? {} : { assigneeId: user._id };
}

function taskNotFound() {
  return new HttpError(404, 'TASK_NOT_FOUND', 'Task not found.');
}

export function createTasks(db, accounts) {
  const collection = db.collection('tasks');
  const router = Router();
  const teamRouter = Router();
  const workspacesRouter = Router();
  const workTimeRouter = Router();
  const workTime = createWorkTime(db);
  router.use(accounts.authenticate);

  // The monolith runs one API process. Serialize validation and writes in that process.
  let pending = Promise.resolve();
  function withStableTasks(operation) {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  }

  function scopedTasks(teamId) {
    const scope = { teamId: teamId ?? { $exists: false } };
    const filter = (query) => ({ ...query, ...scope });
    return {
      find: (query, options) => collection.find(filter(query), options),
      findOne: (query, options) => collection.findOne(filter(query), options),
      countDocuments: (query) => collection.countDocuments(filter(query)),
      insertOne: (task) => collection.insertOne(teamId ? { ...task, teamId } : task),
      updateOne: (query, update) => collection.updateOne(filter(query), update),
      findOneAndUpdate: (query, update, options) =>
        collection.findOneAndUpdate(filter(query), update, options),
      deleteOne: (query) => collection.deleteOne(filter(query)),
    };
  }

  async function checkAssignee(id, teamId) {
    if (!(await accounts.isTeamMember(id, teamId))) {
      throw new HttpError(400, 'INVALID_ASSIGNEE', 'The assigned user must be on the team.');
    }
  }

  router.post('/', requireAdmin, async (request, response) => {
    const { teamId } = request.auth.user;
    const tasks = scopedTasks(teamId);
    const fields = parse(taskFields, request.body);
    const task = await withStableTasks(async () => {
      await checkAssignee(fields.assigneeId, teamId);
      const now = new Date();
      const task = {
        _id: new ObjectId(),
        description: '',
        estimateMinutes: 30,
        dueDate: null,
        status: 'todo',
        dependsOn: [],
        ...fields,
        completedAt: fields.status === 'done' ? now : null,
        createdAt: now,
        updatedAt: now,
      };
      await checkDependencies(tasks, task._id, task.dependsOn);
      await checkStatus(tasks, null, task);
      await tasks.insertOne(task);
      return task;
    });
    response
      .location(`/api/tasks/${task._id}`)
      .status(201)
      .json({ task: taskResponse(task, request.auth.user) });
  });

  router.get('/', async (request, response) => {
    const user = request.auth.user;
    const { teamId } = user;
    const tasks = scopedTasks(teamId);
    const { offset = 0, limit = 50, status: requestedStatus } = parse(listQuery, request.query);
    const filter = visibleTasks(user);
    if (requestedStatus) filter.status = requestedStatus;

    const items = await tasks.find(filter).sort({ _id: -1 }).skip(offset).limit(limit).toArray();
    response.json({ items: items.map((task) => taskResponse(task, user)), offset, limit });
  });

  router.get('/:id', async (request, response) => {
    const user = request.auth.user;
    const { teamId } = user;
    const tasks = scopedTasks(teamId);
    const id = parse(objectId, request.params.id);
    const task = await tasks.findOne({ _id: id, ...visibleTasks(user) });
    if (!task) throw taskNotFound();
    response.json({ task: taskResponse(task, user) });
  });

  router.patch('/:id', async (request, response) => {
    const user = request.auth.user;
    const { teamId } = user;
    const tasks = scopedTasks(teamId);
    const id = parse(objectId, request.params.id);
    const fields = parse(user.role === 'admin' ? adminUpdate : memberUpdate, request.body);
    const task = await withStableTasks(async () => {
      const filter = { _id: id, ...visibleTasks(user) };
      const current = await tasks.findOne(filter);
      if (!current) throw taskNotFound();

      if (fields.assigneeId && !fields.assigneeId.equals(current.assigneeId)) {
        await checkAssignee(fields.assigneeId, teamId);
      }
      const next = { ...current, ...fields };
      if (fields.dependsOn) await checkDependencies(tasks, id, fields.dependsOn);
      if (fields.dependsOn || fields.status) await checkStatus(tasks, current, next);

      const now = new Date();
      const updated = { ...fields, updatedAt: now };
      if (fields.status && fields.status !== current.status) {
        updated.completedAt = fields.status === 'done' ? now : null;
      }

      if (
        updated.status === 'done' ||
        (updated.assigneeId && !updated.assigneeId.equals(current.assigneeId))
      ) {
        await workTime.stop(current.assigneeId, id.toHexString());
      }
      return tasks.findOneAndUpdate(filter, { $set: updated }, { returnDocument: 'after' });
    });
    if (!task) throw taskNotFound();
    response.json({ task: taskResponse(task, user) });
  });

  router.delete('/:id', requireAdmin, async (request, response) => {
    const tasks = scopedTasks(request.auth.user.teamId);
    const id = parse(objectId, request.params.id);
    await withStableTasks(async () => {
      const dependent = await tasks.findOne({ dependsOn: id }, { projection: { _id: 1 } });
      if (dependent) {
        throw new HttpError(
          409,
          'TASK_IS_DEPENDENCY',
          'Remove this task from dependent tasks before deleting it.',
        );
      }
      const current = await tasks.findOne({ _id: id });
      if (!current) throw taskNotFound();
      await workTime.stop(current.assigneeId, id.toHexString());
      const result = await tasks.deleteOne({ _id: id });
      if (result.deletedCount === 0) throw taskNotFound();
    });
    response.status(204).end();
  });

  function planSnapshot(teamId) {
    const tasks = scopedTasks(teamId);
    return withStableTasks(async () => {
      const projection = {
        _id: 1,
        title: 1,
        assigneeId: 1,
        status: 1,
        priority: 1,
        estimateMinutes: 1,
        dueDate: 1,
        dependsOn: 1,
        createdAt: 1,
        completedAt: 1,
      };
      const documents = await tasks.find({}, { projection }).toArray();
      return documents.map(({ _id, assigneeId, dependsOn = [], ...fields }) => ({
        ...fields,
        id: _id.toHexString(),
        assigneeId: assigneeId.toHexString(),
        dependsOn: dependsOn.map((id) => id.toHexString()),
      }));
    });
  }

  workspacesRouter.use(accounts.authenticateIdentity);
  workspacesRouter.get('/', async (request, response) => {
    const user = request.auth.user;
    const items = await accounts.workspaces.list(user);
    if (user.role === 'admin' || user.teamMember !== false) {
      items.unshift({ id: null, name: 'Tempo', role: user.role, founder: false, pending: false });
    } else if (user.teamInvitePending === true) {
      items.unshift({ id: null, name: 'Tempo', role: 'member', founder: false, pending: true });
    }
    response.json({ items });
  });
  workspacesRouter.post('/', async (request, response) => {
    const { name } = parse(z.strictObject({ name: z.string().trim().min(1).max(80) }), request.body);
    const team = await accounts.workspaces.create(name, request.auth.user._id);
    response.status(201).json({ team });
  });
  workspacesRouter.post('/:id/accept', async (request, response) => {
    const teamId = parse(objectId, request.params.id).toHexString();
    await withStableTasks(() => accounts.workspaces.accept(teamId, request.auth.user._id));
    response.status(204).end();
  });

  teamRouter.use(accounts.authenticate);
  teamRouter.get('/', async (request, response) => {
    response.json({ items: await accounts.listTeam(request.auth.user) });
  });
  teamRouter.post('/invitations', requireAdmin, async (request, response) => {
    const actor = request.auth.user;
    if (actor.teamId) {
      const { email } = parse(z.strictObject({ email: emailAddress }), request.body);
      await withStableTasks(() => accounts.workspaces.invite(actor.teamId, actor._id, email));
    } else {
      const { userId } = parse(z.strictObject({ userId: objectId }), request.body);
      await withStableTasks(() => accounts.invite(userId));
    }
    response.status(204).end();
  });
  teamRouter.post('/invitations/accept', async (request, response) => {
    parse(z.strictObject({}), request.body ?? {});
    if (request.auth.user.teamId)
      throw new HttpError(409, 'ALREADY_ON_TEAM', 'This account is already on the team.');
    await withStableTasks(() => accounts.acceptInvitation(request.auth.user._id));
    response.status(204).end();
  });
  teamRouter.patch('/:id/role', requireAdmin, async (request, response) => {
    const actor = request.auth.user;
    if (!actor.teamId) throw new HttpError(403, 'FORBIDDEN', 'Roles are managed in named teams.');
    const id = parse(objectId, request.params.id);
    const { role } = parse(z.strictObject({ role: z.enum(['member', 'admin']) }), request.body);
    await withStableTasks(() => accounts.workspaces.manage(actor.teamId, actor._id, id, role));
    response.status(204).end();
  });
  teamRouter.patch('/:id', requireAdmin, async (request, response) => {
    const actor = request.auth.user;
    const tasks = scopedTasks(actor.teamId);
    const id = parse(objectId, request.params.id);
    parse(z.strictObject({ member: z.literal(false) }), request.body);
    async function checkNoTasks() {
      if (await tasks.findOne({ assigneeId: id }, { projection: { _id: 1 } })) {
        throw new HttpError(409, 'MEMBER_HAS_TASKS', 'Reassign the member’s tasks before removing them.');
      }
    }
    await withStableTasks(async () => {
      if (actor.teamId) {
        await accounts.workspaces.manage(actor.teamId, actor._id, id, null, checkNoTasks);
      } else {
        await checkNoTasks();
        await accounts.removeFromTeam(id);
      }
    });
    response.status(204).end();
  });

  workTimeRouter.use(accounts.authenticate);
  workTimeRouter.get('/', async (request, response) => {
    const { date = new Date().toISOString().slice(0, 10) } = parse(
      z.strictObject({ date: z.iso.date().optional() }),
      request.query,
    );
    response.json(await workTime.summarize(request.auth.user._id, date));
  });
  workTimeRouter.patch('/capacity', async (request, response) => {
    const { capacityMinutes } = parse(
      z.strictObject({ capacityMinutes: z.int().min(0).max(1440) }),
      request.body,
    );
    await withStableTasks(() => workTime.setCapacity(request.auth.user._id, capacityMinutes));
    response.status(204).end();
  });
  workTimeRouter.post('/start', async (request, response) => {
    const { taskId } = parse(z.strictObject({ taskId: objectId }), request.body);
    const owner = request.auth.user._id;
    const tasks = scopedTasks(request.auth.user.teamId);
    await withStableTasks(async () => {
      const task = await tasks.findOne({ _id: taskId, assigneeId: owner });
      if (!task) throw taskNotFound();
      if (task.status === 'done') throw new HttpError(409, 'TASK_FINISHED', 'This task is already complete.');
      await checkStatus(tasks, task, { ...task, status: 'in_progress' });
      const started = await workTime.start(owner, taskId.toHexString());
      if (task.status === 'todo') {
        try {
          await tasks.updateOne(
            { _id: taskId, assigneeId: owner },
            {
              $set: { status: 'in_progress', updatedAt: new Date() },
            },
          );
        } catch (error) {
          if (started) await workTime.stop(owner, taskId.toHexString());
          throw error;
        }
      }
    });
    response.status(204).end();
  });
  workTimeRouter.post('/stop', async (request, response) => {
    parse(z.strictObject({}), request.body ?? {});
    await withStableTasks(() => workTime.stop(request.auth.user._id));
    response.status(204).end();
  });

  return { router, teamRouter, workspacesRouter, workTimeRouter, workTime, planSnapshot };
}
