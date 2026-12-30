import { useState } from 'react';
import { X, Search } from 'lucide-react';

import { SPAREPART_CATEGORIES } from '../data/categories';
interface CategoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (label: string) => void;
  selectedCategory?: string;
}

export default function CategoryPanel({ isOpen, onClose, onSelect, selectedCategory }: CategoryPanelProps) {
  const [search, setSearch] = useState('');

  const filtered = SPAREPART_CATEGORIES.filter(cat =>
    cat.label.toLowerCase().includes(search.toLowerCase()) ||
    cat.en.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="category-overlay fixed inset-0 z-[60]" data-open={isOpen} inert={!isOpen}>
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Panel */}
      <div role="dialog" aria-modal="true" aria-label="Kategori Sparepart" className="category-drawer absolute right-0 top-0 h-[100dvh] w-full sm:max-w-md bg-white shadow-2xl flex flex-col">
        {/* Header */}
        <div className="bg-ink p-4 sm:p-5 flex items-center justify-between shrink-0 pt-safe">
          <div>
            <h2 className="text-base font-bold text-white">Kategori Sparepart</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 pt-4 pb-2 shrink-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kategori..."
              className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
            />
          </div>
        </div>

        {/* Category List */}
        <div data-lenis-prevent className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] px-4 pb-4">
          {filtered.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-xs text-slate-400 font-semibold">Tidak ada kategori ditemukan</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-1 gap-1.5">
              {filtered.map((cat) => (
                <a
                  key={cat.id} href={'/kategori/' + cat.id}
                  onClick={e => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); onSelect(cat.label); onClose(); }}
                  className={`w-full flex items-center gap-3 p-3 border rounded-xl transition-all cursor-pointer text-left ${selectedCategory === cat.label ? 'border-brand bg-brand-tint' : 'border-slate-100 hover:bg-slate-50 hover:border-brand/30'}`}
                >
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-slate-800 leading-tight">{cat.label}</h4>
                    <p className="text-xs text-slate-600 mt-0.5">{cat.en}</p>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 shrink-0 pb-safe">
          <button
            onClick={() => { onSelect('Semua'); onClose(); }}
            className="w-full py-3 bg-brand hover:bg-brand-hover text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
          >
            Tampilkan Semua Produk
          </button>
        </div>
      </div>
    </div>
  );
}
