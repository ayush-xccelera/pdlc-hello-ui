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

// How long audit rows are kept (design ADR-006, open question Q-006).
// Changing it later needs a `collMod` on the existing TTL index: createIndex
// with different options on an existing index fails instead of updating it.
export const AUDIT_RETENTION_DAYS = 365
const DAY_SECONDS = 24 * 60 * 60

// Every index the app needs, per collection (design 03 §4.4). TTL indexes
// delete documents on their own, so sessions, throttle records and audit rows
// are not kept longer than needed (TC-DELETION-RETENTION).
export const INDEXES = Object.freeze({
  recipes: [
    { key: { createdAt: -1 } },
    { key: { tags: 1, createdAt: -1 } },
  ],
  users: [
    { key: { email: 1 }, options: { unique: true } },
    { key: { createdAt: -1 } },
  ],
  sessions: [
    { key: { tokenHash: 1 }, options: { unique: true } },
    // Each session stores its own end time; MongoDB removes it once it is past.
    { key: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },
    // Lets a demotion or an account deletion remove all of a user's sessions.
    { key: { userId: 1 } },
  ],
  audit_log: [
    { key: { at: 1 }, options: { expireAfterSeconds: AUDIT_RETENTION_DAYS * DAY_SECONDS } },
    { key: { actorId: 1, at: -1 } },
  ],
  login_throttle: [
    { key: { key: 1 }, options: { unique: true } },
    { key: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },
  ],
})

// createIndex does nothing when the index already exists, so this is safe to
// run on every cold start. Exported so tests can run it on a fake database.
export async function ensureIndexes(d) {
  for (const [name, indexes] of Object.entries(INDEXES)) {
    const collection = d.collection(name)
    for (const { key, options } of indexes) {
      if (options) await collection.createIndex(key, options)
      else await collection.createIndex(key)
    }
  }
}
