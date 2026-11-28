import React, { useState } from 'react';
import { X, Search } from 'lucide-react';

interface Category {
  id: string;
  icon: string;
  label: string;
  en: string;
}

interface CategoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (label: string) => void;
}

export const SPAREPART_CATEGORIES: Category[] = [
  { id: 'engine', icon: '🔧', label: 'Sistem Mesin', en: 'Engine System' },
  { id: 'electrical', icon: '⚡', label: 'Kelistrikan & Pengapian', en: 'Electrical & Ignition' },
  { id: 'cooling', icon: '❄️', label: 'Sistem Pendingin', en: 'Cooling System' },
  { id: 'fuel', icon: '⛽', label: 'Bahan Bakar & Asupan Udara', en: 'Fuel & Intake System' },
  { id: 'transmission', icon: '⚙️', label: 'Transmisi & Kopling', en: 'Transmission & Drivetrain' },
  { id: 'suspension', icon: '🏎️', label: 'Suspensi & Kemudi', en: 'Suspension & Steering' },
  { id: 'brakes', icon: '🛑', label: 'Kaki-Kaki & Rem', en: 'Braking System' },
  { id: 'exterior', icon: '💡', label: 'Eksterior', en: 'Exterior' },
  { id: 'interior', icon: '🪑', label: 'Interior', en: 'Interior & Cabin' },
  { id: 'exhaust', icon: '💨', label: 'Knalpot & Gas Buang', en: 'Exhaust System' },
  { id: 'ac', icon: '🧊', label: 'Sistem AC & Kenyamanan', en: 'Air Conditioning' },
  { id: 'accessories', icon: '🏎️', label: 'Aksesoris', en: 'Accessories' },
  { id: 'fluids', icon: '🧴', label: 'Cairan & Pelumas', en: 'Fluids & Maintenance' },
];

export default function CategoryPanel({ isOpen, onClose, onSelect }: CategoryPanelProps) {
  const [search, setSearch] = useState('');

  if (!isOpen) return null;

  const filtered = SPAREPART_CATEGORIES.filter(cat =>
    cat.label.toLowerCase().includes(search.toLowerCase()) ||
    cat.en.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-sm z-40 transition-opacity duration-300"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-full max-w-md bg-white shadow-2xl z-50 flex flex-col animate-slide-in-right">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#80080C] via-[#C01620] to-[#EB1C24] p-5 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-extrabold text-white uppercase tracking-wide">Kategori Sparepart</h2>
            <p className="text-white/70 text-[10px] font-mono mt-0.5">{SPAREPART_CATEGORIES.length} kategori</p>
          </div>
          <button
            onClick={onClose}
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
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kategori..."
              className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#EB1C24]/20 focus:border-[#EB1C24] transition-all"
            />
          </div>
        </div>

        {/* Category List */}
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {filtered.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-xs text-slate-400 font-semibold">Tidak ada kategori ditemukan</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filtered.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => { onSelect(cat.label); onClose(); }}
                  className="w-full flex items-center gap-3 p-3 border border-slate-100 rounded-xl hover:bg-slate-50 hover:border-[#EB1C24]/30 transition-all cursor-pointer text-left"
                >
                  <span className="text-xl shrink-0 w-8 text-center">{cat.icon}</span>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-slate-800 leading-tight">{cat.label}</h4>
                    <p className="text-[9px] text-slate-400 font-mono mt-0.5">{cat.en}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 shrink-0">
          <button
            onClick={() => { onSelect('Semua'); onClose(); }}
            className="w-full py-2.5 bg-[#EB1C24] hover:bg-[#D11A2A] text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
          >
            Tampilkan Semua Produk
          </button>
        </div>
      </div>
    </>
  );
}
