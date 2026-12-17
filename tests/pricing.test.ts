import { describe, it, expect } from 'vitest';
import { getUnitPrice, calculateSubtotal } from '../src/lib/pricing';

describe('pricing', () => {
  it('applies the product discount', () => {
    expect(getUnitPrice({ price: 100000, discountPercent: 20 }, false)).toBe(80000);
  });

  it('stacks the 5% member discount on the discounted price and rounds to rupiah', () => {
    expect(getUnitPrice({ price: 100000, discountPercent: 20 }, true)).toBe(76000);
    expect(getUnitPrice({ price: 33333, discountPercent: 0 }, true)).toBe(31666);
  });

  it('sums unit price times quantity', () => {
    const items = [
      { product: { price: 100000, discountPercent: 0 }, quantity: 2 },
      { product: { price: 50000, discountPercent: 10 }, quantity: 1 },
    ];
    expect(calculateSubtotal(items, false)).toBe(245000);
  });
});
