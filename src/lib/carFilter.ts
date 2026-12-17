import type { Product } from '../types';
import { CAR_BRANDS, findBrand, type CarBrand, type CarModel } from '../data/carBrands';

/**
 * Pencocokan produk dengan merek & model mobil (src/data/carBrands.ts).
 * Hanya melihat nama produk + kolom "compatibility" agar tidak salah cocok dari deskripsi.
 */

/** Huruf kecil, semua tanda baca jadi spasi. "CR-V / 4A-GE" -> "cr v 4a ge" */
function normalizeSpaced(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}

/** Seperti normalizeSpaced, tetapi tanda hubung & titik dihapus. "CR-V" -> "crv" */
function normalizeJoined(text: string): string {
  return normalizeSpaced(text.replace(/[-.]/g, ''));
}

interface PreparedText {
  spaced: string;
  joined: string;
}

function prepare(text: string): PreparedText {
  return { spaced: ` ${normalizeSpaced(text)} `, joined: ` ${normalizeJoined(text)} ` };
}

/** True jika `keyword` muncul sebagai kata/frasa utuh (jadi "City" tidak cocok dengan "Velocity"). */
function hasPhrase(text: PreparedText, keyword: string): boolean {
  const kwSpaced = normalizeSpaced(keyword);
  if (!kwSpaced) return false;
  return text.spaced.includes(` ${kwSpaced} `) || text.joined.includes(` ${normalizeJoined(keyword)} `);
}

function modelKeywords(model: CarModel): string[] {
  return model.keywords && model.keywords.length > 0 ? model.keywords : [model.name];
}

function matchesBrandData(fitment: PreparedText, brand: CarBrand): boolean {
  if ([brand.brand, ...(brand.aliases ?? [])].some((name) => hasPhrase(fitment, name))) return true;
  return brand.models.some((m) => modelKeywords(m).some((kw) => hasPhrase(fitment, kw)));
}

interface ProductIndex {
  fitment: PreparedText;
  brands: Set<string>;
}

// Dihitung sekali per objek produk
const cache = new WeakMap<Product, ProductIndex>();

function getIndex(product: Product): ProductIndex {
  const hit = cache.get(product);
  if (hit) return hit;
  const fitment = prepare(`${product.name ?? ''} ${product.compatibility ?? ''}`);
  const brands = new Set(CAR_BRANDS.filter((b) => matchesBrandData(fitment, b)).map((b) => b.brand));
  const index = { fitment, brands };
  cache.set(product, index);
  return index;
}

/** Produk cocok untuk merek ini (nama merek atau salah satu modelnya disebut). */
export function matchesBrand(product: Product, brand: string): boolean {
  if (!brand) return true;
  return getIndex(product).brands.has(brand);
}

/** Produk cocok untuk model ini (salah satu kata kunci model disebut). */
export function matchesModel(product: Product, brand: string, modelName: string): boolean {
  if (!modelName) return true;
  const model = findBrand(brand)?.models.find((m) => m.name === modelName);
  if (!model) return true;
  return modelKeywords(model).some((kw) => hasPhrase(getIndex(product).fitment, kw));
}
