import { neon } from '@neondatabase/serverless';

// GET /api/health -> 200 {"ok":true,"db":true} or 503 {"ok":false,"db":false}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const sql = neon(process.env.DATABASE_URL);
    await sql.query('select 1', []);
    return res.status(200).json({ ok: true, db: true });
  } catch {
    console.error('GET /api/health: database unreachable');
    return res.status(503).json({ ok: false, db: false });
  }
}
