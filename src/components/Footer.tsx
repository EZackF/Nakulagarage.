import { ArrowUp, ExternalLink, Globe, Mail, Phone } from 'lucide-react';
import logoMark from '../assets/logo-mark.png';
import { WHATSAPP_DISPLAY, whatsappLink } from '../lib/whatsapp';
import { useLocale } from '../lib/LocaleContext';
import type { PolicyTabId } from '../data/policies';

export const SHOPEE_STORE_URL = 'https://shopee.co.id/nakulagarage';

const QUICK_CATEGORIES = [
  { id: 'engine', label: 'Sistem Mesin' },
  { id: 'brakes', label: 'Kaki-Kaki & Rem' },
  { id: 'electrical', label: 'Kelistrikan & Pengapian' },
  { id: 'exterior', label: 'Eksterior' },
  { id: 'interior', label: 'Interior' },
];

const POLICY_LINKS: Array<{ id: PolicyTabId; label: string; en: string }> = [
  { id: 'shipping', label: 'Pengiriman (ID & Global)', en: 'Shipping (ID & Global)' },
  { id: 'returns', label: 'Garansi & Retur', en: 'Warranty & Returns' },
  { id: 'privacy', label: 'Privasi Data (UU PDP)', en: 'Privacy Policy' },
];

interface FooterProps {
  inert?: boolean;
  isMember: boolean;
  onGoHome: () => void;
  onSelectCategory: (label: string) => void;
  onOpenAllCategories: () => void;
  onOpenOrders: () => void;
  onOpenCart: () => void;
  onOpenPolicy: (tab: PolicyTabId) => void;
  onOpenFaq: () => void;
}

export default function Footer({
  inert,
  isMember,
  onGoHome,
  onSelectCategory,
  onOpenAllCategories,
  onOpenOrders,
  onOpenCart,
  onOpenPolicy,
  onOpenFaq,
}: FooterProps) {
  const { isEn, toggleLocale, formatCategory } = useLocale();
  return (
    <footer
      inert={inert || undefined}
      className="mt-auto bg-ink text-white/80 border-t-2 border-brand/70 font-sans"
    >
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-10 pb-7">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-6">
          {/* Brand & ringkasan toko */}
          <div className="lg:col-span-3 space-y-3">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-2.5 text-left text-white cursor-pointer group"
            >
              <img
                src={logoMark}
                alt=""
                width={36}
                height={36}
                className="size-9 shrink-0 rounded-md bg-[#faf8ec] object-cover"
              />
              <span className="text-base font-bold tracking-tight group-hover:text-white/90 transition-colors">
                NakulaGarage
              </span>
            </button>
            <p className="text-xs leading-relaxed text-white/65 max-w-xs">
              {isEn
                ? 'New, NOS, and curated used automotive spare parts for daily driving and classic restorations. OEM part numbers and real photos on every listing.'
                : 'Suku cadang mobil baru, NOS, dan copotan untuk kebutuhan harian hingga restorasi. Nomor part dan foto asli dicantumkan di tiap produk.'}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(isEn
                ? ['New · NOS · Used', 'Indonesia & Global', 'Midtrans QRIS']
                : ['Baru · NOS · Copotan', 'Indonesia & Global', 'Midtrans QRIS']
              ).map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-white/[0.06] border border-white/10 px-2 py-0.5 text-[11px] text-white/65"
                >
                  {tag}
                </span>
              ))}
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={toggleLocale}
                data-footer-locale-switcher="true"
                aria-label={isEn ? 'Switch language to Indonesian (IDR)' : 'Ubah bahasa ke Inggris (USD)'}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.07] hover:bg-white/[0.14] px-2.5 py-1 text-[11px] font-mono font-semibold text-white/90 transition-colors cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-brand-border shrink-0" aria-hidden="true" />
                <span>{isEn ? 'EN · USD → ID · Rp' : 'ID · Rp → EN · USD'}</span>
              </button>
            </div>
          </div>

          {/* Kategori cepat */}
          <div className="lg:col-span-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/65 mb-3">
              {isEn ? 'Popular Categories' : 'Kategori Populer'}
            </h2>
            <ul className="space-y-2 text-xs">
              {QUICK_CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <a
                    href={'/kategori/' + cat.id}
                    onClick={(e) => {
                      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                      e.preventDefault();
                      onSelectCategory(cat.label);
                    }}
                    className="inline-block text-white/75 hover:text-white hover:translate-x-0.5 transition-all cursor-pointer"
                  >
                    {formatCategory(cat.label)}
                  </a>
                </li>
              ))}
              <li className="pt-0.5">
                <button
                  type="button"
                  onClick={onOpenAllCategories}
                  className="text-xs font-semibold text-brand-border hover:text-white transition-colors cursor-pointer"
                >
                  {isEn ? 'View all 13 categories' : 'Lihat semua 13 kategori'}
                </button>
              </li>
            </ul>
          </div>

          {/* Navigasi & layanan */}
          <div className="lg:col-span-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/65 mb-3">
              {isEn ? 'Services' : 'Layanan'}
            </h2>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={onGoHome}
                  className="text-white/75 hover:text-white hover:translate-x-0.5 transition-all cursor-pointer"
                >
                  {isEn ? 'Parts Catalog' : 'Katalog Produk'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="text-white/75 hover:text-white hover:translate-x-0.5 transition-all cursor-pointer"
                >
                  {isMember
                    ? isEn ? 'Order History' : 'Riwayat Pesanan'
                    : isEn ? 'Track Guest Order' : 'Lacak Pesanan Tamu'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenCart}
                  className="text-white/75 hover:text-white hover:translate-x-0.5 transition-all cursor-pointer"
                >
                  {isEn ? 'Shopping Cart' : 'Keranjang Belanja'}
                </button>
              </li>
              <li className="pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    window.scrollTo({
                      top: 0,
                      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
                    })
                  }
                  className="inline-flex items-center gap-1 text-white/65 hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  {isEn ? 'Back to top' : 'Kembali ke atas'}
                </button>
              </li>
            </ul>
          </div>

          {/* Kebijakan toko & FAQ */}
          <div className="lg:col-span-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/65 mb-3">
              {isEn ? 'Help & Policies' : 'Bantuan & Kebijakan'}
            </h2>
            <ul className="space-y-2 text-xs">
              <li>
                <a
                  href="/faq"
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    onOpenFaq();
                  }}
                  className="inline-block text-white/75 hover:text-white hover:translate-x-0.5 transition-all cursor-pointer"
                >
                  {isEn ? 'FAQ & Help' : 'FAQ & Bantuan'}
                </a>
              </li>
              {POLICY_LINKS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onOpenPolicy(item.id)}
                    className="text-left text-white/75 hover:text-white hover:translate-x-0.5 transition-all cursor-pointer"
                  >
                    {isEn ? item.en : item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Kontak langsung & toko resmi */}
          <div className="lg:col-span-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/65 mb-3">
              {isEn ? 'Contact & Official Store' : 'Kontak & Toko Resmi'}
            </h2>
            <div className="flex flex-col gap-2">
              <a
                href={whatsappLink(
                  isEn
                    ? 'Hi NakulaGarage, I need help with a spare part or shipping quote.'
                    : 'Halo NakulaGarage, saya butuh bantuan.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 px-3 py-2.5 transition-colors"
              >
                <span className="size-8 shrink-0 rounded-lg bg-[#31634c]/30 text-emerald-300 grid place-items-center">
                  <Phone className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10px] text-white/50">{isEn ? 'WhatsApp Support' : 'WhatsApp Admin'}</span>
                  <span className="block text-xs font-semibold text-white group-hover:text-emerald-200 transition-colors font-mono">
                    {WHATSAPP_DISPLAY}
                  </span>
                </span>
              </a>
              <a
                href="mailto:nakulagarage8@gmail.com"
                className="group flex items-center gap-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 px-3 py-2.5 transition-colors"
              >
                <span className="size-8 shrink-0 rounded-lg bg-brand/30 text-brand-border grid place-items-center">
                  <Mail className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10px] text-white/50">Email</span>
                  <span className="block text-xs font-semibold text-white truncate">
                    nakulagarage8@gmail.com
                  </span>
                </span>
              </a>
              <a
                href={SHOPEE_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={isEn ? 'Visit Official NakulaGarage Shopee Store' : 'Kunjungi Toko Resmi NakulaGarage di Shopee'}
                className="group flex items-center gap-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 px-3 py-2.5 transition-colors"
              >
                <span
                  className="size-8 shrink-0 rounded-lg bg-[#ee4d2d]/20 text-[#ff8a6b] grid place-items-center"
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                    <path d="M5 8h14l-1.1 11.2a2 2 0 0 1-2 1.8H8.1a2 2 0 0 1-2-1.8L5 8Z" />
                    <path d="M8.5 8V6.5a3.5 3.5 0 0 1 7 0V8" />
                    <path d="M14.2 12.2c-.3-.7-1.1-1.1-2.1-1.1-1.2 0-2 .6-2 1.5 0 .8.6 1.2 2 1.5 1.5.3 2.3.8 2.3 1.9 0 1.1-1 1.8-2.4 1.8-1.2 0-2.1-.5-2.5-1.3" />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] text-white/50">{isEn ? 'Official Shopee Store' : 'Toko Resmi Shopee'}</span>
                  <span className="block text-xs font-semibold text-white group-hover:text-[#ffb49f] transition-colors truncate">
                    shopee.co.id/nakulagarage
                  </span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-white/40 group-hover:text-white/80 transition-colors" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {/* Baris hak cipta & info kurir/bayar */}
        <div className="mt-8 pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-white/65 md:pr-40">
          <p>&copy; 2026 NakulaGarage. {isEn ? 'Automotive Spare Parts Store.' : 'Toko Suku Cadang Mobil.'}</p>
          <p className="font-mono text-[10px] text-white/60 text-center sm:text-right">
            JNE · POS / EMS · Lion Parcel · DHL/FedEx · Midtrans QRIS
          </p>
        </div>
      </div>
    </footer>
  );
}
