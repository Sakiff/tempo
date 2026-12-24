import { Router } from 'express';
import { z } from 'zod';
import { HttpError, objectId, parse } from '../http.js';
import { buildPlan } from './plan.js';

export const planInputs = z.strictObject({
  date: z.iso.date().optional(),
  capacityMinutes: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(0).max(1440)).optional(),
});
const planQuery = planInputs.extend({ assigneeId: objectId.optional() });

export function createSchedulerRouter(accounts, tasks) {
  const router = Router();

  router.get('/', accounts.authenticate, async (request, response) => {
    const user = request.auth.user;
    const {
      date = new Date().toISOString().slice(0, 10),
      capacityMinutes,
      assigneeId = user._id,
    } = parse(planQuery, request.query);
    const ownPlan = assigneeId.equals(user._id);
    const canSeeAll = user.role === 'admin';
    if (!ownPlan && !canSeeAll) {
      throw new HttpError(403, 'FORBIDDEN', 'Members can view only their own plan.');
    }
    if (!ownPlan && !(await accounts.isTeamMember(assigneeId, user.teamId))) {
      throw new HttpError(404, 'USER_NOT_FOUND', 'The assigned user does not exist.');
    }

    const snapshot = await tasks.planSnapshot(user.teamId);
    const id = assigneeId.toHexString();
    // A shared view sorts work without reading the owner's private capacity.
    const capacity = ownPlan
      ? (capacityMinutes ?? (await tasks.workTime.read(user._id)).capacityMinutes)
      : snapshot
          .filter((task) => task.assigneeId === id)
          .reduce((sum, task) => sum + task.estimateMinutes, 0);
    const plan = buildPlan(snapshot, {
      assigneeId: id,
      viewerId: id,
      date,
      capacityMinutes: capacity,
      canSeeAll: ownPlan && canSeeAll,
    });

    if (ownPlan) return response.json(plan);
    const { scheduled, blocked, deferred } = plan;
    response.json({ assigneeId: id, date, scheduled, blocked, deferred, shared: true });
  });

  return router;
}
