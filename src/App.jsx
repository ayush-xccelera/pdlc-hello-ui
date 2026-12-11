import { useId, useState } from 'react';
import { DISCOUNT_PERCENT, applyDiscount, formatCents, parsePrice } from './discount.js';

export default function App() {
  const [price, setPrice] = useState('');
  const inputId = useId();
  const hintId = useId();

  const cents = parsePrice(price);
  const empty = price.trim() === '';
  const result = cents === null ? null : applyDiscount(cents);

  return (
    <div className="app">
      <header className="header">
        <h1>{DISCOUNT_PERCENT}% Discount</h1>
      </header>
      <main className="content">
        <label htmlFor={inputId} className="label">
          Price
        </label>
        {/* type="text" + inputMode="decimal": number keypad on phones without type="number" quirks. */}
        <input
          id={inputId}
          className="price-input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="0.00"
          value={price}
          aria-invalid={!empty && result === null}
          aria-describedby={hintId}
          onChange={(e) => setPrice(e.target.value)}
        />

        <div className="result" aria-live="polite">
          {result ? (
            <dl>
              <div className="row">
                <dt>Discount ({DISCOUNT_PERCENT}%)</dt>
                <dd data-testid="discount">−{formatCents(result.discountCents)}</dd>
              </div>
              <div className="row final">
                <dt>Price after discount</dt>
                <dd data-testid="final">{formatCents(result.finalCents)}</dd>
              </div>
            </dl>
          ) : null}
          <p id={hintId} className={empty || result ? 'hint' : 'hint error'}>
            {empty || result
              ? 'Type a price, e.g. 199.99'
              : 'Enter a number like 199.99 (no signs, symbols or thousands separators)'}
          </p>
        </div>

        {!empty ? (
          <button type="button" className="clear" onClick={() => setPrice('')}>
            Clear
          </button>
        ) : null}
      </main>
    </div>
  );
}
