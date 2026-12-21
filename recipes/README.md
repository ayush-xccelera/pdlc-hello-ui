# recipes

A small recipe box: add a recipe, see the latest ones, filter by tag.
Static page plus Vercel serverless functions on MongoDB Atlas (see the stack decision).

## Layout

| Path | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | The single page |
| `lib/recipe.js` | Validation, query parsing and output shaping (pure; used by the API, the page and the tests) |
| `lib/db.js` | The one MongoDB client, reused per function instance, and the indexes |
| `api/recipes.js` | `GET /api/recipes?q=&tag=&limit=` (`q`: title text, at most 60 characters, case-insensitive, special characters match themselves; combines with `tag` and `limit`; a bad `q` gets 400) and `POST /api/recipes` |
| `api/health.js` | `GET /api/health`: pings the database |
| `test/` | `node --test` tests; they need no database |

## Data

Database `app`, collection `recipes`:
`title`, `ingredients` (`[{ name, amount }]`), `steps` (`[string]`), optional `cookingTimeMinutes`,
`servings`, `tags` (lower-cased), and `createdAt` (a `Date` set by the server).

Indexes (created on first connection): `{ createdAt: -1 }` and `{ tags: 1, createdAt: -1 }`.

Indexes for the admin users work (TASK-22; the collections are filled by later stories), all listed in `INDEXES` in `lib/db.js`:

| Collection | Indexes | Retention |
|---|---|---|
| `users` | `{ email: 1 }` unique, `{ createdAt: -1 }` | until the account is deleted |
| `sessions` | `{ tokenHash: 1 }` unique, `{ expiresAt: 1 }` TTL, `{ userId: 1 }` | removed at `expiresAt` |
| `audit_log` | `{ at: 1 }` TTL 365 days, `{ actorId: 1, at: -1 }` | 365 days (`AUDIT_RETENTION_DAYS`) |
| `login_throttle` | `{ key: 1 }` unique, `{ expiresAt: 1 }` TTL | removed at `expiresAt` |

Changing a TTL later needs `collMod` on the existing index; `createIndex` with new options fails.

## Run

```sh
npm install
npm test                 # unit and handler tests, no database needed
```

Locally with the Vercel CLI (needs `MONGODB_URI` in your shell or pulled with `vercel env pull`; never commit it):

```sh
npx vercel dev
```

On Vercel, set the project's root directory to `recipes`. `MONGODB_URI` is set by the Atlas integration.
