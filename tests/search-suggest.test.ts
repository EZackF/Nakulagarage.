import { describe, it, expect } from 'vitest';
import {
  buildSearchSuggestions,
  damerauLevenshtein,
  type SearchIndexProduct,
} from '../src/lib/search-suggest';

const SAMPLE_PRODUCTS: SearchIndexProduct[] = [
  {
    id: 'p1',
    slug: 'cover-dashboard-toyota-corolla-dx-ke70',
    name: 'Cover Dashboard Toyota Corolla DX KE70',
    partNumber: '55401-12340',
    compatibility: 'Toyota Corolla DX KE70',
    category: 'Interior',
    price: 350000,
    discountPercent: 10,
    stock: 4,
    image: '/api/media/products/cover.jpg',
    isFeatured: true,
  },
  {
    id: 'p2',
    slug: 'mika-lampu-sen-bemper-toyota-corolla-ke70-dx',
    name: 'Mika Lampu Sen Bemper Toyota Corolla KE70 DX',
    partNumber: '81511-12160',
    compatibility: 'Toyota Corolla KE70',
    category: 'Eksterior',
    price: 185000,
    discountPercent: 10,
    stock: 6,
    image: '/api/media/products/mika.jpg',
  },
  {
    id: 'p3',
    slug: 'kampas-rem-depan-honda-civic',
    name: 'Kampas Rem Depan Honda Civic',
    partNumber: '45022-S5A-000',
    compatibility: 'Honda Civic',
    category: 'Kaki-Kaki & Rem',
    price: 420000,
    discountPercent: 0,
    stock: 3,
    image: '/api/media/products/kampas.jpg',
  },
];

describe('search suggestion engine', () => {
  it('computes Damerau-Levenshtein distance including adjacent swaps', () => {
    expect(damerauLevenshtein('corola', 'corolla')).toBe(1);
    expect(damerauLevenshtein('ke07', 'ke70')).toBe(1);
    expect(damerauLevenshtein('mikha', 'mika')).toBe(1);
    expect(damerauLevenshtein('lampu', 'lampu')).toBe(0);
  });

  it('returns real catalog popular terms when query is empty', () => {
    const res = buildSearchSuggestions(SAMPLE_PRODUCTS, '');
    expect(res.didYouMean).toBeNull();
    expect(res.products).toEqual([]);
    expect(res.suggestions).toEqual([]);
    expect(res.popular.length).toBeGreaterThanOrEqual(4);
    expect(res.popular[0]).toContain('Cover Dashboard');
  });

  it('returns exact matches and clean suggestions without didYouMean for non-typo queries', () => {
    const res = buildSearchSuggestions(SAMPLE_PRODUCTS, 'mika lampu');
    expect(res.didYouMean).toBeNull();
    expect(res.products[0]).toMatchObject({ id: 'p2', matchType: 'exact' });
    expect(res.suggestions.length).toBeGreaterThan(0);

    const byPart = buildSearchSuggestions(SAMPLE_PRODUCTS, '81511');
    expect(byPart.didYouMean).toBeNull();
    expect(byPart.products[0].id).toBe('p2');
  });

  it('detects typos and surfaces "Maksud kamu" with clean product name plus similar products', () => {
    const res = buildSearchSuggestions(SAMPLE_PRODUCTS, 'cover dasbord');
    expect(res.didYouMean).toBe('Cover Dashboard Toyota Corolla DX KE70');
    expect(res.products[0]).toMatchObject({ id: 'p1', matchType: 'similar' });
    // Also pulls related KE70 product as similar result
    expect(res.products.some(p => p.id === 'p2' && p.matchType === 'similar')).toBe(true);

    const typo2 = buildSearchSuggestions(SAMPLE_PRODUCTS, 'kmpas rem');
    expect(typo2.didYouMean).toBe('Kampas Rem Depan Honda Civic');
    expect(typo2.products[0].id).toBe('p3');

    const doubleTypo = buildSearchSuggestions(SAMPLE_PRODUCTS, 'mikha lmau');
    expect(doubleTypo.didYouMean).toBe('Mika Lampu Sen Bemper Toyota Corolla KE70 DX');
    expect(doubleTypo.products[0].id).toBe('p2');
  });

  it('does not pull unrelated models sharing only a generic car brand into similar results', () => {
    const withCorona: SearchIndexProduct[] = [
      ...SAMPLE_PRODUCTS,
      {
        id: 'p4',
        slug: 'spion-corona-rt100',
        name: 'Spion Sepeda Onte',
        partNumber: 'N/A',
        compatibility: 'TOYOTA CORONA RT100',
        category: 'Aksesoris',
        price: 5000000,
        discountPercent: 0,
        stock: 1,
        image: '/api/media/products/spion.jpg',
      },
    ];
    const res = buildSearchSuggestions(withCorona, 'cover dasbord');
    expect(res.products.map(p => p.id)).toEqual(['p1', 'p2']);
  });

  it('corrects multi-product brand/model typos and supports Indonesian automotive synonyms', () => {
    const brandTypo = buildSearchSuggestions(SAMPLE_PRODUCTS, 'corola');
    expect(brandTypo.didYouMean).toBe('corolla');
    expect(brandTypo.products.map(p => p.id)).toEqual(expect.arrayContaining(['p1', 'p2']));

    const synonym = buildSearchSuggestions(SAMPLE_PRODUCTS, 'lampu sein');
    expect(synonym.products[0].id).toBe('p2');
  });
});
