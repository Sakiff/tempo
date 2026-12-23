import express from 'express';
import { MongoClient } from 'mongodb';

const port = Number(process.env.PORT ?? 3000);
const databaseUri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/tempo';
const mongo = new MongoClient(databaseUri, { serverSelectionTimeoutMS: 2000 });
const app = express();

app.get('/health', async (_request, response) => {
  try {
    await mongo.db().command({ ping: 1 });
    response.json({ status: 'ok', database: 'up' });
  } catch {
    response.status(503).json({ status: 'unavailable', database: 'down' });
  }
});

const server = app.listen(port, () => {
  console.log(`Tempo API listening on port ${server.address().port}`);
});

function shutdown() {
  server.close(() => void mongo.close());
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
