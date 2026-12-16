// QA: behaviour of GET /api/recipes search, using an in-memory fake that applies the
// filter the handler builds (tags equality, title $regex + $options) to stored recipes.
// No database. Covers the acceptance criteria of TASK-9 end to end through the handler.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandler } from '../api/recipes.js'

delete process.env.MONGODB_URI

function fakeRes() {
  return {
    statusCode: 0, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    status(c) { this.statusCode = c; return this },
    json(b) { this.body = b; return this },
  }
}

function matches(doc, filter) {
  for (const [k, v] of Object.entries(filter)) {
    if (k === 'tags') { if (!(doc.tags || []).includes(v)) return false } else if (k === 'title') {
      assert.equal(typeof v.$regex, 'string')
      if (!new RegExp(v.$regex, v.$options).test(doc.title)) return false
    } else assert.fail(`unexpected filter key ${k}`)
  }
  return true
}

function storeOf(docs) {
  const seen = { getDb: 0 }
  const getDb = async () => {
    seen.getDb += 1
    return {
      collection: () => ({
        find(filter) {
          let rows = docs.filter((d) => matches(d, filter))
          const cur = {
            sort() { rows = [...rows].sort((a, b) => b.createdAt - a.createdAt); return cur },
            limit(n) { rows = rows.slice(0, n); return cur },
            async toArray() { return rows },
          }
          return cur
        },
      }),
    }
  }
  return { getDb, seen }
}

const mk = (id, title, tags, day) => ({
  _id: id, title, ingredients: [], steps: [], tags, createdAt: new Date(Date.UTC(2026, 11, day)),
})
const DOCS = [
  mk('1', 'Lemon Pasta', ['dinner'], 1),
  mk('2', 'Tomato Soup', ['lunch'], 2),
  mk('3', 'Chicken Soup', ['dinner'], 3),
  mk('4', 'Veg Soup', ['vegan'], 4),
  mk('5', 'Weird a.*(b title', ['misc'], 5),
  mk('6', 'Plain axxb title', ['misc'], 6),
]

async function get(query) {
  const { getDb, seen } = storeOf(DOCS)
  const res = fakeRes()
  await createHandler({ getDb })({ method: 'GET', query }, res)
  return { res, seen, titles: res.body?.recipes?.map((r) => r.title) }
}

test('AC1: q=PASTA matches case-insensitively anywhere in the title', async () => {
  assert.deepEqual((await get({ q: 'PASTA' })).titles, ['Lemon Pasta'])
  assert.deepEqual((await get({ q: 'mon pas' })).titles, ['Lemon Pasta'])
  assert.deepEqual((await get({ q: 'soup' })).titles, ['Veg Soup', 'Chicken Soup', 'Tomato Soup'])
})

test('AC2: q with tag returns only recipes matching both, and limit caps the result', async () => {
  assert.deepEqual((await get({ q: 'soup', tag: 'dinner' })).titles, ['Chicken Soup'])
  assert.deepEqual((await get({ q: 'SOUP', tag: 'Dinner' })).titles, ['Chicken Soup'])
  assert.deepEqual((await get({ q: 'soup', limit: '2' })).titles, ['Veg Soup', 'Chicken Soup'])
  assert.deepEqual((await get({ q: 'soup', tag: 'nothing' })).titles, [])
})

test('AC3: special characters match themselves, no pattern is applied, no 5xx', async () => {
  const lit = await get({ q: 'a.*(b' })
  assert.equal(lit.res.statusCode, 200)
  assert.deepEqual(lit.titles, ['Weird a.*(b title'])
  assert.deepEqual((await get({ q: 'a.b' })).titles, [])
  for (const q of ['[', '(', '*', '\\', '(?<', '[a-', '+', '?', '{1', '|', '^', '$']) {
    const r = await get({ q })
    assert.equal(r.res.statusCode, 200, `q=${q}`)
  }
})

test('AC4: 61 characters gets 400 naming the limit; 60 is accepted', async () => {
  const bad = await get({ q: 'x'.repeat(61) })
  assert.equal(bad.res.statusCode, 400)
  assert.match(bad.res.body.error, /60 characters/)
  assert.equal(bad.seen.getDb, 0)
  assert.equal((await get({ q: 'x'.repeat(60) })).res.statusCode, 200)
})

test('AC5: object, list or repeated q gets 400 and the database is not queried', async () => {
  for (const q of [{ $ne: '' }, { $regex: '.*' }, ['a', 'b'], ['a']]) {
    const r = await get({ q })
    assert.equal(r.res.statusCode, 400)
    assert.deepEqual(Object.keys(r.res.body), ['error'])
    assert.equal(r.seen.getDb, 0)
  }
})

test('q does not change what happens without it: tag only and no filter', async () => {
  assert.deepEqual((await get({ tag: 'dinner' })).titles, ['Chicken Soup', 'Lemon Pasta'])
  assert.equal((await get({})).titles.length, 6)
  assert.equal((await get({ q: '   ' })).titles.length, 6)
})
