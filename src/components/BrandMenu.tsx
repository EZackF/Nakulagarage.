import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CAR_BRANDS } from '../data/carBrands';
import { useLocale } from '../lib/LocaleContext';

interface BrandMenuProps {
  selectedBrand: string;
  selectedModel: string;
  /** True jika tidak ada filter apa pun yang aktif (tombol "Semua part" disorot). */
  isAllActive: boolean;
  onSelectAll: () => void;
  onSelectBrand: (brand: string) => void;
  onSelectModel: (brand: string, model: string) => void;
}

export default function BrandMenu({
  selectedBrand, selectedModel, isAllActive, onSelectAll, onSelectBrand, onSelectModel,
}: BrandMenuProps) {
  const { isEn } = useLocale();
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
  const openData = CAR_BRANDS.find((b) => b.brand === openBrand);

  return (
    <div ref={wrapperRef} className="bookmark-bar relative">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-1.5 flex items-center gap-1.5">
        <button
          onClick={() => { setOpenBrand(null); onSelectAll(); }}
          className={`button-feedback px-3 min-h-8 rounded-md text-xs font-semibold shrink-0 cursor-pointer ${
            isAllActive ? 'bg-white text-ink shadow-xs' : 'text-white/80 hover:text-white hover:bg-white/10'
          }`}
        >
          {isEn ? 'All parts' : 'Semua part'}
        </button>

        <div className="h-4 w-px bg-white/20 mx-0.5 shrink-0" />

        <button
          onClick={() => scroll(-1)}
          aria-label={isEn ? 'Scroll brands left' : 'Geser merek ke kiri'}
          className="hidden md:flex shrink-0 p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="relative flex-1 min-w-0">
          <div ref={scrollerRef} className="flex gap-1 overflow-x-auto scrollbar-none scroll-smooth snap-x pr-6">
            {CAR_BRANDS.map(({ brand }) => {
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
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#30322e] to-transparent" aria-hidden="true" />
        </div>

        <button
          onClick={() => scroll(1)}
          aria-label={isEn ? 'Scroll brands right' : 'Geser merek ke kanan'}
          className="hidden md:flex shrink-0 p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Panel model: sejajar container max-w-7xl, tidak ikut terpotong oleh area scroll */}
      {openData && (
        <div className="absolute left-0 right-0 top-full z-50 animate-scale-in">
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
            <div className="dropdown-glass !bg-white rounded-b-2xl sm:rounded-2xl sm:mt-1 p-3 sm:p-4 text-slate-800">
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
              <div className="min-w-0">
                <p className="text-sm font-extrabold uppercase tracking-wide truncate">{openData.brand}</p>
                <p className="text-[10px] font-mono text-slate-400">
                  {isEn ? `${openData.models.length} models • select your vehicle` : `${openData.models.length} model • pilih seri mobil Anda`}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => { onSelectBrand(openData.brand); setOpenBrand(null); }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    selectedBrand === openData.brand && !selectedModel
                      ? 'bg-brand text-white'
                      : 'bg-red-50 text-brand-hover hover:bg-red-100'
                  }`}
                >
                  {isEn ? `All ${openData.brand}` : `Semua ${openData.brand}`}
                </button>
                <button
                  onClick={() => setOpenBrand(null)}
                  aria-label={isEn ? 'Close' : 'Tutup'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-1 max-h-[55dvh] overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch]">
              {openData.models.map((m) => {
                const active = selectedBrand === openData.brand && selectedModel === m.name;
                return (
                  <button
                    key={m.name}
                    onClick={() => { onSelectModel(openData.brand, m.name); setOpenBrand(null); }}
                    className={`text-left px-2.5 py-2 rounded-lg text-[11px] font-semibold leading-tight transition cursor-pointer ${
                      active ? 'bg-red-50 text-brand-hover font-extrabold ring-1 ring-red-200' : 'text-slate-600 hover:bg-slate-50 hover:text-brand-hover'
                    }`}
                  >
                    {m.name}
                  </button>
                );
              })}
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
