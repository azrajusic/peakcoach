import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config();

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const dbName = process.env.DB_NAME || 'peakcoach';

let client;
let db;

export async function connectToMongo() {
  if (db) return db;

  client = new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
  });
  await client.connect();
  db = client.db(dbName);

  await db.collection('profiles').createIndex({ userKey: 1 }, { unique: true });
  await db.collection('workouts').createIndex({ userKey: 1, isoDate: 1 });

  console.log(`Povezano na MongoDB bazu: ${dbName}`);
  return db;
}