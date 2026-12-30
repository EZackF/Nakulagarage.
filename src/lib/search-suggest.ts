import { CAR_BRANDS } from '../data/carBrands.js';
import { SPAREPART_CATEGORIES } from '../data/categories.js';

export interface SearchIndexProduct {
  id: string;
  slug?: string | null;
  name: string;
  partNumber: string;
  compatibility: string;
  category: string;
  price: number;
  discountPercent: number;
  stock: number;
  image: string;
  isFeatured?: boolean;
}

export interface SuggestProduct {
  id: string;
  slug?: string | null;
  name: string;
  partNumber: string;
  compatibility: string;
  category: string;
  price: number;
  discountPercent: number;
  stock: number;
  image: string;
  matchType: 'exact' | 'similar';
}

export interface SearchSuggestionResponse {
  query: string;
  didYouMean: string | null;
  suggestions: string[];
  products: SuggestProduct[];
  popular: string[];
}

// Padanan & salah ketik umum istilah suku cadang mobil di Indonesia
const AUTOMOTIVE_SYNONYMS: Record<string, string[]> = {
  dasbor: ['dashboard'],
  dasbord: ['dashboard'],
  dashbord: ['dashboard'],
  sein: ['sen', 'sign'],
  sien: ['sen', 'sign'],
  sign: ['sen', 'sein'],
  bemper: ['bumper'],
  bumper: ['bemper'],
  kanvas: ['kampas'],
  kampas: ['kanvas', 'brake'],
  rem: ['brake', 'brakes'],
  kopling: ['clutch'],
  clutch: ['kopling'],
  shock: ['shockbreaker', 'sokbreker'],
  sok: ['shockbreaker'],
  skok: ['shockbreaker'],
  sokbreker: ['shockbreaker'],
  spion: ['mirror'],
  lampu: ['lamp', 'headlamp', 'mika'],
  headlamp: ['lampu'],
  saringan: ['filter'],
  filter: ['saringan'],
  oli: ['pelumas', 'oil'],
  pelumas: ['oli'],
  knalpot: ['exhaust', 'muffler'],
  radiator: ['pendingin', 'coolant'],
  dinamo: ['alternator', 'starter'],
  aki: ['battery'],
  mesin: ['engine'],
  kelistrikan: ['electrical', 'pengapian'],
};

const FALLBACK_POPULAR = [
  'Toyota Corolla KE70',
  'Lampu Depan',
  'Kampas Rem',
  'Cover Dashboard',
  'Filter Oli',
  'Toyota Kijang',
];

export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokenizeSearch(input: string): string[] {
  const norm = normalizeSearchText(input);
  return norm ? norm.split(/\s+/).filter(Boolean) : [];
}

/** Damerau-Levenshtein distance (supports insertions, deletions, substitutions, and adjacent swaps). */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (a === b) return 0;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return Math.abs(m - n);

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = best;
    }
  }
  return dp[m][n];
}

const GENERIC_BRAND_TOKENS = new Set(
  CAR_BRANDS.flatMap(b => [b.brand, ...(b.aliases ?? [])]).map(s => s.toLowerCase())
);

export function maxTypoDistance(tokenLength: number): number {
  if (tokenLength <= 2) return 0;
  if (tokenLength <= 5) return 1;
  if (tokenLength <= 8) return 2;
  return 3;
}

function isFuzzyTokenMatch(queryToken: string, target: string): number {
  if (target.length < 3) return Infinity;
  const maxDist = maxTypoDistance(queryToken.length);
  if (maxDist === 0) return Infinity;
  const lenDiff = Math.abs(target.length - queryToken.length);
  const effectiveMax = queryToken.length === 4 && target.length === 5 && queryToken[0] === target[0] ? 2 : maxDist;
  if (lenDiff > effectiveMax) return Infinity;
  const dist = damerauLevenshtein(queryToken, target);
  return dist <= effectiveMax ? dist : Infinity;
}

function expandSynonyms(token: string): string[] {
  const syns = AUTOMOTIVE_SYNONYMS[token];
  return syns ? [token, ...syns] : [token];
}

interface TokenMatchResult {
  score: number;
  exact: boolean;
  matchedWord: string | null;
}

function bestTokenMatch(queryToken: string, targetTokens: string[]): TokenMatchResult {
  let best: TokenMatchResult = { score: 0, exact: false, matchedWord: null };
  const candidates = expandSynonyms(queryToken);
  const maxDist = maxTypoDistance(queryToken.length);

  for (const target of targetTokens) {
    if (target === queryToken) {
      return { score: 1, exact: true, matchedWord: target };
    }
    if (target.startsWith(queryToken) && queryToken.length >= 2) {
      const s = 0.92;
      if (s > best.score) best = { score: s, exact: true, matchedWord: target };
      continue;
    }
    if (queryToken.length >= 3 && target.includes(queryToken)) {
      const s = 0.85;
      if (s > best.score) best = { score: s, exact: true, matchedWord: target };
      continue;
    }
    // Check automotive synonyms
    for (let i = 1; i < candidates.length; i++) {
      const syn = candidates[i];
      if (target === syn || target.startsWith(syn)) {
        const s = 0.82;
        if (s > best.score) best = { score: s, exact: false, matchedWord: target };
      }
    }
    // Fuzzy typo match via Damerau-Levenshtein
    const dist = isFuzzyTokenMatch(queryToken, target);
    if (dist < Infinity) {
      const ratio = 1 - dist / Math.max(queryToken.length, target.length);
      const s = 0.55 + ratio * 0.25;
      if (s > best.score) best = { score: s, exact: false, matchedWord: target };
    }
    // Prefix typo tolerance (e.g. user typed "dasbor" while target is "dashboard")
    if (queryToken.length >= 4 && target.length > queryToken.length) {
      const prefix = target.slice(0, queryToken.length);
      const dist = damerauLevenshtein(queryToken, prefix);
      if (dist <= 1) {
        const s = dist === 0 ? 0.9 : 0.72;
        if (s > best.score) best = { score: s, exact: dist === 0, matchedWord: target };
      }
    }
  }

  return best;
}

export function buildPopularSearches(products: SearchIndexProduct[], limit = 6): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  const pushUnique = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key) || list.length >= limit) return;
    seen.add(key);
    list.push(clean);
  };

  // Prioritaskan produk aktif/unggulan agar klik chip populer selalu menampilkan hasil nyata
  const prioritized = [...products].sort((a, b) =>
    Number(b.stock > 0) - Number(a.stock > 0)
    || Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured))
    || b.discountPercent - a.discountPercent
  );

  for (const p of prioritized) {
    if (list.length >= 4) break;
    const shortName = p.name.split(/\s+/).slice(0, 3).join(' ');
    pushUnique(shortName);
    if (p.compatibility && list.length < 4) {
      const firstCompat = p.compatibility.split(/[,/]/)[0]?.trim();
      if (firstCompat && firstCompat.length <= 28) pushUnique(firstCompat);
    }
  }

  for (const term of FALLBACK_POPULAR) {
    if (list.length >= limit) break;
    pushUnique(term);
  }

  return list.slice(0, limit);
}

interface VocabEntry {
  word: string;
  weight: number;
}

function buildCatalogVocabulary(products: SearchIndexProduct[]): Map<string, VocabEntry> {
  const vocab = new Map<string, VocabEntry>();
  const add = (text: string, weight: number) => {
    for (const token of tokenizeSearch(text)) {
      if (token.length < 2) continue;
      const existing = vocab.get(token);
      if (!existing || weight > existing.weight) vocab.set(token, { word: token, weight });
    }
  };
  for (const p of products) {
    add(p.name, 4);
    add(p.compatibility, 3);
    add(p.partNumber, 3);
    add(p.category, 2);
  }
  for (const c of SPAREPART_CATEGORIES) {
    add(c.label, 2);
    add(c.hint, 1);
  }
  for (const b of CAR_BRANDS) {
    add(b.brand, 2);
    for (const m of b.models) add(m.name, 1);
  }
  return vocab;
}

function correctTokenFromVocab(token: string, vocab: Map<string, VocabEntry>): { word: string; changed: boolean } {
  if (vocab.has(token)) return { word: token, changed: false };
  // Exact prefix of a real catalog word is partial typing, not a typo
  if (token.length >= 2) {
    for (const key of vocab.keys()) {
      if (key.startsWith(token)) return { word: token, changed: false };
    }
  }

  // Automotive synonym direct match
  const syns = AUTOMOTIVE_SYNONYMS[token];
  if (syns) {
    for (const syn of syns) {
      if (vocab.has(syn)) return { word: syn, changed: true };
    }
  }

  const maxDist = maxTypoDistance(token.length);
  if (maxDist === 0) return { word: token, changed: false };

  let bestWord: string | null = null;
  let bestDist = Infinity;
  let bestWeight = -1;

  for (const entry of vocab.values()) {
    const dist = isFuzzyTokenMatch(token, entry.word);
    if (dist > 0 && dist < Infinity) {
      if (dist < bestDist || (dist === bestDist && entry.weight > bestWeight)) {
        bestDist = dist;
        bestWeight = entry.weight;
        bestWord = entry.word;
      }
    }
  }

  return bestWord ? { word: bestWord, changed: true } : { word: token, changed: false };
}

export function buildSearchSuggestions(
  products: SearchIndexProduct[],
  rawQuery: string,
  options?: { productLimit?: number; suggestionLimit?: number }
): SearchSuggestionResponse {
  const productLimit = options?.productLimit ?? 5;
  const suggestionLimit = options?.suggestionLimit ?? 4;
  const query = rawQuery.trim();
  const popular = buildPopularSearches(products);

  if (!query) {
    return { query: '', didYouMean: null, suggestions: [], products: [], popular };
  }

  const normQuery = normalizeSearchText(query);
  const queryTokens = tokenizeSearch(query);
  if (!queryTokens.length) {
    return { query, didYouMean: null, suggestions: [], products: [], popular };
  }

  const compactQuery = query.toLowerCase().replace(/[^a-z0-9]/g, '');

  // Score every product for exact & similar/typo matches
  type ScoredProduct = {
    product: SearchIndexProduct;
    score: number;
    exact: boolean;
    matchedTokens: number;
    fuzzyTokens: number;
  };

  const scored: ScoredProduct[] = [];

  for (const product of products) {
    const normName = normalizeSearchText(product.name);
    const normPart = normalizeSearchText(product.partNumber);
    const normCompat = normalizeSearchText(product.compatibility);
    const normCat = normalizeSearchText(product.category);
    const compactPart = product.partNumber.toLowerCase().replace(/[^a-z0-9]/g, '');

    const nameTokens = tokenizeSearch(product.name);
    const compatTokens = tokenizeSearch(product.compatibility);
    const partTokens = tokenizeSearch(product.partNumber);
    const catTokens = tokenizeSearch(product.category);
    const allTokens = [...nameTokens, ...compatTokens, ...partTokens, ...catTokens];

    let score = 0;
    let exact = false;
    let matchedTokens = 0;
    let fuzzyTokens = 0;

    // 1. Direct full-phrase substring or OEM part number match
    if (compactQuery.length >= 3 && compactPart && compactPart.includes(compactQuery)) {
      score += compactPart === compactQuery ? 120 : 100;
      exact = true;
    }
    if (normName.includes(normQuery)) {
      score += normName.startsWith(normQuery) ? 110 : 95;
      exact = true;
    } else if (normCompat.includes(normQuery)) {
      score += 80;
      exact = true;
    } else if (normPart.includes(normQuery)) {
      score += 90;
      exact = true;
    } else if (normCat.includes(normQuery)) {
      score += 65;
      exact = true;
    }

    // 2. Per-token exact, prefix, synonym, and typo scoring
    let tokenScoreSum = 0;
    let allTokensExact = true;

    for (const qTok of queryTokens) {
      const nameHit = bestTokenMatch(qTok, nameTokens);
      const otherHit = bestTokenMatch(qTok, allTokens);
      const bestHit = nameHit.score >= otherHit.score * 0.92 ? nameHit : otherHit;

      if (bestHit.score > 0) {
        matchedTokens++;
        if (!bestHit.exact) {
          fuzzyTokens++;
          allTokensExact = false;
        }
        tokenScoreSum += bestHit.score * (bestHit === nameHit ? 1.15 : 0.95);
      } else {
        allTokensExact = false;
      }
    }

    if (matchedTokens > 0) {
      const coverage = matchedTokens / queryTokens.length;
      score += (tokenScoreSum / queryTokens.length) * 65 * (0.45 + 0.55 * coverage);
      if (matchedTokens === queryTokens.length && allTokensExact) {
        exact = true;
        score += 18;
      }
    }

    if (score >= 16) {
      // Bonus ringan untuk produk ready stock & featured
      if (product.stock > 0) score += 4;
      if (product.isFeatured) score += 2;
      scored.push({ product, score, exact, matchedTokens, fuzzyTokens });
    }
  }

  scored.sort((a, b) =>
    Number(b.exact) - Number(a.exact)
    || b.score - a.score
    || a.product.name.localeCompare(b.product.name)
  );

  // Also include related/similar products sharing the top match's category or compatibility when few direct hits exist
  const topScored = scored.slice(0, productLimit);
  const pickedIds = new Set(topScored.map(s => s.product.id));
  const resultProducts: SuggestProduct[] = topScored.map(s => ({
    id: s.product.id,
    slug: s.product.slug ?? null,
    name: s.product.name,
    partNumber: s.product.partNumber,
    compatibility: s.product.compatibility,
    category: s.product.category,
    price: s.product.price,
    discountPercent: s.product.discountPercent,
    stock: s.product.stock,
    image: s.product.image,
    matchType: s.exact ? 'exact' : 'similar',
  }));

  if (resultProducts.length > 0 && resultProducts.length < Math.min(3, productLimit)) {
    const anchor = topScored[0].product;
    const anchorModelTokens = new Set(
      tokenizeSearch(anchor.compatibility).filter(t => t.length >= 3 && !GENERIC_BRAND_TOKENS.has(t))
    );
    for (const candidate of products) {
      if (resultProducts.length >= Math.min(4, productLimit)) break;
      if (pickedIds.has(candidate.id)) continue;
      const sameCategory = candidate.category === anchor.category;
      const sharesModel = tokenizeSearch(candidate.compatibility).some(t => anchorModelTokens.has(t));
      if (sameCategory || sharesModel) {
        pickedIds.add(candidate.id);
        resultProducts.push({
          id: candidate.id,
          slug: candidate.slug ?? null,
          name: candidate.name,
          partNumber: candidate.partNumber,
          compatibility: candidate.compatibility,
          category: candidate.category,
          price: candidate.price,
          discountPercent: candidate.discountPercent,
          stock: candidate.stock,
          image: candidate.image,
          matchType: 'similar',
        });
      }
    }
  }

  // Compute typo correction ("Maksud kamu: ...")
  const hasExactProduct = scored.some(s => s.exact);
  const vocab = buildCatalogVocabulary(products);
  const correctedTokens = queryTokens.map(t => correctTokenFromVocab(t, vocab));
  const hadTypoToken = correctedTokens.some(t => t.changed);
  const correctedPhrase = correctedTokens.map(t => t.word).join(' ');

  let didYouMean: string | null = null;
  if (!hasExactProduct && (hadTypoToken || scored.length > 0)) {
    const best = scored[0];
    if (best && best.fuzzyTokens > 0 && best.matchedTokens / queryTokens.length >= 0.5) {
      // Kalau query typo mengarah kuat ke nama produk tertentu, tampilkan nama produk bersih
      const strongSingleMatch = scored.length === 1 || (scored[1] ? best.score - scored[1].score >= 12 : true);
      if (strongSingleMatch && queryTokens.length >= 1) {
        didYouMean = best.product.name;
      } else if (hadTypoToken && correctedPhrase !== normQuery) {
        didYouMean = correctedPhrase;
      } else {
        didYouMean = best.product.name;
      }
    } else if (hadTypoToken && correctedPhrase !== normQuery) {
      didYouMean = correctedPhrase;
    }
  }

  // Build non-typo autocomplete suggestions (clean product names, corrected terms, models, categories)
  const suggestions: string[] = [];
  const seenSug = new Set<string>([normQuery]);
  if (didYouMean) seenSug.add(normalizeSearchText(didYouMean));

  const addSuggestion = (label: string) => {
    const clean = label.trim();
    if (!clean || suggestions.length >= suggestionLimit) return;
    const key = normalizeSearchText(clean);
    if (!key || seenSug.has(key)) return;
    seenSug.add(key);
    suggestions.push(clean);
  };

  if (hadTypoToken && correctedPhrase !== normQuery) {
    addSuggestion(correctedPhrase);
  }

  for (const s of topScored) {
    addSuggestion(s.product.name);
    if (s.product.compatibility) {
      const firstCompat = s.product.compatibility.split(/[,/]/)[0]?.trim();
      if (firstCompat && normalizeSearchText(firstCompat).includes(normQuery)) {
        addSuggestion(firstCompat);
      }
    }
  }

  // Match categories & car brands/models when still under suggestionLimit
  for (const cat of SPAREPART_CATEGORIES) {
    if (suggestions.length >= suggestionLimit) break;
    const hay = normalizeSearchText(`${cat.label} ${cat.hint}`);
    if (hay.includes(normQuery) || (hadTypoToken && hay.includes(correctedPhrase))) {
      addSuggestion(cat.label);
    }
  }

  for (const brand of CAR_BRANDS) {
    if (suggestions.length >= suggestionLimit) break;
    if (normalizeSearchText(brand.brand).includes(normQuery)) {
      addSuggestion(brand.brand);
    }
    for (const model of brand.models) {
      if (suggestions.length >= suggestionLimit) break;
      const full = `${brand.brand} ${model.name}`;
      if (normalizeSearchText(full).includes(normQuery)) {
        addSuggestion(full);
      }
    }
  }

  return {
    query,
    didYouMean,
    suggestions,
    products: resultProducts,
    popular,
  };
}
