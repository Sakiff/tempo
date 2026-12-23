import { createApp } from './app.js';
import { createMongoClient } from './db.js';

const port = Number(process.env.PORT ?? 3000);
const mongo = createMongoClient();
const app = createApp(mongo.db());

const server = app.listen(port, () => {
  console.log(`Tempo API listening on port ${server.address().port}`);
});

function shutdown() {
  server.close(() => void mongo.close());
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
