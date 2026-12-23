import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { requireAdmin } from '../accounts/index.js';
import { HttpError, objectId, pagination, parse } from '../http.js';
import { checkDependencies, checkStatus } from './dependencies.js';

const status = z.enum(['todo', 'in_progress', 'done']);
const taskFields = z.strictObject({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  priority: z.enum(['low', 'medium', 'high']),
  estimateMinutes: z.int().min(1).max(1440),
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
  const tasks = db.collection('tasks');
  const router = Router();
  router.use(accounts.authenticate);

  // The monolith runs one API process. Serialize validation and writes in that process.
  let pending = Promise.resolve();
  function withStableTasks(operation) {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  }

  async function checkAssignee(id) {
    if (!(await accounts.isUser(id))) {
      throw new HttpError(400, 'INVALID_ASSIGNEE', 'The assigned user does not exist.');
    }
  }

  router.post('/', requireAdmin, async (request, response) => {
    const fields = parse(taskFields, request.body);
    await checkAssignee(fields.assigneeId);
    const task = await withStableTasks(async () => {
      const now = new Date();
      const task = {
        _id: new ObjectId(),
        description: '',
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
    response.location(`/api/tasks/${task._id}`)
      .status(201).json({ task: taskResponse(task, request.auth.user) });
  });

  router.get('/', async (request, response) => {
    const user = request.auth.user;
    const { offset = 0, limit = 50, status: requestedStatus } = parse(listQuery, request.query);
    const filter = visibleTasks(user);
    if (requestedStatus) filter.status = requestedStatus;

    const items = await tasks.find(filter).sort({ _id: -1 }).skip(offset).limit(limit).toArray();
    response.json({ items: items.map((task) => taskResponse(task, user)), offset, limit });
  });

  router.get('/:id', async (request, response) => {
    const user = request.auth.user;
    const id = parse(objectId, request.params.id);
    const task = await tasks.findOne({ _id: id, ...visibleTasks(user) });
    if (!task) throw taskNotFound();
    response.json({ task: taskResponse(task, user) });
  });

  router.patch('/:id', async (request, response) => {
    const user = request.auth.user;
    const id = parse(objectId, request.params.id);
    const fields = parse(user.role === 'admin' ? adminUpdate : memberUpdate, request.body);
    if (fields.assigneeId) await checkAssignee(fields.assigneeId);

    const task = await withStableTasks(async () => {
      const filter = { _id: id, ...visibleTasks(user) };
      const current = await tasks.findOne(filter);
      if (!current) throw taskNotFound();

      const next = { ...current, ...fields };
      if (fields.dependsOn) await checkDependencies(tasks, id, fields.dependsOn);
      if (fields.dependsOn || fields.status) await checkStatus(tasks, current, next);

      const now = new Date();
      const updated = { ...fields, updatedAt: now };
      if (fields.status && fields.status !== current.status) {
        updated.completedAt = fields.status === 'done' ? now : null;
      }

      return tasks.findOneAndUpdate(filter, { $set: updated }, { returnDocument: 'after' });
    });
    if (!task) throw taskNotFound();
    response.json({ task: taskResponse(task, user) });
  });

  router.delete('/:id', requireAdmin, async (request, response) => {
    const id = parse(objectId, request.params.id);
    await withStableTasks(async () => {
      const dependent = await tasks.findOne({ dependsOn: id }, { projection: { _id: 1 } });
      if (dependent) {
        throw new HttpError(409, 'TASK_IS_DEPENDENCY', 'Remove this task from dependent tasks before deleting it.');
      }
      const result = await tasks.deleteOne({ _id: id });
      if (result.deletedCount === 0) throw taskNotFound();
    });
    response.status(204).end();
  });

  function planSnapshot() {
    return withStableTasks(async () => {
      const projection = {
        _id: 1, title: 1, assigneeId: 1, status: 1, priority: 1, estimateMinutes: 1,
        dueDate: 1, dependsOn: 1, createdAt: 1, completedAt: 1,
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

  return { router, planSnapshot };
}
