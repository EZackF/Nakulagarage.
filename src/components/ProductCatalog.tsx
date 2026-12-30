import { productPath } from '../lib/product-url';
import React, { useRef, useState, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Package, ArrowLeft, Plus, Minus, Heart, ChevronLeft, ChevronRight, CheckCircle,
  Search, Star, AlertCircle, Grid3x3, MessageSquare, X,
} from 'lucide-react';
import { Product } from '../types';
import { MODEL_PHOTOS, modelPhotoSrc } from '../data/modelPhotos';
import { resolveCategoryId } from '../lib/categoryFilter';
import { whatsappLink } from '../lib/whatsapp';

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
  /** Callback to open category panel from search bar */
  onOpenCategory?: () => void;
  onCloseDetail: () => void;
  /** Wishlist IDs managed by App.tsx */
  wishlistIds?: string[];
  /** Toggle a product in the wishlist */
  onToggleLike?: (id: string) => void;
  /** When true, only show liked products */
  isWishlistView?: boolean;
  /** Filter merek & model mobil (dikelola App.tsx) */
  selectedBrand?: string;
  selectedModel?: string;
  onSelectCar?: (brand: string, model: string) => void;
  onResetFilters?: () => void;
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

export default function ProductCatalog({
  products, counts, specialDeals = [], pageUrl, onPage, onAddToCart, onBuyNow,
  searchTerm, setSearchTerm,
  selectedCategory, setSelectedCategory,
  isAdmin = false,
  isMember = false,
  isWishlistView = false,
  wishlistIds = [],
  onToggleLike,
  onOpenCategory,
  onCloseDetail,
  selectedBrand = '',
  selectedModel = '',
  onSelectCar,
  onResetFilters,
}: ProductCatalogProps) {
  const reduceMotion = useReducedMotion();
  const detailProduct = products.find(p => p.id === document.getElementById('root')?.dataset.product);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [purchaseQty, setPurchaseQty] = useState(1);
  const [pendingCartItem, setPendingCartItem] = useState<{
    product: Product;
    quantity: number;
    action: 'cart' | 'buyNow';
  } | null>(null);
  const cartDialogRef = useRef<HTMLDivElement>(null);
  const cancelCartRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  // Sembunyikan tombol WhatsApp melayang saat halaman detail dibuka (di HP ia menutupi bar beli)
  useEffect(() => {
    document.body.classList.toggle('product-detail-open', !!detailProduct);
    return () => document.body.classList.remove('product-detail-open');
  }, [detailProduct]);
  const sliderRef = useRef<HTMLDivElement>(null);
  const productGridRef = useRef<HTMLDivElement>(null);

  const requestCartConfirmation = (product: Product, quantity: number, action: 'cart' | 'buyNow' = 'cart') => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPendingCartItem({ product, quantity, action });
  };

  const closeCartConfirmation = () => {
    setPendingCartItem(null);
    requestAnimationFrame(() => returnFocusRef.current?.focus());
  };

  const confirmCartAction = () => {
    if (!pendingCartItem) return;
    if (pendingCartItem.action === 'buyNow') onBuyNow(pendingCartItem.product, pendingCartItem.quantity);
    else onAddToCart(pendingCartItem.product, pendingCartItem.quantity);
    closeCartConfirmation();
  };

  useEffect(() => {
    if (!pendingCartItem) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelCartRef.current?.focus();

    const handleDialogKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeCartConfirmation();
        return;
      }
      if (event.key !== 'Tab' || !cartDialogRef.current) return;
      const focusable = [...cartDialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleDialogKeydown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleDialogKeydown);
    };
  }, [pendingCartItem]);

  const renderCartConfirmation = () => (
    <AnimatePresence>
      {pendingCartItem && (
        <motion.div
          key="cart-confirm-backdrop"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[3px] sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.18, ease: 'easeOut' }}
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeCartConfirmation(); }}
        >
          <motion.div
            ref={cartDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-confirm-title"
            aria-describedby="cart-confirm-description"
            data-lenis-prevent
            className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] rounded-2xl border border-white/70 bg-white shadow-[0_24px_80px_-24px_rgba(15,23,42,.5)]"
            initial={{ opacity: 0, y: reduceMotion ? 0 : 18, scale: reduceMotion ? 1 : 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : 10, scale: reduceMotion ? 1 : 0.98 }}
            transition={reduceMotion ? { duration: 0.1 } : { type: 'spring', stiffness: 360, damping: 30, mass: 0.8 }}
          >
            <div className="flex items-start gap-3.5 p-5 sm:p-6">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand">
                <CheckCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="cart-confirm-title" className="text-base font-bold tracking-tight text-slate-900">
                  {pendingCartItem.action === 'buyNow' ? 'Lanjutkan ke keranjang?' : 'Masukkan ke keranjang?'}
                </h2>
                <p id="cart-confirm-description" className="mt-1 text-sm leading-relaxed text-slate-600">
                  Periksa barang dan jumlahnya sebelum ditambahkan.
                </p>
              </div>
              <button type="button" onClick={closeCartConfirmation} aria-label="Tutup konfirmasi" className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-brand">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mx-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:mx-6">
              <img
                src={pendingCartItem.product.image || FALLBACK_IMG}
                alt=""
                className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                onError={(event) => { event.currentTarget.src = FALLBACK_IMG; event.currentTarget.onerror = null; }}
              />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{pendingCartItem.product.name}</p>
                <p className="mt-1 text-xs text-slate-500">{pendingCartItem.product.partNumber} · {pendingCartItem.product.category}</p>
              </div>
              <span className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                {pendingCartItem.quantity} unit
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 p-5 pt-4 sm:p-6 sm:pt-4">
              <button ref={cancelCartRef} type="button" onClick={closeCartConfirmation} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand">
                Kembali
              </button>
              <button type="button" onClick={confirmCartAction} className="min-h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[.98]">
                {pendingCartItem.action === 'buyNow' ? 'Ya, lanjutkan' : 'Ya, masukkan'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const carLabel = selectedModel ? `${selectedBrand} ${selectedModel}` : selectedBrand ? `Semua ${selectedBrand}` : '';
  const resetAll = () => {
    if (onResetFilters) onResetFilters();
    else { setSelectedCategory('Semua'); setSearchTerm(''); }
  };

  const handleOpenDetail = (p: Product) => {
    window.location.assign(productPath(p.id));
  };

  const scrollSlider = (direction: 'left' | 'right') => {
    if (sliderRef.current) {
      sliderRef.current.scrollBy({ left: direction === 'left' ? -240 : 240, behavior: 'smooth' });
    }
  };

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isMember || !onToggleLike) return; // Guest tidak bisa like
    onToggleLike(id);
  };

  const handleAddToCartFromDetail = () => {
    if (!detailProduct) return;
    requestCartConfirmation(detailProduct, purchaseQty);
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

  const ConditionBadge = ({ condition }: { condition: string }) => {
    const styles: Record<string, string> = { New: 'badge-new', Used: 'badge-used', NOS: 'badge-nos' };
    const labels: Record<string, string> = { New: 'Baru', Used: 'Bekas', NOS: 'NOS' };
    return <span className={styles[condition] || 'badge-new'}>{labels[condition] || condition}</span>;
  };

  const StockDot = ({ stock }: { stock: number }) => {
    const cls = stock > 10 ? 'stock-dot-high' : stock > 0 ? 'stock-dot-medium' : 'stock-dot-low';
    return <span className={`stock-dot ${cls}`} />;
  };

  const ProductCard = ({ product: p, index }: { product: Product; index: number }) => {
    const isFav = wishlistIds.includes(p.id);
    return (
    <motion.div
      onClick={() => handleOpenDetail(p)}
      className="product-choice card-hover flex flex-col overflow-hidden cursor-pointer group relative"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3, boxShadow: '0 8px 22px rgb(37 39 36 / 10%)' }}
      transition={{ duration: 0.2, ease: 'easeOut', delay: Math.min(index, 10) * 0.02 }}
    >
        <div className="product-image-zoom aspect-[4/3] bg-slate-50 relative">
          <img src={p.image} alt={p.name} className="w-full h-full object-cover"
            onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
          <div className="absolute top-2 left-2 z-10"><ConditionBadge condition={p.condition} /></div>
          {p.discountPercent > 0 && <span className="absolute top-2 right-2 z-10 badge-discount">-{p.discountPercent}%</span>}
          <button onClick={(e) => toggleFavorite(p.id, e)}
            aria-label={isFav ? 'Hapus dari wishlist' : 'Tambah ke wishlist'}
            className="button-feedback reveal-on-hover absolute bottom-2 right-2 z-10 p-2 sm:p-1.5 rounded-full bg-white/90 backdrop-blur-sm border border-slate-200 hover:bg-white hover:text-brand cursor-pointer">
            <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-brand text-brand' : 'text-slate-500'}`} />
          </button>
          {p.stock <= 0 && (
            <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center">
              <span className="bg-white text-slate-800 text-[10px] font-bold px-3 py-1 rounded-full shadow-sm">HABIS</span>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1.5 p-3 flex-1">
          <span className="text-[11px] text-slate-600 font-mono truncate">{p.partNumber}</span>
          <h4 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2 group-hover:text-brand transition-colors"><a href={productPath(p.id)} onClick={e => e.stopPropagation()}>{p.name}</a></h4>
          {p.compatibility && <p className="text-[10px] text-slate-500 truncate">{p.compatibility}</p>}
          <div className="mt-auto pt-2 border-t border-slate-100">
            {p.discountPercent > 0 ? (
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="price-current text-sm">Rp {((p.price ?? 0) * (1 - (p.discountPercent ?? 0) / 100)).toLocaleString('id-ID')}</span>
                <span className="price-original">Rp {(p.price ?? 0).toLocaleString('id-ID')}</span>
              </div>
            ) : (
              <span className="price-current text-sm">Rp {(p.price ?? 0).toLocaleString('id-ID')}</span>
            )}
          </div>
          <button onClick={(e) => { e.stopPropagation(); if (p.stock > 0) requestCartConfirmation(p, 1); }}
            disabled={p.stock <= 0}
            className="btn-primary w-full min-h-10 px-2 text-xs mt-1 disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed">
            {p.stock <= 0 ? 'Stok Habis' : '+ Keranjang'}
          </button>
        </div>
      </motion.div>
    );
  };

  // ======== DETAIL VIEW ========
  if (detailProduct) {
    const dp = detailProduct;
    const allImages = dp.images && dp.images.length > 0 ? dp.images : [dp.image];
    const relatedProducts = getRelatedProducts();
    const discountedPrice = dp.discountPercent > 0 ? dp.price * (1 - dp.discountPercent / 100) : dp.price;

    return (
      <div className="pb-32 lg:pb-0">
        <div className="product-detail-motion bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 lg:p-8 shadow-sm">
          <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-slate-100 mb-6">
            <button onClick={onCloseDetail} className="btn-ghost flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <ArrowLeft className="w-4 h-4 text-brand" /> Katalog
            </button>
            <span className="text-slate-300 text-xs">/</span>
            <span className="text-[10px] text-slate-400 font-mono">{dp.category}</span>
            <span className="text-slate-300 text-xs">/</span>
            <span className="text-[10px] text-slate-700 font-bold truncate max-w-[200px]">{dp.name}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-12">
            <div className="flex flex-col gap-3">
              <div className="aspect-square bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden relative">
                <img key={activeImageIdx} src={allImages[activeImageIdx]} alt={dp.name} className="photo-change w-full h-full object-cover"
                  onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
                {dp.stock <= 0 && (
                  <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                    <span className="bg-white text-slate-800 font-bold px-4 py-2 rounded-lg text-sm">STOK HABIS</span>
                  </div>
                )}
              </div>
              {allImages.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {allImages.map((img, idx) => (
                    <button key={idx} onClick={() => setActiveImageIdx(idx)}
                      aria-label={`Foto ${idx + 1} dari ${allImages.length}`} aria-pressed={activeImageIdx === idx}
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
                  <span className="text-[10px] bg-red-50 text-brand font-bold px-2 py-0.5 rounded-full border border-red-100">{dp.category}</span>
                  <ConditionBadge condition={dp.condition} />
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">{dp.name}</h1>
                <p className="text-xs text-slate-400 font-mono mt-1">Part No: <span className="text-slate-700 font-semibold">{dp.partNumber}</span></p>
              </div>

              <div className="border-y border-slate-100 py-4">
                {dp.discountPercent > 0 ? (
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="price-original text-sm">Rp {(dp.price ?? 0).toLocaleString('id-ID')}</span>
                    <span className="price-current text-2xl">Rp {(discountedPrice ?? 0).toLocaleString('id-ID')}</span>
                    <span className="bg-red-500 text-white text-[9px] font-bold px-2 py-0.5 rounded-full">DISKON {dp.discountPercent}%</span>
                  </div>
                ) : (
                  <span className="price-current text-2xl">Rp {(dp.price ?? 0).toLocaleString('id-ID')}</span>
                )}
              </div>

              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-3 text-sm font-bold text-slate-900">Kecocokan kendaraan</h3>
                <dl className="space-y-2 text-xs">
                  {[
                    ['Model', dp.compatibility],
                    ['Tahun', dp.fitmentYears],
                    ['Varian', dp.fitmentVariant],
                  ].map(([label, value]) => (
                    <div key={label} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
                      <dt className="text-slate-600">{label}</dt>
                      <dd className="break-words font-medium text-slate-900">{value || 'Belum dicatat'}</dd>
                    </div>
                  ))}
                </dl>
                <a
                  href={whatsappLink(`Halo NakulaGarage, apakah part "${dp.name}" cocok untuk kendaraan saya?\n\nModel:\nTahun:\nVarian:`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-700"
                >
                  <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Tanya kecocokan via WhatsApp
                </a>
              </section>

              <div className="flex items-center gap-4">
                <span className="font-bold text-slate-800 text-sm">Jumlah</span>
                <div className="flex items-center bg-slate-100 rounded-lg p-1 border border-slate-200">
                  <button onClick={() => setPurchaseQty(p => Math.max(1, p - 1))} disabled={dp.stock <= 0}
                    className="p-1.5 hover:text-brand text-slate-400 transition cursor-pointer disabled:opacity-50"><Minus className="w-4 h-4" /></button>
                  <span className="w-10 text-center text-slate-800 font-bold font-mono text-sm">{purchaseQty}</span>
                  <button onClick={() => setPurchaseQty(p => Math.min(dp.stock, p + 1))} disabled={dp.stock <= 0}
                    className="p-1.5 hover:text-brand text-slate-400 transition cursor-pointer disabled:opacity-50"><Plus className="w-4 h-4" /></button>
                </div>
                <span className={`text-xs font-mono ${dp.stock <= 5 ? 'text-brand font-bold' : 'text-slate-400'}`}><StockDot stock={dp.stock} /> Sisa {dp.stock}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button onClick={handleAddToCartFromDetail} disabled={dp.stock <= 0}
                  className="btn-primary py-3 text-xs tracking-wider disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none">
                  Masukkan Keranjang
                </button>
                <button onClick={() => { if (dp.stock > 0) requestCartConfirmation(dp, purchaseQty, 'buyNow'); }} disabled={dp.stock <= 0}
                  className="btn-secondary py-3 text-xs tracking-wider bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-100 disabled:text-slate-400">
                  Beli Langsung
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 mb-3">
                  <Star className="w-4 h-4 text-brand" /> Spesifikasi</h4>
                <div className="space-y-2 text-xs">
                  {[
                    ['Part Number', dp.partNumber],
                    ['Kondisi', dp.condition === 'New' ? 'Baru' : dp.condition === 'Used' ? 'Bekas' : 'NOS'],
                    ...(!isAdmin ? [] : [
                      ['Berat', `${dp.weight} gram`],
                      ['Dimensi', dp.length && dp.width && dp.height ? `${dp.length} × ${dp.width} × ${dp.height} cm` : '-'],
                    ]),
                    ['Kategori', dp.category],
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
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5 mb-3"><Package className="w-4 h-4 text-brand" /> Deskripsi</h4>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-slate-600 text-sm leading-relaxed whitespace-pre-line">
              {dp.description || 'Tidak ada deskripsi untuk produk ini.'}
            </div>
          </div>

          {relatedProducts.length > 0 && (
            <div className="mt-8 pt-6 border-t border-slate-100">
              <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-4">Produk Terkait Lainnya</h4>
              <div className="flex gap-3 overflow-x-auto pb-4 snap-x scrollbar-hide">
                {relatedProducts.map((rp) => (
                  <div key={rp.id} onClick={() => handleOpenDetail(rp)}
                    className="product-choice w-40 shrink-0 snap-start border border-slate-200 rounded-xl overflow-hidden hover:border-red-200 transition cursor-pointer group bg-white shadow-sm">
                    <div className="aspect-square bg-slate-50 relative overflow-hidden">
                      <img src={rp.image} alt={rp.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
                      {rp.discountPercent > 0 && (
                        <span className="absolute top-2 left-2 rounded-md bg-brand px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                          -{rp.discountPercent}%
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <span className="text-[9px] font-mono text-slate-400 uppercase">{rp.category}</span>
                      <h5 className="font-bold text-slate-800 text-xs line-clamp-1 group-hover:text-brand transition mt-0.5"><a href={productPath(rp.id)} onClick={e => e.stopPropagation()}>{rp.name}</a></h5>
                      <p className="price-current text-xs font-extrabold mt-1">Rp {(rp.price ?? 0).toLocaleString('id-ID')}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bar beli menempel di bawah layar — hanya di HP, tepat di atas navigasi bawah */}
        <div className="lg:hidden fixed left-0 right-0 bottom-mobile-fab z-30 px-3 pointer-events-none">
          <div className="pointer-events-auto bg-white/95 backdrop-blur border border-slate-200 rounded-2xl shadow-xl shadow-slate-900/10 p-2.5 flex items-center gap-2 max-w-xl mx-auto">
            <div className="min-w-0 pl-1.5">
              {dp.discountPercent > 0 && (
                <p className="text-[9px] text-slate-400 line-through leading-none">Rp {(dp.price ?? 0).toLocaleString('id-ID')}</p>
              )}
              <p className="price-current text-sm leading-tight truncate">Rp {(discountedPrice ?? 0).toLocaleString('id-ID')}</p>
              <p className={`text-[9px] font-mono leading-tight ${dp.stock <= 5 ? 'text-brand font-bold' : 'text-slate-400'}`}>
                {dp.stock > 0 ? `Sisa ${dp.stock}` : 'Stok habis'}
              </p>
            </div>
            <div className="ml-auto flex gap-1.5 shrink-0">
              <button onClick={handleAddToCartFromDetail} disabled={dp.stock <= 0}
                className="btn-primary px-3.5 py-2.5 text-[11px] disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none">
                + Keranjang
              </button>
              <button onClick={() => { if (dp.stock > 0) requestCartConfirmation(dp, purchaseQty, 'buyNow'); }} disabled={dp.stock <= 0}
                className="btn-secondary px-3.5 py-2.5 text-[11px] bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-100 disabled:text-slate-400">
                Beli
              </button>
            </div>
          </div>
        </div>
        {renderCartConfirmation()}
      </div>
    );
  }

  // ======== CATALOG VIEW ========
  return (
    <div className="animate-fade-in">
      {!isWishlistView && (
        <section className="mb-5 grid overflow-hidden rounded-xl border border-[#e1ddd3] bg-[#eeebe2] sm:grid-cols-[minmax(0,1fr)_minmax(0,0.82fr)]">
          <div className="self-center px-5 py-6 sm:px-8 lg:px-10 lg:py-9">
            <h1 className="max-w-[18ch] text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl lg:text-5xl">
              Suku cadang Toyota klasik
            </h1>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-700 sm:text-base">
              Cari berdasarkan model mobil, kategori, atau kode OEM.
            </p>
          </div>
          <div className="relative aspect-[2.8] overflow-hidden sm:aspect-auto sm:min-h-52">
            <img src={modelPhotoSrc('corolla-ke70')} alt="Toyota Corolla KE70" className="absolute inset-0 h-full w-full object-cover object-[center_57%]" />
          </div>
        </section>
      )}

      {/* Search Bar with Category Panel Trigger */}
      <div className="relative mb-4 sm:mb-6">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
        <input
          type="search"
          enterKeyHint="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Nama part, kode OEM, atau model"
          aria-label="Cari suku cadang"
          className="w-full pl-12 pr-[5.5rem] py-3.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-border focus:border-brand transition-colors"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            aria-label="Hapus pencarian"
            className="absolute right-12 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={() => onOpenCategory?.()}
          className="button-feedback absolute right-2 top-1/2 -translate-y-1/2 p-2.5 rounded-lg text-slate-500 hover:text-brand hover:bg-red-50 cursor-pointer"
          title="Lihat semua kategori sparepart"
          aria-label="Lihat semua kategori sparepart"
        >
          <Grid3x3 className="w-4 h-4" />
        </button>
      </div>

      {/* Active Filter Indicator */}
      {(selectedCategory !== 'Semua' || selectedBrand) && (
        <div className="flex flex-wrap items-center gap-1.5 mb-6 bg-brand-tint border border-brand-border rounded-lg px-3 py-2 min-w-0">
          <span className="text-xs text-brand font-semibold shrink-0 mr-1">Filter aktif</span>
          {selectedBrand && <FilterChip label={carLabel} onRemove={() => onSelectCar?.('', '')} />}
          {selectedCategory !== 'Semua' && <FilterChip label={selectedCategory} onRemove={() => setSelectedCategory('Semua')} />}
          <button onClick={resetAll} className="ml-auto shrink-0 text-[10px] text-slate-500 hover:text-brand underline font-bold cursor-pointer py-1">
            Reset
          </button>
        </div>
      )}

      {/* Popular Models Slider */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold tracking-tight text-ink">Model populer</h2>
          <div className="hidden sm:flex gap-1">
            <button onClick={() => scrollSlider('left')} aria-label="Geser model ke kiri" className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-100 transition cursor-pointer">
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <button onClick={() => scrollSlider('right')} aria-label="Geser model ke kanan" className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-100 transition cursor-pointer">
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
            <h3 className="text-lg font-bold tracking-tight text-ink flex items-center gap-2">
              Penawaran spesial <span className="text-[10px] font-mono text-slate-400 font-normal">({specialDeals.length})</span>
            </h3>
            <button onClick={() => setSelectedCategory('Special Deals Parts')} className="text-[10px] text-brand font-bold hover:underline cursor-pointer">
              Lihat Semua
            </button>
          </div>
          <div className="flex gap-2 sm:gap-3 overflow-x-auto pb-1 snap-x scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
            {specialDeals.map((p) => (
              <div key={p.id} onClick={() => handleOpenDetail(p)}
                className="product-choice min-w-[140px] max-w-[140px] sm:min-w-[150px] sm:max-w-[150px] bg-white border border-red-100 rounded-xl overflow-hidden cursor-pointer group shrink-0 snap-start">
                <div className="aspect-square bg-slate-50 relative">
                  <img src={p.image} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    onError={(e) => { e.currentTarget.src = FALLBACK_IMG; e.currentTarget.onerror = null; }} />
                  <span className="absolute top-1.5 left-1.5 badge-discount">-{p.discountPercent}%</span>
                </div>
                <div className="p-2.5">
                  <h4 className="font-bold text-slate-800 text-[11px] line-clamp-2 leading-snug h-7"><a href={productPath(p.id)} onClick={e => e.stopPropagation()}>{p.name}</a></h4>
                  <p className="price-original text-[10px]">Rp {(p.price ?? 0).toLocaleString('id-ID')}</p>
                  <p className="price-current text-xs">Rp {((p.price ?? 0) * (1 - (p.discountPercent ?? 0) / 100)).toLocaleString('id-ID')}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Catalog Grid Header */}
      <div id="daftar-produk" ref={productGridRef} className="flex items-center justify-between gap-3 mb-4 border-b border-slate-200 pb-3">
        <h3 className="text-lg font-bold tracking-tight text-ink flex items-center gap-2 min-w-0">
          <Package className="w-4 h-4 text-brand shrink-0" />
          <span className="truncate">{isWishlistView ? 'Wishlist' : carLabel || (selectedCategory === 'Semua' ? 'Semua suku cadang' : selectedCategory)}</span>
          <span className="text-[10px] font-mono text-slate-400 font-normal shrink-0">({counts.total})</span>
        </h3>
        {(selectedCategory !== 'Semua' || searchTerm || selectedBrand) && (
          <button onClick={resetAll} className="text-[10px] text-brand font-bold hover:underline cursor-pointer shrink-0 py-1">
            Reset Filter
          </button>
        )}
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-4">
        {products.length === 0 ? (
          <div className="col-span-full bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center">
            <AlertCircle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-ink">{isWishlistView && !wishlistIds.length ? 'Wishlist masih kosong' : 'Tidak ada produk ditemukan'}</p>
            <p className="text-xs text-slate-400 mt-1">
              {isWishlistView && !wishlistIds.length
                ? 'Ketuk ikon hati pada produk untuk menyimpannya di sini.'
                : selectedBrand
                ? `Belum ada part untuk ${carLabel.replace('Semua ', '')}. Coba model lain atau chat admin untuk pesan part.`
                : 'Coba ubah kata kunci atau filter kategori'}
            </p>
            {(selectedCategory !== 'Semua' || searchTerm || selectedBrand) && (
              <button onClick={resetAll} className="btn-secondary mt-4 px-4 py-2 text-xs">Hapus filter</button>
            )}
          </div>
        ) : (
          products.map((p, index) => <ProductCard key={p.id} product={p} index={index} />)
        )}
      </div>
      {counts.pages > 1 && (
        <nav aria-label="Halaman katalog" className="flex items-center justify-center gap-4 mt-6">
          {[counts.page - 1, counts.page, counts.page + 1].filter(n => n >= 1 && n <= counts.pages).map(n =>
            n === counts.page ? <span key={n} aria-current="page">{n} / {counts.pages}</span>
            : pageUrl ? <a key={n} className="btn-secondary px-3 py-2" href={pageUrl(n) + '#daftar-produk'}>{n < counts.page ? 'Sebelumnya' : 'Berikutnya'}</a>
            : <button key={n} className="btn-secondary px-3 py-2" onClick={() => onPage?.(n)}>{n < counts.page ? 'Sebelumnya' : 'Berikutnya'}</button>
          )}
        </nav>
      )}
      {renderCartConfirmation()}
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
