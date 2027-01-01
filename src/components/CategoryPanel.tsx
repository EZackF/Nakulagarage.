import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Armchair, ArrowUpDown, Car, Cog, Disc, Droplets, Fuel,
  Gauge, Snowflake, Thermometer, Wind, Wrench, X, Zap,
  type LucideIcon,
} from 'lucide-react';
import { SPAREPART_CATEGORIES } from '../data/categories';
import { useLocale } from '../lib/LocaleContext';

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  engine: Cog,
  electrical: Zap,
  cooling: Thermometer,
  fuel: Fuel,
  transmission: Gauge,
  suspension: ArrowUpDown,
  brakes: Disc,
  exterior: Car,
  interior: Armchair,
  exhaust: Wind,
  ac: Snowflake,
  accessories: Wrench,
  fluids: Droplets,
};

const SMOOTH_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SMOOTH_EXIT: [number, number, number, number] = [0.4, 0, 1, 1];

interface CategoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (label: string) => void;
  selectedCategory?: string;
}

export default function CategoryPanel({ isOpen, onClose, onSelect, selectedCategory }: CategoryPanelProps) {
  const { isEn } = useLocale();
  const panelRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target?.closest('[data-category-trigger]')) return;
      if (panelRef.current && !panelRef.current.contains(target)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  const isAllSelected = !selectedCategory || selectedCategory === 'Semua';

  const panelMotion = reduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1, transition: { duration: 0.1 } },
        exit: { opacity: 0, transition: { duration: 0.1 } },
      }
    : isDesktop
      ? {
          initial: { opacity: 0, y: -12, scale: 0.985 },
          animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: SMOOTH_OUT } },
          exit: { opacity: 0, y: -8, scale: 0.99, transition: { duration: 0.16, ease: SMOOTH_EXIT } },
        }
      : {
          initial: { y: '100%' },
          animate: { y: 0, transition: { duration: 0.28, ease: SMOOTH_OUT } },
          exit: { y: '100%', transition: { duration: 0.22, ease: SMOOTH_EXIT } },
        };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="category-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: reduceMotion ? 0.1 : 0.22, ease: 'easeOut' } }}
          exit={{ opacity: 0, transition: { duration: reduceMotion ? 0.1 : 0.18, ease: 'easeIn' } }}
          className="md:hidden fixed inset-0 z-[60] bg-black/25"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {isOpen && (
        <motion.div
          key="category-shell"
          initial={panelMotion.initial}
          animate={panelMotion.animate}
          exit={panelMotion.exit}
          className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-[65] md:absolute md:left-0 md:right-0 md:top-full md:z-[55] md:pt-1.5 origin-top will-change-[transform,opacity]"
        >
          <div className="w-full md:max-w-7xl md:mx-auto md:px-6 lg:px-10">
            <div
              ref={panelRef}
              role="dialog"
              aria-label={isEn ? 'Spare Parts Categories' : 'Kategori Sparepart'}
              className="dropdown-glass !bg-white text-slate-800 max-md:rounded-t-2xl max-md:shadow-2xl max-md:max-h-[75dvh] max-md:flex max-md:flex-col max-md:pb-safe md:rounded-2xl"
            >
                {/* Mobile sheet handle */}
                <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
                  <span className="h-1 w-10 rounded-full bg-slate-200" />
                </div>

                {/* Header */}
                <div className="flex items-center justify-between gap-3 px-4 sm:px-5 pt-2.5 md:pt-4 pb-3 border-b border-slate-100 shrink-0">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <h2 className="text-sm font-bold text-slate-900">{isEn ? 'Spare parts categories' : 'Kategori suku cadang'}</h2>
                    <span className="text-xs text-slate-400">
                      {isEn ? `${SPAREPART_CATEGORIES.length} categories` : `${SPAREPART_CATEGORIES.length} kategori`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => { onSelect('Semua'); onClose(); }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        isAllSelected
                          ? 'bg-brand text-white'
                          : 'bg-[#f7f6f2] text-slate-700 hover:bg-brand-tint hover:text-brand'
                      }`}
                    >
                      {isEn ? 'All products' : 'Semua produk'}
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label={isEn ? 'Close categories' : 'Tutup kategori'}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Grid kategori */}
                <div
                  className="p-3 sm:p-4 max-md:min-h-0 max-md:flex-1 max-md:overflow-y-auto max-md:overscroll-contain max-md:touch-pan-y max-md:[-webkit-overflow-scrolling:touch]"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-1 sm:gap-2">
                    {SPAREPART_CATEGORIES.map((cat, idx) => {
                      const Icon = CATEGORY_ICONS[cat.id] ?? Wrench;
                      const active = selectedCategory === cat.label;
                      return (
                        <motion.a
                          key={cat.id}
                          href={'/kategori/' + cat.id}
                          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                          animate={reduceMotion ? undefined : {
                            opacity: 1,
                            y: 0,
                            transition: {
                              duration: 0.2,
                              delay: isDesktop ? 0.03 + idx * 0.014 : 0.06 + idx * 0.012,
                              ease: SMOOTH_OUT,
                            },
                          }}
                          onClick={(e) => {
                            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                            e.preventDefault();
                            onSelect(cat.label);
                            onClose();
                          }}
                          className={`group flex items-center gap-3 p-2.5 rounded-xl border transition-colors cursor-pointer text-left ${
                            active
                              ? 'border-brand/40 bg-brand-tint'
                              : 'border-transparent hover:border-slate-200 hover:bg-[#faf9f5]'
                          }`}
                        >
                          <span
                            className={`size-9 shrink-0 rounded-lg grid place-items-center transition-colors ${
                              active
                                ? 'bg-brand text-white'
                                : 'bg-[#f7f6f2] text-slate-600 group-hover:bg-brand-tint group-hover:text-brand'
                            }`}
                          >
                            <Icon className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={`block text-[13px] font-semibold leading-snug ${active ? 'text-brand' : 'text-slate-800 group-hover:text-slate-950'}`}>
                              {isEn ? cat.en : cat.label}
                            </span>
                            <span className="block text-[11px] text-slate-500 truncate mt-0.5">
                              {isEn ? cat.hintEn : cat.hint}
                            </span>
                          </span>
                        </motion.a>
                      );
                    })}
                  </div>
                </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
