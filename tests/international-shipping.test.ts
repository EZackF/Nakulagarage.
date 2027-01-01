import { describe, expect, it } from 'vitest';
import {
  buildInternationalQuoteLinks,
  calculateInternationalPackageMetrics,
  findRestrictedExportItems,
  resolveInternationalCarrier,
  resolveInternationalCountry,
} from '../src/lib/international-shipping';
import { isValidInternationalPhone, normalizeInternationalPhone } from '../src/lib/phone';

describe('international phone validation', () => {
  it('normalizes and validates E.164 international numbers cleanly', () => {
    expect(normalizeInternationalPhone('+1 (310) 555-0199')).toBe('+13105550199');
    expect(normalizeInternationalPhone('0044 7911 123456')).toBe('+447911123456');
    expect(isValidInternationalPhone('+1 (310) 555-0199')).toBe(true);
    expect(isValidInternationalPhone('+49 151 23456789')).toBe(true);
    expect(isValidInternationalPhone('+61 412 345 678')).toBe(true);
    expect(isValidInternationalPhone('081234567890')).toBe(false);
    expect(isValidInternationalPhone('+0123456')).toBe(false);
    expect(isValidInternationalPhone('+12345')).toBe(false);
  });
});

describe('international shipping metrics & export rules', () => {
  it('resolves supported destination countries and carriers strictly', () => {
    expect(resolveInternationalCountry('us')?.name).toBe('United States');
    expect(resolveInternationalCountry('de')?.name).toBe('Germany');
    expect(resolveInternationalCountry('XX')).toBeNull();
    expect(resolveInternationalCarrier('dhl express')).toBe('DHL Express');
    expect(resolveInternationalCarrier('RandomCarrier')).toBeNull();
  });

  it('computes express air volumetric weight (L*W*H)/5000 and flags oversized items', () => {
    const standard = calculateInternationalPackageMetrics([
      { name: 'Amber Signal Lens', weight: 600, length: 20, width: 15, height: 10, quantity: 2 },
    ]);
    expect(standard.actualWeightKg).toBe(1.2);
    expect(standard.volumetricWeightKg).toBe(1.2);
    expect(standard.chargeableWeightKg).toBe(1.5);
    expect(standard.isOversized).toBe(false);

    const oversizedBumper = calculateInternationalPackageMetrics([
      { name: 'Front Bumper Corolla KE70', weight: 8000, length: 145, width: 35, height: 25, quantity: 1 },
    ]);
    expect(oversizedBumper.actualWeightKg).toBe(8);
    expect(oversizedBumper.volumetricWeightKg).toBe(25.38);
    expect(oversizedBumper.chargeableWeightKg).toBe(25.5);
    expect(oversizedBumper.isOversized).toBe(true);
  });

  it('blocks liquids, lubricants, and batteries while exempting dry hardware parts mentioning oil/battery/coolant', () => {
    const restricted = findRestrictedExportItems([
      { name: 'Toyota Genuine Engine Oil 10W-40', category: 'Cairan & Pelumas' },
      { name: 'Aki Kering NS40Z', category: 'Kelistrikan & Pengapian' },
      { name: 'Filter Oli Toyota Corolla KE70', category: 'Sistem Mesin' },
      { name: 'Seal Oli Crankshaft 4K', category: 'Sistem Mesin' },
      { name: 'Klem Aki Kuningan', category: 'Kelistrikan & Pengapian' },
      { name: 'Sensor Coolant Temperature', category: 'Sistem Pendingin' },
      { name: 'Spray Nozzle Wiper Depan', category: 'Eksterior' },
      { name: 'Mika Lampu Sein Corolla KE70', category: 'Eksterior' },
    ]);
    expect(restricted.map((i) => i.name)).toEqual([
      'Toyota Genuine Engine Oil 10W-40',
      'Aki Kering NS40Z',
    ]);
  });

  it('builds sanitized WhatsApp and mailto quote links capped at 1800 characters', () => {
    const manyItems = Array.from({ length: 40 }, (_, i) => ({
      name: `Toyota Corolla KE70 Classic Spare Part Item Number ${i + 1}\n\r\tExtra`,
      partNumber: `81510-12${String(i).padStart(3, '0')}`,
      quantity: 1,
      unitPriceIdr: 250000,
    }));
    const links = buildInternationalQuoteLinks({
      quoteId: 'INTL-ABCD1234',
      customerName: 'Alex\nRider',
      customerEmail: 'alex@example.com',
      customerPhone: '+13105550199',
      countryName: 'United States',
      cityPostal: 'Los Angeles, CA 90210',
      customerAddress: '123 Sunset Blvd',
      carrier: 'DHL Express',
      subtotalIdr: 10_000_000,
      metrics: {
        actualWeightGrams: 12000,
        actualWeightKg: 12,
        volumetricWeightKg: 14,
        chargeableWeightKg: 14,
        maxDimensionCm: 40,
        hasMissingDimensions: false,
        isOversized: false,
      },
      items: manyItems,
    });

    expect(links.message.length).toBeLessThanOrEqual(1800);
    expect(links.message).toContain('INTL-ABCD1234');
    expect(links.message).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f]/);
    expect(links.whatsappUrl).toMatch(/^https:\/\/wa\.me\/62\d+\?text=/);
    expect(links.mailtoUrl).toMatch(/^mailto:nakulagarage8@gmail\.com\?subject=/);
  });
});
