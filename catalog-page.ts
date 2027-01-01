import { Prisma, type PrismaClient } from '@prisma/client';
import { findBrand } from './src/data/carBrands.js';
import { matchesCategory } from './src/lib/categoryFilter.js';
import { toStorefrontImageUrl } from './src/lib/media-url.js';
import { buildSearchSuggestions, type SearchIndexProduct, type SearchSuggestionResponse } from './src/lib/search-suggest.js';

const PAGE_SIZE = 24;
export type CatalogSort = 'newest' | 'price_asc' | 'price_desc' | 'discount_desc';
type Filters = {
  category: string;
  brand: string;
  model: string;
  search: string;
  page: number;
  ids?: string[];
  condition?: string;
  inStock?: boolean;
  sort?: CatalogSort;
};

// Cache distinct DB category labels & compact search index for 60s to avoid repeated scans.
let categoryCache: { expiresAt: number; values: string[] } | null = null;
let suggestIndexCache: { expiresAt: number; items: SearchIndexProduct[] } | null = null;
export function clearCategoryCache() {
  categoryCache = null;
  suggestIndexCache = null;
}

async function loadSuggestIndex(db: PrismaClient): Promise<SearchIndexProduct[]> {
  if (!process.env.VITEST && suggestIndexCache && suggestIndexCache.expiresAt > Date.now()) {
    return suggestIndexCache.items;
  }
  const rows = await db.product.findMany({
    select: {
      id: true,
      slug: true,
      name: true,
      partNumber: true,
      compatibility: true,
      category: true,
      price: true,
      discountPercent: true,
      stock: true,
      image: true,
      isFeatured: true,
    },
    orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
    take: 500,
  });
  const items: SearchIndexProduct[] = rows.map(row => ({
    ...row,
    image: toStorefrontImageUrl(row.image),
  }));
  suggestIndexCache = { items, expiresAt: Date.now() + 60_000 };
  return items;
}

export async function suggestCatalog(db: PrismaClient, query: string): Promise<SearchSuggestionResponse> {
  const items = await loadSuggestIndex(db);
  return buildSearchSuggestions(items, query);
}

async function distinctCategories(db: PrismaClient): Promise<string[]> {
  if (!process.env.VITEST && categoryCache && categoryCache.expiresAt > Date.now()) return categoryCache.values;
  const rows = await db.product.groupBy({ by: ['category'] });
  const values = rows.map(p => p.category);
  categoryCache = { values, expiresAt: Date.now() + 60_000 };
  return values;
}

const ORDER_SQL: Record<CatalogSort, Prisma.Sql> = {
  newest: Prisma.sql`createdAt DESC, id ASC`,
  price_asc: Prisma.sql`ROUND(price * (100 - discountPercent) / 100) ASC, id ASC`,
  price_desc: Prisma.sql`ROUND(price * (100 - discountPercent) / 100) DESC, id ASC`,
  discount_desc: Prisma.sql`discountPercent DESC, createdAt DESC, id ASC`,
};

export async function catalogPage(db: PrismaClient, filters: Filters) {
  const clauses: Prisma.Sql[] = [];
  const { category, search, brand, model, ids, condition, inStock, sort = 'newest' } = filters;
  if (ids) clauses.push(ids.length ? Prisma.sql`id IN (${Prisma.join(ids)})` : Prisma.sql`FALSE`);
  if (category === 'Special Deals Parts') clauses.push(Prisma.sql`discountPercent > 0`);
  else if (category && category !== 'Semua') {
    const values = await distinctCategories(db);
    const labels = values.filter(value => matchesCategory({ category: value, discountPercent: 0 }, category));
    clauses.push(labels.length ? Prisma.sql`category IN (${Prisma.join(labels)})` : Prisma.sql`FALSE`);
  }
  if (condition && ['New', 'Used', 'NOS'].includes(condition)) {
    clauses.push(Prisma.sql`\`condition\` = ${condition}`);
  }
  if (inStock) {
    clauses.push(Prisma.sql`stock > 0`);
  }
  if (search) {
    const fields = ['name', 'partNumber', 'compatibility', 'fitmentYears', 'fitmentVariant'];
    clauses.push(Prisma.sql`(${Prisma.join(fields.map(field => Prisma.sql`INSTR(LOWER(${Prisma.raw(field)}), ${search.toLowerCase()}) > 0`), ' OR ')})`);
  }
  if (brand) {
    const car = findBrand(brand);
    const models = car?.models.filter(m => !model || m.name === model) ?? [];
    const words = models.flatMap(m => m.keywords ?? [m.name]);
    if (car && !model) words.push(car.brand, ...(car.aliases ?? []));
    // Keywords come from the model directory. Allow punctuation variants such as CR-V and CRV.
    const phrases = words.map(w => w.toLowerCase().replace(/[^a-z0-9]+/g, '[^a-z0-9]*'));
    clauses.push(phrases.length ? Prisma.sql`LOWER(CONCAT(name, ' ', compatibility)) REGEXP ${'(^|[^a-z0-9])(' + phrases.join('|') + ')([^a-z0-9]|$)'}` : Prisma.sql`FALSE`);
  }
  const where = clauses.length ? Prisma.sql`WHERE ${Prisma.join(clauses, ' AND ')}` : Prisma.empty;
  const orderSql = ORDER_SQL[sort] ?? ORDER_SQL.newest;
  const [count] = await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM Product ${where}`;
  const total = Number(count.n);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const rows = await db.$queryRaw<{id: string}[]>`SELECT id FROM Product ${where} ORDER BY ${orderSql} LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`;
  const unordered = await db.product.findMany({ where: { id: { in: rows.map(p => p.id) } } });
  const byId = new Map(unordered.map(p => [p.id, p]));
  const items = rows.map(r => byId.get(r.id)).filter((p): p is NonNullable<typeof p> => !!p);
  return { items: items.map(formatProduct), total, pages, page };
}

function normalizeProductImages(imagesRaw: string) {
  let parsed: unknown = [];
  if (imagesRaw) {
    try {
      parsed = JSON.parse(imagesRaw);
    } catch {
      parsed = [];
    }
  }
  return Array.isArray(parsed)
    ? parsed.map(item => (typeof item === 'string' ? toStorefrontImageUrl(item) : item))
    : [];
}

/** Public storefront formatter — ALWAYS strips internal admin-only `sku`. */
export function formatProduct<T extends { image?: string; images: string; sku?: string | null }>(p: T) {
  const { sku: _internalSku, ...publicProduct } = p;
  return {
    ...publicProduct,
    ...(typeof p.image === 'string' && { image: toStorefrontImageUrl(p.image) }),
    images: normalizeProductImages(p.images),
  };
}

/** Admin-only formatter — retains internal `sku` alongside normalized media URLs. */
export function formatAdminProduct<T extends { image?: string; images: string; sku?: string | null }>(p: T) {
  return {
    ...p,
    sku: p.sku ?? null,
    ...(typeof p.image === 'string' && { image: toStorefrontImageUrl(p.image) }),
    images: normalizeProductImages(p.images),
  };
}
