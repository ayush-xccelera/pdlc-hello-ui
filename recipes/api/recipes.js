import { db } from '../lib/db.js'
import { validateRecipe, parseListQuery, toPublic } from '../lib/recipe.js'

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

async function list(req, res) {
  const q = parseListQuery(req.query)
  if (q.error) return res.status(400).json({ error: q.error })
  const { tag, limit } = q.value

  // Filter built only from the checked string value.
  const filter = tag ? { tags: tag } : {}
  const docs = await (await db())
    .collection('recipes')
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()
  res.setHeader('Cache-Control', 'no-store')
  return res.status(200).json({ recipes: docs.map(toPublic) })
}

async function create(req, res) {
  const body = readBody(req)
  if (body.error) return res.status(400).json({ error: body.error })
  const checked = validateRecipe(body.value)
  if (checked.error) return res.status(400).json({ error: checked.error })

  const doc = { ...checked.value, createdAt: new Date() }
  const { insertedId } = await (await db()).collection('recipes').insertOne(doc)
  return res.status(201).json({ recipe: toPublic({ ...doc, _id: insertedId }) })
}

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') return await list(req, res)
    if (req.method === 'POST') return await create(req, res)
    res.setHeader('Allow', 'GET, POST')
    return res.status(405).json({ error: 'Method not allowed' })
  } catch {
    // Short message only; never the stack or the connection string.
    return res.status(503).json({ error: 'The recipe box is unavailable. Try again shortly.' })
  }
}
