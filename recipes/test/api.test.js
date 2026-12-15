// Handler paths that must answer before touching the database.
// MONGODB_URI is unset here, so any call that reached the database would answer 503.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import recipes from '../api/recipes.js'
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
