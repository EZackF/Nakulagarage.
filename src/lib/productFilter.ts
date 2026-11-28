import type { Product } from '../types';
import { CAR_BRANDS, findBrand, type CarBrand, type CarModel } from '../data/carBrands';
import { SPAREPART_CATEGORIES } from '../data/sparepartCategories';

/** Huruf kecil, tanpa aksen, semua tanda baca jadi spasi. "CR-V/4A-GE" -> "cr v 4a ge" */
function normalizeSpaced(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}

/** Seperti normalizeSpaced, tetapi tanda hubung & titik dihapus. "CR-V" -> "crv", "4A-GE" -> "4age" */
function normalizeJoined(text: string): string {
  return normalizeSpaced(text.replace(/[-.]/g, ''));
}

/** Teks yang sudah dinormalisasi dalam dua bentuk, dibungkus spasi agar bisa dicek per kata. */
interface PreparedText {
  spaced: string;
  joined: string;
}

function prepare(text: string): PreparedText {
  return { spaced: ` ${normalizeSpaced(text)} `, joined: ` ${normalizeJoined(text)} ` };
}

/** True jika `keyword` muncul sebagai kata/frasa utuh di `text`. */
function hasPhrase(text: PreparedText, keyword: string): boolean {
  const kwSpaced = normalizeSpaced(keyword);
  const kwJoined = normalizeJoined(keyword);
  if (!kwSpaced) return false;
  return text.spaced.includes(` ${kwSpaced} `) || text.joined.includes(` ${kwJoined} `);
}

function modelKeywords(model: CarModel): string[] {
  return model.keywords && model.keywords.length > 0 ? model.keywords : [model.name];
}

// ---------- Cache per produk (dihitung sekali per objek produk) ----------
interface ProductIndex {
  /** Nama + compatibility: dipakai untuk filter merek/model agar tidak salah cocok dari deskripsi. */
  fitment: PreparedText;
  /** Semua teks produk + merek yang terdeteksi: dipakai untuk kotak pencarian. */
  searchable: PreparedText;
  brands: Set<string>;
}

const indexCache = new WeakMap<Product, ProductIndex>();

function getIndex(product: Product): ProductIndex {
  const cached = indexCache.get(product);
  if (cached) return cached;

  const fitmentRaw = `${product.name ?? ''} ${product.compatibility ?? ''}`;
  const fitment = prepare(fitmentRaw);

  const brands = new Set<string>();
  for (const b of CAR_BRANDS) {
    if (productMatchesBrandData(fitment, b)) brands.add(b.brand);
  }

  const searchRaw = [
    product.name,
    product.partNumber,
    product.compatibility,
    product.category,
    product.description,
    ...brands,
  ].filter(Boolean).join(' ');

  const index: ProductIndex = { fitment, searchable: prepare(searchRaw), brands };
  indexCache.set(product, index);
  return index;
}

function productMatchesBrandData(fitment: PreparedText, brand: CarBrand): boolean {
  if ([brand.brand, ...(brand.aliases ?? [])].some((name) => hasPhrase(fitment, name))) return true;
  return brand.models.some((m) => modelKeywords(m).some((kw) => hasPhrase(fitment, kw)));
}

// ---------- Filter publik ----------

/**
 * Pencarian bebas. Semua kata yang diketik harus ada di produk (urutan bebas).
 * Contoh: "rem ae86", "4age piston", "suzuki jimny", "CRV" (cocok dengan "CR-V").
 */
export function matchesSearch(product: Product, term: string): boolean {
  const tokens = normalizeSpaced(term).split(' ').filter(Boolean);
  if (tokens.length === 0) return true;
  const { searchable } = getIndex(product);
  const joinedTerm = normalizeJoined(term).replace(/ /g, '');
  const joinedHaystack = searchable.joined.replace(/ /g, '');
  return (
    tokens.every((t) => searchable.spaced.includes(t) || searchable.joined.includes(t)) ||
    (joinedTerm.length >= 3 && joinedHaystack.includes(joinedTerm))
  );
}

export function matchesBrand(product: Product, brand: string): boolean {
  if (!brand) return true;
  return getIndex(product).brands.has(brand);
}

export function matchesModel(product: Product, brand: string, modelName: string): boolean {
  if (!modelName) return true;
  const model = findBrand(brand)?.models.find((m) => m.name === modelName);
  if (!model) return true;
  const { fitment } = getIndex(product);
  return modelKeywords(model).some((kw) => hasPhrase(fitment, kw));
}

/** Alias nama kategori lama/bebas -> id kategori resmi di SPAREPART_CATEGORIES. */
const CATEGORY_ALIASES: Record<string, string[]> = {
  engine: ['mesin', 'engine', 'sistem mesin', 'engine system', 'mesin & oli'],
  electrical: ['kelistrikan', 'pengapian', 'electrical', 'ignition', 'listrik'],
  cooling: ['pendingin', 'cooling', 'radiator', 'sistem pendingin'],
  fuel: ['bahan bakar', 'fuel', 'intake', 'karburator', 'asupan udara'],
  transmission: ['transmisi', 'kopling', 'transmission', 'drivetrain', 'gardan'],
  suspension: ['suspensi', 'kemudi', 'suspension', 'steering', 'shock'],
  brakes: ['rem', 'kaki kaki', 'kaki kaki & rem', 'kaki-kaki & rem', 'brake', 'brakes', 'braking'],
  exterior: ['eksterior', 'eksterior & lampu', 'lampu', 'body', 'exterior', 'bodi'],
  interior: ['interior', 'kabin', 'jok', 'dashboard'],
  exhaust: ['knalpot', 'gas buang', 'exhaust'],
  ac: ['ac', 'air conditioning', 'kenyamanan'],
  accessories: ['aksesoris', 'accessories', 'aksesori'],
  fluids: ['cairan', 'pelumas', 'oli', 'fluids', 'maintenance'],
};

/** Mengubah label kategori apa pun (dari DB atau menu) ke id kategori resmi. */
export function resolveCategoryId(label: string | null | undefined): string | null {
  if (!label) return null;
  const norm = normalizeSpaced(label);
  for (const cat of SPAREPART_CATEGORIES) {
    if (normalizeSpaced(cat.label) === norm || normalizeSpaced(cat.en) === norm || cat.id === norm) return cat.id;
  }
  for (const [id, aliases] of Object.entries(CATEGORY_ALIASES)) {
    if (aliases.some((a) => normalizeSpaced(a) === norm)) return id;
  }
  return null;
}

export function matchesCategory(product: Product, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'Semua') return true;
  if (selectedCategory === 'Special Deals Parts') return (product.discountPercent ?? 0) > 0;
  const selectedId = resolveCategoryId(selectedCategory);
  const productId = resolveCategoryId(product.category);
  if (selectedId && productId) return selectedId === productId;
  return normalizeSpaced(product.category ?? '') === normalizeSpaced(selectedCategory);
}

export function categorySearchText(id: string): string {
  return (CATEGORY_ALIASES[id] ?? []).join(' ');
}

export interface ProductFilters {
  searchTerm: string;
  selectedCategory: string;
  selectedBrand: string;
  selectedModel: string;
}

export function filterProducts(products: Product[], f: ProductFilters): Product[] {
  return products.filter(
    (p) =>
      matchesSearch(p, f.searchTerm) &&
      matchesCategory(p, f.selectedCategory) &&
      matchesBrand(p, f.selectedBrand) &&
      matchesModel(p, f.selectedBrand, f.selectedModel),
  );
}
