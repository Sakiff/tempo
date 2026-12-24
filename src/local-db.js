import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ObjectId } from 'mongodb';

const collections = new Set(['users', 'sessions', 'tasks', 'work_time', 'teams']);
const indexedFields = new Set([
  'email',
  'status',
  'assigneeId',
  'expiresAt',
  'role',
  'teamMember',
  'teamInvitePending',
  'teamId',
]);
const dbValue = (value) =>
  value instanceof ObjectId
    ? value.toHexString()
    : value instanceof Date
      ? value.toISOString()
      : typeof value === 'boolean'
        ? Number(value)
        : value;

function where(name, filter = {}) {
  const args = [name];
  const clauses = ['collection = ?'];
  for (const [key, value] of Object.entries(filter)) {
    if (key === 'members.userId') {
      clauses.push(
        "EXISTS (SELECT 1 FROM json_each(data, '$.members') WHERE json_extract(value, '$.userId') = ?)",
      );
      args.push(dbValue(value));
      continue;
    }
    if (key === 'dependsOn') {
      clauses.push("EXISTS (SELECT 1 FROM json_each(data, '$.dependsOn') WHERE value = ?)");
      args.push(dbValue(value));
      continue;
    }
    if (key !== '_id' && !indexedFields.has(key)) throw new Error('Unsupported local filter field');
    const column = key === '_id' ? 'id' : "json_extract(data, '$." + key + "')";
    if (value?.$exists === false) {
      clauses.push(column + ' IS NULL');
    } else if (Array.isArray(value?.$in)) {
      const values = value.$in.map(dbValue);
      clauses.push(values.length ? column + ' IN (' + values.map(() => '?').join(', ') + ')' : '0');
      args.push(...values);
    } else if (value?.$gt !== undefined) {
      clauses.push(column + ' > ?');
      args.push(dbValue(value.$gt));
    } else {
      clauses.push(column + ' = ?');
      args.push(dbValue(value));
    }
  }
  return { sql: clauses.join(' AND '), args };
}

function hydrate(name, data, projection) {
  const doc = JSON.parse(data);
  if (name !== 'sessions') doc._id = new ObjectId(doc._id);
  for (const key of ['assigneeId', 'userId']) if (doc[key]) doc[key] = new ObjectId(doc[key]);
  for (const key of ['createdAt', 'updatedAt', 'completedAt', 'expiresAt']) {
    if (doc[key]) doc[key] = new Date(doc[key]);
  }
  if (doc.dependsOn) doc.dependsOn = doc.dependsOn.map((id) => new ObjectId(id));
  if (!projection) return doc;
  if (Object.values(projection).some(Boolean)) {
    return Object.fromEntries(
      Object.entries(doc).filter(([key]) => projection[key] || (key === '_id' && projection._id !== 0)),
    );
  }
  return Object.fromEntries(Object.entries(doc).filter(([key]) => projection[key] !== 0));
}

// A small SQLite adapter for the collection operations used by Tempo's API.
export function openLocalDatabase(file) {
  if (file !== ':memory:') mkdirSync(dirname(resolve(file)), { recursive: true });
  const sqlite = new DatabaseSync(file);
  sqlite.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS documents (
      collection TEXT NOT NULL,
      id TEXT NOT NULL,
      data TEXT NOT NULL CHECK(json_valid(data)),
      PRIMARY KEY (collection, id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS users_by_email
      ON documents(json_extract(data, '$.email')) WHERE collection = 'users';
  `);

  function collection(name) {
    if (!collections.has(name)) throw new Error('Unknown Tempo collection');

    function find(filter, { projection } = {}) {
      const { sql, args } = where(name, filter);
      let order = 'ASC';
      let offset = 0;
      let max = -1;
      const cursor = {
        sort: ({ _id }) => {
          order = _id === -1 ? 'DESC' : 'ASC';
          return cursor;
        },
        skip: (value) => {
          offset = value;
          return cursor;
        },
        limit: (value) => {
          max = value;
          return cursor;
        },
        toArray: async () =>
          sqlite
            .prepare(
              'SELECT data FROM documents WHERE ' + sql + ' ORDER BY id ' + order + ' LIMIT ? OFFSET ?',
            )
            .all(...args, max, offset)
            .map(({ data }) => hydrate(name, data, projection)),
      };
      return cursor;
    }

    function update(filter, { $set }) {
      const { sql, args } = where(name, filter);
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const row = sqlite.prepare('SELECT id, data FROM documents WHERE ' + sql + ' LIMIT 1').get(...args);
        let document = null;
        if (row) {
          const data = JSON.stringify({ ...JSON.parse(row.data), ...$set });
          sqlite
            .prepare('UPDATE documents SET data = ? WHERE collection = ? AND id = ?')
            .run(data, name, row.id);
          document = hydrate(name, data);
        }
        sqlite.exec('COMMIT');
        return document;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }

    return {
      find,
      findOne: async (filter, options) => (await find(filter, options).limit(1).toArray())[0] ?? null,
      countDocuments: async (filter) => {
        const { sql, args } = where(name, filter);
        return sqlite.prepare('SELECT count(*) AS n FROM documents WHERE ' + sql).get(...args).n;
      },
      // The local schema creates its unique index up front. Expiration is checked on every read.
      createIndex: async () => {},
      insertOne: async (fields) => {
        const insertedId = fields._id ?? new ObjectId();
        if (name === 'sessions') {
          sqlite
            .prepare(
              "DELETE FROM documents WHERE collection = 'sessions' AND json_extract(data, '$.expiresAt') <= ?",
            )
            .run(new Date().toISOString());
        }
        try {
          sqlite
            .prepare('INSERT INTO documents (collection, id, data) VALUES (?, ?, ?)')
            .run(name, dbValue(insertedId), JSON.stringify({ ...fields, _id: insertedId }));
        } catch (error) {
          if ([1555, 2067].includes(error.errcode)) error.code = 11000;
          throw error;
        }
        return { insertedId };
      },
      updateOne: async (filter, change) => ({ matchedCount: update(filter, change) ? 1 : 0 }),
      findOneAndUpdate: async (filter, change) => update(filter, change),
      deleteOne: async (filter) => {
        const { sql, args } = where(name, filter);
        const result = sqlite.prepare('DELETE FROM documents WHERE ' + sql).run(...args);
        return { deletedCount: result.changes };
      },
    };
  }

  return {
    db: { collection, command: async () => sqlite.prepare('SELECT 1').get() },
    close: async () => sqlite.close(),
  };
}
