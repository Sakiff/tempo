import { createApp } from './app.js';
import { createDatabase } from './db.js';

const port = Number(process.env.PORT ?? 3000);
const local = process.argv.includes('--local');
const database = await createDatabase(local);
const app = createApp(database.db);

const server = app.listen(port, local ? '127.0.0.1' : process.env.HOST, () => {
  console.log(
    JSON.stringify({
      event: 'server_started',
      port: server.address().port,
      storage: local ? 'sqlite' : 'mongodb',
    }),
  );
});

function shutdown() {
  server.close(() => void database.close());
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
