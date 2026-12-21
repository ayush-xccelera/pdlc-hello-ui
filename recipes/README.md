# recipes

A small recipe box: add a recipe, see the latest ones, filter by tag.
Static page plus Vercel serverless functions on MongoDB Atlas (see the stack decision).

## Layout

| Path | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | The single page |
| `scripts/check-licences.js` | Licence check over `package-lock.json` (`npm run licences`) |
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

## Run

```sh
npm install
npm test                 # unit and handler tests, no database needed
```

Supply chain and secrets checks (no network needed):

```sh
npm run licences         # every dependency licence must be MIT, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause or 0BSD
npm run -s sbom > sbom.cdx.json   # CycloneDX SBOM of the production dependencies; attach it to the release, do not commit it
```

`npm test` also runs `test/guardrails.test.js`, which fails when a MongoDB URI with a password, an `APP_SECRET_KEY` value,
a private key or a `.env` file is committed under `recipes/`. It reports the file and the kind of secret, never the value.

Locally with the Vercel CLI (needs `MONGODB_URI` in your shell or pulled with `vercel env pull`; never commit it):

```sh
npx vercel dev
```

On Vercel, set the project's root directory to `recipes`. `MONGODB_URI` is set by the Atlas integration.
