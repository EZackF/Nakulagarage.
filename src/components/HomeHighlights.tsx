import React from 'react';
import { Star, Flame, ChevronRight } from 'lucide-react';
import { Product } from '../types';

interface HomeHighlightsProps {
  products: Product[];
  onSelectProduct?: (p: Product) => void;
}

/**
 * HOME HIGHLIGHTS — "Classic of the Month"
 * Banner highlight untuk produk unggulan (isFeatured = true).
 * Data nyata dari DB — tanpa fabrikasi popularitas.
 */
export default function HomeHighlights({ products, onSelectProduct }: HomeHighlightsProps) {
  // Pilih produk unggulan: prioritas isFeatured + diskon tertinggi
  const featured = products
    .filter(p => p.isFeatured && p.stock > 0)
    .sort((a, b) => (b.discountPercent ?? 0) - (a.discountPercent ?? 0))[0];

  if (!featured) return null;

  const discountedPrice = Math.round(featured.price * (1 - (featured.discountPercent ?? 0) / 100));
  const hasDiscount = (featured.discountPercent ?? 0) > 0;

  return (
    <section className="mb-8">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-red-950 to-slate-900 border border-red-900/30 shadow-lg">
        {/* Accent bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#EB1C24] via-red-500 to-[#EB1C24]" />

        <div className="flex flex-col md:flex-row items-stretch">
          {/* Image side */}
          <button
            onClick={() => onSelectProduct?.(featured)}
            className="relative md:w-72 h-48 md:h-auto shrink-0 overflow-hidden cursor-pointer group bg-slate-950"
          >
            <img
              src={featured.image}
              alt={featured.name}
              className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
              onError={(e) => { e.currentTarget.src = 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&q=80&w=600'; }}
            />
            {hasDiscount && (
              <span className="absolute top-3 left-3 bg-[#EB1C24] text-white text-xs font-black px-2.5 py-1 rounded-md shadow-md">
                -{featured.discountPercent}%
              </span>
            )}
          </button>

          {/* Content side */}
          <div className="flex-1 p-5 md:p-7 flex flex-col justify-center gap-3 text-white">
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 bg-[#EB1C24] text-white text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full font-mono">
                <Flame className="w-3 h-3" /> Classic of the Month
              </span>
              <span className="hidden sm:flex items-center gap-1 text-amber-400 text-xs font-mono">
                <Star className="w-3.5 h-3.5 fill-current" /> Pilihan Kurator
              </span>
            </div>

            <div>
              <h3 className="text-xl md:text-2xl font-black leading-tight">{featured.name}</h3>
              <p className="text-xs text-slate-300 mt-1 font-mono">Part No: {featured.partNumber}</p>
            </div>

            <p className="text-sm text-slate-200 line-clamp-2 max-w-xl">{featured.description}</p>

            <div className="flex flex-wrap items-center gap-4 mt-1">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-white">
                  Rp {discountedPrice.toLocaleString('id-ID')}
                </span>
                {hasDiscount && (
                  <span className="text-sm text-slate-400 line-through">
                    Rp {featured.price.toLocaleString('id-ID')}
                  </span>
                )}
              </div>
              <span className={`text-[10px] font-bold px-2 py-1 rounded font-mono ${
                featured.stock <= 5 ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'
              }`}>
                Stok: {featured.stock}
              </span>
              <button
                onClick={() => onSelectProduct?.(featured)}
                className="ml-auto flex items-center gap-1 bg-[#EB1C24] hover:bg-[#CC141B] text-white text-xs font-bold uppercase tracking-wider px-4 py-2.5 rounded-lg transition cursor-pointer shadow-md shadow-red-900/40"
              >
                Lihat Part <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
