import { MongoClient } from 'mongodb'

// One client per function instance, reused across calls.
// The connection string comes only from MONGODB_URI (set on Vercel by the database step).
let client, ready

export async function db() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set')
  client ??= new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 })
  ready ??= client.connect().then(() => ensureIndexes(client.db('app')))
  try {
    await ready
  } catch (err) {
    // Let the next call retry instead of caching a failed connection.
    ready = undefined
    client = undefined
    throw err
  }
  return client.db('app')
}

// createIndex does nothing when the index already exists.
async function ensureIndexes(d) {
  const recipes = d.collection('recipes')
  await recipes.createIndex({ createdAt: -1 })
  await recipes.createIndex({ tags: 1, createdAt: -1 })
}
