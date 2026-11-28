import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface BrandMenuProps {
  /** Merek -> daftar model */
  brands: Record<string, string[]>;
  selectedBrand: string;
  selectedModel: string;
  /** True jika tidak ada filter apa pun yang aktif (tombol "Semua Parts" disorot). */
  isAllActive: boolean;
  onSelectAll: () => void;
  onSelectBrand: (brand: string) => void;
  onSelectModel: (brand: string, model: string) => void;
}

export default function BrandMenu({
  brands, selectedBrand, selectedModel, isAllActive, onSelectAll, onSelectBrand, onSelectModel,
}: BrandMenuProps) {
  const [openBrand, setOpenBrand] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  // Tutup panel saat klik/tap di luar atau tekan Escape
  useEffect(() => {
    if (!openBrand) return;
    const onPointer = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpenBrand(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenBrand(null); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [openBrand]);

  const scroll = (dir: -1 | 1) => scrollerRef.current?.scrollBy({ left: dir * 300, behavior: 'smooth' });
  const openData = openBrand && brands[openBrand]
    ? { brand: openBrand, models: brands[openBrand].map((name) => ({ name })) }
    : null;

  return (
    <div ref={wrapperRef} className="bookmark-bar relative">
      <div className="w-full max-w-[1600px] mx-auto px-2 sm:px-6 lg:px-8 xl:px-12 py-2 flex items-center gap-1.5">
        <button
          onClick={() => { setOpenBrand(null); onSelectAll(); }}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-sans font-extrabold uppercase transition-all duration-200 tracking-wider shrink-0 cursor-pointer ${
            isAllActive ? 'bg-white text-[#D11A2A] shadow-sm' : 'text-white/80 hover:text-white hover:bg-white/10'
          }`}
        >
          Semua Parts
        </button>

        <div className="h-4 w-px bg-white/20 mx-1 shrink-0" />

        <button
          onClick={() => scroll(-1)}
          aria-label="Geser merek ke kiri"
          className="hidden md:flex shrink-0 p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div ref={scrollerRef} className="flex gap-1 overflow-x-auto scrollbar-none scroll-smooth flex-1 min-w-0 snap-x">
          {Object.keys(brands).map((brand) => {
            const active = openBrand === brand || selectedBrand === brand;
            return (
              <button
                key={brand}
                onClick={() => setOpenBrand(openBrand === brand ? null : brand)}
                aria-expanded={openBrand === brand}
                className={`brand-pill shrink-0 snap-start ${active ? 'active' : 'inactive'}`}
              >
                {brand}
                <ChevronDown className={`w-3 h-3 opacity-60 transition-transform duration-200 ${openBrand === brand ? 'rotate-180' : ''}`} />
              </button>
            );
          })}
        </div>

        <button
          onClick={() => scroll(1)}
          aria-label="Geser merek ke kanan"
          className="hidden md:flex shrink-0 p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Panel model: lebar penuh di bawah bar, tidak ikut terpotong oleh area scroll */}
      {openData && (
        <div className="absolute left-0 right-0 top-full z-50 px-2 sm:px-6 lg:px-8 xl:px-12 animate-scale-in">
          <div className="dropdown-glass max-w-[1600px] mx-auto rounded-b-2xl sm:rounded-2xl sm:mt-1 p-3 sm:p-4 text-slate-800">
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
              <div className="min-w-0">
                <p className="text-sm font-extrabold uppercase tracking-wide truncate">{openData.brand}</p>
                <p className="text-[10px] font-mono text-slate-400">{openData.models.length} model • pilih seri mobil Anda</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => { onSelectBrand(openData.brand); setOpenBrand(null); }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    selectedBrand === openData.brand && !selectedModel
                      ? 'bg-[#EB1C24] text-white'
                      : 'bg-red-50 text-[#D11A2A] hover:bg-red-100'
                  }`}
                >
                  Semua {openData.brand}
                </button>
                <button
                  onClick={() => setOpenBrand(null)}
                  aria-label="Tutup"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-1 max-h-[55dvh] overflow-y-auto overscroll-contain">
              {openData.models.map((m) => {
                const active = selectedModel.toLowerCase() === m.name.toLowerCase();
                return (
                  <button
                    key={m.name}
                    onClick={() => { onSelectModel(openData.brand, m.name); setOpenBrand(null); }}
                    className={`text-left px-2.5 py-2 rounded-lg text-[11px] font-semibold leading-tight transition cursor-pointer ${
                      active ? 'bg-red-50 text-[#D11A2A] font-extrabold ring-1 ring-red-200' : 'text-slate-600 hover:bg-slate-50 hover:text-[#D11A2A]'
                    }`}
                  >
                    {m.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
