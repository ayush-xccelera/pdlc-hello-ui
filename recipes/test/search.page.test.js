// QA: page behaviour of the search box (debounce, tag kept, empty message) with a tiny
// fake DOM, fake timers and fake fetch. No browser and no database. app.js imports
// '/lib/recipe.js' (a URL path in the browser), so a resolve hook maps it to lib/recipe.js.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { pathToFileURL } from 'node:url'

const libUrl = pathToFileURL(new URL('../lib/recipe.js', import.meta.url).pathname).href
register(
  'data:text/javascript,' + encodeURIComponent(
    `export async function resolve(s, c, n) { if (s === '/lib/recipe.js') return { url: ${JSON.stringify(libUrl)}, shortCircuit: true }; return n(s, c) }`,
  ),
)

const nodes = {}
const mk = (id) => (nodes[id] = {
  id, value: '', hidden: false, textContent: '', handlers: {}, dataset: {}, children: [],
  addEventListener(t, f) { this.handlers[t] = f }, replaceChildren(...c) { this.children = c },
  append() {}, focus() {}, scrollIntoView() {}, querySelector() { return mk('x') },
  content: { firstElementChild: { cloneNode: () => mk('c') } },
})
globalThis.document = {
  querySelector: (s) => nodes[s] || mk(s),
  createElement: () => ({ setAttribute() {}, append() {} }),
  querySelectorAll: () => [],
}
globalThis.matchMedia = () => ({ matches: true })
let now = 0
let timers = []
globalThis.setTimeout = (f, ms) => { const t = { f, at: now + ms, id: timers.length + 1 }; timers.push(t); return t.id }
globalThis.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id) }
const flush = () => new Promise((r) => setImmediate(r))
async function advance(ms) {
  now += ms
  for (const t of timers.filter((t) => t.at <= now)) { timers = timers.filter((x) => x !== t); t.f() }
  await flush()
}
const urls = []
let reply = { recipes: [] }
globalThis.fetch = async (u) => { urls.push(u); return { ok: true, json: async () => reply } }

await import('../app.js')
await flush()

test('page: loads the full list first', () => {
  assert.equal(urls.at(-1), '/api/recipes?limit=50')
})

test('page: typing reloads once ~300 ms after the last keystroke, keeping the tag', async () => {
  nodes['#filter-tag'].value = 'Dinner'
  nodes['#filter'].handlers.submit({ preventDefault() {} })
  await flush()
  assert.equal(urls.at(-1), '/api/recipes?limit=50&tag=dinner')
  const before = urls.length
  const input = nodes['#search-q']
  for (const v of ['s', 'so', 'sou', 'soup']) { input.value = v; input.handlers.input(); await advance(100) }
  assert.equal(urls.length, before, 'no request while typing')
  await advance(150)
  assert.equal(urls.length, before, 'still waiting 250 ms after the last key')
  await advance(60)
  assert.equal(urls.length, before + 1, 'exactly one request after the pause')
  assert.equal(urls.at(-1), '/api/recipes?limit=50&tag=dinner&q=soup')
  assert.equal(nodes['#filter-tag'].value, 'dinner', 'selected tag stays selected')
})

test('page: no match shows "No recipes match"', () => {
  assert.match(nodes['#list-status'].textContent, /^No recipes match “soup”/)
})

test('page: clearing the search drops q and keeps the tag', async () => {
  const input = nodes['#search-q']
  input.value = '  '
  input.handlers.input()
  await advance(300)
  assert.equal(urls.at(-1), '/api/recipes?limit=50&tag=dinner')
})

test('page: special characters are sent URL-encoded, as typed', async () => {
  const input = nodes['#search-q']
  input.value = 'a.*(b'
  input.handlers.input()
  await advance(300)
  assert.equal(new URL(urls.at(-1), 'http://x').searchParams.get('q'), 'a.*(b')
})
