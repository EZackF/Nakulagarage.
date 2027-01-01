import { describe, expect, it } from 'vitest';
import { SPAREPART_CATEGORIES } from '../src/data/categories';
import {
  DEFAULT_IDR_PER_USD,
  formatCategoryLabel,
  formatConditionLabel,
  formatStorePrice,
  idrToUsd,
  parseExchangeRate,
  resolveInitialLocale,
} from '../src/lib/locale';

describe('locale and currency formatting', () => {
  it('resolves initial locale from query param, stored preference, or default id', () => {
    expect(resolveInitialLocale('?lang=en', 'id')).toBe('en');
    expect(resolveInitialLocale('?lang=ID', 'en')).toBe('id');
    expect(resolveInitialLocale('', 'en')).toBe('en');
    expect(resolveInitialLocale('', 'fr')).toBe('id');
    expect(resolveInitialLocale('', null)).toBe('id');
  });

  it('converts canonical IDR prices to rounded 2-decimal USD estimates safely', () => {
    expect(idrToUsd(165000, 16500)).toBe(10);
    expect(idrToUsd(250000, 16500)).toBe(15.15);
    expect(idrToUsd(0, 16500)).toBe(0);
    expect(idrToUsd(-5000, 16500)).toBe(0);
    expect(parseExchangeRate('bad')).toBe(DEFAULT_IDR_PER_USD);
    expect(parseExchangeRate(16000)).toBe(16000);
  });

  it('formats IDR and USD display strings cleanly with optional Est. prefix', () => {
    expect(formatStorePrice(150000, 'id')).toBe('Rp 150.000');
    expect(formatStorePrice(165000, 'en', { idrPerUsd: 16500 })).toBe('$10.00');
    expect(formatStorePrice(165000, 'en', { idrPerUsd: 16500, prefixEst: true })).toBe('Est. $10.00');
  });

  it('maps every official SPAREPART_CATEGORIES entry to its English label when locale=en', () => {
    for (const cat of SPAREPART_CATEGORIES) {
      expect(formatCategoryLabel(cat.label, 'en')).toBe(cat.en);
      expect(formatCategoryLabel(cat.id, 'en')).toBe(cat.en);
      expect(formatCategoryLabel(cat.label, 'id')).toBe(cat.label);
    }
    expect(formatCategoryLabel('Semua', 'en')).toBe('All Spare Parts');
    expect(formatCategoryLabel('Special Deals Parts', 'en')).toBe('Special Deals');
    expect(formatConditionLabel('New', 'en')).toBe('New');
    expect(formatConditionLabel('Used', 'id')).toBe('Bekas');
  });
});
