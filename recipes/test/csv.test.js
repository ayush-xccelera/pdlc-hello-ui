// K-002 (TASK-32, ST-010): the pure CSV builder. Design test T-005.
// Fixtures are synthetic (example.test addresses), never real people.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cell, row, start, build, BOM, EOL, USERS_EXPORT_COLUMNS } from '../lib/csv.js'

// AC 1: RFC 4180 quoting and CRLF line ends.
test('plain cells are written as they are', () => {
  assert.equal(cell('Ana Lima'), 'Ana Lima')
  assert.equal(cell('u1@example.test'), 'u1@example.test')
  assert.equal(cell(42), '42')
})

test('a comma, a double quote or a line break wraps the cell in quotes; quotes are doubled', () => {
  assert.equal(cell('Lima, Ana'), '"Lima, Ana"')
  assert.equal(cell('Ana "AL" Lima'), '"Ana ""AL"" Lima"')
  assert.equal(cell('two\nlines'), '"two\nlines"')
  assert.equal(cell('two\r\nlines'), '"two\r\nlines"')
  assert.equal(cell('"'), '""""')
})

test('rows join cells with commas and end with CRLF', () => {
  assert.equal(EOL, '\r\n')
  assert.equal(row(['a', 'b,c', '']), 'a,"b,c",\r\n')
  assert.equal(row([]), '\r\n')
})

test('null, undefined and invalid dates are empty cells; dates are ISO 8601 UTC', () => {
  assert.equal(cell(null), '')
  assert.equal(cell(undefined), '')
  assert.equal(cell(new Date('invalid')), '')
  assert.equal(cell(new Date(Date.UTC(2026, 11, 21, 9, 5, 0))), '2026-12-21T09:05:00.000Z')
})

test('row() refuses anything that is not an array', () => {
  assert.throws(() => row('a,b'), TypeError)
  assert.throws(() => row(undefined), TypeError)
})

// AC 2: formula guard for = + - @ tab CR.
test('a cell starting with = + - @ tab or CR gets a leading single quote', () => {
  assert.equal(cell('=HYPERLINK("http://x.test","y")'), `"'=HYPERLINK(""http://x.test"",""y"")"`)
  assert.equal(cell('=1+1'), "'=1+1")
  assert.equal(cell('+33 1 23'), "'+33 1 23")
  assert.equal(cell('-2'), "'-2")
  assert.equal(cell('@SUM(A1)'), "'@SUM(A1)")
  assert.equal(cell('\tx'), "'\tx")
  // CR at the start: guarded, then quoted because it holds a line break.
  assert.equal(cell('\rx'), `"'\rx"`)
  // Numbers are guarded too, once written as text.
  assert.equal(cell(-5), "'-5")
})

test('the same characters later in a cell are left alone', () => {
  assert.equal(cell('a=b'), 'a=b')
  assert.equal(cell('Ana-Lima'), 'Ana-Lima')
  assert.equal(cell('u+tag@example.test'), 'u+tag@example.test')
})

// AC 3: UTF-8 BOM so non-ASCII names open correctly.
test('a file starts with the UTF-8 BOM, and non-ASCII text is kept as is', () => {
  assert.equal(BOM, '\uFEFF')
  const file = build(['name'], [['Zoë Ñúñez'], ['李雷']])
  assert.ok(file.startsWith('\uFEFF'))
  assert.equal(file, '\uFEFFname\r\nZoë Ñúñez\r\n李雷\r\n')
  assert.equal(Buffer.from(file, 'utf8').subarray(0, 3).toString('hex'), 'efbbbf')
})

// AC 4: the users export header.
test('the users export header row is exactly name,email,signup_date', () => {
  assert.deepEqual([...USERS_EXPORT_COLUMNS], ['name', 'email', 'signup_date'])
  assert.ok(Object.isFrozen(USERS_EXPORT_COLUMNS))
  assert.equal(start(USERS_EXPORT_COLUMNS), '\uFEFFname,email,signup_date\r\n')
})

test('a full users file matches the expected bytes', () => {
  const file = build(USERS_EXPORT_COLUMNS, [
    ['Ana Lima', 'u1@example.test', new Date(Date.UTC(2026, 0, 2, 3, 4, 5))],
    ['=cmd|x', 'u2@example.test', '2026-02-03T00:00:00.000Z'],
  ])
  assert.equal(
    file,
    '\uFEFFname,email,signup_date\r\n' +
      'Ana Lima,u1@example.test,2026-01-02T03:04:05.000Z\r\n' +
      "'=cmd|x,u2@example.test,2026-02-03T00:00:00.000Z\r\n",
  )
})

test('build() accepts any iterable of rows, such as a generator', () => {
  function* rows() { yield ['a']; yield ['b'] }
  assert.equal(build(['h'], rows()), '\uFEFFh\r\na\r\nb\r\n')
})
