const priorityOrder = { low: 1, medium: 2, high: 3 };

function compareUrgency(left, right) {
  if (left.dueDate !== right.dueDate) {
    if (left.dueDate === null) return 1;
    if (right.dueDate === null) return -1;
    return left.dueDate < right.dueDate ? -1 : 1;
  }
  return priorityOrder[right.priority] - priorityOrder[left.priority];
}

function inheritedUrgency(active) {
  const sources = new Map(active);
  const dependentCounts = new Map([...active.keys()].map((id) => [id, 0]));

  for (const task of active.values()) {
    for (const id of task.dependsOn) {
      if (active.has(id)) dependentCounts.set(id, dependentCounts.get(id) + 1);
    }
  }

  // Start with tasks that do not block anything. Pass urgency back to their prerequisites.
  const leaves = [...active.keys()].filter((id) => dependentCounts.get(id) === 0);
  while (leaves.length > 0) {
    const id = leaves.pop();
    const source = sources.get(id);
    for (const parentId of active.get(id).dependsOn) {
      if (!active.has(parentId)) continue;
      const current = sources.get(parentId);
      const order = compareUrgency(source, current);
      if (order < 0 || (order === 0 && current.id !== parentId && source.id < current.id)) {
        sources.set(parentId, source);
      }
      const count = dependentCounts.get(parentId) - 1;
      dependentCounts.set(parentId, count);
      if (count === 0) leaves.push(parentId);
    }
  }
  return sources;
}

export function buildPlan(tasks, { assigneeId, date, capacityMinutes, viewerId, canSeeAll }) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const active = new Map([...byId].filter(([, task]) => task.status !== 'done'));
  const sources = inheritedUrgency(active);
  const canSee = (task) => task && (canSeeAll || task.assigneeId === viewerId);
  const completedMinutes = tasks
    .filter(
      (task) =>
        task.assigneeId === assigneeId &&
        task.status === 'done' &&
        task.completedAt?.toISOString().slice(0, 10) === date,
    )
    .reduce((minutes, task) => minutes + task.estimateMinutes, 0);

  const availableMinutes = Math.max(0, capacityMinutes - completedMinutes);
  let remainingMinutes = availableMinutes;
  const scheduled = [];
  const deferred = [];
  const blocked = [];
  const ordered = [...active.values()]
    .filter((task) => task.assigneeId === assigneeId)
    .sort(
      (left, right) =>
        compareUrgency(sources.get(left.id), sources.get(right.id)) ||
        left.createdAt - right.createdAt ||
        left.id.localeCompare(right.id),
    );

  for (const task of ordered) {
    const openPrerequisites = task.dependsOn.filter((id) => byId.get(id)?.status !== 'done');
    const source = sources.get(task.id);
    const boosted = source.id !== task.id;
    const item = {
      taskId: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate,
      estimateMinutes: task.estimateMinutes,
      inheritedUrgency: boosted,
      inheritedFromTaskId: boosted && canSee(source) ? source.id : null,
    };

    if (openPrerequisites.length > 0) {
      blocked.push({
        ...item,
        reason: 'UNFINISHED_DEPENDENCIES',
        blockedByCount: openPrerequisites.length,
        blockedBy: openPrerequisites.filter((id) => canSee(byId.get(id))),
      });
    } else if (task.estimateMinutes > remainingMinutes) {
      deferred.push({ ...item, reason: 'INSUFFICIENT_CAPACITY' });
    } else {
      scheduled.push({ ...item, reason: boosted ? 'INHERITED_URGENCY' : 'TASK_URGENCY' });
      remainingMinutes -= task.estimateMinutes;
    }
  }

  return {
    assigneeId,
    date,
    capacityMinutes,
    completedMinutes,
    scheduledMinutes: availableMinutes - remainingMinutes,
    remainingMinutes,
    scheduled,
    deferred,
    blocked,
  };
}
