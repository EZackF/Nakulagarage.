import { SPAREPART_CATEGORIES } from '../data/categories';
import { resolveCategoryId } from './categoryFilter';

export type StoreLocale = 'id' | 'en';
export type DisplayCurrency = 'IDR' | 'USD';

export const LOCALE_STORAGE_KEY = 'ng-locale';
/** Reference display rate (1 USD in IDR). Canonical order pricing remains IDR on the server. */
export const DEFAULT_IDR_PER_USD = 16500;

export function parseExchangeRate(raw?: string | number | null): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num < 1000 || num > 100000) return DEFAULT_IDR_PER_USD;
  return Math.round(num);
}

export function resolveInitialLocale(search = '', stored?: string | null): StoreLocale {
  const params = new URLSearchParams(search);
  const queryLang = params.get('lang')?.trim().toLowerCase();
  if (queryLang === 'en' || queryLang === 'id') return queryLang;
  const saved = stored?.trim().toLowerCase();
  if (saved === 'en' || saved === 'id') return saved;
  return 'id';
}

export function idrToUsd(amountIdr: number, idrPerUsd = DEFAULT_IDR_PER_USD): number {
  if (!Number.isFinite(amountIdr) || amountIdr <= 0) return 0;
  const rate = parseExchangeRate(idrPerUsd);
  return Math.round((amountIdr / rate) * 100) / 100;
}

export function formatStorePrice(
  amountIdr: number,
  locale: StoreLocale,
  options?: { prefixEst?: boolean; idrPerUsd?: number },
): string {
  const safeIdr = Number.isFinite(amountIdr) ? Math.max(0, Math.round(amountIdr)) : 0;
  if (locale === 'en') {
    const usd = idrToUsd(safeIdr, options?.idrPerUsd);
    const formatted = '$' + usd.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return options?.prefixEst ? `Est. ${formatted}` : formatted;
  }
  return 'Rp ' + safeIdr.toLocaleString('id-ID');
}

export function formatCategoryLabel(category: string, locale: StoreLocale): string {
  if (!category || category === 'Semua') {
    return locale === 'en' ? 'All Spare Parts' : 'Semua';
  }
  if (category === 'Special Deals Parts') {
    return locale === 'en' ? 'Special Deals' : 'Special Deals Parts';
  }
  const direct = SPAREPART_CATEGORIES.find(
    (c) => c.label.toLowerCase() === category.toLowerCase() || c.id === category.toLowerCase(),
  );
  if (direct) {
    return locale === 'en' ? direct.en : direct.label;
  }
  const resolvedId = resolveCategoryId(category);
  if (resolvedId) {
    const matched = SPAREPART_CATEGORIES.find((c) => c.id === resolvedId);
    if (matched) return locale === 'en' ? matched.en : matched.label;
  }
  return category;
}

export function formatConditionLabel(condition: string, locale: StoreLocale): string {
  if (locale === 'en') {
    if (condition === 'New') return 'New';
    if (condition === 'Used') return 'Used';
    if (condition === 'NOS') return 'NOS';
    return condition;
  }
  if (condition === 'New') return 'Baru';
  if (condition === 'Used') return 'Bekas';
  if (condition === 'NOS') return 'NOS';
  return condition;
}
