import React, { useRef, useState } from 'react';
import { Package, ArrowLeft, Plus, Minus, Info, Heart, ChevronLeft, ChevronRight } from 'lucide-react';
import { Product } from '../types';

interface ProductCatalogProps {
  products: Product[];
  onAddToCart: (product: Product, quantity?: number) => void;
  onBuyNow: (product: Product, quantity: number) => void;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  selectedCategory: string;
  setSelectedCategory: (val: string) => void;
}

export default function ProductCatalog({ 
  products, 
  onAddToCart, 
  onBuyNow, 
  searchTerm, 
  setSearchTerm,
  selectedCategory,
  setSelectedCategory
}: ProductCatalogProps) {
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [purchaseQty, setPurchaseQty] = useState(1);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState('');

  // Otomatis reset state saat menutup modal/pindah barang
  const handleOpenDetail = (p: Product) => {
    setDetailProduct(p);
    setActiveImageIdx(0);
    setPurchaseQty(1);
    setSuccessMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  
  // Ref untuk mengontrol geser (scroll) slider mobil populer
  const sliderRef = useRef<HTMLDivElement>(null);

  // Daftar Toyota Klasik Terpopuler di NakulaGarage
  const popularToyotas = [
    { name: 'Corolla DX KE70', image: 'https://images.unsplash.com/photo-1617524206127-48bbd363f3d7?auto=format&fit=crop&q=80&w=250', query: 'Corolla' },
    { name: 'Sprinter Trueno AE86', image: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&q=80&w=250', query: 'AE86' },
    { name: 'Starlet KP61', image: 'https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&q=80&w=250', query: 'Starlet' },
    { name: 'Land Cruiser FJ40', image: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&q=80&w=250', query: 'Cruiser' },
    { name: 'Hilux Retro RN20', image: 'https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&q=80&w=250', query: 'Hilux' },
    { name: 'Celica TA22 Daruma', image: 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&q=80&w=250', query: 'Celica' }
  ];

  // Navigasi Geser Manual untuk Slider Mobil Populer
  const scrollSlider = (direction: 'left' | 'right') => {
    if (sliderRef.current) {
      const scrollAmount = 240;
      sliderRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  // Produk dengan diskon aktif (discountPercent > 0), otomatis masuk "Special Deals Parts"
  const specialDeals = Array.isArray(products)
    ? products.filter((p) => p.discountPercent > 0).sort((a, b) => b.discountPercent - a.discountPercent)
    : [];

  // AMAN: Validasi array sebelum melakukan filtering untuk mencegah layar putih jika API/Server error
  const filteredProducts = Array.isArray(products)
    ? products.filter((p) => {
        const matchesSearch =
          p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.partNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.compatibility.toLowerCase().includes(searchTerm.toLowerCase());
        
        const matchesCategory = 
          selectedCategory === 'Semua' 
            ? true
            : selectedCategory === 'Special Deals Parts'
            ? p.discountPercent > 0
            : (p.category === selectedCategory || p.compatibility.toLowerCase().includes(selectedCategory.toLowerCase()));

        return matchesSearch && matchesCategory;
      })
    : [];

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Mencegah terbukanya modal detail saat mengklik icon favorit
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((favId) => favId !== id) : [...prev, id]
    );
  };

  const handleAddToCartFromDetail = () => {
    if (!detailProduct) return;
    onAddToCart(detailProduct, purchaseQty);
    setSuccessMsg(`Sukses! ${purchaseQty} unit dimasukkan ke keranjang.`);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  // Menyaring Produk Terkait dari kategori yang sama (Maksimal 4 produk)
  const getRelatedProducts = () => {
    if (!detailProduct) return [];
    
    const matched = products.filter(
      p => p.category === detailProduct.category && p.id !== detailProduct.id
    );

    if (matched.length === 0) {
      return products.filter(p => p.id !== detailProduct.id).slice(0, 4);
    }

    return matched.slice(0, 4);
  };

  const relatedProductsList = getRelatedProducts();

  return (
    <div className="flex flex-col gap-6 font-sans">
      
      {/* JIKA USER MELIHAT DETAIL PRODUK */}
      {detailProduct ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-6 font-sans">
          
          {/* Navigasi Kembali ke Katalog */}
          <div className="flex justify-between items-center pb-4 border-b border-slate-100">
            <button
              onClick={() => setDetailProduct(null)}
              className="flex items-center gap-2 text-xs font-mono font-bold text-slate-600 hover:text-slate-900 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#EB1C24]" /> KEMBALI KE KATALOG
            </button>
            <span className="text-[10px] text-slate-400 font-mono uppercase">
              Home / {detailProduct.category} / {detailProduct.name}
            </span>
          </div>

          {successMsg && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-5 py-3 rounded-lg text-xs font-mono flex items-center gap-2">
              <CheckSquareIcon className="w-4 h-4 text-emerald-600" /> {successMsg}
            </div>
          )}

          {/* Grid Layout Detail 2 Kolom */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12">
            
            {/* Kolom Kiri: Galeri Foto */}
            <div className="flex flex-col gap-4">
              <div className="aspect-square bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden flex items-center justify-center relative">
                <img
                  src={(detailProduct.images && detailProduct.images[activeImageIdx]) || detailProduct.image}
                  alt={detailProduct.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
    e.currentTarget.src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="#f1f5f9" width="200" height="200"/><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="95">Gambar tidak</text><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="115">tersedia</text></svg>');
    e.currentTarget.onerror = null;
  }}
                />
                {detailProduct.stock <= 0 && (
                  <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                    <span className="bg-[#EB1C24] text-white text-xs font-bold px-3 py-1.5 rounded-lg">HABIS</span>
                  </div>
                )}
              </div>

              {/* Thumbnails Row */}
              {detailProduct.images && detailProduct.images.length > 1 && (
                <div className="flex gap-2 pb-1 overflow-x-auto">
                  {detailProduct.images.map((img, idx) => (
                    <button
                      key={idx}
                      onClick={() => setActiveImageIdx(idx)}
                      className={`w-16 h-16 rounded-xl border-2 overflow-hidden shrink-0 transition ${
                        activeImageIdx === idx ? 'border-[#EB1C24] shadow-sm' : 'border-slate-200 hover:border-slate-350'
                      }`}
                    >
                      <img src={img} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover"
                          onError={(e) => {
    e.currentTarget.src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="#f1f5f9" width="200" height="200"/><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="95">Gambar tidak</text><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="115">tersedia</text></svg>');
    e.currentTarget.onerror = null;
  }} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Kolom Kanan: Rincian, Jumlah, dan Spesifikasi */}
            <div className="flex flex-col gap-5 text-xs justify-between">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 bg-red-50 text-[#EB1C24] font-mono font-bold text-[9px] border border-red-100 rounded">
                      {detailProduct.category}
                    </span>
                    <span className={`px-2 py-0.5 font-mono font-bold text-[9px] border rounded ${
                      detailProduct.condition === 'Used'
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : detailProduct.condition === 'NOS'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}>
                      {detailProduct.condition === 'Used' ? 'BEKAS' : detailProduct.condition === 'NOS' ? 'NOS' : 'BARU'}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-2 leading-snug">{detailProduct.name}</h2>
                  <p className="text-[10px] text-slate-400 font-mono mt-1">Part No: <span className="text-slate-800 font-semibold">{detailProduct.partNumber}</span></p>
                </div>

                {/* Harga & Diskon (mengikuti discountPercent dari data produk) */}
                <div className="border-y border-slate-100 py-3.5 flex items-center gap-3">
                  {detailProduct.discountPercent > 0 ? (
                    <>
                      <span className="text-slate-400 line-through">Rp {detailProduct.price.toLocaleString('id-ID')}</span>
                      <span className="text-lg font-extrabold text-[#EB1C24]">
                        Rp {(detailProduct.price * (1 - detailProduct.discountPercent / 100)).toLocaleString('id-ID')}
                      </span>
                      <span className="bg-red-50 border border-red-200 text-[#EB1C24] text-[8px] font-bold font-mono px-1.5 py-0.5 rounded">
                        DISKON {detailProduct.discountPercent}%
                      </span>
                    </>
                  ) : (
                    <span className="text-lg font-extrabold text-[#EB1C24]">Rp {detailProduct.price.toLocaleString('id-ID')}</span>
                  )}
                </div>

                {/* Selektor Jumlah */}
                <div className="flex items-center gap-4">
                  <span className="font-bold text-slate-800 uppercase tracking-wider">Jumlah</span>
                  <div className="flex items-center bg-slate-100 rounded-lg p-1 border border-slate-200 shadow-sm">
                    <button
                      onClick={() => setPurchaseQty(prev => Math.max(1, prev - 1))}
                      disabled={detailProduct.stock <= 0}
                      className="p-1 hover:text-[#EB1C24] text-slate-400 transition cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-slate-800 font-bold font-mono text-xs">{purchaseQty}</span>
                    <button
                      onClick={() => setPurchaseQty(prev => Math.min(detailProduct.stock, prev + 1))}
                      disabled={detailProduct.stock <= 0}
                      className="p-1 hover:text-[#EB1C24] text-slate-400 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className={`text-[10px] font-mono ${detailProduct.stock <= 5 ? 'text-[#EB1C24] font-bold' : 'text-slate-500'}`}>
                    Sisa: {detailProduct.stock} unit
                  </span>
                </div>

                {/* Tombol Pembelian */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    onClick={handleAddToCartFromDetail}
                    disabled={detailProduct.stock <= 0}
                    className="w-full py-3 bg-[#EB1C24] hover:bg-[#CC141B] disabled:bg-slate-200 disabled:text-slate-400 text-white text-[11px] font-bold uppercase tracking-wider rounded-xl transition shadow-md shadow-red-600/10 cursor-pointer text-center"
                  >
                    Masukkan Keranjang
                  </button>
                  <button
                    onClick={() => {
                      if (detailProduct.stock > 0) {
                        onBuyNow(detailProduct, purchaseQty);
                      }
                    }}
                    disabled={detailProduct.stock <= 0}
                    className="w-full py-3 bg-slate-900 hover:bg-slate-850 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[11px] font-bold uppercase tracking-wider rounded-xl transition cursor-pointer text-center"
                  >
                    Beli Sekarang
                  </button>
                </div>
              </div>

              {/* Tabel Spesifikasi Teknis Lengkap */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 font-sans mt-auto">
                <p className="font-bold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-1.5 flex items-center gap-1.5 text-[10px]">
                  <Info className="w-4 h-4 text-[#EB1C24]" /> Spesifikasi Teknis Suku Cadang
                </p>
                <div className="grid grid-cols-1 gap-y-2 text-[11px]">
                  <div className="flex justify-between border-b border-slate-200/50 pb-1">
                    <span className="text-slate-400">Kecocokan JDM:</span>
                    <span className="text-slate-800 font-semibold truncate max-w-[120px]">{detailProduct.compatibility}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200/50 pb-1">
                    <span className="text-slate-400">Part Number:</span>
                    <span className="text-slate-800 font-semibold font-mono">{detailProduct.partNumber}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200/50 pb-1">
                    <span className="text-slate-400">Kondisi Fisik:</span>
                    <span className={`font-bold ${
                      detailProduct.condition === 'Used' ? 'text-slate-600' : detailProduct.condition === 'NOS' ? 'text-amber-600' : 'text-emerald-600'
                    }`}>
                      {detailProduct.condition === 'Used' ? 'Bekas' : detailProduct.condition === 'NOS' ? 'NOS (New Old Stock)' : '100% Baru'}
                    </span>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Seksi Deskripsi Lengkap Produk */}
          <div className="border-t border-slate-100 pt-6 mt-4 space-y-3">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-xs">
              <Info className="w-4 h-4 text-[#EB1C24]" /> Deskripsi Suku Cadang
            </h4>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-slate-700 leading-relaxed text-[11px] whitespace-pre-line font-sans">
              {detailProduct.description || 'Tidak ada deskripsi tertulis.'}
            </div>
          </div>

          {/* Seksi Produk Terkait */}
          {relatedProductsList.length > 0 && (
            <div className="border-t border-slate-100 pt-6 mt-4 space-y-4">
              <h4 className="font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-xs">
                <Package className="w-4 h-4 text-[#EB1C24]" /> Produk Terkait (Rekomendasi Lain)
              </h4>
              
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {relatedProductsList.map((rp) => (
                  <div
                    key={rp.id}
                    onClick={() => handleOpenDetail(rp)}
                    className="bg-slate-50 border border-slate-200 hover:border-[#EB1C24]/30 rounded-xl p-2.5 flex flex-col justify-between gap-2 transition hover:shadow-sm cursor-pointer group"
                  >
                    <div className="aspect-square bg-white border border-slate-150 rounded-lg overflow-hidden flex items-center justify-center">
                      <img 
                        src={rp.image} 
                        alt={rp.name} 
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300" 
                        referrerPolicy="no-referrer"
                        onError={(e) => {
    e.currentTarget.src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="#f1f5f9" width="200" height="200"/><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="95">Gambar tidak</text><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="115">tersedia</text></svg>');
    e.currentTarget.onerror = null;
  }}
                      />
                    </div>
                    <div className="space-y-1 text-xs">
                      <h5 className="font-bold text-slate-800 text-[11px] font-sans line-clamp-1 group-hover:text-[#EB1C24] transition">
                        {rp.name}
                      </h5>
                      <p className="text-[#EB1C24] font-mono font-bold text-[11px]">
                        Rp {rp.price.toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      ) : (
        /* TAMPILAN KATALOG UTAMA */
        <div className="flex flex-col gap-6">
          
          {/* 1. Profil Perusahaan & Banner Hero NakulaGarage */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center gap-6 sm:gap-8 shadow-md relative overflow-hidden">
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]" />
            
            <div className="w-36 sm:w-44 shrink-0 transition-transform duration-500 hover:scale-105">
              <img
                src="/logo.png"
                alt="NakulaGarage Logo"
                className="w-full h-auto object-contain drop-shadow-[0_4px_12px_rgba(235,28,36,0.15)]"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="flex-1 space-y-3 text-center md:text-left relative z-10">
              <h3 className="text-white text-base sm:text-lg font-sans font-extrabold uppercase tracking-wider flex items-center justify-center md:justify-start gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#EB1C24] animate-pulse" /> NakulaGarage
              </h3>
              <p className="text-slate-400 text-xs leading-relaxed font-sans font-medium">
                NakulaGarage lahir dari kecintaan mendalam terhadap era keemasan otomotif Jepang klasik. Kami adalah penyedia suku cadang spesialis dan restorasi komponen untuk legenda retro seperti <span className="text-white font-semibold">Toyota Corolla DX (KE70), Sprinter Trueno AE86 (4A-GE), Starlet KP61</span>. 
              </p>
              <p className="text-slate-500 text-[11px] leading-relaxed font-sans">
              </p>
            </div>
          </div>

          {/* BARU & PRESTISE 1: MEGA-GRID 4 KATEGORI UTAMA */}
          <div className="grid grid-cols-2 md:grid-cols-4 border border-slate-200 bg-slate-50 rounded-2xl overflow-hidden shadow-2xs divide-y md:divide-y-0 md:divide-x divide-slate-200">
            {/* New Parts */}
            <div 
              onClick={() => { setSelectedCategory('Mesin'); setSearchTerm(''); }}
              className="p-5 flex flex-col items-center justify-center text-center gap-3 hover:bg-slate-100/50 transition cursor-pointer group"
            >
              <svg className="w-12 h-12 text-slate-800 transition group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 2h10v6H7z" />
                <path d="M12 8v10M9 22h6" />
                <circle cx="12" cy="20" r="2" />
              </svg>
              <span className="text-[11px] font-sans font-black tracking-wider text-slate-800 uppercase">New Parts</span>
            </div>

            {/* Used / Reco Parts */}
            <div 
              onClick={() => { setSelectedCategory('Transmisi & Kopling'); setSearchTerm(''); }}
              className="p-5 flex flex-col items-center justify-center text-center gap-3 hover:bg-slate-100/50 transition cursor-pointer group"
            >
              <svg className="w-12 h-12 text-slate-800 transition group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="9" cy="9" r="4" />
                <circle cx="9" cy="9" r="1.5" />
                <circle cx="16" cy="15" r="3" />
                <circle cx="16" cy="15" r="1" />
                <path d="M5 12a7 7 0 0 0 14 0" strokeDasharray="2 2" />
              </svg>
              <span className="text-[11px] font-sans font-black tracking-wider text-slate-800 uppercase">Used Parts</span>
            </div>

            {/* Accessories */}
            <div 
              onClick={() => { setSelectedCategory('Aksesoris JDM'); setSearchTerm(''); }}
              className="p-5 flex flex-col items-center justify-center text-center gap-3 hover:bg-slate-100/50 transition cursor-pointer group"
            >
              <svg className="w-12 h-12 text-slate-800 transition group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="5" />
                <path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5L19 19M19 5l-3.5 3.5M8.5 15.5L5 19" />
              </svg>
              <span className="text-[11px] font-sans font-black tracking-wider text-slate-800 uppercase">Accessories</span>
            </div>

            {/* Workshop */}
            <div 
              onClick={() => { setSelectedCategory('Semua'); setSearchTerm('Wonder'); }}
              className="p-5 flex flex-col items-center justify-center text-center gap-3 hover:bg-slate-100/50 transition cursor-pointer group"
            >
              <svg className="w-12 h-12 text-slate-800 transition group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              </svg>
              <span className="text-[11px] font-sans font-black tracking-wider text-slate-800 uppercase">Headlamp Parts</span>
            </div>
          </div>

          {/* BARU & PRESTISE 2: GRID 3 SPANDUK PROMO BANNER */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Banner 1: Specials — diklik akan memfilter Katalog Parts supaya hanya tampil produk diskon (sama seperti banner kategori lain) */}
            <div
              onClick={() => {
                setSelectedCategory('Special Deals Parts');
                setSearchTerm('');
                window.scrollTo({ top: 380, behavior: 'smooth' }); // Gulir ke list katalog
              }}
              className="relative aspect-video md:aspect-auto md:h-48 rounded-2xl overflow-hidden border border-slate-200 group cursor-pointer shadow-2xs"
            >
              <img 
                src="https://images.unsplash.com/photo-1517524206127-48bbd363f3d7?auto=format&fit=crop&q=80&w=600" 
                alt="Specials" 
                className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex flex-col justify-end p-4">
                <span className="bg-red-600 text-white text-[9px] font-bold tracking-widest px-2 py-0.5 rounded w-max mb-1 uppercase font-sans">PROMO BULAN INI</span>
                <h4 className="text-white font-extrabold text-sm uppercase tracking-wide">SPECIALS DEALS PARTS</h4>
              </div>
            </div>

            {/* Banner 2: Alu-Cab Proud Dealer */}
            <div className="relative aspect-video md:aspect-auto md:h-48 rounded-2xl overflow-hidden border border-slate-200 group cursor-pointer shadow-2xs">
              <img 
                src="https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&q=80&w=600" 
                alt="Dealer" 
                className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex flex-col justify-end p-4">
                <span className="bg-[#EB1C24] text-white text-[9px] font-bold tracking-widest px-2 py-0.5 rounded w-max mb-1 uppercase font-sans">JDM RESTORATION</span>
                <h4 className="text-white font-extrabold text-sm uppercase tracking-wide">ALU-CAB JDM DEALER</h4>
              </div>
            </div>

            {/* Banner 3: GVM Upgrades */}
            <div className="relative aspect-video md:aspect-auto md:h-48 rounded-2xl overflow-hidden border border-slate-200 group cursor-pointer shadow-2xs">
              <img 
                src="https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&q=80&w=600" 
                alt="GVM Upgrades" 
                className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex flex-col justify-end p-4">
                <span className="bg-blue-600 text-white text-[9px] font-bold tracking-widest px-2 py-0.5 rounded w-max mb-1 uppercase font-sans">COILOVER PERFORMA</span>
                <h4 className="text-white font-extrabold text-sm uppercase tracking-wide">SUSPENSION UPGRADES</h4>
              </div>
            </div>
          </div>

          {/* BARU & PRESTISE 3: SLIDER POPULAR TOYOTA CATEGORIES */}
          <div className="flex flex-col gap-3 relative">
            <div className="flex justify-between items-center">
              <h3 className="text-xs sm:text-sm font-sans font-black uppercase tracking-wider text-slate-900">
                Popular Categories & Restorations
              </h3>
              
              {/* Tombol Navigasi Slider Panah */}
              <div className="flex items-center gap-1.5 z-10">
                <button 
                  onClick={() => scrollSlider('left')}
                  className="w-7 h-7 bg-white hover:bg-slate-50 border border-slate-200 flex items-center justify-center rounded-full transition shadow-2xs cursor-pointer active:scale-90"
                >
                  <ChevronLeft className="w-4 h-4 text-slate-600" />
                </button>
                <button 
                  onClick={() => scrollSlider('right')}
                  className="w-7 h-7 bg-white hover:bg-slate-50 border border-slate-200 flex items-center justify-center rounded-full transition shadow-2xs cursor-pointer active:scale-90"
                >
                  <ChevronRight className="w-4 h-4 text-slate-600" />
                </button>
              </div>
            </div>

            {/* Kontainer Slider Geser Horizontal */}
            <div 
              ref={sliderRef}
              className="flex gap-4 overflow-x-auto scroll-smooth scrollbar-none py-1.5"
            >
              {popularToyotas.map((toyota, index) => (
                <div
                  key={index}
                  onClick={() => {
                    setSearchTerm(toyota.query); // Otomatis isi pencarian berdasarkan seri mobil!
                    setSelectedCategory('Semua'); // Saring secara global
                    window.scrollTo({ top: 380, behavior: 'smooth' }); // Gulir ke list katalog
                  }}
                  className="bg-slate-50 border border-slate-200 hover:border-[#EB1C24]/30 rounded-xl p-3 flex flex-col items-center justify-between gap-3 min-w-[155px] max-w-[155px] transition shadow-2xs hover:shadow-sm cursor-pointer group"
                >
                  {/* Foto Bulat/Membulat Mobil Toyota */}
                  <div className="w-24 h-24 rounded-full overflow-hidden bg-white border border-slate-150 flex items-center justify-center">
                    <img 
                      src={toyota.image} 
                      alt={toyota.name} 
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      onError={(e) => {
                        e.currentTarget.src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="#f1f5f9" width="200" height="200"/><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="95">Gambar tidak</text><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="115">tersedia</text></svg>');
                        e.currentTarget.onerror = null;
                      }}
                    />
                  </div>
                  {/* Label Nama Mobil */}
                  <span className="text-[10px] font-sans font-black text-slate-800 text-center uppercase leading-tight line-clamp-1">
                    {toyota.name}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 3.5. SEKSI "SPECIAL DEALS PARTS" — otomatis muncul kalau ada produk dengan discountPercent > 0 */}
          {specialDeals.length > 0 && (
            <div id="special-deals-section" className="space-y-2 mt-2 scroll-mt-24">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <h3 className="text-xs sm:text-sm font-sans font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-[#EB1C24]" /> Special Deals Parts
                </h3>
                <span className="text-[9px] font-mono text-slate-400">{specialDeals.length} suku cadang diskon</span>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1 snap-x">
                {specialDeals.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => handleOpenDetail(p)}
                    className="bg-white border border-red-100 hover:border-[#EB1C24]/50 rounded-xl p-2.5 flex flex-col gap-2 transition shadow-2xs hover:shadow-md cursor-pointer group min-w-[140px] max-w-[140px] snap-start shrink-0"
                  >
                    <div className="aspect-square bg-slate-50 border border-slate-100 rounded-lg overflow-hidden relative">
                      <img
                        src={p.image}
                        alt={p.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
    e.currentTarget.src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="#f1f5f9" width="200" height="200"/><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="95">Gambar tidak</text><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="115">tersedia</text></svg>');
    e.currentTarget.onerror = null;
  }}
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 bg-[#EB1C24] text-white font-mono font-bold text-[8px] rounded">
                        -{p.discountPercent}%
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-[10.5px] font-sans line-clamp-2 leading-snug h-7">
                      {p.name}
                    </h4>
                    <div className="font-mono">
                      <p className="text-[8.5px] text-slate-400 line-through leading-none">Rp {p.price.toLocaleString('id-ID')}</p>
                      <p className="text-xs font-extrabold text-[#EB1C24] leading-tight">
                        Rp {(p.price * (1 - p.discountPercent / 100)).toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. Judul Seksi "Katalog Parts" — dinamis, menunjukkan filter yang aktif */}
          <div className="flex justify-between items-center pb-2 border-b border-slate-200 overflow-visible mt-2">
            <h3 className="text-xs sm:text-sm font-sans font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-[#EB1C24]" />
              {selectedCategory === 'Semua' ? 'Katalog Parts' : `Katalog Parts: ${selectedCategory}`}
            </h3>
            {selectedCategory !== 'Semua' && (
              <button
                onClick={() => setSelectedCategory('Semua')}
                className="text-[9.5px] font-mono text-slate-400 hover:text-[#EB1C24] transition underline"
              >
                Tampilkan Semua
              </button>
            )}
          </div>

          {/* 5. GRID KATALOG PRODUK KOMPAK (2 Kolom Mobile, 3-5 Kolom Tablet & Desktop) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filteredProducts.length === 0 ? (
              <div className="col-span-full bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 font-mono text-xs shadow-sm">
                Suku cadang retro dengan kriteria pencarian "{searchTerm}" sedang kosong di NakulaGarage.
              </div>
            ) : (
              filteredProducts.map((p) => {
                const isFav = favorites.includes(p.id);

                return (
                  <div
                    key={p.id}
                    onClick={() => handleOpenDetail(p)}
                    className="bg-white border border-slate-200 hover:border-[#EB1C24]/40 rounded-xl p-2.5 flex flex-col justify-between gap-2.5 transition shadow-2xs hover:shadow-md cursor-pointer group relative"
                  >
                    <div className="flex flex-col gap-2">
                      {/* Heart Badge Favorit */}
                      <button
                        onClick={(e) => toggleFavorite(p.id, e)}
                        className="absolute right-4 top-4 z-10 p-1.5 rounded-full bg-white/80 backdrop-blur-xs border border-slate-200 hover:border-[#EB1C24]/20 text-slate-400 hover:text-[#EB1C24] transition cursor-pointer"
                      >
                        <Heart className={`w-3 h-3 ${isFav ? 'fill-[#EB1C24] text-[#EB1C24]' : ''}`} />
                      </button>

                      {/* Foto Produk */}
                      <div className="aspect-square bg-slate-50 border border-slate-100 rounded-lg overflow-hidden flex items-center justify-center relative">
                        <img
                          src={p.image}
                          alt={p.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
    e.currentTarget.src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="#f1f5f9" width="200" height="200"/><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="95">Gambar tidak</text><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="115">tersedia</text></svg>');
    e.currentTarget.onerror = null;
  }}
                        />
                        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 bg-white/90 backdrop-blur-xs border border-slate-200 text-[#EB1C24] font-mono font-bold text-[7.5px] rounded uppercase tracking-wider">
                          {p.category}
                        </span>
                        <span className={`absolute bottom-1.5 right-1.5 px-1.5 py-0.5 backdrop-blur-xs border font-mono font-bold text-[7.5px] rounded uppercase tracking-wider ${
                          p.condition === 'Used'
                            ? 'bg-slate-700/90 text-white border-slate-600'
                            : p.condition === 'NOS'
                            ? 'bg-amber-500/90 text-white border-amber-400'
                            : 'bg-emerald-600/90 text-white border-emerald-500'
                        }`}>
                          {p.condition === 'Used' ? 'Bekas' : p.condition === 'NOS' ? 'NOS' : 'Baru'}
                        </span>
                      </div>

                      {/* Informasi Teks Produk */}
                      <div className="space-y-1">
                        <div className="text-[9px] text-slate-400 font-mono truncate">
                          Part No: {p.partNumber}
                        </div>
                        <h4 className="font-bold text-slate-900 text-xs font-sans line-clamp-2 leading-snug group-hover:text-[#EB1C24] transition h-8">
                          {p.name}
                        </h4>
                        <p className="text-[9.5px] text-slate-500 font-sans truncate">
                          Kecocokan: <span className="font-semibold text-slate-700">{p.compatibility}</span>
                        </p>
                      </div>
                    </div>

                    {/* Harga & Tombol Keranjang Cepat */}
                    <div className="border-t border-slate-100 pt-2 flex flex-col gap-1.5 font-mono">
                      <div>
                        {p.discountPercent > 0 ? (
                          <>
                            <p className="text-[9px] text-slate-400 line-through leading-none">Rp {p.price.toLocaleString('id-ID')}</p>
                            <p className="text-xs sm:text-sm font-extrabold text-[#EB1C24] leading-tight">
                              Rp {(p.price * (1 - p.discountPercent / 100)).toLocaleString('id-ID')}
                            </p>
                          </>
                        ) : (
                          <p className="text-xs sm:text-sm font-extrabold text-[#EB1C24] leading-tight">Rp {p.price.toLocaleString('id-ID')}</p>
                        )}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (p.stock > 0) onAddToCart(p, 1);
                        }}
                        disabled={p.stock <= 0}
                        className="w-full py-1.5 bg-red-50 hover:bg-[#EB1C24] text-[#EB1C24] hover:text-white font-sans text-[9.5px] font-bold rounded-md border border-red-200 transition text-center cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200"
                      >
                        {p.stock <= 0 ? 'Habis' : '+ Keranjang'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

        </div>
      )}
    </div>
  );
}

// Elemen SVG Helper untuk notifikasi sukses
function CheckSquareIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="9 11 12 14 22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}
