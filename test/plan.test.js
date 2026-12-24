import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPlan } from '../src/scheduler/plan.js';

const date = '2027-03-05';
const tomorrow = '2027-03-06';

function task(id, fields = {}) {
  return {
    id,
    title: id,
    assigneeId: 'alice',
    status: 'todo',
    priority: 'low',
    dueDate: null,
    dependsOn: [],
    estimateMinutes: 30,
    createdAt: new Date('2027-03-03T00:00:00Z'),
    ...fields,
  };
}

function plan(tasks, fields = {}) {
  return buildPlan(tasks, {
    assigneeId: 'alice',
    viewerId: 'alice',
    date,
    capacityMinutes: 90,
    canSeeAll: false,
    ...fields,
  });
}

const taskIds = (items) => items.map(({ taskId }) => taskId);

test('inherits urgency through multiple blocked tasks', () => {
  const root = task('prepare');
  const middle = task('record', { dependsOn: [root.id] });
  const end = task('deliver', { dependsOn: [middle.id], dueDate: date, priority: 'high' });
  const readme = task('readme', { dueDate: tomorrow, priority: 'medium' });
  const result = plan([root, middle, end, readme]);

  assert.deepEqual(taskIds(result.scheduled), [root.id, readme.id]);
  assert.equal(result.scheduled[0].reason, 'INHERITED_URGENCY');
  assert.equal(result.scheduled[0].inheritedFromTaskId, end.id);
  assert.deepEqual(taskIds(result.blocked).sort(), [end.id, middle.id].sort());
  assert.deepEqual(result.blocked.find(({ taskId }) => taskId === middle.id).blockedBy, [root.id]);
});

test('opens a task after its prerequisite completes and subtracts completed estimates', () => {
  const prepare = task('prepare', { status: 'done', completedAt: new Date(date + 'T12:00:00Z') });
  const video = task('record', {
    dueDate: date,
    priority: 'high',
    estimateMinutes: 60,
    dependsOn: [prepare.id],
  });
  const result = plan([video, prepare, task('readme')]);
  assert.deepEqual(taskIds(result.scheduled), [video.id]);
  assert.deepEqual(taskIds(result.deferred), ['readme']);
  assert.equal(result.deferred[0].reason, 'INSUFFICIENT_CAPACITY');
  assert.equal(result.completedMinutes, 30);
  assert.equal(result.scheduledMinutes, 60);
  assert.equal(result.remainingMinutes, 0);
  assert.deepEqual(result.blocked, []);
});

test('sorts by deadline, priority and creation time before packing by available minutes', () => {
  const earliest = task('long', { dueDate: date, priority: 'high', estimateMinutes: 90 });
  const medium = task('second', { dueDate: date, priority: 'medium', estimateMinutes: 20 });
  const first = task('first', {
    dueDate: date,
    priority: 'medium',
    estimateMinutes: 20,
    createdAt: new Date('2027-03-02T00:00:00Z'),
  });
  const later = task('later', { dueDate: tomorrow, priority: 'high', estimateMinutes: 5 });
  const undated = task('no-date', { priority: 'high', estimateMinutes: 5 });
  const result = plan([later, undated, medium, earliest, first], { capacityMinutes: 50 });
  assert.deepEqual(taskIds(result.scheduled), [first.id, medium.id, later.id, undated.id]);
  assert.deepEqual(taskIds(result.deferred), [earliest.id]);
  assert.equal(result.remainingMinutes, 0);
});

test('keeps private cross-assignee dependencies and urgency sources out of member plans', () => {
  const privateWork = task('private', { assigneeId: 'bob', title: 'Private work' });
  const privateDeadline = task('private-deadline', {
    assigneeId: 'bob',
    title: 'Private deadline',
    dueDate: date,
    dependsOn: ['prepare'],
  });
  const tasks = [
    privateWork,
    privateDeadline,
    task('prepare'),
    task('blocked', { dependsOn: [privateWork.id] }),
  ];
  const member = plan(tasks);
  assert.equal(member.scheduled[0].inheritedUrgency, true);
  assert.equal(member.scheduled[0].inheritedFromTaskId, null);
  assert.equal(member.blocked[0].blockedByCount, 1);
  assert.deepEqual(member.blocked[0].blockedBy, []);
  assert.doesNotMatch(JSON.stringify(member), /private/i);

  const admin = plan(tasks, { canSeeAll: true });
  assert.equal(admin.scheduled[0].inheritedFromTaskId, privateDeadline.id);
  assert.deepEqual(admin.blocked[0].blockedBy, [privateWork.id]);
});

test('handles zero capacity and pre-existing completions without timestamps', () => {
  const result = plan(
    [
      task('today', { status: 'done', completedAt: new Date(date + 'T12:00:00Z') }),
      task('yesterday', { status: 'done', completedAt: new Date('2027-03-04T23:00:00Z') }),
      task('legacy', { status: 'done' }),
      task('open'),
    ],
    { capacityMinutes: 0 },
  );
  assert.equal(result.completedMinutes, 30);
  assert.equal(result.remainingMinutes, 0);
  assert.deepEqual(taskIds(result.deferred), ['open']);
});
