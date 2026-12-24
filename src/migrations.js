export function createAccountIndexes(db) {
  return Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true }),
    db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

const migrations = [
  ['001-accounts-and-sessions', createAccountIndexes],
  [
    '002-task-assignment-and-dependencies',
    (db) =>
      Promise.all([
        db.collection('tasks').createIndex({ assigneeId: 1, _id: -1 }),
        db.collection('tasks').createIndex({ dependsOn: 1 }),
      ]),
  ],
  [
    '003-team-scopes',
    (db) =>
      Promise.all([
        db.collection('teams').createIndex({ 'members.userId': 1 }),
        db.collection('tasks').createIndex({ teamId: 1, assigneeId: 1, _id: -1 }),
      ]),
  ],
];

export async function migrate(db) {
  const history = db.collection('schema_migrations');
  for (const [id, apply] of migrations) {
    if (await history.findOne({ _id: id })) continue;
    await apply(db);
    await history.updateOne({ _id: id }, { $setOnInsert: { appliedAt: new Date() } }, { upsert: true });
    console.log(JSON.stringify({ event: 'migration_applied', id }));
  }
}
