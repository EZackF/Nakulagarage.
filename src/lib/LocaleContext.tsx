import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_IDR_PER_USD,
  LOCALE_STORAGE_KEY,
  formatCategoryLabel,
  formatConditionLabel,
  formatStorePrice,
  parseExchangeRate,
  resolveInitialLocale,
  type DisplayCurrency,
  type StoreLocale,
} from './locale';

interface LocaleContextValue {
  locale: StoreLocale;
  currency: DisplayCurrency;
  isEn: boolean;
  idrPerUsd: number;
  setLocale: (next: StoreLocale) => void;
  toggleLocale: () => void;
  formatPrice: (amountIdr: number, options?: { prefixEst?: boolean }) => string;
  formatCategory: (category: string) => string;
  formatCondition: (condition: string) => string;
}

const CONFIGURED_RATE = parseExchangeRate(
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_IDR_PER_USD
    ? String(import.meta.env.VITE_IDR_PER_USD)
    : DEFAULT_IDR_PER_USD,
);

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'id',
  currency: 'IDR',
  isEn: false,
  idrPerUsd: CONFIGURED_RATE,
  setLocale: () => {},
  toggleLocale: () => {},
  formatPrice: (amountIdr, options) => formatStorePrice(amountIdr, 'id', options),
  formatCategory: (category) => formatCategoryLabel(category, 'id'),
  formatCondition: (condition) => formatConditionLabel(condition, 'id'),
});

function readStoredLocale(): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(LOCALE_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<StoreLocale>(() =>
    resolveInitialLocale(typeof window !== 'undefined' ? window.location.search : '', readStoredLocale()),
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage access errors in restricted browsers
    }
  }, [locale]);

  const setLocale = useCallback((next: StoreLocale) => {
    setLocaleState(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('lang')) {
        if (next === 'id') url.searchParams.delete('lang');
        else url.searchParams.set('lang', next);
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'id' ? 'en' : 'id');
  }, [locale, setLocale]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      currency: locale === 'en' ? 'USD' : 'IDR',
      isEn: locale === 'en',
      idrPerUsd: CONFIGURED_RATE,
      setLocale,
      toggleLocale,
      formatPrice: (amountIdr, options) =>
        formatStorePrice(amountIdr, locale, { ...options, idrPerUsd: CONFIGURED_RATE }),
      formatCategory: (category) => formatCategoryLabel(category, locale),
      formatCondition: (condition) => formatConditionLabel(condition, locale),
    }),
    [locale, setLocale, toggleLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}
