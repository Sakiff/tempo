import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin } from '../accounts/index.js';
import { HttpError, objectId, pagination, parse } from '../http.js';

const status = z.enum(['todo', 'in_progress', 'done']);
const taskFields = z.strictObject({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  priority: z.enum(['low', 'medium', 'high']),
  estimateMinutes: z.int().min(1).max(1440),
  dueDate: z.iso.date().nullable().optional(),
  assigneeId: objectId,
  status: status.optional(),
});
const adminUpdate = taskFields.partial().refine((fields) => Object.keys(fields).length > 0, {
  message: 'At least one field is required.',
});
const memberUpdate = z.strictObject({ status });
const listQuery = pagination.extend({ status: status.optional() });

function taskResponse(task) {
  const { _id, assigneeId, ...fields } = task;
  return { id: _id.toHexString(), assigneeId: assigneeId.toHexString(), ...fields };
}

function visibleTasks(user) {
  return user.role === 'admin' ? {} : { assigneeId: user._id };
}

function taskNotFound() {
  return new HttpError(404, 'TASK_NOT_FOUND', 'Task not found.');
}

export function createTasksRouter(db, accounts) {
  const tasks = db.collection('tasks');
  const router = Router();
  router.use(accounts.authenticate);

  async function checkAssignee(id) {
    if (!(await accounts.isUser(id))) {
      throw new HttpError(400, 'INVALID_ASSIGNEE', 'The assigned user does not exist.');
    }
  }

  router.post('/', requireAdmin, async (request, response) => {
    const fields = parse(taskFields, request.body);
    await checkAssignee(fields.assigneeId);
    const now = new Date();
    const task = {
      description: '',
      dueDate: null,
      status: 'todo',
      ...fields,
      createdAt: now,
      updatedAt: now,
    };
    const { insertedId } = await tasks.insertOne(task);
    response.location(`/api/tasks/${insertedId}`)
      .status(201).json({ task: taskResponse({ ...task, _id: insertedId }) });
  });

  router.get('/', async (request, response) => {
    const { offset = 0, limit = 50, status: requestedStatus } = parse(listQuery, request.query);
    const filter = visibleTasks(request.auth.user);
    if (requestedStatus) filter.status = requestedStatus;

    const items = await tasks.find(filter).sort({ _id: -1 }).skip(offset).limit(limit).toArray();
    response.json({ items: items.map(taskResponse), offset, limit });
  });

  router.get('/:id', async (request, response) => {
    const id = parse(objectId, request.params.id);
    const task = await tasks.findOne({ _id: id, ...visibleTasks(request.auth.user) });
    if (!task) throw taskNotFound();
    response.json({ task: taskResponse(task) });
  });

  router.patch('/:id', async (request, response) => {
    const user = request.auth.user;
    const id = parse(objectId, request.params.id);
    const fields = parse(user.role === 'admin' ? adminUpdate : memberUpdate, request.body);
    if (fields.assigneeId) await checkAssignee(fields.assigneeId);

    const task = await tasks.findOneAndUpdate(
      { _id: id, ...visibleTasks(user) },
      { $set: { ...fields, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!task) throw taskNotFound();
    response.json({ task: taskResponse(task) });
  });

  router.delete('/:id', requireAdmin, async (request, response) => {
    const id = parse(objectId, request.params.id);
    const result = await tasks.deleteOne({ _id: id });
    if (result.deletedCount === 0) throw taskNotFound();
    response.status(204).end();
  });

  return router;
}
