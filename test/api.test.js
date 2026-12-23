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

test('account and task API against MongoDB', async (t) => {
  const mongo = new MongoClient(testUri, { serverSelectionTimeoutMS: 2000 });
  const databaseName = `tempo_test_${randomUUID().replaceAll('-', '')}`;
  const db = mongo.db(databaseName);

  const server = createApp(db).listen(0, '127.0.0.1');
  t.after(async () => {
    try {
      await new Promise((resolve) => server.close(resolve));
      await db.dropDatabase();
    } finally {
      await mongo.close();
    }
  });
  await once(server, 'listening');

  const origin = `http://127.0.0.1:${server.address().port}`;

  async function call(path, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const response = await fetch(origin + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = response.status === 204 ? null : await response.json();
    return { status: response.status, data, headers: response.headers };
  }

  const register = (email, name, extra) => call('/api/auth/register', {
    method: 'POST',
    body: { email, name, password, ...extra },
  });

  const login = (email, secret = password) => call('/api/auth/login', {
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
    assert.equal((await register(adminEmail, 'Admin', { password: 'too short' })).status, 400);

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

    const member = await register(memberEmail, 'Member');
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
    memberToken = (await login(memberEmail)).data.token;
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
    assert.equal((await call(taskUrl, {
      method: 'POST', body: { ...fields, dueDate: '2027-02-29' }, token: adminToken,
    })).status, 400);
    assert.equal((await call(taskUrl, {
      method: 'POST', body: { ...fields, assigneeId: new ObjectId().toHexString() }, token: adminToken,
    })).status, 400);

    const created = await call(taskUrl, { method: 'POST', body: fields, token: adminToken });
    assert.equal(created.status, 201);
    assert.equal(created.data.task.status, 'todo');
    assert.equal(created.data.task.estimateMinutes, 30);
    assert.equal(created.data.task.assigneeId, memberId);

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
    const create = (body) => call(taskUrl, {
      method: 'POST', token: adminToken, body: { ...fields, ...body },
    });
    const prepare = await create({ title: 'Prepare data', dueDate: nextDay });
    const prepareId = prepare.data.task.id;
    const video = await create({
      title: 'Record demo', dueDate: day, priority: 'high', estimateMinutes: 60, dependsOn: [prepareId],
    });
    assert.equal(video.status, 201);
    assert.deepEqual(video.data.task.dependsOn, [prepareId]);
    const readme = await create({ title: 'Fix README', dueDate: nextDay, priority: 'medium', estimateMinutes: 45 });
    const videoId = video.data.task.id;

    const memberTask = await call(taskUrl + '/' + videoId, { token: memberToken });
    assert.equal(memberTask.data.task.dependencyCount, 1);
    assert.equal(memberTask.data.task.dependsOn, undefined);
    assert.equal((await call('/api/plan', { token: memberToken })).status, 200);
    assert.equal((await call('/api/plan?assigneeId=' + memberId, { token: otherToken })).status, 403);
    assert.equal((await call('/api/plan?capacityMinutes=-1', { token: memberToken })).status, 400);

    const query = '/api/plan?date=' + day + '&capacityMinutes=90';
    const initial = await call(query + '&assigneeId=' + memberId, { token: adminToken });
    assert.deepEqual(initial.data.scheduled.map(({ taskId }) => taskId), [prepareId, readme.data.task.id]);
    assert.equal(initial.data.scheduled[0].inheritedFromTaskId, videoId);
    assert.deepEqual(initial.data.blocked[0].blockedBy, [prepareId]);

    const update = (id, body, token = memberToken) => call(taskUrl + '/' + id, { method: 'PATCH', body, token });
    const premature = await update(videoId, { status: 'done' });
    assert.equal(premature.status, 409);
    assert.equal(premature.data.error.code, 'TASK_BLOCKED');
    assert.equal((await call(taskUrl + '/' + prepareId, { method: 'DELETE', token: adminToken })).status, 409);

    const completion = await update(prepareId, { status: 'done' });
    const completionDay = completion.data.task.completedAt.slice(0, 10);
    const nextPlan = await call('/api/plan?date=' + completionDay + '&capacityMinutes=90', { token: memberToken });
    assert.deepEqual(nextPlan.data.scheduled.map(({ taskId }) => taskId), [videoId]);
    assert.equal(nextPlan.data.completedMinutes, 30);
    assert.equal(nextPlan.data.remainingMinutes, 0);
    assert.deepEqual(nextPlan.data.deferred.map(({ taskId }) => taskId), [readme.data.task.id]);
    assert.deepEqual(nextPlan.data.blocked, []);

    assert.equal((await update(videoId, { status: 'in_progress' })).status, 200);
    const reopen = await update(prepareId, { status: 'todo' });
    assert.equal(reopen.status, 409);
    assert.equal(reopen.data.error.code, 'DEPENDENT_ALREADY_STARTED');
  });

  await t.test('rejects invalid, direct and concurrent indirect dependency cycles', async () => {
    const taskUrl = '/api/tasks';
    const fields = { estimateMinutes: 30, priority: 'low', assigneeId: memberId };
    const create = (title, extra) => call(taskUrl, {
      method: 'POST', token: adminToken, body: { title, ...fields, ...extra },
    });
    const first = (await create('First')).data.task.id;
    const second = (await create('Second')).data.task.id;
    const third = (await create('Third', { dependsOn: [second] })).data.task.id;

    const update = (id, dependsOn) => call(taskUrl + '/' + id, {
      method: 'PATCH', token: adminToken, body: { dependsOn },
    });
    assert.equal((await update(first, [new ObjectId().toHexString()])).data.error.code, 'DEPENDENCY_NOT_FOUND');
    assert.equal((await update(first, [second, second])).data.error.code, 'DUPLICATE_DEPENDENCY');
    assert.equal((await update(first, [first])).data.error.code, 'DEPENDENCY_CYCLE');

    const outcomes = await Promise.all([update(first, [third]), update(second, [first])]);
    assert.deepEqual(outcomes.map(({ status }) => status).sort(), [200, 409]);
    assert.equal(outcomes.find(({ status }) => status === 409).data.error.code, 'DEPENDENCY_CYCLE');
  });

  await t.test('rejects expired and revoked sessions', async () => {
    const tokenHash = createHash('sha256').update(otherToken).digest('hex');
    await db.collection('sessions').updateOne({ _id: tokenHash }, { $set: { expiresAt: new Date(0) } });
    assert.equal((await call('/api/auth/me', { token: otherToken })).status, 401);
    assert.equal((await call('/api/auth/logout', { method: 'POST', token: memberToken })).status, 204);
    assert.equal((await call('/api/auth/me', { token: memberToken })).status, 401);
  });
});
