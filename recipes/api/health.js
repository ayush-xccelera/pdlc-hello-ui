import { db } from '../lib/db.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  try {
    await (await db()).command({ ping: 1 })
    return res.status(200).json({ ok: true, db: true, status: 'ok' })
  } catch {
    // No error details: they could reveal the database host.
    return res.status(503).json({ ok: false, db: false, status: 'error' })
  }
}
