import { describe, expect, it } from 'vitest';
import { formatMoney } from './formatters';

describe('formatMoney', () => {
  it('uses the currency of the amount', () => {
    expect(formatMoney(4625000, 'VND')).toMatch(/4,625,000/);
    expect(formatMoney(4625000, 'VND')).not.toMatch(/\./);
    expect(formatMoney(92, 'USD')).toBe('$92.00');
  });
});
