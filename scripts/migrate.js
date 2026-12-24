import { createMongoClient } from '../src/db.js';
import { migrate } from '../src/migrations.js';

const client = createMongoClient();
try {
  await migrate(client.db());
} catch (error) {
  console.error(JSON.stringify({ event: 'migration_failed', error: error.name, code: error.code }));
  process.exitCode = 1;
} finally {
  await client.close();
}
