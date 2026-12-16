import { validateRecipe, splitTags, normalizeTag, LIMITS } from '/lib/recipe.js'

const $ = (sel) => document.querySelector(sel)
const list = $('#recipe-list')
const listStatus = $('#list-status')
const filterForm = $('#filter')
const filterInput = $('#filter-tag')
const showAll = $('#show-all')
const searchForm = $('#search')
const searchInput = $('#search-q')
const form = $('#add-form')
const formError = $('#form-error')
const saveBtn = $('#save')

const SEARCH_PAUSE_MS = 300

let currentTag = ''
let currentQ = ''
let searchTimer
let requestId = 0

// ---------- helpers: every piece of recipe text goes in as text, never HTML ----------

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k === 'text') node.textContent = v
    else if (k === 'class') node.className = v
    else node.setAttribute(k, v)
  }
  for (const c of children) if (c) node.append(c)
  return node
}

function metaLine(r) {
  const parts = []
  if (r.cookingTimeMinutes) parts.push(`${r.cookingTimeMinutes} min`)
  if (r.servings) parts.push(`serves ${r.servings}`)
  const d = new Date(r.createdAt)
  if (!Number.isNaN(d.getTime())) {
    parts.push(`added ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`)
  }
  return parts.join(' · ')
}

function renderRecipe(r) {
  const tags = (r.tags || []).map((t) =>
    el('li', {}, [
      el('button', {
        type: 'button',
        class: 'tag',
        'data-tag': t,
        'aria-pressed': String(t === currentTag),
        text: t,
      }),
    ]),
  )

  return el('li', { class: 'recipe' }, [
    el('div', { class: 'recipe-head' }, [
      el('h3', { text: r.title }),
      el('p', { class: 'meta', text: metaLine(r) }),
      tags.length ? el('ul', { class: 'tags', 'aria-label': 'Tags' }, tags) : null,
    ]),
    el('div', { class: 'recipe-body' }, [
      el('div', {}, [
        el('h4', { text: 'Ingredients' }),
        el('ul', { class: 'ingredients' }, r.ingredients.map((i) =>
          el('li', {}, [el('span', { class: 'amount', text: i.amount }), el('span', { text: i.name })]),
        )),
      ]),
      el('div', {}, [
        el('h4', { text: 'Steps' }),
        el('ol', { class: 'steps' }, r.steps.map((s) => el('li', { text: s }))),
      ]),
    ]),
  ])
}

// ---------- list and filter ----------

async function load(tag = currentTag) {
  currentTag = normalizeTag(tag)
  filterInput.value = currentTag
  showAll.hidden = !currentTag
  listStatus.textContent = 'Loading recipes…'
  const qs = new URLSearchParams({ limit: String(LIMITS.listMax) })
  if (currentTag) qs.set('tag', currentTag)
  if (currentQ) qs.set('q', currentQ)
  // Only the newest request may update the page; a slow older reply is dropped.
  const mine = ++requestId
  try {
    const res = await fetch(`/api/recipes?${qs}`, { headers: { Accept: 'application/json' } })
    const data = await res.json().catch(() => ({}))
    if (mine !== requestId) return
    if (!res.ok) throw new Error(data.error || 'Could not load recipes')
    list.replaceChildren(...data.recipes.map(renderRecipe))
    if (data.recipes.length === 0) {
      if (currentQ) {
        listStatus.textContent = `No recipes match “${currentQ}”${currentTag ? ` tagged “${currentTag}”` : ''}.`
      } else {
        listStatus.textContent = currentTag
          ? `No recipes tagged “${currentTag}” yet.`
          : 'No recipes yet. Add the first one.'
      }
    } else {
      const parts = []
      if (currentQ) parts.push(`matching “${currentQ}”`)
      if (currentTag) parts.push(`tagged “${currentTag}”`)
      listStatus.textContent = parts.length
        ? `Showing recipes ${parts.join(' ')}, newest first.`
        : 'Newest first.'
    }
  } catch (err) {
    if (mine !== requestId) return
    list.replaceChildren()
    listStatus.textContent = err.message
  }
}

// Search: reload once, SEARCH_PAUSE_MS after the last keystroke; the tag is kept.
searchInput.addEventListener('input', () => {
  currentQ = searchInput.value.trim()
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => load(currentTag), SEARCH_PAUSE_MS)
})
searchForm.addEventListener('submit', (e) => e.preventDefault())

filterForm.addEventListener('submit', (e) => {
  e.preventDefault()
  load(filterInput.value)
})
showAll.addEventListener('click', () => load(''))
list.addEventListener('click', (e) => {
  const btn = e.target.closest('button.tag')
  if (!btn) return
  const t = btn.dataset.tag
  load(t === currentTag ? '' : t)
  $('#latest-title').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
})

// ---------- add form ----------

function addRow(containerSel, templateSel) {
  const container = $(containerSel)
  const node = $(templateSel).content.firstElementChild.cloneNode(true)
  container.append(node)
  return node
}

function wireRemove(containerSel, min) {
  $(containerSel).addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-remove')
    if (!btn) return
    const rows = $(containerSel).children
    if (rows.length > min) btn.closest('.row').remove()
    else btn.closest('.row').querySelectorAll('input, textarea').forEach((i) => { i.value = '' })
  })
}

function resetRows() {
  $('#ingredients').replaceChildren()
  $('#steps').replaceChildren()
  addRow('#ingredients', '#ingredient-row')
  addRow('#steps', '#step-row')
}

$('#add-ingredient').addEventListener('click', () => {
  if ($('#ingredients').children.length >= LIMITS.ingredients) return
  addRow('#ingredients', '#ingredient-row').querySelector('input').focus()
})
$('#add-step').addEventListener('click', () => {
  if ($('#steps').children.length >= LIMITS.steps) return
  addRow('#steps', '#step-row').querySelector('textarea').focus()
})
wireRemove('#ingredients', 1)
wireRemove('#steps', 1)

function numberOrEmpty(input) {
  const v = input.value.trim()
  return v === '' ? undefined : Number(v)
}

function collect() {
  const ingredients = [...document.querySelectorAll('#ingredients .ingredient-row')]
    .map((row) => ({ amount: row.querySelector('.ing-amount').value, name: row.querySelector('.ing-name').value }))
    .filter((i) => i.amount.trim() || i.name.trim())
  const steps = [...document.querySelectorAll('#steps .step-text')]
    .map((t) => t.value)
    .filter((s) => s.trim())
  return {
    title: $('#title').value,
    ingredients,
    steps,
    cookingTimeMinutes: numberOrEmpty($('#time')),
    servings: numberOrEmpty($('#servings')),
    tags: splitTags($('#tags').value),
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault()
  formError.textContent = ''
  // Same checks as the server, for a quick answer. The server checks again.
  const checked = validateRecipe(collect())
  if (checked.error) {
    formError.textContent = checked.error
    return
  }
  saveBtn.disabled = true
  saveBtn.textContent = 'Saving…'
  try {
    const res = await fetch('/api/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(checked.value),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not save the recipe')
    form.reset()
    resetRows()
    // Show the new recipe at the top of the full list: clear search and tag.
    clearTimeout(searchTimer)
    searchInput.value = ''
    currentQ = ''
    await load('')
    $('#latest-title').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  } catch (err) {
    formError.textContent = err.message
  } finally {
    saveBtn.disabled = false
    saveBtn.textContent = 'Save recipe'
  }
})

resetRows()
load('')
