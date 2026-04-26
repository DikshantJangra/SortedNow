import { MongoClient, Db } from 'mongodb';

const uri = process.env.DATABASE_URL || 'mongodb://localhost:27017';
const dbName = process.env.DB_NAME || 'electrical_plumbing_services';

let client: MongoClient;
let db: Db;

async function connectDB() {
  if (!client) {
    client = new MongoClient(uri, {
      tls: true,
      tlsAllowInvalidCertificates: false,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 10000,
    });
    await client.connect();
    db = client.db(dbName);
    console.log('Connected to MongoDB');
  }
  return { client, db };
}

// Initialize connection
const dbPromise = connectDB();

export { dbPromise };
export const getDB = async () => {
  const { db } = await dbPromise;
  return db;
};
export const getClient = async () => {
  const { client } = await dbPromise;
  return client;
};
