# Hello UI (pdlc-hello-ui)

One-page React + Vite app: a header, a counter button and a dark-mode toggle (project HELLO).

```bash
npm ci
npm run dev      # http://localhost:5173
npm test         # Vitest + Testing Library (jsdom)
npm run build    # static output in dist/
```

- The theme starts from the OS setting (`prefers-color-scheme`) and is set as `data-theme` on `<html>`.
  Nothing is stored: no cookies, localStorage or network calls.
- No environment variables or secrets are needed.
- Uses npm; `package-lock.json` is committed so `npm ci` is reproducible.
