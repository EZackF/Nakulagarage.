import { describe, expect, it } from 'vitest';
import { isValidPhone, normalizePhone } from '../src/lib/phone';

describe('Indonesian phone normalization & validation', () => {
  it('normalizes +62, 62, spaces, and dashes to 08xx digits', () => {
    expect(normalizePhone('+62 812-3456-7890')).toBe('081234567890');
    expect(normalizePhone('6282112770776')).toBe('082112770776');
    expect(normalizePhone(' 0812 3456-7890 ')).toBe('081234567890');
  });

  it('validates 10-14 digit numbers consistently across register and checkout', () => {
    expect(isValidPhone('+62 812-3456-7890')).toBe(true);
    expect(isValidPhone('0812345678')).toBe(true);
    expect(isValidPhone('081234567')).toBe(false);
    expect(isValidPhone('081234567890123')).toBe(false);
    expect(isValidPhone('0812-abcd-7890')).toBe(false);
    expect(isValidPhone('')).toBe(false);
  });
});
