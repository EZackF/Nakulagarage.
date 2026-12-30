import { ArrowUp, Mail, Phone } from 'lucide-react';
import logoMark from '../assets/logo-mark.png';
import { WHATSAPP_DISPLAY, whatsappLink } from '../lib/whatsapp';

const QUICK_CATEGORIES = [
  { id: 'engine', label: 'Sistem Mesin' },
  { id: 'brakes', label: 'Kaki-Kaki & Rem' },
  { id: 'electrical', label: 'Kelistrikan & Pengapian' },
  { id: 'exterior', label: 'Eksterior' },
  { id: 'interior', label: 'Interior' },
];

interface FooterProps {
  inert?: boolean;
  isMember: boolean;
  onGoHome: () => void;
  onSelectCategory: (label: string) => void;
  onOpenAllCategories: () => void;
  onOpenOrders: () => void;
  onOpenCart: () => void;
}

export default function Footer({
  inert,
  isMember,
  onGoHome,
  onSelectCategory,
  onOpenAllCategories,
  onOpenOrders,
  onOpenCart,
}: FooterProps) {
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
              Suku cadang mobil baru, NOS, dan copotan untuk kebutuhan harian hingga restorasi. Nomor part dan foto asli dicantumkan di tiap produk.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {['Baru · NOS · Copotan', 'Reguler & Kargo', 'QRIS'].map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-white/[0.06] border border-white/10 px-2 py-0.5 text-[11px] text-white/65"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Kategori cepat */}
          <div className="lg:col-span-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/45 mb-3">
              Kategori Populer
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
                    {cat.label}
                  </a>
                </li>
              ))}
              <li className="pt-0.5">
                <button
                  type="button"
                  onClick={onOpenAllCategories}
                  className="text-xs font-semibold text-brand-border hover:text-white transition-colors cursor-pointer"
                >
                  Lihat semua 13 kategori
                </button>
              </li>
            </ul>
          </div>

          {/* Navigasi & layanan */}
          <div className="lg:col-span-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/45 mb-3">
              Layanan
            </h2>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={onGoHome}
                  className="text-white/75 hover:text-white hover:translate-x-0.5 transition-all cursor-pointer"
                >
                  Katalog Produk
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="text-white/75 hover:text-white hover:translate-x-0.5 transition-all cursor-pointer"
                >
                  {isMember ? 'Riwayat Pesanan' : 'Lacak Pesanan Tamu'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenCart}
                  className="text-white/75 hover:text-white hover:translate-x-0.5 transition-all cursor-pointer"
                >
                  Keranjang Belanja
                </button>
              </li>
              <li className="pt-0.5">
                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="inline-flex items-center gap-1 text-white/55 hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  Kembali ke atas
                </button>
              </li>
            </ul>
          </div>

          {/* Kontak langsung */}
          <div className="lg:col-span-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/45 mb-3">
              Kontak Toko
            </h2>
            <div className="flex flex-col gap-2">
              <a
                href={whatsappLink('Halo NakulaGarage, saya butuh bantuan.')}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 px-3 py-2.5 transition-colors"
              >
                <span className="size-8 shrink-0 rounded-lg bg-[#31634c]/30 text-emerald-300 grid place-items-center">
                  <Phone className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10px] text-white/50">WhatsApp Admin</span>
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
            </div>
          </div>
        </div>

        {/* Baris hak cipta & info kurir/bayar */}
        <div className="mt-8 pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-white/45 md:pr-40">
          <p>&copy; 2026 NakulaGarage. Toko Suku Cadang Mobil.</p>
          <p className="font-mono text-[10px] text-white/40">
            JNE · POS Indonesia · Lion Parcel · Midtrans QRIS
          </p>
        </div>
      </div>
    </footer>
  );
}
