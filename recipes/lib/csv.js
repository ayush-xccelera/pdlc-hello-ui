// Pure CSV building (RFC 4180) for downloads that open in spreadsheets.
// No I/O and no Node-only APIs: the export endpoint streams the strings these
// functions return, and `node --test` checks them directly.

// UTF-8 byte order mark: lets Excel read non-ASCII names correctly.
export const BOM = '\uFEFF'

// RFC 4180 line ending.
export const EOL = '\r\n'

// The users export has exactly these columns, in this order (ST-010 AC 4, REQ-002).
export const USERS_EXPORT_COLUMNS = Object.freeze(['name', 'email', 'signup_date'])

// A cell starting with one of these can be run as a formula by a spreadsheet
// (CSV / formula injection, OWASP). Such cells get a leading single quote.
const FORMULA_START = new Set(['=', '+', '-', '@', '\t', '\r'])

// Cells containing one of these must be wrapped in double quotes.
const NEEDS_QUOTES = /[",\r\n]/

// Turn any value into the text of one cell, before escaping.
function toText(value) {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString()
  return String(value)
}

// One escaped cell: formula guard first, then RFC 4180 quoting.
export function cell(value) {
  let text = toText(value)
  if (text.length > 0 && FORMULA_START.has(text[0])) text = `'${text}`
  if (NEEDS_QUOTES.test(text)) text = `"${text.replace(/"/g, '""')}"`
  return text
}

// One CSV line, ending with CRLF.
export function row(values) {
  if (!Array.isArray(values)) throw new TypeError('row() needs an array of cells')
  return values.map(cell).join(',') + EOL
}

// The first chunk of a file: BOM plus the header line.
export function start(columns) {
  return BOM + row(columns)
}

// A whole file from a header and rows. For small files and tests; the export
// endpoint writes start() and then row() per record, so it never holds the file.
export function build(columns, rows) {
  let out = start(columns)
  for (const r of rows) out += row(r)
  return out
}
