import { HttpError } from '../http.js';

export async function checkDependencies(tasks, taskId, dependencies) {
  const ids = new Set(dependencies.map((id) => id.toHexString()));
  if (ids.size !== dependencies.length) {
    throw new HttpError(400, 'DUPLICATE_DEPENDENCY', 'A dependency can be listed only once.');
  }

  if (ids.has(taskId.toHexString())) throw cycleError();
  if (dependencies.length === 0) return;

  const direct = await tasks.find({ _id: { $in: dependencies } }).toArray();
  if (direct.length !== dependencies.length) {
    throw new HttpError(400, 'DEPENDENCY_NOT_FOUND', 'A dependency does not exist.');
  }

  // Walk back through prerequisites to detect an indirect path to this task.
  const visited = new Set(ids);
  let parents = direct;
  while (parents.length > 0) {
    const next = [];
    for (const parent of parents) {
      for (const dependency of parent.dependsOn ?? []) {
        if (dependency.equals(taskId)) throw cycleError();
        const id = dependency.toHexString();
        if (!visited.has(id)) {
          visited.add(id);
          next.push(dependency);
        }
      }
    }
    parents = next.length ? await tasks.find({ _id: { $in: next } }).toArray() : [];
  }
}

function cycleError() {
  return new HttpError(409, 'DEPENDENCY_CYCLE', 'A task cannot depend on itself directly or indirectly.');
}

export async function checkStatus(tasks, current, next) {
  const dependencies = next.dependsOn ?? [];
  if (next.status !== 'todo' && dependencies.length > 0) {
    const done = await tasks.countDocuments({ _id: { $in: dependencies }, status: 'done' });
    if (done !== dependencies.length) {
      throw new HttpError(
        409,
        'TASK_BLOCKED',
        'Finish the prerequisites before starting or completing this task.',
      );
    }
  }

  if (current?.status === 'done' && next.status !== 'done') {
    const activeDependent = await tasks.findOne({
      dependsOn: current._id,
      status: { $in: ['in_progress', 'done'] },
    });
    if (activeDependent) {
      throw new HttpError(409, 'DEPENDENT_ALREADY_STARTED', 'A dependent task has already started.');
    }
  }
}
