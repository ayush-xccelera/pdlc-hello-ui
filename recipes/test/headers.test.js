// K-015 (TASK-31): static security headers in vercel.json for the admin,
// login and sign-up pages (design 03 §4.3). Parses the file and checks every
// header, so a later edit cannot drop or weaken one without failing here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))

const CSP = "default-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
const PAGES = ['/admin.html', '/login.html', '/signup.html']

function headersFor(source) {
  const rules = config.headers.filter((h) => h.source === source)
  assert.equal(rules.length, 1, `exactly one header rule for ${source}`)
  const out = {}
  for (const { key, value } of rules[0].headers) {
    const k = key.toLowerCase()
    assert.equal(out[k], undefined, `${key} is set once for ${source}`)
    out[k] = value
  }
  return out
}

test('vercel.json only sets headers: no rewrites, redirects or build overrides', () => {
  assert.deepEqual(Object.keys(config).filter((k) => k !== '$schema'), ['headers'])
})

for (const page of PAGES) {
  test(`${page}: CSP, nosniff and same-origin referrer`, () => {
    const h = headersFor(page)
    assert.equal(h['content-security-policy'], CSP)
    assert.equal(h['x-content-type-options'], 'nosniff')
    assert.equal(h['referrer-policy'], 'same-origin')
  })
}

test('the CSP allows only same-origin content, frames and forms, and forbids being framed', () => {
  const directives = Object.fromEntries(
    CSP.split(';').map((d) => d.trim().split(/\s+/)).map(([name, ...values]) => [name, values]),
  )
  assert.deepEqual(directives['default-src'], ["'self'"])
  // The export button downloads through a hidden same-origin iframe (design ADR-001).
  assert.deepEqual(directives['frame-src'], ["'self'"])
  assert.deepEqual(directives['frame-ancestors'], ["'none'"])
  assert.deepEqual(directives['base-uri'], ["'none'"])
  assert.deepEqual(directives['form-action'], ["'self'"])
  assert.ok(!CSP.includes('unsafe-inline') && !CSP.includes('unsafe-eval') && !CSP.includes('*'))
})

test('admin.html, which shows personal data, is never cached', () => {
  assert.equal(headersFor('/admin.html')['cache-control'], 'no-store')
})

test('the public recipe page is not affected', () => {
  assert.equal(config.headers.some((h) => h.source === '/' || h.source === '/index.html' || h.source.includes('(.*)')), false)
})
