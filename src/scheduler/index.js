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
    const { date = new Date().toISOString().slice(0, 10), capacityMinutes = 480, assigneeId = user._id } =
      parse(planQuery, request.query);
    const canSeeAll = user.role === 'admin';
    if (!canSeeAll && !assigneeId.equals(user._id)) {
      throw new HttpError(403, 'FORBIDDEN', 'Members can view only their own plan.');
    }
    if (!assigneeId.equals(user._id) && !(await accounts.isUser(assigneeId))) {
      throw new HttpError(404, 'USER_NOT_FOUND', 'The assigned user does not exist.');
    }

    const snapshot = await tasks.planSnapshot();
    response.json(buildPlan(snapshot, {
      assigneeId: assigneeId.toHexString(),
      viewerId: user._id.toHexString(),
      date,
      capacityMinutes,
      canSeeAll,
    }));
  });

  return router;
}
