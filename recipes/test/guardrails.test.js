// K-021 (TASK-35): guardrail checks. Design test T-012.
// 1. No secret is committed under recipes/: no MongoDB URI with a password,
//    no APP_SECRET_KEY value, no private key block, no .env file.
// 2. Dependency licences are on the allow-list, and the SBOM script exists.
// The secret patterns below are built from pieces so this file never matches itself.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkLock, isAllowed, ALLOWED } from '../scripts/check-licences.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SKIP_DIRS = new Set(['node_modules', '.git', '.vercel'])
const TEXT_EXT = /\.(js|mjs|cjs|json|md|html|css|txt|ya?ml|sh|example)$/i

const SECRET_PATTERNS = [
  // a MongoDB URI (plain or +srv) with a user and a password before the host
  { name: 'MongoDB URI with credentials', re: new RegExp('mongodb' + '(?:\\+srv)?://[^\\s/:@\'"`]+:[^\\s/@\'"`]+@', 'i') },
  // the key name followed by = or : and a value (the name alone is fine)
  { name: 'APP_SECRET_KEY value', re: new RegExp('\\bAPP_SECRET' + '_KEY\\s*[:=]\\s*[\'"`]?[A-Za-z0-9+/_=-]{8,}') },
  { name: 'private key block', re: new RegExp('-----BEGIN [A-Z ]*' + 'PRIVATE KEY-----') },
]

function* files(dir) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) yield* files(path)
    else yield path
  }
}

// Returns [{ file, pattern }]; never the matched text, so a found secret is not printed.
export function scan(root = ROOT) {
  const found = []
  for (const path of files(root)) {
    if (!TEXT_EXT.test(path)) continue
    const text = readFileSync(path, 'utf8')
    for (const { name, re } of SECRET_PATTERNS) if (re.test(text)) found.push({ file: relative(root, path), pattern: name })
  }
  return found
}

test('the secret patterns catch what they should and allow names and placeholders', () => {
  const [mongo, appKey, pem] = SECRET_PATTERNS.map((p) => p.re)
  const scheme = 'mongodb' + '+srv://'
  assert.equal(mongo.test(scheme + 'appuser:' + 'hunter2xyz@cluster0.example.test/app'), true)
  assert.equal(mongo.test(scheme + 'cluster0.example.test/app'), false)
  assert.equal(mongo.test('process.env.MONGODB_URI'), false)
  const key = 'APP_SECRET' + '_KEY'
  assert.equal(appKey.test(key + '=' + 'k3yMaterialAbcdefgh'), true)
  assert.equal(appKey.test(key + ': "' + 'k3yMaterialAbcdefgh"'), true)
  assert.equal(appKey.test('process.env.' + key), false)
  assert.equal(appKey.test('`' + key + '` (name only)'), false)
  assert.equal(appKey.test(key + '=<from the vault>'), false)
  assert.equal(pem.test('-----BEGIN RSA ' + 'PRIVATE KEY-----'), true)
})

test('no secret is committed under recipes/', () => {
  assert.deepEqual(scan(), [])
})

test('no .env file is kept under recipes/', () => {
  const envFiles = [...files(ROOT)]
    .map((p) => relative(ROOT, p))
    .filter((p) => /(^|[\\/])\.env(\.|$)/.test(p) && !p.endsWith('.env.example'))
  assert.deepEqual(envFiles, [])
})

test('every dependency in package-lock.json has an allowed licence', () => {
  const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'))
  const { checked, problems } = checkLock(lock)
  assert.ok(checked > 0)
  assert.deepEqual(problems, [])
})

test('the licence check flags copyleft, missing and WITH licences, and accepts permissive ones', () => {
  for (const ok of ['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', '(MIT OR GPL-3.0)', '(MIT AND ISC)']) {
    assert.equal(isAllowed(ok), true, ok)
  }
  for (const bad of ['GPL-3.0', 'AGPL-3.0-only', 'SSPL-1.0', 'UNLICENSED', '', undefined, '(MIT AND GPL-3.0)', 'GPL-2.0 WITH Classpath-exception-2.0']) {
    assert.equal(isAllowed(bad), false, String(bad))
  }
  const { checked, problems } = checkLock({
    packages: {
      '': { name: 'recipes' },
      'node_modules/a': { version: '1.0.0', license: 'MIT' },
      'node_modules/b': { version: '2.0.0', license: 'GPL-3.0' },
      'node_modules/a/node_modules/c': { version: '3.0.0', dev: true },
    },
  })
  assert.equal(checked, 3)
  assert.deepEqual(problems, [
    { name: 'b', version: '2.0.0', licence: 'GPL-3.0', dev: false },
    { name: 'c', version: '3.0.0', licence: 'unknown', dev: true },
  ])
  assert.ok(Object.isFrozen(ALLOWED))
})

test('package.json has the sbom and licences scripts and a version for the SBOM', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  assert.match(pkg.scripts.sbom, /^npm sbom --sbom-format cyclonedx\b/)
  assert.equal(pkg.scripts.licences, 'node scripts/check-licences.js')
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
})
