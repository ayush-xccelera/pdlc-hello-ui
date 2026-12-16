// Pure recipe logic: validation, query parsing and output shaping.
// No database and no Node-only APIs, so the server functions, the browser
// page and `node --test` all use this same module.

export const LIMITS = Object.freeze({
  title: 120,
  ingredients: 50,
  ingredientName: 80,
  ingredientAmount: 40,
  steps: 50,
  step: 1000,
  cookingTimeMinutes: 10000,
  servings: 1000,
  tags: 10,
  tag: 30,
  query: 60,
  listDefault: 20,
  listMax: 50,
})

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function text(value, label, max) {
  if (typeof value !== 'string') return { error: `${label} must be text` }
  const t = value.trim()
  if (t.length === 0) return { error: `${label} is required` }
  if (t.length > max) return { error: `${label} must be at most ${max} characters` }
  return { value: t }
}

function isEmpty(v) {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
}

function optionalInt(value, label, max) {
  if (isEmpty(value)) return { value: undefined }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return { error: `${label} must be a whole number` }
  }
  if (value < 1 || value > max) return { error: `${label} must be between 1 and ${max}` }
  return { value }
}

// Trim and lower-case one tag. Returns '' when it is not usable text.
export function normalizeTag(tag) {
  return typeof tag === 'string' ? tag.trim().toLowerCase() : ''
}

// Validate a recipe sent by a client. Returns { value } with a new object
// built only from checked fields (unknown fields are dropped), or { error }.
export function validateRecipe(input) {
  if (!isPlainObject(input)) return { error: 'Send the recipe as a JSON object' }

  const title = text(input.title, 'Title', LIMITS.title)
  if (title.error) return title

  if (!Array.isArray(input.ingredients) || input.ingredients.length === 0) {
    return { error: 'Add at least one ingredient' }
  }
  if (input.ingredients.length > LIMITS.ingredients) {
    return { error: `At most ${LIMITS.ingredients} ingredients` }
  }
  const ingredients = []
  for (const [i, item] of input.ingredients.entries()) {
    if (!isPlainObject(item)) return { error: `Ingredient ${i + 1} must have a name and an amount` }
    const name = text(item.name, `Ingredient ${i + 1} name`, LIMITS.ingredientName)
    if (name.error) return name
    const amount = text(item.amount, `Ingredient ${i + 1} amount`, LIMITS.ingredientAmount)
    if (amount.error) return amount
    ingredients.push({ name: name.value, amount: amount.value })
  }

  if (!Array.isArray(input.steps) || input.steps.length === 0) {
    return { error: 'Add at least one step' }
  }
  if (input.steps.length > LIMITS.steps) return { error: `At most ${LIMITS.steps} steps` }
  const steps = []
  for (const [i, s] of input.steps.entries()) {
    const step = text(s, `Step ${i + 1}`, LIMITS.step)
    if (step.error) return step
    steps.push(step.value)
  }

  const recipe = { title: title.value, ingredients, steps }

  const time = optionalInt(input.cookingTimeMinutes, 'Cooking time', LIMITS.cookingTimeMinutes)
  if (time.error) return time
  if (time.value !== undefined) recipe.cookingTimeMinutes = time.value

  const servings = optionalInt(input.servings, 'Servings', LIMITS.servings)
  if (servings.error) return servings
  if (servings.value !== undefined) recipe.servings = servings.value

  if (!isEmpty(input.tags)) {
    if (!Array.isArray(input.tags)) return { error: 'Tags must be a list' }
    const tags = []
    for (const t of input.tags) {
      if (typeof t !== 'string') return { error: 'Each tag must be text' }
      const tag = normalizeTag(t)
      if (tag.length === 0) continue
      if (tag.length > LIMITS.tag) return { error: `Each tag must be at most ${LIMITS.tag} characters` }
      if (!tags.includes(tag)) tags.push(tag)
    }
    if (tags.length > LIMITS.tags) return { error: `At most ${LIMITS.tags} tags` }
    if (tags.length > 0) recipe.tags = tags
  }

  return { value: recipe }
}

// Parse the query of GET /api/recipes. Returns { value: { tag, limit, q? } } or { error }.
// `tag` and `q` are always plain strings (or undefined), never objects, so they
// cannot carry query operators. `q` is set only when a non-empty search was given.
export function parseListQuery(query = {}) {
  let tag
  if (!isEmpty(query.tag)) {
    if (typeof query.tag !== 'string') return { error: 'Filter by one tag at a time' }
    tag = normalizeTag(query.tag)
    if (tag.length > LIMITS.tag) return { error: `A tag is at most ${LIMITS.tag} characters` }
  }

  let q
  if (!isEmpty(query.q)) {
    if (typeof query.q !== 'string') return { error: 'Search by one piece of text at a time' }
    q = query.q.trim()
    if (q.length > LIMITS.query) return { error: `Search text is at most ${LIMITS.query} characters` }
  }

  let limit = LIMITS.listDefault
  if (!isEmpty(query.limit)) {
    if (typeof query.limit !== 'string' || !/^\d{1,3}$/.test(query.limit)) {
      return { error: `limit must be a whole number from 1 to ${LIMITS.listMax}` }
    }
    limit = Number(query.limit)
    if (limit < 1 || limit > LIMITS.listMax) {
      return { error: `limit must be a whole number from 1 to ${LIMITS.listMax}` }
    }
  }
  const value = { tag: tag || undefined, limit }
  if (q) value.q = q
  return { value }
}

// Escape text so it matches itself inside a regular expression.
export function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Build the MongoDB filter for the list from checked values: `tag` must match
// exactly, `q` is a literal, case-insensitive piece of the title. Both = AND.
export function buildListFilter({ tag, q } = {}) {
  const filter = {}
  if (tag) filter.tags = tag
  if (q) filter.title = { $regex: escapeRegex(q), $options: 'i' }
  return filter
}

// Shape a stored document for the API: `id` as a string, no `_id`.
export function toPublic(doc) {
  const out = {
    id: String(doc._id),
    title: doc.title,
    ingredients: doc.ingredients,
    steps: doc.steps,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
  }
  if (doc.cookingTimeMinutes !== undefined) out.cookingTimeMinutes = doc.cookingTimeMinutes
  if (doc.servings !== undefined) out.servings = doc.servings
  if (doc.tags !== undefined) out.tags = doc.tags
  return out
}

// Split "Dinner, quick , Vegan" into tags as the form sends them.
export function splitTags(s) {
  return typeof s === 'string' ? s.split(',').map((t) => t.trim()).filter(Boolean) : []
}
