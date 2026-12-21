// Licence check over the whole dependency tree, read from package-lock.json
// (TC-SBOM-LICENCE). No network and no node_modules needed.
//
//   npm run licences          exit 0 when every package is allowed, 1 otherwise
//
// A package whose licence is not on the allow-list, or is missing, is listed
// by name and version so a person can decide; it is never allowed silently.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Permissive licences accepted without review. Anything else needs a person.
export const ALLOWED = Object.freeze(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD'])

// SPDX ids inside an expression such as "(MIT OR Apache-2.0)".
function ids(expr) {
  return expr.replace(/[()]/g, ' ').split(/\s+/).filter((t) => t && !/^(OR|AND|WITH)$/i.test(t))
}

// True when the licence expression can be used under the allow-list:
// an OR needs one allowed choice, an AND (or a single id) needs all allowed.
export function isAllowed(expr, allowed = ALLOWED) {
  if (typeof expr !== 'string' || expr.trim() === '') return false
  if (/\bWITH\b/i.test(expr)) return false
  const ok = (id) => allowed.includes(id)
  if (/\bAND\b/i.test(expr)) return !/\bOR\b/i.test(expr) && ids(expr).every(ok)
  return ids(expr).some(ok)
}

// Check a parsed package-lock (lockfileVersion 2 or 3). Returns { checked, problems }.
export function checkLock(lock, allowed = ALLOWED) {
  const problems = []
  let checked = 0
  for (const [path, pkg] of Object.entries(lock.packages ?? {})) {
    if (path === '' || pkg.link) continue // the app itself, or a workspace link
    checked += 1
    const name = pkg.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length)
    const licence = typeof pkg.license === 'string' ? pkg.license : undefined
    if (!isAllowed(licence, allowed)) {
      problems.push({ name, version: pkg.version, licence: licence ?? 'unknown', dev: Boolean(pkg.dev) })
    }
  }
  return { checked, problems }
}

function main() {
  const lockPath = fileURLToPath(new URL('../package-lock.json', import.meta.url))
  const { checked, problems } = checkLock(JSON.parse(readFileSync(lockPath, 'utf8')))
  if (problems.length === 0) {
    console.log(`licences: ${checked} packages checked, all allowed (${ALLOWED.join(', ')})`)
    return 0
  }
  console.error(`licences: ${problems.length} of ${checked} packages need review:`)
  for (const p of problems) console.error(`  ${p.name}@${p.version}: ${p.licence}${p.dev ? ' (dev)' : ''}`)
  return 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main()
