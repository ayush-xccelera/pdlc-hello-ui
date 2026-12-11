# pdlc-hello-ui: 15% discount calculator

A one-page, phone-friendly calculator for the sales team: type a price, see the 15% discount and the price after
discount. Runs entirely in the browser (no backend, no storage, no network calls, nothing to configure).

- Accepts `199.99` or `199,99`; up to two decimals. Signs, currency symbols and thousands separators are rejected.
- Maths is done in whole cents; the discount is rounded half up to the nearest cent, so discount + final = price.
- The rate is `DISCOUNT_PERCENT` in `src/discount.js`.

```bash
npm ci
npm run dev     # local dev server
npm test        # unit tests (Vitest + Testing Library)
npm run build   # static build in dist/ (deployable as-is, e.g. Vercel preview)
```
