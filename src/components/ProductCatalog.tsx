import { productPath } from '../lib/product-url';
import { hasRealPartNumber } from '../lib/product-csv';
import { getUnitPrice } from '../lib/pricing';
import React, { useRef, useState, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Package, ArrowLeft, ArrowRight, Plus, Minus, Heart, ChevronLeft, ChevronRight, ChevronDown, CheckCircle,
  Search, Star, AlertCircle, MessageSquare, X, Send,
  Camera, ShieldCheck, Globe, BadgeCheck, Truck, RotateCcw, HelpCircle,
} from 'lucide-react';
import { Product, ProductReview } from '../types';
import { MODEL_PHOTOS, modelPhotoSrc } from '../data/modelPhotos';
import { resolveCategoryId } from '../lib/categoryFilter';
import { whatsappLink } from '../lib/whatsapp';
import type { PolicyTabId } from '../data/policies';
import { useLocale } from '../lib/LocaleContext';
import bannerPromoNosImg from '../assets/banner-promo-nos.webp';
import bannerClassicWorldwideImg from '../assets/banner-classic-worldwide.webp';
import SearchBar from './SearchBar';

interface ProductCatalogProps {
  products: Product[];
  counts: { page: number; pages: number; total: number };
  specialDeals?: Product[];
  pageUrl?: (page: number) => string;
  onPage?: (page: number) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
  onBuyNow: (product: Product, quantity: number) => void;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  selectedCategory: string;
  setSelectedCategory: (val: string) => void;
  isAdmin?: boolean;
  isMember?: boolean;
  onOpenProduct?: (product: Pick<Product, 'id' | 'slug' | 'name'>) => void;
  onCloseDetail: () => void;
  /** Wishlist IDs managed by App.tsx */
  wishlistIds?: string[];
  /** Toggle a product in the wishlist */
  onToggleLike?: (id: string) => void;
  onGuestWishlistAttempt?: () => void;
  /** When true, only show liked products */
  isWishlistView?: boolean;
  /** Filter merek & model mobil (dikelola App.tsx) */
  selectedBrand?: string;
  selectedModel?: string;
  onSelectCar?: (brand: string, model: string) => void;
  onResetFilters?: () => void;
  selectedCondition?: '' | 'New' | 'Used' | 'NOS';
  setSelectedCondition?: (val: '' | 'New' | 'Used' | 'NOS') => void;
  onlyInStock?: boolean;
  setOnlyInStock?: (val: boolean) => void;
  catalogSort?: 'newest' | 'price_asc' | 'price_desc' | 'discount_desc';
  setCatalogSort?: (val: 'newest' | 'price_asc' | 'price_desc' | 'discount_desc') => void;
  activeProductId?: string | null;
  onOpenPolicy?: (tab: PolicyTabId) => void;
  onOpenFaq?: () => void;
}

/** Slider "Popular Models": setiap item memilih filter merek + model dari src/data/carBrands.ts */
const popularModels = [
  { name: 'Corolla DX KE70', photo: 'corolla-ke70', brand: 'Toyota', model: 'Corolla' },
  { name: 'Sprinter Trueno AE86', photo: 'ae86-trueno', brand: 'Toyota', model: 'Corolla Levin / Trueno AE86' },
  { name: 'Starlet KP61', photo: 'starlet-kp61', brand: 'Toyota', model: 'Starlet' },
  { name: 'Land Cruiser FJ40', photo: 'land-cruiser-fj40', brand: 'Toyota', model: 'Land Cruiser' },
  { name: 'Hilux Retro RN20', photo: 'hilux-n20', brand: 'Toyota', model: 'Hilux' },
  { name: 'Celica TA22', photo: 'celica-ta22', brand: 'Toyota', model: 'Celica' },
  { name: 'Crown S120', photo: 'crown-s120', brand: 'Toyota', model: 'Crown' },
  { name: 'Supra MK2', photo: 'supra-mk2', brand: 'Toyota', model: 'Supra' },
  { name: 'MR2 AW11', photo: 'mr2-aw11', brand: 'Toyota', model: 'MR2' },
  { name: 'Cressida MX63', photo: 'cressida-mx63', brand: 'Toyota', model: 'Cressida' },
  { name: 'Mark II / Chaser', photo: 'mark-ii-chaser', brand: 'Toyota', model: 'Mark II / Chaser' },
  { name: 'Soarer Z20', photo: 'soarer-z20', brand: 'Toyota', model: 'Soarer' },
  { name: 'Camry V20', photo: 'camry-v20', brand: 'Toyota', model: 'Camry' },
  { name: 'Kijang Super', photo: 'kijang-super', brand: 'Toyota', model: 'Kijang' },
  { name: 'Daihatsu Taft', photo: 'daihatsu-taft', brand: 'Daihatsu', model: 'Taft' },
  { name: 'Suzuki Jimny', photo: 'suzuki-jimny', brand: 'Suzuki', model: 'Jimny / Katana' },
];

const FALLBACK_IMG = 'data:image/svg+xml;base64,' + btoa(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">' +
  '<rect fill="#f1f5f9" width="200" height="200"/>' +
  '<text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="95">Gambar tidak</text>' +
  '<text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="115">tersedia</text>' +
  '</svg>'
);

const HERO_SPEC_ROTATION = [
  {
    group: 'Mesin & Transmisi',
    detail: 'Gasket, timing belt, pompa air, filter, dan kopling.',
    groupEn: 'Engine & Transmission',
    detailEn: 'Gaskets, timing belts, water pumps, filters, and clutches.',
  },
  {
    group: 'Rem, Kaki-Kaki & Suspensi',
    detail: 'Kampas rem, piringan cakram, shockbreaker, dan bearing roda.',
    groupEn: 'Brakes, Chassis & Suspension',
    detailEn: 'Brake pads, rotors, shock absorbers, and wheel bearings.',
  },
  {
    group: 'Kelistrikan & Pengapian',
    detail: 'Koil, busi, alternator, relay, dan sensor.',
    groupEn: 'Electrical & Ignition',
    detailEn: 'Ignition coils, spark plugs, alternators, relays, and sensors.',
  },
  {
    group: 'Bodi, Lampu & Pelumas',
    detail: 'Lampu depan, grille, karet pintu, oli mesin, dan coolant.',
    groupEn: 'Body, Lighting & Maintenance',
    detailEn: 'Headlamps, grilles, weatherstrips, trims, and lubricants.',
  },
] as const;

function ConditionBadge({ condition }: { condition: string }) {
  const { formatCondition } = useLocale();
  const styles: Record<string, string> = { New: 'badge-new', Used: 'badge-used', NOS: 'badge-nos' };
  return <span className={styles[condition] || 'badge-new'}>{formatCondition(condition)}</span>;
}

function StockDot({ stock }: { stock: number }) {
  const cls = stock > 10 ? 'stock-dot-high' : stock > 0 ? 'stock-dot-medium' : 'stock-dot-low';
  return <span className={`stock-dot ${cls}`} />;
}

function HeroStockRotator({ reduceMotion }: { reduceMotion: boolean }) {
  const { isEn } = useLocale();
  const [heroSlide, setHeroSlide] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const timer = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % HERO_SPEC_ROTATION.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [reduceMotion]);

  const activeSpec = HERO_SPEC_ROTATION[heroSlide];

  return (
    <div className="mt-3 min-h-[4.25rem]">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${heroSlide}-${isEn ? 'en' : 'id'}`}
          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.26, ease: 'easeOut' }}
        >
          <p className="text-base font-bold tracking-tight text-white sm:text-lg">
            {isEn ? activeSpec.groupEn : activeSpec.group}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-white/70 sm:text-[13px]">
            {isEn ? activeSpec.detailEn : activeSpec.detail}
          </p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

interface ProductCardProps {
  product: Product;
  index: number;
  isFav: boolean;
  reduceMotion: boolean;
  onOpenDetail: (p: Product) => void;
  onProductLinkClick: (p: Product, e: React.MouseEvent) => void;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
}

const ProductCard = React.memo(function ProductCard({
  product: p,
  index,
  isFav,
  reduceMotion,
  onOpenDetail,
  onProductLinkClick,
  onToggleFavorite,
  onAddToCart,
}: ProductCardProps) {
  const { isEn, formatPrice } = useLocale();
  return (
    <motion.div
      onClick={() => onOpenDetail(p)}
      className="product-choice card-hover flex flex-col overflow-hidden cursor-pointer group relative"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduceMotion ? undefined : { y: -3, boxShadow: '0 8px 22px rgb(37 39 36 / 10%)' }}
      transition={{ duration: 0.2, ease: 'easeOut', delay: Math.min(index, 10) * 0.02 }}
    >
      <div className="product-image-zoom w-full shrink-0 aspect-[4/3] bg-slate-50 relative">
        <img src={p.image} alt={p.name} loading={index < 4 ? 'eager' : 'lazy'} decoding="async" className="absolute inset-0 w-full h-full object-cover"
          onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
        <div className="absolute top-2 left-2 z-10"><ConditionBadge condition={p.condition} /></div>
        {p.discountPercent > 0 && <span className="absolute top-2 right-2 z-10 badge-discount">-{p.discountPercent}%</span>}
        <button onClick={(e) => onToggleFavorite(p.id, e)}
          aria-label={isFav ? (isEn ? 'Remove from wishlist' : 'Hapus dari wishlist') : (isEn ? 'Add to wishlist' : 'Tambah ke wishlist')}
          className="button-feedback reveal-on-hover absolute bottom-2 right-2 z-10 p-2 sm:p-1.5 rounded-full bg-white/95 border border-slate-200 hover:bg-white hover:text-brand cursor-pointer">
          <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-brand text-brand' : 'text-slate-500'}`} />
        </button>
        {p.stock <= 0 && (
          <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center">
            <span className="bg-white text-slate-800 text-[10px] font-bold px-3 py-1 rounded-full shadow-sm">{isEn ? 'SOLD OUT' : 'HABIS'}</span>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1.5 p-3 flex-1">
        {hasRealPartNumber(p.partNumber) && (
          <span className="text-[11px] text-slate-600 font-mono truncate">{p.partNumber}</span>
        )}
        <h3 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2 group-hover:text-brand transition-colors"><a href={productPath(p)} onClick={e => onProductLinkClick(p, e)}>{p.name}</a></h3>
        {p.compatibility && <p className="text-[10px] text-slate-500 truncate">{p.compatibility}</p>}
        <div className="mt-auto pt-2 border-t border-slate-100">
          {p.discountPercent > 0 ? (
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="price-current text-sm">{formatPrice(getUnitPrice(p, false))}</span>
              <span className="price-original">{formatPrice(p.price ?? 0)}</span>
            </div>
          ) : (
            <span className="price-current text-sm">{formatPrice(p.price ?? 0)}</span>
          )}
        </div>
        <button onClick={(e) => { e.stopPropagation(); if (p.stock > 0) onAddToCart(p, 1); }}
          disabled={p.stock <= 0}
          className="btn-primary w-full min-h-10 px-2 text-xs mt-1 disabled:bg-slate-100 disabled:hover:bg-slate-100 disabled:text-slate-400 disabled:border disabled:border-slate-200 disabled:shadow-none disabled:cursor-not-allowed">
          {p.stock <= 0 ? (isEn ? 'Out of Stock' : 'Stok Habis') : (isEn ? '+ Add to Cart' : '+ Keranjang')}
        </button>
      </div>
    </motion.div>
  );
});

const EditorialBanners = React.memo(function EditorialBanners({
  maxDiscount,
  onSelectPromo,
  onExploreCatalog,
}: {
  maxDiscount: number;
  onSelectPromo: () => void;
  onExploreCatalog: () => void;
}) {
  const { isEn } = useLocale();
  const promoHeading = maxDiscount > 0
    ? (isEn ? `Save up to ${maxDiscount}% — Selected & NOS Parts` : `Hemat hingga ${maxDiscount}% — Part Pilihan & NOS`)
    : (isEn ? 'Selected OEM & NOS Stock' : 'Stok NOS & Part Pilihan');
  return (
    <section
      aria-label={isEn ? 'Special offers and worldwide shipping highlights' : 'Penawaran spesial dan pengiriman katalog'}
      className="mb-5 sm:mb-7 grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-5"
    >
      {/* Banner Kiri: Promo & NOS */}
      <article className="group relative flex min-h-[260px] sm:min-h-[300px] md:min-h-[280px] lg:min-h-[320px] md:aspect-[16/10] w-full flex-col justify-end overflow-hidden rounded-2xl border border-[#ded9cd] bg-ink p-5 sm:p-7 lg:p-8 text-left">
        <img
          src={bannerPromoNosImg}
          alt={isEn ? 'Curated classic car NOS and OEM spare parts on NakulaGarage workbench' : 'Koleksi suku cadang mobil klasik NOS dan OEM pilihan di meja bengkel NakulaGarage'}
          width={1200}
          height={750}
          loading="eager"
          decoding="async"
          className="absolute inset-0 z-0 h-full w-full object-cover object-center transition-transform duration-200 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:transform-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-[linear-gradient(95deg,rgba(20,22,19,0.90)_0%,rgba(20,22,19,0.68)_42%,rgba(20,22,19,0.12)_68%,rgba(20,22,19,0)_100%),linear-gradient(0deg,rgba(20,22,19,0.52)_0%,rgba(20,22,19,0.12)_38%,rgba(20,22,19,0)_70%)]"
        />
        <div className="z-10 flex max-w-[min(100%,21rem)] flex-col items-start pr-2">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#f3d1c9]">
            {isEn ? 'Limited Stock' : 'Penawaran Terbatas'}
          </p>
          <h2 className="mt-2 max-w-[17ch] text-balance text-[clamp(1.25rem,2.2vw,1.75rem)] font-extrabold leading-[1.15] tracking-tight text-white">
            {promoHeading}
          </h2>
          <p className="mt-2 max-w-[24ch] sm:max-w-[28ch] text-xs sm:text-[13px] leading-relaxed text-white/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.65)]">
            {isEn
              ? 'Curated discounted spares & genuine New Old Stock ready to ship.'
              : 'Part diskon terpilih & stok New Old Stock siap kirim dari bengkel kami.'}
          </p>
          <button
            type="button"
            onClick={onSelectPromo}
            className="mt-4 sm:mt-5 inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-5 py-2 text-xs sm:text-[13px] font-bold text-ink shadow-sm transition-colors duration-200 group-hover:bg-brand-tint group-hover:text-brand focus-visible:!outline-white cursor-pointer after:absolute after:inset-0 after:content-['']"
          >
            <span>{isEn ? 'View Deals' : 'Lihat Promo'}</span>
            <ArrowRight
              className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none"
              aria-hidden="true"
            />
          </button>
        </div>
      </article>

      {/* Banner Kanan: Koleksi Klasik & Worldwide */}
      <article className="group relative flex min-h-[260px] sm:min-h-[300px] md:min-h-[280px] lg:min-h-[320px] md:aspect-[16/10] w-full flex-col justify-end overflow-hidden rounded-2xl border border-[#ded9cd] bg-ink p-5 sm:p-7 lg:p-8 text-left">
        <img
          src={bannerClassicWorldwideImg}
          alt={isEn ? 'Classic Toyota Land Cruiser FJ40 and Corolla DX KE70 representing NakulaGarage catalog' : 'Toyota Land Cruiser FJ40 dan Corolla DX KE70 klasik sebagai referensi koleksi suku cadang NakulaGarage'}
          width={1200}
          height={750}
          loading="eager"
          decoding="async"
          className="absolute inset-0 z-0 h-full w-full object-cover object-[66%_center] transition-transform duration-200 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:transform-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-[linear-gradient(95deg,rgba(20,22,19,0.90)_0%,rgba(20,22,19,0.68)_42%,rgba(20,22,19,0.12)_68%,rgba(20,22,19,0)_100%),linear-gradient(0deg,rgba(20,22,19,0.52)_0%,rgba(20,22,19,0.12)_38%,rgba(20,22,19,0)_70%)]"
        />
        <div className="z-10 flex max-w-[min(100%,21rem)] flex-col items-start pr-2">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#f3d1c9]">
            Indonesia &amp; Worldwide
          </p>
          <h2 className="mt-2 max-w-[17ch] text-balance text-[clamp(1.25rem,2.2vw,1.75rem)] font-extrabold leading-[1.15] tracking-tight text-white">
            {isEn ? 'Classic & OEM Parts, Shipped Worldwide' : 'Part Klasik & OEM, Kirim ke Mana Saja'}
          </h2>
          <p className="mt-2 max-w-[24ch] sm:max-w-[28ch] text-xs sm:text-[13px] leading-relaxed text-white/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.65)]">
            {isEn
              ? 'Authentic spares for Corolla, Land Cruiser FJ40, Kijang, and European cars.'
              : 'Suku cadang autentik Corolla, Land Cruiser FJ40, Kijang, hingga mobil Eropa.'}
          </p>
          <button
            type="button"
            onClick={onExploreCatalog}
            className="mt-4 sm:mt-5 inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-5 py-2 text-xs sm:text-[13px] font-bold text-ink shadow-sm transition-colors duration-200 group-hover:bg-brand-tint group-hover:text-brand focus-visible:!outline-white cursor-pointer after:absolute after:inset-0 after:content-['']"
          >
            <span>{isEn ? 'Browse Catalog' : 'Jelajahi Katalog'}</span>
            <ArrowRight
              className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none"
              aria-hidden="true"
            />
          </button>
        </div>
      </article>
    </section>
  );
});

const VALUE_PROPS = [
  {
    icon: Camera,
    title: 'Foto Asli & Kode OEM',
    description: 'Real picture tiap sudut & nomor part terverifikasi.',
    titleEn: 'Real Photos & OEM Codes',
    descriptionEn: 'Actual multi-angle photos & verified OEM part numbers.',
  },
  {
    icon: ShieldCheck,
    title: 'Baru, NOS & Copotan',
    description: 'Kondisi fisik & detail minus dijelaskan transparan.',
    titleEn: 'New, NOS & Curated Used',
    descriptionEn: 'Physical condition & minor blemishes disclosed upfront.',
  },
  {
    icon: Globe,
    title: 'Indonesia & Worldwide',
    description: 'JNE, POS, Lion Parcel & pengiriman ke luar negeri.',
    titleEn: 'Indonesia & Worldwide',
    descriptionEn: 'Domestic couriers plus international DHL, FedEx & EMS.',
  },
  {
    icon: BadgeCheck,
    title: 'Transaksi & Retur Aman',
    description: 'Midtrans QRIS terverifikasi & garansi retur 2×24 jam.',
    titleEn: 'Verified Checkout & Returns',
    descriptionEn: 'Midtrans QRIS & 2–5 day unboxing return protection.',
  },
] as const;

const ValuePropositionStrip = React.memo(function ValuePropositionStrip() {
  const { isEn } = useLocale();
  return (
    <section
      aria-label={isEn ? 'Why shop at NakulaGarage' : 'Keunggulan belanja di NakulaGarage'}
      className="mb-5 sm:mb-7 overflow-hidden rounded-2xl border border-[#ded9cd] bg-[#e5e0d4]"
    >
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-px">
        {VALUE_PROPS.map(({ icon: Icon, title, description, titleEn, descriptionEn }) => (
          <li
            key={title}
            className="bg-white p-3.5 sm:p-4 lg:p-5 flex flex-col sm:flex-row items-start gap-2.5 sm:gap-3.5"
          >
            <span
              className="size-9 shrink-0 rounded-xl bg-brand-tint border border-brand-border/80 text-brand grid place-items-center"
              aria-hidden="true"
            >
              <Icon className="w-[18px] h-[18px]" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-[13px] font-bold text-ink leading-snug">
                {isEn ? titleEn : title}
              </h3>
              <p className="mt-0.5 text-[11px] sm:text-xs leading-relaxed text-slate-600">
                {isEn ? descriptionEn : description}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
});

export default function ProductCatalog({
  products, counts, specialDeals = [], pageUrl, onPage, onAddToCart, onBuyNow,
  searchTerm, setSearchTerm,
  selectedCategory, setSelectedCategory,
  isMember = false,
  isWishlistView = false,
  wishlistIds = [],
  onToggleLike,
  onGuestWishlistAttempt,
  onOpenProduct,
  onCloseDetail,
  selectedBrand = '',
  selectedModel = '',
  onSelectCar,
  onResetFilters,
  selectedCondition = '',
  setSelectedCondition,
  onlyInStock = false,
  setOnlyInStock,
  catalogSort = 'newest',
  setCatalogSort,
  activeProductId = null,
  onOpenPolicy,
  onOpenFaq,
}: ProductCatalogProps) {
  const { isEn, formatPrice, formatCategory, formatCondition, idrPerUsd } = useLocale();
  const reduceMotion = Boolean(useReducedMotion());
  const detailId = activeProductId || document.getElementById('root')?.dataset.product;
  const detailProduct = detailId ? products.find(p => p.id === detailId || p.slug === detailId) : undefined;
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [purchaseQty, setPurchaseQty] = useState(1);
  // Reset galeri & jumlah serta sinkronkan judul dokumen saat pindah produk detail secara SPA / popstate
  useEffect(() => {
    setActiveImageIdx(0);
    setPurchaseQty(1);
    if (detailProduct) document.title = `${detailProduct.name} | NakulaGarage`;
  }, [detailProduct?.id, detailProduct?.name]);
  // Sembunyikan tombol WhatsApp melayang saat halaman detail dibuka (di HP ia menutupi bar beli)
  useEffect(() => {
    document.body.classList.toggle('product-detail-open', !!detailProduct);
    return () => document.body.classList.remove('product-detail-open');
  }, [detailProduct]);
  const sliderRef = useRef<HTMLDivElement>(null);
  const productGridRef = useRef<HTMLDivElement>(null);

  const carLabel = selectedModel
    ? `${selectedBrand} ${selectedModel}`
    : selectedBrand
      ? (isEn ? `All ${selectedBrand}` : `Semua ${selectedBrand}`)
      : '';
  const resetAll = () => {
    if (onResetFilters) onResetFilters();
    else { setSelectedCategory('Semua'); setSearchTerm(''); }
  };

  const scrollToCatalogGrid = () => {
    requestAnimationFrame(() => {
      productGridRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  };

  const handlePromoBannerClick = () => {
    resetAll();
    if (specialDeals.length > 0) {
      setSelectedCategory('Special Deals Parts');
    } else {
      setSelectedCondition?.('NOS');
    }
    scrollToCatalogGrid();
  };

  const handleExploreCatalogClick = () => {
    resetAll();
    scrollToCatalogGrid();
  };

  const handleOpenDetail = (p: Product) => {
    if (onOpenProduct) onOpenProduct(p);
    else window.location.assign(productPath(p));
  };

  const onProductLinkClick = (p: Product, e: React.MouseEvent) => {
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0 || !onOpenProduct) return;
    e.preventDefault();
    onOpenProduct(p);
  };

  const scrollSlider = (direction: 'left' | 'right') => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({
        left: direction === 'left' ? -240 : 240,
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    }
  };

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isMember || !onToggleLike) {
      onGuestWishlistAttempt?.();
      return;
    }
    onToggleLike(id);
  };

  const handleAddToCartFromDetail = () => {
    if (!detailProduct) return;
    onAddToCart(detailProduct, purchaseQty);
  };

  const getRelatedProducts = () => {
    if (!detailProduct) return [];
    // Tampilkan hingga 8 produk terkait (kategori sama atau produk lain jika kurang)
    const detailCatId = resolveCategoryId(detailProduct.category) ?? detailProduct.category;
    const sameCategory = (p: Product) => (resolveCategoryId(p.category) ?? p.category) === detailCatId;
    const sameCat = products.filter(p => sameCategory(p) && p.id !== detailProduct.id);
    const others = products.filter(p => !sameCategory(p) && p.id !== detailProduct.id);
    const combined = [...sameCat, ...others];
    return combined.slice(0, 8);
  };

  // ======== DETAIL VIEW ========
  if (detailProduct) {
    const dp = detailProduct;
    const allImages = dp.images && dp.images.length > 0 ? dp.images : [dp.image];
    const relatedProducts = getRelatedProducts();
    const discountedPrice = getUnitPrice(dp, false);

    return (
      <div className="pb-32 lg:pb-0">
        <div className="product-detail-motion bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 lg:p-8 shadow-sm">
          <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-slate-100 mb-6">
            <button onClick={onCloseDetail} className="btn-ghost flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <ArrowLeft className="w-4 h-4 text-brand" /> {isEn ? 'Catalog' : 'Katalog'}
            </button>
            <span className="text-slate-300 text-xs">/</span>
            <span className="text-[10px] text-slate-400 font-mono">{formatCategory(dp.category)}</span>
            <span className="text-slate-300 text-xs">/</span>
            <span className="text-[10px] text-slate-700 font-bold truncate max-w-[200px]">{dp.name}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-12">
            <div className="flex flex-col gap-3">
              <div className="w-full aspect-square bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden relative">
                <img key={activeImageIdx} src={allImages[activeImageIdx]} alt={dp.name} className="photo-change absolute inset-0 w-full h-full object-cover"
                  onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
                {dp.stock <= 0 && (
                  <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                    <span className="bg-white text-slate-800 font-bold px-4 py-2 rounded-lg text-sm">{isEn ? 'OUT OF STOCK' : 'STOK HABIS'}</span>
                  </div>
                )}
              </div>
              {allImages.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {allImages.map((img, idx) => (
                    <button key={idx} onClick={() => setActiveImageIdx(idx)}
                      aria-label={isEn ? `Photo ${idx + 1} of ${allImages.length}` : `Foto ${idx + 1} dari ${allImages.length}`} aria-pressed={activeImageIdx === idx}
                      className={`w-16 h-16 rounded-xl border-2 overflow-hidden shrink-0 transition-all duration-200 ${activeImageIdx === idx ? 'border-brand shadow-sm' : 'border-slate-200 hover:border-slate-300'}`}>
                      <img src={img} alt="" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-5">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className="text-[10px] bg-red-50 text-brand font-bold px-2 py-0.5 rounded-full border border-red-100">{formatCategory(dp.category)}</span>
                  <ConditionBadge condition={dp.condition} />
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">{dp.name}</h1>
                {hasRealPartNumber(dp.partNumber) && (
                  <p className="text-xs text-slate-400 font-mono mt-1">Part No: <span className="text-slate-700 font-semibold">{dp.partNumber}</span></p>
                )}
              </div>

              <div className="border-y border-slate-100 py-4">
                {dp.discountPercent > 0 ? (
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="price-original text-sm">{formatPrice(dp.price ?? 0)}</span>
                    <span className="price-current text-2xl">{formatPrice(discountedPrice ?? 0)}</span>
                    <span className="bg-red-500 text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
                      {isEn ? `${dp.discountPercent}% OFF` : `DISKON ${dp.discountPercent}%`}
                    </span>
                  </div>
                ) : (
                  <span className="price-current text-2xl">{formatPrice(dp.price ?? 0)}</span>
                )}
                {isEn && (
                  <p className="mt-1.5 text-[11px] font-mono text-slate-500">
                    Estimated USD (1 USD ≈ Rp {idrPerUsd.toLocaleString('id-ID')}) · Canonical price: Rp {(discountedPrice ?? 0).toLocaleString('id-ID')}
                  </p>
                )}
              </div>

              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h2 className="mb-3 text-sm font-bold text-slate-900">{isEn ? 'Vehicle fitment' : 'Kecocokan kendaraan'}</h2>
                <dl className="space-y-2 text-xs">
                  {[
                    ['Model', dp.compatibility],
                    [isEn ? 'Years' : 'Tahun', dp.fitmentYears],
                    [isEn ? 'Variant' : 'Varian', dp.fitmentVariant],
                  ].map(([label, value]) => (
                    <div key={label} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
                      <dt className="text-slate-600">{label}</dt>
                      <dd className="break-words font-medium text-slate-900">{value || (isEn ? 'Not specified' : 'Belum dicatat')}</dd>
                    </div>
                  ))}
                </dl>
                <a
                  href={whatsappLink(
                    isEn
                      ? `Hi NakulaGarage, will "${dp.name}"${hasRealPartNumber(dp.partNumber) ? ` (Part No: ${dp.partNumber})` : ''} fit my vehicle, and can you quote shipping?\n\nModel:\nYear:\nDestination Country:`
                      : `Halo NakulaGarage, apakah part "${dp.name}" cocok untuk kendaraan saya?\n\nModel:\nTahun:\nVarian:`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-700"
                >
                  <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {isEn ? 'Ask fitment / shipping quote on WhatsApp' : 'Tanya kecocokan via WhatsApp'}
                </a>
              </section>

              <div className="flex items-center gap-4">
                <span className="font-bold text-slate-800 text-sm">{isEn ? 'Qty' : 'Jumlah'}</span>
                <div className="flex items-center bg-slate-100 rounded-lg p-1 border border-slate-200">
                  <button type="button" aria-label={isEn ? 'Decrease quantity' : 'Kurangi jumlah'} onClick={() => setPurchaseQty(p => Math.max(1, p - 1))} disabled={dp.stock <= 0}
                    className="min-h-11 min-w-11 grid place-items-center hover:text-brand text-slate-500 transition cursor-pointer disabled:opacity-50"><Minus className="w-4 h-4" /></button>
                  <span className="w-10 text-center text-slate-800 font-bold font-mono text-sm">{purchaseQty}</span>
                  <button type="button" aria-label={isEn ? 'Increase quantity' : 'Tambah jumlah'} onClick={() => setPurchaseQty(p => Math.min(dp.stock, p + 1))} disabled={dp.stock <= 0}
                    className="min-h-11 min-w-11 grid place-items-center hover:text-brand text-slate-500 transition cursor-pointer disabled:opacity-50"><Plus className="w-4 h-4" /></button>
                </div>
                <span className={`text-xs font-mono ${dp.stock <= 5 ? 'text-brand font-bold' : 'text-slate-400'}`}>
                  <StockDot stock={dp.stock} /> {isEn ? `${dp.stock} in stock` : `Sisa ${dp.stock}`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button onClick={handleAddToCartFromDetail} disabled={dp.stock <= 0}
                  className="btn-primary min-h-11 py-3 text-xs tracking-wider disabled:bg-slate-100 disabled:hover:bg-slate-100 disabled:text-slate-400 disabled:border disabled:border-slate-200 disabled:shadow-none disabled:cursor-not-allowed">
                  {isEn ? 'Add to Cart' : 'Masukkan Keranjang'}
                </button>
                <button onClick={() => { if (dp.stock > 0) onBuyNow(dp, purchaseQty); }} disabled={dp.stock <= 0}
                  className="btn-secondary min-h-11 py-3 text-xs tracking-wider bg-slate-900 border-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-100 disabled:hover:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed">
                  {isEn ? 'Buy Now' : 'Beli Langsung'}
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <h2 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 mb-3">
                  <Star className="w-4 h-4 text-brand" /> {isEn ? 'Specifications' : 'Spesifikasi'}</h2>
                <div className="space-y-2 text-xs">
                  {[
                    ['Part Number', hasRealPartNumber(dp.partNumber) ? dp.partNumber : '-'],
                    [isEn ? 'Condition' : 'Kondisi', formatCondition(dp.condition)],
                    [isEn ? 'Weight' : 'Berat', dp.weight ? `${dp.weight} g` : '-'],
                    [isEn ? 'Dimensions' : 'Dimensi', dp.length && dp.width && dp.height ? `${dp.length} × ${dp.width} × ${dp.height} cm` : '-'],
                    [isEn ? 'Category' : 'Kategori', formatCategory(dp.category)],
                    [isEn ? 'Shipping' : 'Pengiriman', isEn ? 'Indonesia (2–5d) · Worldwide (3–14d via DHL/EMS)' : 'Indonesia (2–5 hari) · Ekspor (3–14 hari DHL/EMS)'],
                  ].map(([label, value], i) => (
                    <div key={i} className="flex justify-between gap-3 border-b border-slate-100 pb-1.5 last:border-0">
                      <span className="text-slate-400 shrink-0">{label}</span>
                      <span className="text-slate-800 font-semibold text-right break-words min-w-0">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100">
            <h2 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 mb-3">
              <Package className="w-4 h-4 text-brand" /> {isEn ? 'Description' : 'Deskripsi'}
            </h2>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-slate-600 text-sm leading-relaxed whitespace-pre-line">
              {dp.description || (isEn ? 'No description provided for this part.' : 'Tidak ada deskripsi untuk produk ini.')}
            </div>
          </div>

          <ProductReviewsSection productId={dp.id} isMember={isMember} />

          {relatedProducts.length > 0 && (
            <div className="mt-8 pt-6 border-t border-slate-100">
              <h2 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-4">
                {isEn ? 'Related Parts' : 'Produk Terkait Lainnya'}
              </h2>
              <div className="flex gap-3 overflow-x-auto pb-4 snap-x scrollbar-hide">
                {relatedProducts.map((rp) => (
                  <div key={rp.id} onClick={() => handleOpenDetail(rp)}
                    className="product-choice w-40 shrink-0 snap-start border border-slate-200 rounded-xl overflow-hidden hover:border-red-200 transition cursor-pointer group bg-white shadow-sm">
                    <div className="w-full shrink-0 aspect-square bg-slate-50 relative overflow-hidden">
                      <img src={rp.image} alt={rp.name} loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
                      {rp.discountPercent > 0 && (
                        <span className="absolute top-2 left-2 rounded-md bg-brand px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                          -{rp.discountPercent}%
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <span className="text-[9px] font-mono text-slate-400 uppercase">{formatCategory(rp.category)}</span>
                      <h3 className="font-bold text-slate-800 text-xs line-clamp-1 group-hover:text-brand transition mt-0.5"><a href={productPath(rp)} onClick={e => onProductLinkClick(rp, e)}>{rp.name}</a></h3>
                      {rp.discountPercent > 0 ? (
                        <div className="mt-1 flex flex-wrap items-baseline gap-1">
                          <p className="price-current text-xs font-extrabold">{formatPrice(getUnitPrice(rp, false))}</p>
                          <p className="price-original text-[10px]">{formatPrice(rp.price ?? 0)}</p>
                        </div>
                      ) : (
                        <p className="price-current text-xs font-extrabold mt-1">{formatPrice(rp.price ?? 0)}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bar beli menempel di bawah layar — hanya di HP/tablet, rapat di atas navigasi bawah */}
        <div className="lg:hidden fixed left-0 right-0 bottom-mobile-bar md:bottom-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 shadow-[0_-6px_20px_rgba(15,23,42,0.08)] px-3 py-2.5">
          <div className="flex items-center gap-2 max-w-xl mx-auto">
            <div className="min-w-0">
              {dp.discountPercent > 0 && (
                <p className="text-[10px] text-slate-400 line-through leading-none">{formatPrice(dp.price ?? 0)}</p>
              )}
              <p className="price-current text-sm leading-tight truncate">{formatPrice(discountedPrice ?? 0)}</p>
              <p className={`text-[10px] font-mono leading-tight ${dp.stock <= 5 ? 'text-brand font-bold' : 'text-slate-400'}`}>
                {dp.stock > 0 ? (isEn ? `${dp.stock} left` : `Sisa ${dp.stock}`) : (isEn ? 'Out of stock' : 'Stok habis')}
              </p>
            </div>
            <div className="ml-auto flex gap-2 shrink-0">
              <button onClick={handleAddToCartFromDetail} disabled={dp.stock <= 0}
                className="btn-primary min-h-10 px-3.5 text-xs disabled:bg-slate-100 disabled:hover:bg-slate-100 disabled:text-slate-400 disabled:border disabled:border-slate-200 disabled:shadow-none disabled:cursor-not-allowed">
                {isEn ? '+ Cart' : '+ Keranjang'}
              </button>
              <button onClick={() => { if (dp.stock > 0) onBuyNow(dp, purchaseQty); }} disabled={dp.stock <= 0}
                className="btn-secondary min-h-10 px-4 text-xs bg-slate-900 border-slate-900 text-white hover:bg-slate-800 rounded-lg disabled:bg-slate-100 disabled:hover:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed">
                {isEn ? 'Buy' : 'Beli'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ======== CATALOG VIEW ========
  return (
    <div className="animate-fade-in">
      {!isWishlistView && (
        <section
          aria-label="Pengenalan katalog suku cadang"
          className="mb-3.5 sm:mb-5 grid overflow-hidden rounded-2xl border border-[#ded9cd] bg-[#f3f0e8] lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.9fr)]"
        >
          {/* Kolom Kiri: Tipografi Utama */}
          <div className="flex flex-col justify-center px-5 py-5 sm:px-9 sm:py-9 lg:px-11 lg:py-10">
            <motion.p
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-brand"
            >
              NakulaGarage
            </motion.p>

            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.05, ease: 'easeOut' }}
              className="mt-3 text-3xl font-extrabold leading-[1.12] tracking-tight text-ink sm:text-4xl lg:text-[2.6rem]"
            >
              {isEn ? 'Automotive spare parts' : 'Suku cadang mobil'}
              <span className="block text-brand">
                {isEn ? 'from engine to body.' : 'dari mesin sampai bodi.'}
              </span>
            </motion.h1>

            <motion.p
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.1, ease: 'easeOut' }}
              className="mt-3.5 max-w-xl text-sm leading-relaxed text-slate-700 sm:text-[15px]"
            >
              {isEn
                ? 'New, NOS, and curated used parts for Toyota, Honda, Daihatsu, Suzuki, Mitsubishi, Nissan, and European cars. Every listing displays condition and real photos, with OEM part numbers where available — shipped across Indonesia and worldwide.'
                : 'Tersedia part baru, NOS, dan copotan untuk Toyota, Honda, Daihatsu, Suzuki, Mitsubishi, Nissan, sampai mobil Eropa. Tiap produk mencantumkan kondisi, foto asli, serta part number OEM jika tersedia.'}
            </motion.p>
          </div>

          {/* Kolom Kanan: Panel Tipografi Stok Katalog */}
          <div
            className="relative flex flex-col justify-between gap-4 sm:gap-6 border-t border-white/10 bg-ink px-5 py-5 text-white sm:px-8 sm:py-8 lg:border-t-0 lg:border-l"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.08) 1px, transparent 0)',
              backgroundSize: '20px 20px',
            }}
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-brand" aria-hidden="true" />

            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/55">
                {isEn ? 'What we carry' : 'Stok yang kami jual'}
              </p>
              <HeroStockRotator reduceMotion={reduceMotion} />
            </div>

            <div className="border-t border-white/12 pt-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="font-mono text-base font-bold text-white sm:text-lg">18</p>
                  <p className="mt-0.5 text-[11px] text-white/60">{isEn ? 'Car makes' : 'Merek mobil'}</p>
                </div>
                <div>
                  <p className="font-mono text-base font-bold text-white sm:text-lg">13</p>
                  <p className="mt-0.5 text-[11px] text-white/60">{isEn ? 'Part categories' : 'Kategori part'}</p>
                </div>
                <div>
                  <p className="font-mono text-base font-bold text-brand-border sm:text-lg">{isEn ? 'Global' : 'Kurir'}</p>
                  <p className="mt-0.5 text-[11px] text-white/60">{isEn ? 'ID & worldwide' : 'Reguler & kargo'}</p>
                </div>
              </div>
              <p className="mt-4 text-[11px] font-mono text-white/55">
                {isEn ? 'Genuine new, NOS, and serviceable used parts.' : 'Barang baru, NOS, dan copotan layak pakai.'}
              </p>
            </div>
          </div>
        </section>
      )}

      {!isWishlistView && (
        <>
          <EditorialBanners
            maxDiscount={specialDeals.reduce((max, p) => Math.max(max, p.discountPercent || 0), 0)}
            onSelectPromo={handlePromoBannerClick}
            onExploreCatalog={handleExploreCatalogClick}
          />
          <ValuePropositionStrip />
        </>
      )}

      {/* Search Bar (mobile pakai SearchBar live suggestion; wishlist pakai filter lokal) */}
      {isWishlistView ? (
        <div className="relative mb-4 sm:mb-6">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          <input
            type="search"
            enterKeyHint="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari di wishlist"
            aria-label="Cari di wishlist"
            className="w-full pl-12 pr-12 py-3.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-border focus:border-brand transition-colors"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <SearchBar
          variant="catalog"
          value={searchTerm}
          onChange={setSearchTerm}
          onSubmitQuery={setSearchTerm}
          onSelectProduct={(p) => onOpenProduct?.({ id: p.id, slug: p.slug ?? undefined, name: p.name })}
          placeholder={isEn ? 'Search part name or OEM code' : 'Cari nama part atau kode OEM'}
          ariaLabel={isEn ? 'Search spare parts' : 'Cari suku cadang'}
          className="mb-4 sm:mb-6 md:hidden"
        />
      )}

      {/* Active Filter Indicator */}
      {(selectedCategory !== 'Semua' || selectedBrand) && (
        <div className="flex flex-wrap items-center gap-1.5 mb-6 bg-brand-tint border border-brand-border rounded-lg px-3 py-2 min-w-0">
          <span className="text-xs text-brand font-semibold shrink-0 mr-1">{isEn ? 'Active filters' : 'Filter aktif'}</span>
          {selectedBrand && <FilterChip label={carLabel} onRemove={() => onSelectCar?.('', '')} />}
          {selectedCategory !== 'Semua' && <FilterChip label={formatCategory(selectedCategory)} onRemove={() => setSelectedCategory('Semua')} />}
          <button onClick={resetAll} className="ml-auto shrink-0 text-[10px] text-slate-500 hover:text-brand underline font-bold cursor-pointer py-1">
            Reset
          </button>
        </div>
      )}

      {/* Popular Models Slider */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold tracking-tight text-ink">{isEn ? 'Popular models' : 'Model populer'}</h2>
          <div className="hidden sm:flex gap-1">
            <button onClick={() => scrollSlider('left')} aria-label={isEn ? 'Scroll models left' : 'Geser model ke kiri'} className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-100 transition cursor-pointer">
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <button onClick={() => scrollSlider('right')} aria-label={isEn ? 'Scroll models right' : 'Geser model ke kanan'} className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-100 transition cursor-pointer">
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>
          </div>
        </div>
        <div ref={sliderRef} className="flex gap-2 sm:gap-3 overflow-x-auto scroll-smooth pb-1 scrollbar-none snap-x -mx-4 px-4 sm:mx-0 sm:px-0">
          {popularModels.map((t) => {
            const active = selectedBrand === t.brand && selectedModel === t.model;
            return (
            <button key={t.name} onClick={() => { setSearchTerm(''); onSelectCar?.(t.brand, t.model); }}
              aria-pressed={active}
              className={`button-feedback flex flex-col items-center gap-2 min-w-[108px] sm:min-w-[130px] p-2.5 sm:p-3 bg-white border rounded-xl hover:border-brand-border cursor-pointer group shrink-0 snap-start ${active ? 'border-brand ring-1 ring-brand-border' : 'border-slate-200'}`}>
              <div className="w-24 h-16 sm:w-28 sm:h-[4.75rem] rounded-lg overflow-hidden bg-slate-100 border border-slate-100 group-hover:border-brand transition">
                <img src={modelPhotoSrc(t.photo)} alt={t.name} loading="lazy" decoding="async" width={250} height={167}
                  title={MODEL_PHOTOS[t.photo] ? `Foto: ${MODEL_PHOTOS[t.photo].author} (${MODEL_PHOTOS[t.photo].license})` : undefined}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
              </div>
              <span className="text-xs font-semibold text-slate-700 text-center leading-tight">{t.name}</span>
            </button>
            );
          })}
        </div>
        <PhotoCredits />
      </div>

      {/* Special Deals Section */}
      {specialDeals.length > 0 && selectedCategory !== 'Special Deals Parts' && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold tracking-tight text-ink flex items-center gap-2">
              {isEn ? 'Special deals' : 'Penawaran spesial'} <span className="text-[10px] font-mono text-slate-400 font-normal">({specialDeals.length})</span>
            </h2>
            <button onClick={() => setSelectedCategory('Special Deals Parts')} className="text-[10px] text-brand font-bold hover:underline cursor-pointer">
              {isEn ? 'View All' : 'Lihat Semua'}
            </button>
          </div>
          <div className="flex gap-2 sm:gap-3 overflow-x-auto pb-1 snap-x scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
            {specialDeals.map((p) => (
              <div key={p.id} onClick={() => handleOpenDetail(p)}
                className="product-choice min-w-[140px] max-w-[140px] sm:min-w-[150px] sm:max-w-[150px] bg-white border border-red-100 rounded-xl overflow-hidden cursor-pointer group shrink-0 snap-start">
                <div className="w-full shrink-0 aspect-square bg-slate-50 relative overflow-hidden">
                  <img src={p.image} alt={p.name} loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
                  <span className="absolute top-1.5 left-1.5 badge-discount">-{p.discountPercent}%</span>
                </div>
                <div className="p-2.5">
                  <h3 className="font-bold text-slate-800 text-[11px] line-clamp-2 leading-snug h-7"><a href={productPath(p)} onClick={e => onProductLinkClick(p, e)}>{p.name}</a></h3>
                  <p className="price-original text-[10px]">{formatPrice(p.price ?? 0)}</p>
                  <p className="price-current text-xs">{formatPrice(getUnitPrice(p, false))}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Catalog Grid Header & Sort/Filter Controls */}
      <div id="daftar-produk" ref={productGridRef} className="scroll-mt-28 sm:scroll-mt-32 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-slate-200 pb-3">
        <div className="flex items-center justify-between gap-3 min-w-0">
          {isWishlistView ? (
            <h1 className="text-lg font-bold tracking-tight text-ink flex items-center gap-2 min-w-0">
              <Package className="w-4 h-4 text-brand shrink-0" />
              <span className="truncate">Wishlist</span>
              <span className="text-[10px] font-mono text-slate-400 font-normal shrink-0">({counts.total})</span>
            </h1>
          ) : (
            <h2 className="text-lg font-bold tracking-tight text-ink flex items-center gap-2 min-w-0">
              <Package className="w-4 h-4 text-brand shrink-0" />
              <span className="truncate">
                {carLabel || (selectedCategory === 'Semua' ? (isEn ? 'All spare parts' : 'Semua suku cadang') : formatCategory(selectedCategory))}
              </span>
              <span className="text-[10px] font-mono text-slate-400 font-normal shrink-0">({counts.total})</span>
            </h2>
          )}
          {(selectedCategory !== 'Semua' || searchTerm || selectedBrand || selectedCondition || onlyInStock || catalogSort !== 'newest') && (
            <button onClick={resetAll} className="text-[10px] text-brand font-bold hover:underline cursor-pointer shrink-0 py-1 sm:hidden">
              {isEn ? 'Reset Filters' : 'Reset Filter'}
            </button>
          )}
        </div>
        {setSelectedCondition && setOnlyInStock && setCatalogSort && (
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 text-xs">
            <div className="grid grid-cols-4 sm:inline-flex items-center gap-1" role="group" aria-label={isEn ? 'Filter by condition' : 'Filter kondisi barang'}>
              {([
                ['', isEn ? 'All' : 'Semua'],
                ['New', isEn ? 'New' : 'Baru'],
                ['NOS', 'NOS'],
                ['Used', isEn ? 'Used' : 'Bekas'],
              ] as const).map(([val, label]) => (
                <button
                  key={val || 'all'}
                  type="button"
                  aria-pressed={selectedCondition === val}
                  onClick={() => setSelectedCondition(val)}
                  className={`h-9 rounded-lg border px-2.5 sm:px-3 text-xs font-semibold leading-none transition-colors cursor-pointer ${
                    selectedCondition === val
                      ? 'border-brand bg-brand text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <label className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold leading-none transition-colors cursor-pointer select-none ${
                onlyInStock
                  ? 'border-brand bg-brand-tint text-brand'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
              }`}>
                <input
                  type="checkbox"
                  checked={onlyInStock}
                  onChange={e => setOnlyInStock(e.target.checked)}
                  className="size-3.5 rounded accent-brand cursor-pointer"
                />
                <span>Ready stock</span>
              </label>
              <CatalogSortMenu value={catalogSort} onChange={setCatalogSort} />
              {(selectedCategory !== 'Semua' || searchTerm || selectedBrand || selectedCondition || onlyInStock || catalogSort !== 'newest') && (
                <button onClick={resetAll} className="hidden sm:inline-flex h-9 items-center px-1.5 text-xs text-brand font-bold hover:underline cursor-pointer">
                  Reset
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-4">
        {products.length === 0 ? (
          <div className="col-span-full bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center">
            <AlertCircle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-ink">
              {isWishlistView && !wishlistIds.length
                ? (isEn ? 'Your wishlist is empty' : 'Wishlist masih kosong')
                : (isEn ? 'No spare parts found' : 'Tidak ada produk ditemukan')}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {isWishlistView && !wishlistIds.length
                ? (isEn ? 'Tap the heart icon on any part to save it here.' : 'Ketuk ikon hati pada produk untuk menyimpannya di sini.')
                : selectedBrand
                ? (isEn
                    ? `No parts listed yet for ${carLabel.replace(/^(All|Semua) /, '')}. Try another model or message us for a part request.`
                    : `Belum ada part untuk ${carLabel.replace(/^(All|Semua) /, '')}. Coba model lain atau chat admin untuk pesan part.`)
                : (isEn ? 'Try adjusting your search keywords or category filter.' : 'Coba ubah kata kunci atau filter kategori')}
            </p>
            {(selectedCategory !== 'Semua' || searchTerm || selectedBrand) && (
              <button onClick={resetAll} className="btn-secondary mt-4 px-4 py-2 text-xs">
                {isEn ? 'Clear filters' : 'Hapus filter'}
              </button>
            )}
          </div>
        ) : (
          products.map((p, index) => (
            <ProductCard
              key={p.id}
              product={p}
              index={index}
              isFav={wishlistIds.includes(p.id)}
              reduceMotion={reduceMotion}
              onOpenDetail={handleOpenDetail}
              onProductLinkClick={onProductLinkClick}
              onToggleFavorite={toggleFavorite}
              onAddToCart={onAddToCart}
            />
          ))
        )}
      </div>
      {counts.pages > 1 && (
        <nav aria-label={isEn ? 'Catalog pagination' : 'Halaman katalog'} className="flex items-center justify-center gap-4 mt-6">
          {[counts.page - 1, counts.page, counts.page + 1].filter(n => n >= 1 && n <= counts.pages).map(n =>
            n === counts.page ? <span key={n} aria-current="page">{n} / {counts.pages}</span>
            : pageUrl && !onPage ? <a key={n} className="btn-secondary px-3 py-2" href={pageUrl(n) + '#daftar-produk'}>{n < counts.page ? (isEn ? 'Previous' : 'Sebelumnya') : (isEn ? 'Next' : 'Berikutnya')}</a>
            : <button key={n} className="btn-secondary px-3 py-2" onClick={() => { onPage?.(n); productGridRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); }}>{n < counts.page ? (isEn ? 'Previous' : 'Sebelumnya') : (isEn ? 'Next' : 'Berikutnya')}</button>
          )}
        </nav>
      )}
      {!isWishlistView && (
        <>
          <PartRequestSection defaultBrand={selectedBrand} defaultModel={selectedModel} defaultPartName={searchTerm} />
          <CatalogPoliciesBar onOpenPolicy={onOpenPolicy} onOpenFaq={onOpenFaq} />
        </>
      )}
    </div>
  );
}

function ProductReviewsSection({ productId, isMember }: { productId: string; isMember: boolean }) {
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [avg, setAvg] = useState(0);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = (signal?: AbortSignal) => {
    setLoading(true);
    void fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, { signal })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (signal?.aborted || !data) return;
        setReviews(Array.isArray(data.items) ? data.items : []);
        setAvg(Number(data.averageRating) || 0);
      })
      .catch(() => {})
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [productId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, title, content }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Gagal menyimpan ulasan.' });
        return;
      }
      setTitle('');
      setContent('');
      setFeedback({ type: 'ok', text: 'Ulasan Anda berhasil disimpan.' });
      load();
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-8 pt-6 border-t border-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
          <Star className="w-4 h-4 text-brand" /> Ulasan Pembeli ({reviews.length})
        </h2>
        {reviews.length > 0 && (
          <span className="text-xs font-mono font-bold text-slate-700">Rata-rata {avg.toFixed(1)} / 5.0</span>
        )}
      </div>

      {isMember ? (
        <form onSubmit={handleSubmit} className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
          <div className="flex items-center gap-1">
            <span className="font-semibold text-slate-700 mr-1">Rating:</span>
            {[1, 2, 3, 4, 5].map(n => (
              <button
                key={n}
                type="button"
                aria-label={`${n} bintang`}
                aria-pressed={n === rating}
                onClick={() => setRating(n)}
                className="min-h-11 min-w-11 grid place-items-center cursor-pointer rounded-lg hover:bg-white"
              >
                <Star className={`w-5 h-5 ${n <= rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`} />
              </button>
            ))}
          </div>
          <input
            type="text"
            aria-label="Judul ulasan"
            maxLength={255}
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Judul singkat (opsional)"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-800 focus:border-brand focus:outline-none"
          />
          <textarea
            rows={2}
            aria-label="Isi ulasan produk"
            required
            minLength={5}
            maxLength={2000}
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder="Bagikan pengalaman pemasangan atau kualitas part ini..."
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-800 focus:border-brand focus:outline-none"
          />
          {feedback && (
            <p role={feedback.type === 'err' ? 'alert' : 'status'} className={`font-semibold ${feedback.type === 'err' ? 'text-red-700' : 'text-emerald-700'}`}>
              {feedback.text}
            </p>
          )}
          <button type="submit" disabled={submitting} className="btn-primary px-4 py-2 text-xs disabled:opacity-60">
            {submitting ? 'Menyimpan...' : 'Kirim Ulasan'}
          </button>
        </form>
      ) : (
        <p className="mb-4 text-xs text-slate-500">Masuk ke akun member untuk menulis ulasan produk.</p>
      )}

      {loading ? (
        <p className="text-xs text-slate-400">Memuat ulasan...</p>
      ) : reviews.length === 0 ? (
        <p className="text-xs text-slate-500">Belum ada ulasan untuk suku cadang ini.</p>
      ) : (
        <div className="space-y-3">
          {reviews.map(r => (
            <article key={r.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{r.authorName}</span>
                  {r.isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                      <CheckCircle className="w-3 h-3" /> Pembeli Terverifikasi
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] text-slate-400">{new Date(r.createdAt).toLocaleDateString('id-ID')}</span>
              </div>
              <div className="mt-1 flex items-center gap-0.5" aria-label={`Rating ${r.rating} dari 5`}>
                {[1, 2, 3, 4, 5].map(n => (
                  <Star key={n} className={`w-3.5 h-3.5 ${n <= r.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-200'}`} />
                ))}
              </div>
              {r.title && <p className="mt-1.5 font-bold text-slate-800">{r.title}</p>}
              <p className="mt-1 text-slate-600 leading-relaxed whitespace-pre-line">{r.content}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function PartRequestSection({ defaultBrand, defaultModel, defaultPartName }: { defaultBrand: string; defaultModel: string; defaultPartName: string }) {
  const { isEn } = useLocale();
  const [open, setOpen] = useState(false);
  const [partName, setPartName] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const toggleOpen = () => {
    if (!open) {
      if (!brand && defaultBrand) setBrand(defaultBrand);
      if (!model && defaultModel) setModel(defaultModel);
      if (!partName && defaultPartName) setPartName(defaultPartName);
    }
    setOpen(v => !v);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setStatus(null);
    try {
      const res = await fetch('/api/part-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partName, brand, model, contactInfo, notes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: 'err', text: data.error || 'Gagal mengirim permintaan part.' });
        return;
      }
      setPartName('');
      setNotes('');
      setStatus({ type: 'ok', text: 'Permintaan part diterima. Tim NakulaGarage akan menghubungi Anda saat stok tersedia.' });
    } catch {
      setStatus({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="mt-10 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink">
            {isEn ? "Can't find the part you need?" : 'Tidak menemukan suku cadang yang dicari?'}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {isEn
              ? 'Send us the OEM part number or part name and we will source it for you.'
              : 'Tulis nomor part atau nama barangnya, nanti kami bantu carikan stoknya.'}
          </p>
        </div>
        <button type="button" onClick={toggleOpen} className="btn-secondary min-h-11 px-4 text-xs shrink-0">
          {open ? (isEn ? 'Close Form' : 'Tutup Form') : (isEn ? 'Request a Part' : 'Request / Titip Cari Part')}
        </button>
      </div>
      {open && (
        <form onSubmit={handleSubmit} className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <input required aria-label={isEn ? 'Part name or OEM Part Number' : 'Nama part atau Part Number OEM'} maxLength={255} value={partName} onChange={e => setPartName(e.target.value)} placeholder={isEn ? 'Part name or OEM Part Number *' : 'Nama part atau Part Number OEM *'}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 focus:border-brand focus:outline-none sm:col-span-2" />
          <input required aria-label={isEn ? 'Vehicle make' : 'Merek mobil'} maxLength={100} value={brand} onChange={e => setBrand(e.target.value)} placeholder={isEn ? 'Vehicle make (e.g. Toyota, Honda) *' : 'Merek mobil (mis. Toyota, Honda) *'}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 focus:border-brand focus:outline-none" />
          <input required aria-label={isEn ? 'Model and year' : 'Model dan tahun mobil'} maxLength={100} value={model} onChange={e => setModel(e.target.value)} placeholder={isEn ? 'Model / Year (e.g. Corolla KE70 1981 / FJ40) *' : 'Model / Tahun (mis. Avanza 2018 / Civic FD) *'}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 focus:border-brand focus:outline-none" />
          <input required aria-label={isEn ? 'WhatsApp number or Email' : 'Nomor WhatsApp atau Email'} maxLength={255} value={contactInfo} onChange={e => setContactInfo(e.target.value)} placeholder={isEn ? 'WhatsApp number (with country code) or Email *' : 'No. WhatsApp atau Email *'}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 focus:border-brand focus:outline-none sm:col-span-2" />
          <textarea rows={2} aria-label={isEn ? 'Condition notes' : 'Catatan kondisi suku cadang'} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} placeholder={isEn ? 'Preferred condition (New/NOS/Used), engine code, destination country, etc.' : 'Catatan kondisi yang diinginkan (Baru/NOS/Bekas, kode mesin, dll.)'}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-800 focus:border-brand focus:outline-none sm:col-span-2" />
          <p className="text-[11px] text-slate-500 sm:col-span-2">
            {isEn
              ? 'Your contact info is strictly used to reply about part availability under Indonesia PDP Law.'
              : 'Kontak hanya digunakan untuk mengabari ketersediaan suku cadang yang Anda minta sesuai perlindungan data pribadi (UU PDP).'}
          </p>
          {status && (
            <p role={status.type === 'err' ? 'alert' : 'status'} className={`font-semibold sm:col-span-2 ${status.type === 'err' ? 'text-red-700' : 'text-emerald-700'}`}>
              {status.text}
            </p>
          )}
          <div className="sm:col-span-2">
            <button type="submit" disabled={sending} className="btn-primary min-h-11 px-5 text-xs inline-flex items-center gap-2 disabled:opacity-60">
              <Send className="w-3.5 h-3.5" /> {sending ? (isEn ? 'Sending...' : 'Mengirim...') : (isEn ? 'Submit Part Request' : 'Kirim Permintaan Part')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

const POLICY_CARD_META: Array<{ id: PolicyTabId; icon: typeof Truck; label: string; en: string }> = [
  { id: 'shipping', icon: Truck, label: 'Pengiriman (ID & Global)', en: 'Shipping (ID & Global)' },
  { id: 'returns', icon: RotateCcw, label: 'Garansi & Retur', en: 'Warranty & Returns' },
  { id: 'privacy', icon: ShieldCheck, label: 'Privasi Data (UU PDP)', en: 'Privacy Policy' },
];

function CatalogPoliciesBar({
  onOpenPolicy,
  onOpenFaq,
}: {
  onOpenPolicy?: (tab: PolicyTabId) => void;
  onOpenFaq?: () => void;
}) {
  const { isEn } = useLocale();
  return (
    <section
      id="kebijakan-toko"
      aria-label={isEn ? 'Store policies and FAQ shortcuts' : 'Pintasan kebijakan dan FAQ toko'}
      className="mt-5 rounded-xl border border-[#e5e0d4] bg-white px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 scroll-mt-28"
    >
      <div className="flex flex-wrap items-center gap-2">
        {POLICY_CARD_META.map(({ id, icon: Icon, label, en }) => (
          <button
            key={id}
            type="button"
            onClick={() => onOpenPolicy?.(id)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#e5e0d4] bg-[#faf9f5] hover:border-brand-border hover:bg-brand-tint hover:text-brand px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            <Icon className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
            <span>{isEn ? en : label}</span>
          </button>
        ))}
      </div>
      {onOpenFaq && (
        <button
          type="button"
          onClick={onOpenFaq}
          className="inline-flex min-h-9 items-center gap-1.5 self-start sm:self-auto text-xs font-bold text-brand hover:text-brand-hover cursor-pointer shrink-0"
        >
          <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{isEn ? 'View FAQ & Help' : 'Buka FAQ & Bantuan'}</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

const SORT_OPTIONS = [
  { value: 'newest', label: 'Terbaru', en: 'Newest' },
  { value: 'price_asc', label: 'Harga Termurah', en: 'Price: Low to High' },
  { value: 'price_desc', label: 'Harga Termahal', en: 'Price: High to Low' },
  { value: 'discount_desc', label: 'Diskon Terbesar', en: 'Biggest Discount' },
] as const;

type CatalogSortValue = (typeof SORT_OPTIONS)[number]['value'];

function CatalogSortMenu({ value, onChange }: { value: CatalogSortValue; onChange: (val: CatalogSortValue) => void }) {
  const { isEn } = useLocale();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = SORT_OPTIONS.find(o => o.value === value) ?? SORT_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={isEn ? 'Sort products' : 'Urutkan produk'}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
        className={`inline-flex h-9 items-center justify-between gap-2 rounded-lg border px-3 text-xs font-semibold leading-none transition-colors cursor-pointer ${
          open || value !== 'newest'
            ? 'border-brand bg-brand-tint text-brand'
            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
        }`}
      >
        <span>{isEn ? current.en : current.label}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={isEn ? 'Sort products' : 'Urutkan produk'}
          className="absolute right-0 top-full mt-1.5 z-30 min-w-[11rem] rounded-xl border border-slate-200 bg-white p-1 shadow-lg animate-scale-in"
        >
          {SORT_OPTIONS.map(option => {
            const selected = option.value === value;
            return (
              <li key={option.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => { onChange(option.value); setOpen(false); }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                    selected ? 'bg-brand-tint text-brand' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{isEn ? option.en : option.label}</span>
                  {selected && <CheckCircle className="w-3.5 h-3.5 shrink-0 text-brand" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 bg-white border border-red-200 text-slate-700 text-[10px] font-mono font-semibold rounded-full pl-2.5 pr-1 py-0.5 max-w-full">
      <span className="truncate">{label}</span>
      <button onClick={onRemove} aria-label={`Hapus filter ${label}`} className="p-1 rounded-full text-slate-400 hover:text-brand hover:bg-red-50 cursor-pointer">
        <X className="w-3 h-3" />
      </button>
    </span>
  );
}

/** Kredit foto Popular Models (wajib untuk lisensi CC BY / CC BY-SA). */
function PhotoCredits() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="text-[10px] text-slate-400 hover:text-slate-600 underline underline-offset-2 cursor-pointer"
      >
        {open ? 'Tutup kredit foto' : 'Kredit foto'}
      </button>
      {open && (
        <ul className="feature-enter mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-[10px] text-slate-500 bg-white border border-slate-200 rounded-lg p-3">
          {Object.values(MODEL_PHOTOS).map((c) => (
            <li key={c.source} className="break-words">
              <a href={c.source} target="_blank" rel="noopener noreferrer" className="hover:text-brand underline underline-offset-2">{c.file}</a>
              {' '}oleh {c.author},{' '}
              {c.licenseUrl
                ? <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer" className="hover:text-brand underline underline-offset-2">{c.license}</a>
                : c.license}
              , via Wikimedia Commons
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
