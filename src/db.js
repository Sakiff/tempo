import { MongoClient } from 'mongodb';

export function createMongoClient() {
  const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/tempo';
  const serverSelectionTimeoutMS =
    uri.startsWith('mongodb+srv:') || uri.includes('.mongodb.net') ? 12000 : 2000;
  return new MongoClient(uri, { serverSelectionTimeoutMS });
}

export async function createDatabase(local = process.argv.includes('--local')) {
  if (local) {
    const { openLocalDatabase } = await import('./local-db.js');
    return openLocalDatabase(process.env.TEMPO_LOCAL_FILE ?? '.tempo/tempo.sqlite');
  }
  const mongo = createMongoClient();
  return { db: mongo.db(), close: () => mongo.close() };
}
