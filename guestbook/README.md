# guestbook

A tiny team guestbook: people type their name and a short message, and everyone sees the latest messages.

- Page: `index.html`, `styles.css`, `app.js` (plain HTML, CSS and JS, no build step).
- API (Vercel serverless functions, ES modules):
  - `GET /api/health` -> `200 {"ok":true,"db":true}` or `503 {"ok":false,"db":false}`
  - `GET /api/messages?limit=50` -> latest messages, newest first (limit 1 to 100, default 50)
  - `POST /api/messages` with JSON `{"name","message"}` -> `201` with the saved row, `400 {"error"}` on bad input, `405` for other methods
- Database: Neon Postgres, schema in `migrations/` (forward only, run in file order).

## Run

```sh
npm install
npm test                 # input checks and handler 400/405/503 paths; no database needed
vercel dev               # needs DATABASE_URL in the environment (never commit it)
```

`DATABASE_URL` is read only from the environment. Set it as a Vercel environment variable; never write it into a file.
