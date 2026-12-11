// 15% discount maths. Pure functions, no I/O, so they are easy to test.

export const DISCOUNT_PERCENT = 15;

// Accepts what people type on a phone: digits with at most one decimal separator
// ("." or ","), up to two decimals, optional surrounding spaces. No signs, no
// thousands separators, no currency symbols. Returns the price in cents, or null.
const PRICE_PATTERN = /^\d+(?:[.,]\d{0,2})?$|^[.,]\d{1,2}$/;

export function parsePrice(input) {
  const text = String(input ?? '').trim();
  if (!PRICE_PATTERN.test(text)) return null;
  const [whole = '', fraction = ''] = text.replace(',', '.').split('.');
  const cents = Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

// Works in whole cents so the discount and the final price always add up to the
// original price. The discount is rounded half up to the nearest cent.
export function applyDiscount(priceCents, percent = DISCOUNT_PERCENT) {
  const discountCents = Math.round((priceCents * percent) / 100);
  return { discountCents, finalCents: priceCents - discountCents };
}

export function formatCents(cents) {
  const whole = Math.floor(cents / 100).toLocaleString('en-US');
  const fraction = String(cents % 100).padStart(2, '0');
  return `${whole}.${fraction}`;
}
