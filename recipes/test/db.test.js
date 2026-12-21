// K-001 (TASK-23): the indexes and TTLs from design 03 §4.4, checked on a fake
// database that records every createIndex call. No real database is needed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ensureIndexes, INDEXES, AUDIT_RETENTION_DAYS } from '../lib/db.js'

function fakeDb() {
  const calls = []
  return {
    calls,
    collection(name) {
      return {
        async createIndex(key, options) {
          calls.push(options === undefined ? { name, key } : { name, key, options })
          return 'ok'
        },
      }
    },
  }
}

async function run() {
  const d = fakeDb()
  await ensureIndexes(d)
  return d.calls
}

const find = (calls, name, key) =>
  calls.filter((c) => c.name === name && JSON.stringify(c.key) === JSON.stringify(key))

test('recipes indexes are unchanged', async () => {
  const calls = (await run()).filter((c) => c.name === 'recipes')
  assert.deepEqual(calls, [
    { name: 'recipes', key: { createdAt: -1 } },
    { name: 'recipes', key: { tags: 1, createdAt: -1 } },
  ])
})

test('users: unique email and newest-first sign-up date', async () => {
  const calls = await run()
  assert.deepEqual(find(calls, 'users', { email: 1 }), [{ name: 'users', key: { email: 1 }, options: { unique: true } }])
  assert.deepEqual(find(calls, 'users', { createdAt: -1 }), [{ name: 'users', key: { createdAt: -1 } }])
})

test('sessions: unique token hash, TTL on expiresAt, lookup by user', async () => {
  const calls = await run()
  assert.deepEqual(find(calls, 'sessions', { tokenHash: 1 })[0].options, { unique: true })
  assert.deepEqual(find(calls, 'sessions', { expiresAt: 1 })[0].options, { expireAfterSeconds: 0 })
  assert.equal(find(calls, 'sessions', { userId: 1 }).length, 1)
})

test('audit_log: TTL of 365 days on `at`, and actor lookup', async () => {
  const calls = await run()
  assert.equal(AUDIT_RETENTION_DAYS, 365)
  assert.deepEqual(find(calls, 'audit_log', { at: 1 })[0].options, { expireAfterSeconds: 365 * 24 * 60 * 60 })
  assert.equal(find(calls, 'audit_log', { actorId: 1, at: -1 }).length, 1)
})

test('login_throttle: unique key and TTL on expiresAt', async () => {
  const calls = await run()
  assert.deepEqual(find(calls, 'login_throttle', { key: 1 })[0].options, { unique: true })
  assert.deepEqual(find(calls, 'login_throttle', { expiresAt: 1 })[0].options, { expireAfterSeconds: 0 })
})

test('short-lived collections expire on their own and no other index is created', async () => {
  const calls = await run()
  // Short-lived and audit collections must expire on their own.
  for (const name of ['sessions', 'audit_log', 'login_throttle']) {
    assert.ok(calls.some((c) => c.name === name && c.options && 'expireAfterSeconds' in c.options), `${name} has a TTL index`)
  }
  // Exactly the indexes in INDEXES, nothing else.
  const expected = Object.values(INDEXES).reduce((n, list) => n + list.length, 0)
  assert.equal(calls.length, expected)
  assert.equal(expected, 11)
})

test('running twice issues the same calls (createIndex is idempotent)', async () => {
  const d = fakeDb()
  await ensureIndexes(d)
  const first = d.calls.slice()
  await ensureIndexes(d)
  assert.deepEqual(d.calls.slice(first.length), first)
})

test('a failing createIndex is passed to the caller, so db() does not cache a bad start', async () => {
  const d = {
    collection() {
      return { async createIndex() { throw new Error('boom') } }
    },
  }
  await assert.rejects(ensureIndexes(d), /boom/)
})
