import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateRecipe, parseListQuery, buildListFilter, escapeRegex, toPublic, normalizeTag, splitTags, LIMITS } from '../lib/recipe.js'

const good = () => ({
  title: '  Pancakes ',
  ingredients: [{ name: 'Flour', amount: '200 g' }, { name: 'Milk', amount: '300 ml' }],
  steps: ['Mix', 'Fry'],
})

test('accepts a minimal recipe, trims text, leaves optional fields out', () => {
  const r = validateRecipe(good())
  assert.equal(r.error, undefined)
  assert.deepEqual(r.value, {
    title: 'Pancakes',
    ingredients: [{ name: 'Flour', amount: '200 g' }, { name: 'Milk', amount: '300 ml' }],
    steps: ['Mix', 'Fry'],
  })
})

test('keeps optional details and normalises tags', () => {
  const r = validateRecipe({ ...good(), cookingTimeMinutes: 25, servings: 4, tags: [' Breakfast', 'breakfast', 'Quick', ' '] })
  assert.equal(r.value.cookingTimeMinutes, 25)
  assert.equal(r.value.servings, 4)
  assert.deepEqual(r.value.tags, ['breakfast', 'quick'])
})

test('drops unknown fields and never takes createdAt or _id from the client', () => {
  const r = validateRecipe({ ...good(), createdAt: '2000-01-01', _id: 'x', $where: '1', extra: 1 })
  assert.deepEqual(Object.keys(r.value).sort(), ['ingredients', 'steps', 'title'])
})

test('rejects missing or wrong required fields', () => {
  assert.match(validateRecipe(null).error, /JSON object/)
  assert.match(validateRecipe([]).error, /JSON object/)
  assert.match(validateRecipe({ ...good(), title: '   ' }).error, /Title is required/)
  assert.match(validateRecipe({ ...good(), title: { $ne: '' } }).error, /Title must be text/)
  assert.match(validateRecipe({ ...good(), title: 'x'.repeat(121) }).error, /at most 120/)
  assert.match(validateRecipe({ ...good(), ingredients: [] }).error, /at least one ingredient/)
  assert.match(validateRecipe({ ...good(), ingredients: ['flour'] }).error, /Ingredient 1/)
  assert.match(validateRecipe({ ...good(), ingredients: [{ name: 'Flour' }] }).error, /Ingredient 1 amount/)
  assert.match(validateRecipe({ ...good(), steps: 'Mix' }).error, /at least one step/)
  assert.match(validateRecipe({ ...good(), steps: ['ok', 5] }).error, /Step 2/)
})

test('enforces counts and lengths', () => {
  const many = Array.from({ length: LIMITS.ingredients + 1 }, () => ({ name: 'a', amount: '1' }))
  assert.match(validateRecipe({ ...good(), ingredients: many }).error, /At most 50 ingredients/)
  assert.match(validateRecipe({ ...good(), steps: Array(51).fill('s') }).error, /At most 50 steps/)
  assert.match(validateRecipe({ ...good(), steps: ['s'.repeat(1001)] }).error, /at most 1000/)
  assert.match(validateRecipe({ ...good(), tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }).error, /At most 10 tags/)
  assert.match(validateRecipe({ ...good(), tags: ['x'.repeat(31)] }).error, /at most 30/)
  assert.match(validateRecipe({ ...good(), tags: 'dinner' }).error, /Tags must be a list/)
  assert.match(validateRecipe({ ...good(), tags: [{ $gt: '' }] }).error, /Each tag must be text/)
})

test('checks optional numbers', () => {
  assert.match(validateRecipe({ ...good(), cookingTimeMinutes: 1.5 }).error, /whole number/)
  assert.match(validateRecipe({ ...good(), cookingTimeMinutes: '20' }).error, /whole number/)
  assert.match(validateRecipe({ ...good(), cookingTimeMinutes: 0 }).error, /between 1 and 10000/)
  assert.match(validateRecipe({ ...good(), servings: 1001 }).error, /between 1 and 1000/)
  assert.equal(validateRecipe({ ...good(), servings: null }).value.servings, undefined)
})

test('parses the list query safely', () => {
  assert.deepEqual(parseListQuery({}).value, { tag: undefined, limit: 20 })
  assert.deepEqual(parseListQuery({ tag: ' Dinner ', limit: '50' }).value, { tag: 'dinner', limit: 50 })
  assert.match(parseListQuery({ tag: ['a', 'b'] }).error, /one tag/)
  assert.match(parseListQuery({ tag: { $ne: '' } }).error, /one tag/)
  assert.match(parseListQuery({ limit: '0' }).error, /limit/)
  assert.match(parseListQuery({ limit: '51' }).error, /limit/)
  assert.match(parseListQuery({ limit: '5e1' }).error, /limit/)
})

test('parses q: valid, trimmed, empty means no filter', () => {
  assert.deepEqual(parseListQuery({ q: ' Soup ' }).value, { tag: undefined, limit: 20, q: 'Soup' })
  assert.deepEqual(parseListQuery({ q: 'soup', tag: ' Dinner ', limit: '5' }).value, { tag: 'dinner', limit: 5, q: 'soup' })
  for (const q of [undefined, null, '', '   ']) {
    const r = parseListQuery({ q })
    assert.equal(r.error, undefined)
    assert.equal('q' in r.value, false)
  }
  assert.equal(parseListQuery({ q: 'x'.repeat(60) }).value.q.length, 60)
  assert.equal(LIMITS.query, 60)
})

test('rejects q that is too long or not text', () => {
  assert.match(parseListQuery({ q: 'x'.repeat(61) }).error, /60 characters/)
  assert.match(parseListQuery({ q: ' ' + 'x'.repeat(61) + ' ' }).error, /60 characters/)
  assert.match(parseListQuery({ q: ['a', 'b'] }).error, /one piece of text/)
  assert.match(parseListQuery({ q: { $ne: '' } }).error, /one piece of text/)
  assert.match(parseListQuery({ q: 5 }).error, /one piece of text/)
  // a bad q is an error even when tag and limit are fine
  assert.ok(parseListQuery({ q: 'x'.repeat(61), tag: 'dinner', limit: '5' }).error)
})

test('q special characters are kept as typed and escaped as literals', () => {
  for (const q of ['a.*(b', '[x', '\\', '$', '^a|b$', '(?:', 'a+?{2}']) {
    assert.equal(parseListQuery({ q }).value.q, q)
    const re = new RegExp(escapeRegex(q), 'i')
    assert.ok(re.test(`Soup ${q} bowl`), `matches itself: ${q}`)
  }
  assert.equal(escapeRegex('a.*(b'), 'a\\.\\*\\(b')
  assert.equal(new RegExp(escapeRegex('a.c')).test('abc'), false)
  assert.equal(new RegExp(escapeRegex('.*')).test('soup'), false)
})

test('buildListFilter combines tag and q', () => {
  assert.deepEqual(buildListFilter({}), {})
  assert.deepEqual(buildListFilter({ tag: 'dinner' }), { tags: 'dinner' })
  assert.deepEqual(buildListFilter({ q: 'a.b' }), { title: { $regex: 'a\\.b', $options: 'i' } })
  assert.deepEqual(buildListFilter({ tag: 'dinner', q: 'soup' }), {
    tags: 'dinner',
    title: { $regex: 'soup', $options: 'i' },
  })
})

test('toPublic returns id as a string and no _id', () => {
  const doc = { _id: { toString: () => '65a1b2c3d4e5f60718293a4b' }, title: 'T', ingredients: [], steps: [], createdAt: new Date('2026-12-15T10:00:00Z'), tags: ['x'] }
  const out = toPublic(doc)
  assert.equal(out.id, '65a1b2c3d4e5f60718293a4b')
  assert.equal('_id' in out, false)
  assert.equal(out.createdAt, '2026-12-15T10:00:00.000Z')
  assert.deepEqual(out.tags, ['x'])
  assert.equal('servings' in out, false)
})

test('tag helpers', () => {
  assert.equal(normalizeTag('  Vegan '), 'vegan')
  assert.equal(normalizeTag(5), '')
  assert.deepEqual(splitTags('Dinner, quick , ,Vegan'), ['Dinner', 'quick', 'Vegan'])
})
