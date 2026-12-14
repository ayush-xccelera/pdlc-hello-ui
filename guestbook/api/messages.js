import { neon } from '@neondatabase/serverless';
import { validateMessage, parseLimit } from '../lib/validate.js';

// GET  /api/messages?limit=50  -> 200 [{ id, name, message, created_at }], newest first
// POST /api/messages {name, message} -> 201 { id, name, message, created_at }
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const limit = parseLimit(req.query?.limit);
    if (limit.error) return res.status(400).json({ error: limit.error });
    try {
      const sql = neon(process.env.DATABASE_URL);
      const rows = await sql.query(
        'select id, name, message, created_at from messages order by created_at desc, id desc limit $1',
        [limit.value]
      );
      return res.status(200).json(rows);
    } catch {
      // Never log the error object: it can carry connection details. Status only.
      console.error('GET /api/messages failed: 500');
      return res.status(500).json({ error: 'Could not load messages' });
    }
  }

  if (req.method === 'POST') {
    const result = validateMessage(req.body);
    if (result.spam) return res.status(201).json({});
    if (result.error) return res.status(400).json({ error: result.error });
    try {
      const sql = neon(process.env.DATABASE_URL);
      const rows = await sql.query(
        'insert into messages (name, message) values ($1, $2) returning id, name, message, created_at',
        [result.value.name, result.value.message]
      );
      return res.status(201).json(rows[0]);
    } catch {
      // Do not log the request body: names may be personal data.
      console.error('POST /api/messages failed: 500');
      return res.status(500).json({ error: 'Could not save the message' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
}
