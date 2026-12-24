import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { MongoClient, ObjectId } from 'mongodb';
import { createApp } from '../src/app.js';

const testUri = process.env.MONGODB_TEST_URI ?? 'mongodb://127.0.0.1:27017';
const password = 'tempo-test-password';
const adminEmail = 'admin@example.com';
const memberEmail = 'member@example.com';

const local = process.env.TEMPO_TEST_STORAGE === 'local';

test('account and task API against ' + (local ? 'local SQLite' : 'MongoDB'), async (t) => {
  const mongo = local ? null : new MongoClient(testUri, { serverSelectionTimeoutMS: 2000 });
  const databaseName = `tempo_test_${randomUUID().replaceAll('-', '')}`;
  const localStore = local ? (await import('../src/local-db.js')).openLocalDatabase(':memory:') : null;
  const db = localStore?.db ?? mongo.db(databaseName);

  const server = createApp(db).listen(0, '127.0.0.1');
  t.after(async () => {
    try {
      await new Promise((resolve) => server.close(resolve));
      if (mongo) await db.dropDatabase();
    } finally {
      if (mongo) await mongo.close();
      else await localStore.close();
    }
  });
  await once(server, 'listening');

  const origin = `http://127.0.0.1:${server.address().port}`;

  async function call(path, { method = 'GET', body, token, team } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (team) headers['X-Tempo-Team'] = team;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const response = await fetch(origin + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = response.status === 204 ? null : await response.json();
    return { status: response.status, data, headers: response.headers };
  }

  const register = (email, name, extra) =>
    call('/api/auth/register', {
      method: 'POST',
      body: { email, name, password, ...extra },
    });

  const login = (email, secret = password) =>
    call('/api/auth/login', {
      method: 'POST',
      body: { email, password: secret },
    });

  let adminToken;
  let memberToken;
  let otherToken;
  let memberId;
  let adminId;

  await t.test('registers only members and enforces unique normalized emails', async () => {
    const health = await call('/health');
    assert.deepEqual(health.data, { status: 'ok', database: 'up' });
    assert.equal((await register(adminEmail, 'Admin', { role: 'admin' })).status, 400);
    assert.equal((await register(adminEmail, 'Admin', { password: 'short12' })).status, 400);

    const attempts = await Promise.all([
      register(' ADMIN@example.com ', 'Admin'),
      register(adminEmail, 'Admin'),
    ]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);

    const created = attempts.find(({ status }) => status === 201).data.user;
    assert.equal(created.email, adminEmail);
    assert.equal(created.role, 'member');
    assert.equal(created.password, undefined);
    adminId = created.id;

    const member = await register(memberEmail, 'Member', { password: 'tempo123' });
    memberId = member.data.user.id;
    assert.equal(member.status, 201);
    assert.equal((await register('other@example.com', 'Other')).status, 201);

    const stored = await db.collection('users').findOne({ email: adminEmail });
    assert.notEqual(stored.password.digest, password);
    assert.match(stored.password.digest, /^[a-f0-9]{128}$/);
  });

  await t.test('supports login and checks the current role for each request', async () => {
    const wrongPassword = await login(adminEmail, 'a different password');
    const missingAccount = await login('unknown@example.com');
    assert.equal(wrongPassword.status, 401);
    assert.equal(missingAccount.status, 401);
    assert.deepEqual(wrongPassword.data, missingAccount.data);

    const admin = await login(' ADMIN@example.com ');
    assert.equal(admin.status, 200);
    assert.equal(admin.headers.get('cache-control'), 'no-store');
    assert.equal(admin.data.user.role, 'member');
    assert.equal(admin.data.user.password, undefined);
    adminToken = admin.data.token;
    memberToken = (await login(memberEmail, 'tempo123')).data.token;
    otherToken = (await login('other@example.com')).data.token;

    assert.equal((await call('/api/users', { token: adminToken })).status, 403);
    await db.collection('users').updateOne({ email: adminEmail }, { $set: { role: 'admin' } });

    const profile = await call('/api/auth/me', { token: adminToken });
    assert.equal(profile.data.user.role, 'admin');
    assert.equal((await call('/api/users', { token: memberToken })).status, 403);
    const users = await call('/api/users?limit=1', { token: adminToken });
    assert.equal(users.status, 200);
    assert.equal(users.data.items.length, 1);
    assert.equal(users.data.items[0].password, undefined);

    const sessions = db.collection('sessions');
    assert.equal(await sessions.findOne({ _id: adminToken }), null);
    const tokenHash = createHash('sha256').update(adminToken).digest('hex');
    assert.ok(await sessions.findOne({ _id: tokenHash }));
  });

  await t.test('requires invitation acceptance and exposes only the shared roster', async () => {
    const invite = (token) =>
      call('/api/team/invitations', {
        method: 'POST',
        token,
        body: { userId: memberId },
      });
    const accept = (token) => call('/api/team/invitations/accept', { method: 'POST', token });
    const remove = (id) =>
      call('/api/team/' + id, { method: 'PATCH', token: adminToken, body: { member: false } });
    const memberProfile = () => call('/api/auth/me', { token: memberToken });
    const taskFields = { title: 'Try assignment', priority: 'low', estimateMinutes: 5, assigneeId: memberId };
    const assign = () => call('/api/tasks', { method: 'POST', token: adminToken, body: taskFields });

    assert.equal((await memberProfile()).data.user.teamMember, false);
    assert.equal((await call('/api/team', { token: memberToken })).status, 403);
    assert.equal((await accept(memberToken)).data.error.code, 'NO_TEAM_INVITATION');
    assert.equal((await invite(memberToken)).status, 403);
    assert.equal(
      (
        await call('/api/team/' + memberId, {
          method: 'PATCH',
          token: adminToken,
          body: { member: true },
        })
      ).status,
      400,
    );
    assert.equal((await invite(adminToken)).status, 204);
    assert.equal((await memberProfile()).data.user.teamInvitePending, true);
    assert.equal((await memberProfile()).data.user.teamMember, false);
    assert.equal((await assign()).data.error.code, 'INVALID_ASSIGNEE');
    assert.equal((await accept(otherToken)).data.error.code, 'NO_TEAM_INVITATION');
    assert.equal((await accept(memberToken)).status, 204);
    const member = (await memberProfile()).data.user;
    assert.equal(member.teamMember, true);
    assert.equal(member.teamInvitePending, false);

    const team = await call('/api/team', { token: memberToken });
    assert.equal(team.status, 200);
    assert.deepEqual(team.data.items.map(({ role }) => role).sort(), ['admin', 'member']);
    assert.ok(team.data.items.every((person) => !Object.hasOwn(person, 'email')));
    assert.equal((await call('/api/users', { token: memberToken })).status, 403);
    assert.equal((await remove(memberId)).status, 204);
    assert.equal((await accept(memberToken)).data.error.code, 'NO_TEAM_INVITATION');
    assert.equal((await invite(adminToken)).status, 204);
    assert.equal((await accept(memberToken)).status, 204);
    assert.equal((await remove(adminId)).data.error.code, 'CANNOT_REMOVE_ADMIN');
  });

  await t.test('allows admins to manage tasks and members to access only assigned work', async () => {
    const taskUrl = '/api/tasks';
    const fields = {
      title: 'Prepare demo data',
      priority: 'high',
      estimateMinutes: 30,
      dueDate: '2027-03-05',
      assigneeId: memberId,
    };
    assert.equal((await call(taskUrl)).status, 401);
    assert.equal((await call(taskUrl, { method: 'POST', body: fields, token: memberToken })).status, 403);
    assert.equal(
      (
        await call(taskUrl, {
          method: 'POST',
          body: { ...fields, dueDate: '2027-02-29' },
          token: adminToken,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await call(taskUrl, {
          method: 'POST',
          body: { ...fields, assigneeId: new ObjectId().toHexString() },
          token: adminToken,
        })
      ).status,
      400,
    );

    const created = await call(taskUrl, { method: 'POST', body: fields, token: adminToken });
    assert.equal(created.status, 201);
    assert.equal(created.data.task.status, 'todo');
    assert.equal(created.data.task.estimateMinutes, 30);
    assert.equal(created.data.task.assigneeId, memberId);
    const removeWithWork = await call('/api/team/' + memberId, {
      method: 'PATCH',
      token: adminToken,
      body: { member: false },
    });
    assert.equal(removeWithWork.data.error.code, 'MEMBER_HAS_TASKS');

    const location = created.headers.get('location');
    const mine = await call(taskUrl + '?status=todo&limit=1', { token: memberToken });
    assert.equal(mine.data.items[0].id, created.data.task.id);
    assert.deepEqual((await call(taskUrl, { token: otherToken })).data.items, []);
    assert.equal((await call(location, { token: otherToken })).status, 404);
    assert.equal((await call(taskUrl + '/bad-id', { token: adminToken })).status, 400);

    const patch = (token, body) => call(location, { method: 'PATCH', body, token });
    assert.equal((await patch(otherToken, { status: 'done' })).status, 404);
    assert.equal((await patch(memberToken, { priority: 'low' })).status, 400);
    assert.equal((await patch(adminToken, {})).status, 400);
    const updated = await patch(memberToken, { status: 'done' });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.task.status, 'done');
    assert.equal(updated.data.task.priority, 'high');

    const reassigned = await patch(adminToken, { assigneeId: adminId, dueDate: null });
    assert.equal(reassigned.data.task.assigneeId, adminId);
    assert.equal(reassigned.data.task.dueDate, null);
    assert.equal((await call(location, { token: memberToken })).status, 404);
    assert.equal((await call(location, { method: 'DELETE', token: memberToken })).status, 403);
    assert.equal((await call(location, { method: 'DELETE', token: adminToken })).status, 204);
    assert.equal((await call(location, { token: adminToken })).status, 404);
  });

  await t.test('plans a member day and opens dependent work after completion', async () => {
    const taskUrl = '/api/tasks';
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const nextDay = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
    const fields = { estimateMinutes: 30, priority: 'low', assigneeId: memberId };
    const create = (body) =>
      call(taskUrl, {
        method: 'POST',
        token: adminToken,
        body: { ...fields, ...body },
      });
    const prepare = await create({ title: 'Prepare data', dueDate: nextDay });
    const prepareId = prepare.data.task.id;
    const video = await create({
      title: 'Record demo',
      dueDate: day,
      priority: 'high',
      estimateMinutes: 60,
      dependsOn: [prepareId],
    });
    assert.equal(video.status, 201);
    assert.deepEqual(video.data.task.dependsOn, [prepareId]);
    const readme = await create({
      title: 'Fix README',
      dueDate: nextDay,
      priority: 'medium',
      estimateMinutes: 45,
    });
    const videoId = video.data.task.id;

    const memberTask = await call(taskUrl + '/' + videoId, { token: memberToken });
    assert.equal(memberTask.data.task.dependencyCount, 1);
    assert.equal(memberTask.data.task.dependsOn, undefined);
    assert.equal((await call('/api/plan', { token: memberToken })).status, 200);
    assert.equal((await call('/api/plan?assigneeId=' + memberId, { token: otherToken })).status, 403);
    assert.equal((await call('/api/plan?capacityMinutes=-1', { token: memberToken })).status, 400);

    const query = '/api/plan?date=' + day + '&capacityMinutes=90';
    const initial = await call(query + '&assigneeId=' + memberId, { token: adminToken });
    assert.deepEqual(
      initial.data.scheduled.map(({ taskId }) => taskId),
      [prepareId, readme.data.task.id],
    );
    assert.equal(initial.data.scheduled[0].inheritedFromTaskId, videoId);
    assert.deepEqual(initial.data.blocked[0].blockedBy, [prepareId]);

    const update = (id, body, token = memberToken) =>
      call(taskUrl + '/' + id, { method: 'PATCH', body, token });
    const premature = await update(videoId, { status: 'done' });
    assert.equal(premature.status, 409);
    assert.equal(premature.data.error.code, 'TASK_BLOCKED');
    assert.equal(
      (await call(taskUrl + '/' + prepareId, { method: 'DELETE', token: adminToken })).status,
      409,
    );

    const completion = await update(prepareId, { status: 'done' });
    const completionDay = completion.data.task.completedAt.slice(0, 10);
    const nextPlan = await call('/api/plan?date=' + completionDay + '&capacityMinutes=90', {
      token: memberToken,
    });
    assert.deepEqual(
      nextPlan.data.scheduled.map(({ taskId }) => taskId),
      [videoId],
    );
    assert.equal(nextPlan.data.completedMinutes, 30);
    assert.equal(nextPlan.data.remainingMinutes, 0);
    assert.deepEqual(
      nextPlan.data.deferred.map(({ taskId }) => taskId),
      [readme.data.task.id],
    );
    assert.deepEqual(nextPlan.data.blocked, []);

    assert.equal((await update(videoId, { status: 'in_progress' })).status, 200);
    const reopen = await update(prepareId, { status: 'todo' });
    assert.equal(reopen.status, 409);
    assert.equal(reopen.data.error.code, 'DEPENDENT_ALREADY_STARTED');
  });

  await t.test('rejects invalid, direct and concurrent indirect dependency cycles', async () => {
    const taskUrl = '/api/tasks';
    const fields = { estimateMinutes: 30, priority: 'low', assigneeId: memberId };
    const create = (title, extra) =>
      call(taskUrl, {
        method: 'POST',
        token: adminToken,
        body: { title, ...fields, ...extra },
      });
    const first = (await create('First')).data.task.id;
    const second = (await create('Second')).data.task.id;
    const third = (await create('Third', { dependsOn: [second] })).data.task.id;

    const update = (id, dependsOn) =>
      call(taskUrl + '/' + id, {
        method: 'PATCH',
        token: adminToken,
        body: { dependsOn },
      });
    assert.equal(
      (await update(first, [new ObjectId().toHexString()])).data.error.code,
      'DEPENDENCY_NOT_FOUND',
    );
    assert.equal((await update(first, [second, second])).data.error.code, 'DUPLICATE_DEPENDENCY');
    assert.equal((await update(first, [first])).data.error.code, 'DEPENDENCY_CYCLE');

    const outcomes = await Promise.all([update(first, [third]), update(second, [first])]);
    assert.deepEqual(outcomes.map(({ status }) => status).sort(), [200, 409]);
    assert.equal(outcomes.find(({ status }) => status === 409).data.error.code, 'DEPENDENCY_CYCLE');
  });

  await t.test('keeps timers and capacity private while stopping a completed task', async () => {
    const taskUrl = '/api/tasks';
    const create = (title) =>
      call(taskUrl, {
        method: 'POST',
        token: adminToken,
        body: { title, estimateMinutes: 30, priority: 'medium', assigneeId: memberId },
      });
    const first = (await create('Timed work')).data.task.id;
    const second = (await create('More timed work')).data.task.id;
    const timer = (token) => call('/api/work-time', { token });
    const start = (id, token) =>
      call('/api/work-time/start', { method: 'POST', body: { taskId: id }, token });
    const stop = () => call('/api/work-time/stop', { method: 'POST', token: memberToken });

    const budget = await call('/api/work-time/capacity', {
      method: 'PATCH',
      token: memberToken,
      body: { capacityMinutes: 120 },
    });
    assert.equal(budget.status, 204);
    assert.equal((await timer(memberToken)).data.capacityMinutes, 120);
    assert.equal((await start(first, adminToken)).status, 404);
    assert.equal((await start(first, memberToken)).status, 204);
    assert.equal((await call(taskUrl + '/' + first, { token: memberToken })).data.task.status, 'in_progress');
    assert.equal((await start(second, memberToken)).data.error.code, 'TIMER_RUNNING');
    assert.equal((await timer(memberToken)).data.active.taskId, first);
    assert.equal((await timer(adminToken)).data.active, null);
    assert.equal((await call('/api/work-time?assigneeId=' + memberId, { token: adminToken })).status, 400);
    const shared = await call('/api/plan?assigneeId=' + memberId, { token: adminToken });
    assert.equal(shared.data.shared, true);
    for (const key of ['capacityMinutes', 'completedMinutes', 'remainingMinutes', 'trackedMs', 'active']) {
      assert.equal(Object.hasOwn(shared.data, key), false);
    }
    const adminTasks = await call(taskUrl, { token: adminToken });
    const memberTasks = await call(taskUrl, { token: memberToken });
    assert.ok(adminTasks.data.items.some(({ id }) => id === first));
    assert.ok(memberTasks.data.items.every(({ assigneeId }) => assigneeId === memberId));

    const now = Date.now();
    const timeStore = db.collection('work_time');
    const yesterday = new Date(now - 86400000).toISOString().slice(0, 10);
    const priorStart = Date.parse(yesterday + 'T12:00:00Z');
    await timeStore.updateOne(
      { _id: new ObjectId(memberId) },
      {
        $set: { active: { taskId: first, startedAt: priorStart } },
      },
    );
    const past = await call('/api/work-time?date=' + yesterday, { token: memberToken });
    assert.equal(past.data.trackedMs, 12 * 60 * 60 * 1000);
    assert.equal(past.data.ticking, false);
    assert.equal((await stop()).status, 204);
    const stopped = await timer(memberToken);
    assert.equal(stopped.data.active, null);
    assert.ok(stopped.data.trackedMs >= 0);
    assert.equal((await timer(memberToken)).data.trackedMs, stopped.data.trackedMs);

    assert.equal((await start(second, memberToken)).status, 204);
    const done = await call(taskUrl + '/' + second, {
      method: 'PATCH',
      token: memberToken,
      body: { status: 'done' },
    });
    assert.equal(done.status, 200);
    assert.equal((await timer(memberToken)).data.active, null);
  });

  await t.test('isolates teams and protects the founder from another admin', async () => {
    const makeTeam = (token, name) => call('/api/workspaces', { method: 'POST', token, body: { name } });
    const created = await makeTeam(memberToken, 'Team Aurora');
    assert.equal(created.status, 201);
    const team = created.data.team.id;
    assert.equal(created.data.team.founder, true);
    assert.equal(created.data.team.role, 'admin');
    const otherTeam = (await makeTeam(adminToken, 'Separate team')).data.team.id;
    assert.equal((await call('/api/team', { team, token: otherToken })).status, 403);
    assert.equal((await call('/api/tasks', { team: otherTeam, token: memberToken })).status, 403);

    const invite = (email) =>
      call('/api/team/invitations', {
        method: 'POST',
        team,
        token: memberToken,
        body: { email },
      });
    const accept = (token) => call('/api/workspaces/' + team + '/accept', { method: 'POST', token });
    const updateRole = (id, token, role) =>
      call('/api/team/' + id + '/role', {
        method: 'PATCH',
        team,
        token,
        body: { role },
      });
    assert.equal((await invite(adminEmail)).status, 204);
    assert.equal((await call('/api/tasks', { team, token: adminToken })).status, 403);
    const listed = (await call('/api/workspaces', { token: adminToken })).data.items;
    assert.equal(listed.find(({ id }) => id === team).pending, true);
    assert.equal((await accept(adminToken)).status, 204);
    assert.equal((await call('/api/auth/me', { team, token: adminToken })).data.user.role, 'member');
    assert.equal((await updateRole(memberId, adminToken, 'member')).status, 403);
    assert.equal((await updateRole(adminId, memberToken, 'admin')).status, 204);
    assert.equal((await call('/api/auth/me', { team, token: adminToken })).data.user.role, 'admin');

    const result = await call('/api/tasks', {
      method: 'POST',
      team,
      token: adminToken,
      body: { title: 'Founders work', assigneeId: memberId, priority: 'high' },
    });
    assert.equal(result.status, 201);
    assert.equal(result.data.task.estimateMinutes, 30);
    const id = result.data.task.id;
    assert.equal(
      (await updateRole(memberId, adminToken, 'member')).data.error.code,
      'TEAM_FOUNDER_PROTECTED',
    );
    const kick = await call('/api/team/' + memberId, {
      method: 'PATCH',
      team,
      token: adminToken,
      body: { member: false },
    });
    assert.equal(kick.data.error.code, 'TEAM_FOUNDER_PROTECTED');

    const ownTasks = await call('/api/tasks', { team, token: adminToken });
    const separateTasks = await call('/api/tasks', { team: otherTeam, token: adminToken });
    assert.ok(ownTasks.data.items.some((task) => task.id === id));
    assert.ok(separateTasks.data.items.every((task) => task.id !== id));
    assert.equal((await call('/api/tasks/' + id, { team: otherTeam, token: adminToken })).status, 404);
    assert.equal((await call('/api/tasks/' + id, { token: adminToken })).status, 404);
    const crossDependency = await call('/api/tasks', {
      method: 'POST',
      team: otherTeam,
      token: adminToken,
      body: {
        title: 'Invalid external dependency',
        assigneeId: adminId,
        estimateMinutes: 20,
        priority: 'low',
        dependsOn: [id],
      },
    });
    assert.equal(crossDependency.data.error.code, 'DEPENDENCY_NOT_FOUND');
    assert.equal((await updateRole(adminId, memberToken, 'member')).status, 204);
    assert.equal((await call('/api/auth/me', { team, token: adminToken })).data.user.role, 'member');
    assert.equal(
      (await call('/api/auth/me', { team: otherTeam, token: adminToken })).data.user.role,
      'admin',
    );
  });

  await t.test('rejects expired and revoked sessions', async () => {
    const tokenHash = createHash('sha256').update(otherToken).digest('hex');
    await db.collection('sessions').updateOne({ _id: tokenHash }, { $set: { expiresAt: new Date(0) } });
    assert.equal((await call('/api/auth/me', { token: otherToken })).status, 401);
    assert.equal((await call('/api/auth/logout', { method: 'POST', token: memberToken })).status, 204);
    assert.equal((await call('/api/auth/me', { token: memberToken })).status, 401);
  });
});
