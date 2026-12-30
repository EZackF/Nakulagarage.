import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MULTI_COURIER,
  cleanServiceDescription,
  formatShippingEtd,
  isCargoService,
  isMotorcycleFreightService,
  normalizeShippingCosts,
  resolveCourierCode,
  resolveCourierQuery,
} from '../src/lib/shipping';

describe('shipping helpers', () => {
  it('resolves courier aliases and labels case-insensitively', () => {
    expect(resolveCourierCode('jne')).toBe('jne');
    expect(resolveCourierCode('POS Indonesia')).toBe('pos');
    expect(resolveCourierCode('J&T')).toBe('jnt');
    expect(resolveCourierCode('Lion Parcel')).toBe('lion');
    expect(resolveCourierCode('unknown')).toBeNull();
    expect(resolveCourierCode(123)).toBeNull();
  });

  it('expands "all" and deduplicates multi-courier queries', () => {
    expect(resolveCourierQuery('all')).toBe(DEFAULT_MULTI_COURIER);
    expect(resolveCourierQuery('jne:pos:jne')).toBe('jne:pos');
    expect(resolveCourierQuery('POS Indonesia:Lion Parcel')).toBe('pos:lion');
    expect(resolveCourierQuery('jne:bad')).toBeNull();
    expect(resolveCourierQuery('')).toBeNull();
  });

  it('identifies motorcycle freight tiers and cargo services', () => {
    expect(isMotorcycleFreightService('JTR<130')).toBe(true);
    expect(isMotorcycleFreightService('JTR>200')).toBe(true);
    expect(isMotorcycleFreightService('JTR')).toBe(false);

    expect(isCargoService('JTR', 'JNE Trucking')).toBe(true);
    expect(isCargoService('POS KARGO', 'Pjb')).toBe(true);
    expect(isCargoService('BIGPACK', 'Layanan Bigpack')).toBe(true);
    expect(isCargoService('REG', 'Layanan Reguler')).toBe(false);
  });

  it('cleans cryptic provider descriptions and normalizes ETD units', () => {
    expect(cleanServiceDescription('Pos Reguler', '240', false)).toBe('Layanan Reguler');
    expect(cleanServiceDescription('POS KARGO', 'Pjb', true)).toBe('Layanan Kargo');
    expect(cleanServiceDescription('REG', 'Layanan Reguler', false)).toBe('Layanan Reguler');

    expect(formatShippingEtd('3 day')).toBe('3 hari');
    expect(formatShippingEtd('7-14 day')).toBe('7–14 hari');
    expect(formatShippingEtd('2-3 hari')).toBe('2–3 hari');
    expect(formatShippingEtd('')).toBe('-');
  });

  it('filters motorcycle tiers, tags cargo, deduplicates, and sorts cheapest first', () => {
    const result = normalizeShippingCosts([
      { code: 'jne', service: 'JTR<130', description: 'JNE Trucking Motor', cost: 1900000, etd: '3 day' },
      { code: 'jne', service: 'JTR>200', description: 'JNE Trucking Motor', cost: 3400000, etd: '3 day' },
      { code: 'jne', service: 'REG', description: 'Layanan Reguler', cost: 310000, etd: '3 day' },
      { code: 'jne', service: 'JTR', description: 'JNE Trucking', cost: 100000, etd: '3 day' },
      { code: 'pos', service: 'POS KARGO', description: 'Pjb', cost: 87500, etd: '7-14 day' },
      { code: 'lion', service: 'BIGPACK', description: 'Bigpack', cost: 130000, etd: '3-6 day' },
      { code: 'jne', service: 'JTR', description: 'Duplicate mahal', cost: 150000, etd: '5 day' },
    ]);

    expect(result).toEqual([
      {
        courierCode: 'pos',
        courier: 'POS Indonesia',
        service: 'POS KARGO',
        description: 'Layanan Kargo',
        cost: 87500,
        etd: '7–14 hari',
        isCargo: true,
      },
      {
        courierCode: 'jne',
        courier: 'JNE',
        service: 'JTR',
        description: 'JNE Trucking',
        cost: 100000,
        etd: '3 hari',
        isCargo: true,
      },
      {
        courierCode: 'lion',
        courier: 'Lion Parcel',
        service: 'BIGPACK',
        description: 'Layanan Kargo',
        cost: 130000,
        etd: '3–6 hari',
        isCargo: true,
      },
      {
        courierCode: 'jne',
        courier: 'JNE',
        service: 'REG',
        description: 'Layanan Reguler',
        cost: 310000,
        etd: '3 hari',
        isCargo: false,
      },
    ]);
  });
});
