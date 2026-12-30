import { Prisma, type PrismaClient } from '@prisma/client';
import { findBrand } from './src/data/carBrands.js';
import { matchesCategory } from './src/lib/categoryFilter.js';

const PAGE_SIZE = 24;
type Filters = { category: string; brand: string; model: string; search: string; page: number; ids?: string[] };

export async function catalogPage(db: PrismaClient, filters: Filters) {
  const clauses: Prisma.Sql[] = [];
  const { category, search, brand, model, ids } = filters;
  if (ids) clauses.push(ids.length ? Prisma.sql`id IN (${Prisma.join(ids)})` : Prisma.sql`FALSE`);
  if (category === 'Special Deals Parts') clauses.push(Prisma.sql`discountPercent > 0`);
  else if (category && category !== 'Semua') {
    const values = await db.product.groupBy({ by: ['category'] });
    const labels = values.filter(p => matchesCategory({ category: p.category, discountPercent: 0 }, category)).map(p => p.category);
    clauses.push(labels.length ? Prisma.sql`category IN (${Prisma.join(labels)})` : Prisma.sql`FALSE`);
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
  const [count] = await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM Product ${where}`;
  const total = Number(count.n);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const rows = await db.$queryRaw<{id: string}[]>`SELECT id FROM Product ${where} ORDER BY createdAt DESC, id ASC LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`;
  const items = await db.product.findMany({ where: { id: { in: rows.map(p => p.id) } }, orderBy: [{createdAt:'desc'}, {id:'asc'}] });
  return { items: items.map(formatProduct), total, pages, page };
}

export function formatProduct<T extends {images: string}>(p: T) {
  return { ...p, images: p.images ? JSON.parse(p.images) : [] };
}
