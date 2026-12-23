import { MongoClient } from 'mongodb';

export function createMongoClient() {
  const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/tempo';
  return new MongoClient(uri, { serverSelectionTimeoutMS: 2000 });
}
