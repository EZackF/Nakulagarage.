import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Clock, Search, TrendingUp, X } from 'lucide-react';
import { getUnitPrice } from '../lib/pricing';
import { useLocale } from '../lib/LocaleContext';
import { tokenizeSearch, type SearchSuggestionResponse, type SuggestProduct } from '../lib/search-suggest';

const RECENT_STORAGE_KEY = 'ng-recent-searches';
const RECENT_SYNC_EVENT = 'ng-recent-searches-sync';
const MAX_RECENT = 5;
const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 40;
const SMOOTH_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SMOOTH_EXIT: [number, number, number, number] = [0.4, 0, 1, 1];

const suggestCache = new Map<string, { expiresAt: number; data: SearchSuggestionResponse }>();

function readRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0 && item.length <= 120)
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

function writeRecentSearches(next: string[]) {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next.slice(0, MAX_RECENT)));
    window.dispatchEvent(new Event(RECENT_SYNC_EVENT));
  } catch {
    // Abaikan jika storage diblokir browser
  }
}

export function saveRecentSearch(term: string) {
  const clean = term.trim();
  if (clean.length < 2 || clean.length > 120) return;
  const current = readRecentSearches();
  const deduped = current.filter(item => item.toLowerCase() !== clean.toLowerCase());
  writeRecentSearches([clean, ...deduped].slice(0, MAX_RECENT));
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const tokens = useMemo(
    () => tokenizeSearch(query).filter(t => t.length >= 2).sort((a, b) => b.length - a.length),
    [query]
  );
  if (!tokens.length) return <>{text}</>;
  const escaped = tokens.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(${escaped.join('|')})`, 'ig');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1
          ? <mark key={i} className="bg-transparent font-bold text-slate-950">{part}</mark>
          : <React.Fragment key={i}>{part}</React.Fragment>
      )}
    </>
  );
}

type NavItem =
  | { kind: 'didYouMean'; value: string }
  | { kind: 'suggestion'; value: string }
  | { kind: 'product'; product: SuggestProduct }
  | { kind: 'recent'; value: string }
  | { kind: 'popular'; value: string };

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSelectProduct: (product: SuggestProduct) => void;
  onSubmitQuery?: (query: string) => void;
  variant?: 'header' | 'catalog';
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export default function SearchBar({
  value,
  onChange,
  onSelectProduct,
  onSubmitQuery,
  variant = 'header',
  placeholder,
  ariaLabel,
  className = '',
}: SearchBarProps) {
  const { isEn, formatPrice, formatCategory } = useLocale();
  const resolvedPlaceholder = placeholder ?? (isEn ? 'Search spare parts or OEM part no.' : 'Cari suku cadang atau kode OEM');
  const resolvedAriaLabel = ariaLabel ?? (isEn ? 'Search spare parts' : 'Cari suku cadang');
  const reduceMotion = useReducedMotion();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => (typeof window !== 'undefined' ? readRecentSearches() : []));
  const [data, setData] = useState<SearchSuggestionResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const trimmed = value.trim();

  // Sinkronkan riwayat pencarian antar search bar desktop & mobile
  useEffect(() => {
    const sync = () => setRecent(readRecentSearches());
    window.addEventListener(RECENT_SYNC_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(RECENT_SYNC_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Tutup dropdown saat klik di luar atau tekan Escape
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [isOpen]);

  // Fetch saran pencarian dengan debounce 150ms + cache memori ringan
  useEffect(() => {
    if (!isOpen) return;
    const key = trimmed.toLowerCase();
    const cached = suggestCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      setData(cached.data);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    const delay = trimmed ? 150 : 0;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/catalog/suggest?q=' + encodeURIComponent(trimmed), {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as SearchSuggestionResponse;
        if (controller.signal.aborted) return;
        if (suggestCache.size >= MAX_CACHE_ENTRIES) {
          const oldest = suggestCache.keys().next().value;
          if (oldest !== undefined) suggestCache.delete(oldest);
        }
        suggestCache.set(key, { data: json, expiresAt: Date.now() + CACHE_TTL_MS });
        setData(json);
      } catch {
        // Abaikan abort atau gagal jaringan sementara
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, isOpen]);

  // Reset highlight keyboard saat hasil berubah
  useEffect(() => {
    setActiveIndex(-1);
  }, [trimmed, data, isOpen]);

  const navItems = useMemo<NavItem[]>(() => {
    const items: NavItem[] = [];
    if (!trimmed) {
      for (const r of recent) items.push({ kind: 'recent', value: r });
      for (const p of data?.popular ?? []) items.push({ kind: 'popular', value: p });
      return items;
    }
    if (data?.didYouMean) items.push({ kind: 'didYouMean', value: data.didYouMean });
    for (const s of data?.suggestions ?? []) items.push({ kind: 'suggestion', value: s });
    for (const prod of data?.products ?? []) items.push({ kind: 'product', product: prod });
    return items;
  }, [trimmed, recent, data]);

  const applyQuery = (nextQuery: string, keepClosed = true) => {
    const clean = nextQuery.trim();
    if (clean) saveRecentSearch(clean);
    if (onSubmitQuery) onSubmitQuery(clean);
    else onChange(clean);
    if (keepClosed) {
      setIsOpen(false);
      inputRef.current?.blur();
    }
  };

  const handleSelectProduct = (product: SuggestProduct) => {
    saveRecentSearch(trimmed.length >= 2 ? trimmed : product.name.split(/\s+/).slice(0, 3).join(' '));
    setIsOpen(false);
    inputRef.current?.blur();
    onSelectProduct(product);
  };

  const removeRecent = (term: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = recent.filter(item => item.toLowerCase() !== term.toLowerCase());
    writeRecentSearches(next);
  };

  const clearAllRecent = () => {
    writeRecentSearches([]);
  };

  const activateNavItem = (item: NavItem) => {
    if (item.kind === 'product') handleSelectProduct(item.product);
    else applyQuery(item.value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      else if (navItems.length > 0) setActiveIndex(prev => (prev + 1) % navItems.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (navItems.length > 0) setActiveIndex(prev => (prev <= 0 ? navItems.length - 1 : prev - 1));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && navItems[activeIndex]) {
        activateNavItem(navItems[activeIndex]);
      } else {
        applyQuery(value);
      }
    }
  };

  const isHeader = variant === 'header';
  const showEmptyZeroState = !trimmed;
  const hasProducts = (data?.products?.length ?? 0) > 0;
  const hasExactMatch = data?.products?.some(p => p.matchType === 'exact') ?? false;
  const hasSuggestions = (data?.suggestions?.length ?? 0) > 0;
  const hasDidYouMean = !!data?.didYouMean;
  const hasAnyTypedResult = hasDidYouMean || hasSuggestions || hasProducts;

  // Hitung indeks datar tiap seksi agar highlight keyboard akurat
  let cursor = 0;
  const recentStart = cursor;
  if (showEmptyZeroState) cursor += recent.length;
  const popularStart = cursor;

  let typedCursor = 0;
  const didYouMeanIdx = hasDidYouMean ? typedCursor++ : -1;
  const suggestionsStart = typedCursor;
  typedCursor += data?.suggestions?.length ?? 0;
  const productsStart = typedCursor;

  return (
    <div ref={containerRef} className={`relative ${isHeader ? '' : 'scroll-mt-28'} ${className}`}>
      <Search
        className={
          isHeader
            ? 'absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none'
            : 'absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none'
        }
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={isOpen && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
        aria-label={resolvedAriaLabel}
        value={value}
        onFocus={() => {
          setIsOpen(true);
          if (!isHeader) {
            containerRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
          }
        }}
        onChange={(e) => {
          onChange(e.target.value);
          if (!isOpen) setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder={resolvedPlaceholder}
        className={
          isHeader
            ? (value ? 'search-input pr-9' : 'search-input')
            : 'w-full pl-12 pr-12 py-3.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-border focus:border-brand transition-colors'
        }
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
            setIsOpen(true);
          }}
          aria-label={isEn ? 'Clear search' : 'Hapus pencarian'}
          className={
            isHeader
              ? 'absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer'
              : 'absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer'
          }
        >
          <X className={isHeader ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        </button>
      )}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="search-dropdown"
            id={listboxId}
            role="listbox"
            aria-label={isEn ? 'Search suggestions' : 'Saran pencarian'}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.99 }}
            animate={reduceMotion
              ? { opacity: 1, transition: { duration: 0.08 } }
              : { opacity: 1, y: 0, scale: 1, transition: { duration: 0.2, ease: SMOOTH_OUT } }}
            exit={reduceMotion
              ? { opacity: 0, transition: { duration: 0.08 } }
              : { opacity: 0, y: -6, scale: 0.995, transition: { duration: 0.14, ease: SMOOTH_EXIT } }}
            className={`dropdown-glass !bg-white text-slate-800 absolute left-0 top-full mt-1.5 z-[60] rounded-2xl overflow-hidden origin-top will-change-[transform,opacity] ${
              isHeader ? 'w-full md:min-w-[340px] lg:min-w-[440px]' : 'w-full'
            }`}
          >
            <div
              className="max-h-[min(68dvh,460px)] overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch]"
            >
              {/* ZERO STATE: Pencarian terakhir + Pencarian populer */}
              {showEmptyZeroState ? (
                <div className="p-3.5 sm:p-4 flex flex-col gap-3.5">
                  {recent.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {isEn ? 'Recent searches' : 'Pencarian terakhir'}
                        </span>
                        <button
                          type="button"
                          onClick={clearAllRecent}
                          className="text-[11px] font-medium text-slate-400 hover:text-brand cursor-pointer transition-colors"
                        >
                          {isEn ? 'Clear all' : 'Hapus semua'}
                        </button>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {recent.map((term, idx) => {
                          const flatIdx = recentStart + idx;
                          const isActive = activeIndex === flatIdx;
                          return (
                            <div
                              key={term}
                              id={`${listboxId}-opt-${flatIdx}`}
                              role="option"
                              aria-selected={isActive}
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              onClick={() => applyQuery(term)}
                              className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13px] cursor-pointer transition-colors ${
                                isActive ? 'bg-[#faf9f5] text-slate-950' : 'text-slate-700 hover:bg-[#faf9f5]'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                                <span className="truncate">{term}</span>
                              </span>
                              <button
                                type="button"
                                onClick={(e) => removeRecent(term, e)}
                                aria-label={`Hapus ${term} dari riwayat`}
                                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
                      <TrendingUp className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                      {isEn ? 'Popular searches' : 'Pencarian populer'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(data?.popular ?? []).map((term, idx) => {
                        const flatIdx = popularStart + idx;
                        const isActive = activeIndex === flatIdx;
                        return (
                          <button
                            key={term}
                            id={`${listboxId}-opt-${flatIdx}`}
                            role="option"
                            aria-selected={isActive}
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => applyQuery(term)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-brand text-white'
                                : 'bg-[#f7f6f2] text-slate-700 hover:bg-brand-tint hover:text-brand'
                            }`}
                          >
                            {term}
                          </button>
                        );
                      })}
                      {isLoading && !(data?.popular?.length) && (
                        <span className="text-xs text-slate-400 py-1">{isEn ? 'Loading suggestions…' : 'Memuat saran…'}</span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* TYPED STATE: Typo "Maksud kamu", saran kata kunci, dan produk mirip/cocok */
                <div className="divide-y divide-slate-100">
                  {hasDidYouMean && data?.didYouMean && (
                    <div className="p-2.5 sm:p-3 bg-brand-tint/55">
                      <button
                        id={`${listboxId}-opt-${didYouMeanIdx}`}
                        role="option"
                        aria-selected={activeIndex === didYouMeanIdx}
                        type="button"
                        onMouseEnter={() => setActiveIndex(didYouMeanIdx)}
                        onClick={() => applyQuery(data.didYouMean!)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[13px] cursor-pointer transition-colors ${
                          activeIndex === didYouMeanIdx ? 'bg-white shadow-xs' : 'hover:bg-white/80'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="text-slate-600">{isEn ? 'Did you mean: ' : 'Maksud kamu: '}</span>
                          <span className="font-bold text-brand underline decoration-brand/40 underline-offset-2">
                            {data.didYouMean}
                          </span>
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {hasSuggestions && (
                    <div className="p-2 sm:p-2.5">
                      <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        {isEn ? 'Search suggestions' : 'Saran pencarian'}
                      </p>
                      <div className="flex flex-col gap-0.5">
                        {data!.suggestions.map((suggestion, idx) => {
                          const flatIdx = suggestionsStart + idx;
                          const isActive = activeIndex === flatIdx;
                          return (
                            <button
                              key={suggestion}
                              id={`${listboxId}-opt-${flatIdx}`}
                              role="option"
                              aria-selected={isActive}
                              type="button"
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              onClick={() => applyQuery(suggestion)}
                              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[13px] cursor-pointer transition-colors ${
                                isActive ? 'bg-[#faf9f5] text-slate-950' : 'text-slate-700 hover:bg-[#faf9f5]'
                              }`}
                            >
                              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                              <span className="truncate flex-1">
                                <HighlightedText text={suggestion} query={trimmed} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {hasProducts && (
                    <div className="p-2 sm:p-2.5">
                      <div className="flex items-center justify-between px-2.5 pb-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          {hasExactMatch
                            ? (isEn ? 'Matching parts' : 'Produk terkait')
                            : (isEn ? 'Similar parts' : 'Produk yang mirip')}
                        </span>
                        {isLoading && <span className="text-[10px] text-slate-400">{isEn ? 'Updating…' : 'Memperbarui…'}</span>}
                      </div>
                      <div className="flex flex-col gap-1">
                        {data!.products.map((product, idx) => {
                          const flatIdx = productsStart + idx;
                          const isActive = activeIndex === flatIdx;
                          const unitPrice = getUnitPrice(product, false);
                          const hasDiscount = product.discountPercent > 0;
                          return (
                            <button
                              key={product.id}
                              id={`${listboxId}-opt-${flatIdx}`}
                              role="option"
                              aria-selected={isActive}
                              type="button"
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              onClick={() => handleSelectProduct(product)}
                              className={`w-full flex items-center gap-3 p-2 rounded-xl text-left cursor-pointer transition-colors ${
                                isActive ? 'bg-[#faf9f5]' : 'hover:bg-[#faf9f5]'
                              }`}
                            >
                              <img
                                src={product.image}
                                alt=""
                                width={44}
                                height={44}
                                loading="lazy"
                                className="size-11 shrink-0 rounded-lg object-cover bg-slate-100 border border-slate-100"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[13px] font-medium text-slate-800 truncate">
                                    <HighlightedText text={product.name} query={trimmed} />
                                  </span>
                                  {product.matchType === 'similar' && (
                                    <span className="shrink-0 rounded bg-[#f7f6f2] border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                      {isEn ? 'Similar' : 'Mirip'}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {product.compatibility || formatCategory(product.category)}
                                  {product.partNumber && !/^(n\/a|-|ng-local-)/i.test(product.partNumber.trim())
                                    ? ` · ${product.partNumber}`
                                    : ''}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-xs font-bold font-mono text-slate-900">
                                  {formatPrice(unitPrice)}
                                </p>
                                {hasDiscount && (
                                  <p className="text-[10px] font-mono text-slate-400 line-through">
                                    {formatPrice(product.price)}
                                  </p>
                                )}
                                {product.stock <= 0 && (
                                  <span className="inline-block mt-0.5 text-[10px] font-semibold text-slate-400">
                                    {isEn ? 'Out of stock' : 'Stok habis'}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {!hasAnyTypedResult && !isLoading && (
                    <div className="px-4 py-5 text-center">
                      <p className="text-xs font-medium text-slate-600">
                        {isEn
                          ? <>No matching suggestions for &ldquo;{trimmed}&rdquo;.</>
                          : <>Belum ada saran cocok untuk &ldquo;{trimmed}&rdquo;.</>}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {isEn
                          ? 'Press Enter to search the catalog or submit a part request.'
                          : 'Tekan Enter untuk cari di katalog atau ajukan request part.'}
                      </p>
                    </div>
                  )}

                  <div className="p-2 bg-[#faf9f5]/80">
                    <button
                      type="button"
                      onClick={() => applyQuery(trimmed)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-brand hover:bg-brand-tint/60 cursor-pointer transition-colors"
                    >
                      <span className="truncate">
                        {isEn
                          ? <>View all results for &ldquo;{trimmed}&rdquo;</>
                          : <>Lihat semua hasil untuk &ldquo;{trimmed}&rdquo;</>}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 ml-2" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
