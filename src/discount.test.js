import { describe, expect, it } from 'vitest';
import { DISCOUNT_PERCENT, applyDiscount, formatCents, parsePrice } from './discount.js';

describe('discount maths', () => {
  it('ST-001 AC-1: the rate is 15%', () => {
    expect(DISCOUNT_PERCENT).toBe(15);
  });

  it('ST-001 AC-1: 15% off 200 is 30 off, 170 to pay', () => {
    expect(applyDiscount(parsePrice('200'))).toEqual({ discountCents: 3000, finalCents: 17000 });
  });

  it('ST-001 AC-2: rounds the discount to the nearest cent and the parts add up to the price', () => {
    // 15% of 99.99 = 14.9985 -> 15.00; 84.99 to pay.
    expect(applyDiscount(9999)).toEqual({ discountCents: 1500, finalCents: 8499 });
    // 15% of 0.10 = 0.015 -> 0.02 (half up).
    expect(applyDiscount(10)).toEqual({ discountCents: 2, finalCents: 8 });
    for (const cents of [0, 1, 7, 333, 9999, 123456, 1000001]) {
      const { discountCents, finalCents } = applyDiscount(cents);
      expect(discountCents + finalCents).toBe(cents);
    }
  });

  it('ST-001 AC-3: accepts "." or "," as the decimal separator', () => {
    expect(parsePrice('12.5')).toBe(1250);
    expect(parsePrice('12,50')).toBe(1250);
    expect(parsePrice(' 7 ')).toBe(700);
    expect(parsePrice('.99')).toBe(99);
    expect(parsePrice('0')).toBe(0);
    expect(parsePrice('10.')).toBe(1000);
  });

  it('ST-002 AC-1: rejects input that is not a plain non-negative price', () => {
    for (const bad of ['', ' ', 'abc', '-5', '+5', '1e3', '1.234', '1,000.00', '1.2.3', '$10', '.', 'Infinity', null, undefined]) {
      expect(parsePrice(bad)).toBeNull();
    }
  });

  it('formats cents with two decimals and thousands separators', () => {
    expect(formatCents(0)).toBe('0.00');
    expect(formatCents(8499)).toBe('84.99');
    expect(formatCents(123456789)).toBe('1,234,567.89');
  });
});
