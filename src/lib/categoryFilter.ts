import type { Product } from '../types';
import { SPAREPART_CATEGORIES } from '../data/categories';

/**
 * Mencocokkan kategori produk (yang tersimpan di database dengan penulisan bebas,
 * mis. "Mesin", "Kaki-kaki & Rem", "Eksterior & Lampu") ke kategori resmi di menu
 * (SPAREPART_CATEGORIES, mis. "Sistem Mesin", "Kaki-Kaki & Rem", "Eksterior").
 */

/** Huruf kecil, tanpa aksen, tanda baca jadi spasi: "Kaki-kaki & Rem" -> "kaki kaki rem" */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Nama lain yang dianggap sama dengan kategori resmi (berdasarkan id). */
const CATEGORY_ALIASES: Record<string, string[]> = {
  engine: ['mesin', 'engine', 'mesin & oli', 'part mesin'],
  electrical: ['kelistrikan', 'pengapian', 'electrical', 'ignition', 'listrik', 'kelistrikan & lampu'],
  cooling: ['pendingin', 'cooling', 'radiator'],
  fuel: ['bahan bakar', 'fuel', 'intake', 'karburator', 'asupan udara', 'fuel system'],
  transmission: ['transmisi', 'kopling', 'transmission', 'drivetrain', 'gardan'],
  suspension: ['suspensi', 'kemudi', 'suspension', 'steering', 'suspensi & kaki-kaki'],
  brakes: ['rem', 'kaki-kaki', 'kaki kaki', 'brake', 'brakes', 'braking', 'kaki-kaki & rem'],
  exterior: ['eksterior & lampu', 'lampu', 'body', 'bodi', 'body & lampu', 'exterior'],
  interior: ['interior', 'kabin', 'jok', 'dashboard'],
  exhaust: ['knalpot', 'gas buang', 'exhaust'],
  ac: ['ac', 'air conditioning', 'sistem ac'],
  accessories: ['aksesoris', 'aksesori', 'accessories'],
  fluids: ['cairan', 'pelumas', 'oli', 'fluids', 'maintenance', 'oli & cairan'],
};

const lookup = new Map<string, string>();
for (const cat of SPAREPART_CATEGORIES) {
  lookup.set(normalize(cat.id), cat.id);
  lookup.set(normalize(cat.label), cat.id);
  lookup.set(normalize(cat.en), cat.id);
}
for (const [id, aliases] of Object.entries(CATEGORY_ALIASES)) {
  for (const alias of aliases) {
    const key = normalize(alias);
    if (!lookup.has(key)) lookup.set(key, id);
  }
}

/** Mengubah label kategori apa pun ke id kategori resmi, atau null jika tidak dikenal. */
export function resolveCategoryId(label: string | null | undefined): string | null {
  if (!label) return null;
  return lookup.get(normalize(label)) ?? null;
}

/** Label resmi di menu untuk kategori apa pun ("Mesin" -> "Sistem Mesin"). Jika tidak dikenal, dikembalikan apa adanya. */
export function toOfficialCategoryLabel(label: string): string {
  const id = resolveCategoryId(label);
  return SPAREPART_CATEGORIES.find((c) => c.id === id)?.label ?? label;
}

/** True jika produk termasuk kategori yang dipilih di menu. */
export function matchesCategory(product: Pick<Product, 'category' | 'discountPercent'>, selectedCategory: string): boolean {
  if (!selectedCategory || selectedCategory === 'Semua') return true;
  if (selectedCategory === 'Special Deals Parts') return (product.discountPercent ?? 0) > 0;
  const selectedId = resolveCategoryId(selectedCategory);
  const productId = resolveCategoryId(product.category);
  if (selectedId && productId) return selectedId === productId;
  // Kategori di luar daftar: cocokkan teksnya saja (tanpa beda huruf besar/kecil & tanda baca)
  return normalize(product.category ?? '') === normalize(selectedCategory);
}
