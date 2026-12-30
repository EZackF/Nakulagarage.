export function slugifyProduct(name: string, partNumber?: string | null): string {
  const cleanPart = (partNumber ?? '').trim();
  const base = cleanPart && cleanPart.toUpperCase() !== 'N/A' && !name.toLowerCase().includes(cleanPart.toLowerCase())
    ? `${name} ${cleanPart}`
    : name;
  return base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);
}

export function productPath(target: string | { id: string; slug?: string | null }): string {
  const key = typeof target === 'string' ? target : (target.slug || target.id);
  return '/produk/' + encodeURIComponent(key);
}
