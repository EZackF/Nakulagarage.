import { SPAREPART_CATEGORIES } from '../data/categories';

export function catalogUrl(category: string, page = 1, brand = '', model = '', search = '') {
  const id = SPAREPART_CATEGORIES.find(c => c.label === category)?.id;
  const params = new URLSearchParams();
  if (!id && category && category !== 'Semua') params.set('kategori', category);
  if (brand) params.set('merek', brand);
  if (model) params.set('model', model);
  if (search) params.set('q', search);
  if (page > 1) params.set('halaman', String(page));
  const path = id ? '/kategori/' + id : page > 1 || params.size ? '/katalog' : '/';
  return path + (params.size ? '?' + params : '');
}

export const catalogCategory = (path: string) => SPAREPART_CATEGORIES.find(c => '/kategori/' + c.id === path.replace(/\/$/, ''));
