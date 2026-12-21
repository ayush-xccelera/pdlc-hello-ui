// Handler paths that must answer before touching the database.
// MONGODB_URI is unset here, so any call that reached the database would answer 503.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import recipes, { createHandler } from '../api/recipes.js'
import health from '../api/health.js'

delete process.env.MONGODB_URI

function fakeRes() {
  return {
    statusCode: 0, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    status(c) { this.statusCode = c; return this },
    json(b) { this.body = b; return this },
  }
}

async function call(handler, req) {
  const res = fakeRes()
  await handler({ query: {}, ...req }, res)
  return res
}

test('unknown methods get 405', async () => {
  const r = await call(recipes, { method: 'DELETE' })
  assert.equal(r.statusCode, 405)
  assert.equal(r.headers.allow, 'GET, POST')
  assert.equal((await call(health, { method: 'POST' })).statusCode, 405)
})

test('POST with bad input gets 400 and an error message', async () => {
  let r = await call(recipes, { method: 'POST', body: '{not json' })
  assert.equal(r.statusCode, 400)
  assert.match(r.body.error, /valid JSON/)
  r = await call(recipes, { method: 'POST', body: { title: 'x', ingredients: [], steps: ['a'] } })
  assert.equal(r.statusCode, 400)
  assert.match(r.body.error, /ingredient/)
})

test('GET with an operator in tag gets 400', async () => {
  const r = await call(recipes, { method: 'GET', query: { tag: { $ne: '' } } })
  assert.equal(r.statusCode, 400)
})

test('database failures answer 503 without details', async () => {
  const r = await call(recipes, { method: 'GET' })
  assert.equal(r.statusCode, 503)
  assert.deepEqual(Object.keys(r.body), ['error'])
  const h = await call(health, { method: 'GET' })
  assert.equal(h.statusCode, 503)
  assert.deepEqual(h.body, { ok: false, db: false, status: 'error' })
})

// A fake database that records how the list handler queried the collection.
function fakeDb(docs = []) {
  const calls = { getDb: 0, collection: undefined, filter: undefined, sort: undefined, limit: undefined }
  const getDb = async () => {
    calls.getDb += 1
    return {
      collection(name) {
        calls.collection = name
        return {
          find(filter) {
            calls.filter = filter
            const cursor = {
              sort(s) { calls.sort = s; return cursor },
              limit(n) { calls.limit = n; return cursor },
              async toArray() { return docs },
            }
            return cursor
          },
        }
      },
    }
  }
  return { getDb, calls }
}

test('GET with q and tag together filters on both and keeps limit and sort', async () => {
  const { getDb, calls } = fakeDb([
    { _id: 'a1', title: 'Tomato soup', ingredients: [], steps: [], createdAt: new Date('2026-12-15T10:00:00Z'), tags: ['dinner'] },
  ])
  const r = await call(createHandler({ getDb }), { method: 'GET', query: { q: ' soup ', tag: ' Dinner ', limit: '5' } })
  assert.equal(r.statusCode, 200)
  assert.equal(calls.collection, 'recipes')
  assert.deepEqual(calls.filter, { tags: 'dinner', title: { $regex: 'soup', $options: 'i' } })
  assert.deepEqual(calls.sort, { createdAt: -1 })
  assert.equal(calls.limit, 5)
  assert.equal(r.body.recipes.length, 1)
  assert.equal(r.body.recipes[0].id, 'a1')
  assert.equal(r.headers['cache-control'], 'no-store')
})

test('GET with only q, only tag, or neither builds the matching filter', async () => {
  let f = fakeDb()
  await call(createHandler({ getDb: f.getDb }), { method: 'GET', query: { q: 'soup' } })
  assert.deepEqual(f.calls.filter, { title: { $regex: 'soup', $options: 'i' } })
  assert.equal(f.calls.limit, 20)
  f = fakeDb()
  await call(createHandler({ getDb: f.getDb }), { method: 'GET', query: { tag: 'dinner' } })
  assert.deepEqual(f.calls.filter, { tags: 'dinner' })
  f = fakeDb()
  await call(createHandler({ getDb: f.getDb }), { method: 'GET', query: { q: '   ' } })
  assert.deepEqual(f.calls.filter, {})
})

test('GET passes special characters in q as literals, never as a pattern', async () => {
  for (const q of ['a.*(b', '[x', '\\', '$']) {
    const { getDb, calls } = fakeDb()
    const r = await call(createHandler({ getDb }), { method: 'GET', query: { q, tag: 'dinner' } })
    assert.equal(r.statusCode, 200)
    assert.equal(calls.filter.title.$options, 'i')
    assert.equal(new RegExp(calls.filter.title.$regex, 'i').test(`Soup ${q}`), true)
    assert.equal(typeof calls.filter.title.$regex, 'string')
  }
  const { getDb, calls } = fakeDb()
  await call(createHandler({ getDb }), { method: 'GET', query: { q: 'a.*(b' } })
  assert.equal(calls.filter.title.$regex, 'a\\.\\*\\(b')
})

test('GET with a bad q gets 400 and never reaches the database', async () => {
  const { getDb, calls } = fakeDb()
  const h = createHandler({ getDb })
  let r = await call(h, { method: 'GET', query: { q: 'x'.repeat(61), tag: 'dinner' } })
  assert.equal(r.statusCode, 400)
  assert.match(r.body.error, /60 characters/)
  r = await call(h, { method: 'GET', query: { q: { $ne: '' } } })
  assert.equal(r.statusCode, 400)
  assert.deepEqual(Object.keys(r.body), ['error'])
  r = await call(h, { method: 'GET', query: { q: ['a', 'b'] } })
  assert.equal(r.statusCode, 400)
  assert.equal(calls.getDb, 0)
})

test('GET answers 503 without details when the database fails, with q', async () => {
  // The fake URI is split so the secret scan (guardrails.test.js) does not flag it.
  const getDb = async () => { throw new Error('mongodb://user:' + 'secret@host failed') }
  const r = await call(createHandler({ getDb }), { method: 'GET', query: { q: 'soup', tag: 'dinner' } })
  assert.equal(r.statusCode, 503)
  assert.deepEqual(Object.keys(r.body), ['error'])
  assert.doesNotMatch(JSON.stringify(r.body), /secret|mongodb:/)
})
