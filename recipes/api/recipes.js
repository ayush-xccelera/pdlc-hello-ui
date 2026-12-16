import { db } from '../lib/db.js'
import { validateRecipe, parseListQuery, buildListFilter, toPublic } from '../lib/recipe.js'

const MAX_BODY_CHARS = 200_000

function readBody(req) {
  // Vercel parses JSON bodies when Content-Type is application/json.
  if (typeof req.body === 'string') {
    if (req.body.length > MAX_BODY_CHARS) return { error: 'Recipe is too large' }
    try {
      return { value: JSON.parse(req.body) }
    } catch {
      return { error: 'Body must be valid JSON' }
    }
  }
  return { value: req.body }
}

async function list(req, res, getDb) {
  const parsed = parseListQuery(req.query)
  if (parsed.error) return res.status(400).json({ error: parsed.error })
  const { tag, q, limit } = parsed.value

  // Filter built only from the checked string values; q is escaped to a literal.
  const filter = buildListFilter({ tag, q })
  const docs = await (await getDb())
    .collection('recipes')
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()
  res.setHeader('Cache-Control', 'no-store')
  return res.status(200).json({ recipes: docs.map(toPublic) })
}

async function create(req, res, getDb) {
  const body = readBody(req)
  if (body.error) return res.status(400).json({ error: body.error })
  const checked = validateRecipe(body.value)
  if (checked.error) return res.status(400).json({ error: checked.error })

  const doc = { ...checked.value, createdAt: new Date() }
  const { insertedId } = await (await getDb()).collection('recipes').insertOne(doc)
  return res.status(201).json({ recipe: toPublic({ ...doc, _id: insertedId }) })
}

// The database is passed in so tests can use a fake one; the default export uses the real one.
export function createHandler({ getDb = db } = {}) {
  return async function handler(req, res) {
    try {
      if (req.method === 'GET') return await list(req, res, getDb)
      if (req.method === 'POST') return await create(req, res, getDb)
      res.setHeader('Allow', 'GET, POST')
      return res.status(405).json({ error: 'Method not allowed' })
    } catch {
      // Short message only; never the stack or the connection string.
      return res.status(503).json({ error: 'The recipe box is unavailable. Try again shortly.' })
    }
  }
}

export default createHandler()
