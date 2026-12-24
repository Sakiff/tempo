import { HttpError } from '../http.js';

const dayMs = 24 * 60 * 60 * 1000;

export function createWorkTime(db) {
  const collection = db.collection('work_time');
  const emptyRecord = (id) => ({ _id: id, capacityMinutes: 120, active: null, entries: [] });
  const read = async (owner) => (await collection.findOne({ _id: owner })) ?? emptyRecord(owner);

  // The task service serializes changes to session records and their tasks.
  async function save(owner, fields) {
    const updated = await collection.updateOne({ _id: owner }, { $set: fields });
    if (!updated.matchedCount) await collection.insertOne({ ...emptyRecord(owner), ...fields });
  }

  async function start(owner, taskId) {
    const record = await read(owner);
    if (record.active?.taskId === taskId) return false;
    if (record.active)
      throw new HttpError(409, 'TIMER_RUNNING', 'Stop the active timer before starting another.');
    await save(owner, { active: { taskId, startedAt: Date.now() } });
    return true;
  }

  async function stop(owner, taskId) {
    const record = await read(owner);
    if (!record.active || (taskId && record.active.taskId !== taskId)) return;
    const endedAt = Math.max(record.active.startedAt, Date.now());
    await save(owner, { active: null, entries: [...record.entries, { ...record.active, endedAt }] });
  }

  async function summarize(owner, date, now = Date.now()) {
    const record = await read(owner);
    const from = Date.parse(date + 'T00:00:00Z');
    const until = from + dayMs;
    const entries = record.active ? [...record.entries, { ...record.active, endedAt: now }] : record.entries;
    let trackedMs = 0;
    for (const { startedAt, endedAt } of entries) {
      trackedMs += Math.max(0, Math.min(endedAt, until) - Math.max(startedAt, from));
    }
    return {
      date,
      capacityMinutes: record.capacityMinutes,
      trackedMs,
      active: record.active,
      ticking: Boolean(record.active && now >= from && now < until),
      sampledAt: now,
    };
  }

  return {
    read,
    start,
    stop,
    summarize,
    setCapacity: (owner, capacityMinutes) => save(owner, { capacityMinutes }),
  };
}
