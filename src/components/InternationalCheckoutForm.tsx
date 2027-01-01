import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle, ExternalLink, Globe, Mail, MessageSquare, Package } from 'lucide-react';
import type { CartItem } from '../types';
import {
  INTERNATIONAL_CARRIERS,
  INTERNATIONAL_COUNTRIES,
  calculateInternationalPackageMetrics,
  findRestrictedExportItems,
  type InternationalCarrier,
  type InternationalPackageMetrics,
} from '../lib/international-shipping';
import { isValidInternationalPhone, normalizeInternationalPhone } from '../lib/phone';
import { calculateSubtotal, MEMBER_DISCOUNT_RATE } from '../lib/pricing';
import { useLocale } from '../lib/LocaleContext';

interface InternationalQuoteResponse {
  quoteId: string;
  subtotalIdr: number;
  countryName: string;
  carrier: InternationalCarrier;
  metrics: InternationalPackageMetrics;
  whatsappUrl: string;
  mailtoUrl: string;
  emailed: boolean;
}

interface InternationalCheckoutFormProps {
  cart: CartItem[];
  isMember: boolean;
  defaultName: string;
  defaultEmail: string;
}

export default function InternationalCheckoutForm({
  cart,
  isMember,
  defaultName,
  defaultEmail,
}: InternationalCheckoutFormProps) {
  const { isEn, formatPrice, idrPerUsd } = useLocale();

  const [customerName, setCustomerName] = useState(defaultName);
  const [customerEmail, setCustomerEmail] = useState(defaultEmail);
  const [customerPhone, setCustomerPhone] = useState('');
  const [countryCode, setCountryCode] = useState('US');
  const [customCountry, setCustomCountry] = useState('');
  const [cityPostal, setCityPostal] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [preferredCarrier, setPreferredCarrier] = useState<InternationalCarrier>('DHL Express');
  const [acceptedCustoms, setAcceptedCustoms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [quoteResult, setQuoteResult] = useState<InternationalQuoteResponse | null>(null);

  useEffect(() => {
    setQuoteResult(null);
  }, [cart]);

  const inspectableItems = useMemo(
    () =>
      cart.map((item) => ({
        name: item.product.name,
        category: item.product.category,
        partNumber: item.product.partNumber,
        weight: item.product.weight,
        length: item.product.length,
        width: item.product.width,
        height: item.product.height,
        quantity: item.quantity,
      })),
    [cart],
  );

  const metrics = useMemo(() => calculateInternationalPackageMetrics(inspectableItems), [inspectableItems]);
  const restrictedItems = useMemo(() => findRestrictedExportItems(inspectableItems), [inspectableItems]);
  const subtotalBeforeMember = useMemo(() => calculateSubtotal(cart, false), [cart]);
  const finalSubtotal = useMemo(() => calculateSubtotal(cart, isMember), [cart, isMember]);
  const memberDiscount = subtotalBeforeMember - finalSubtotal;

  const selectedCountry = INTERNATIONAL_COUNTRIES.find((c) => c.code === countryCode) ?? INTERNATIONAL_COUNTRIES[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (restrictedItems.length > 0) {
      setErrorMsg(
        isEn
          ? 'Remove restricted liquids/batteries before requesting international shipping.'
          : 'Hapus barang cairan/oli/aki dari keranjang sebelum meminta pengiriman internasional.',
      );
      return;
    }

    const cleanPhone = normalizeInternationalPhone(customerPhone);
    if (!isValidInternationalPhone(cleanPhone)) {
      setErrorMsg(
        isEn
          ? 'Enter a valid international phone/WhatsApp number with country code (e.g. +1 310 555 0199 or +44 7911 123456).'
          : 'Masukkan nomor telepon/WhatsApp internasional dengan kode negara (contoh: +1 310 555 0199 atau +44 7911 123456).',
      );
      return;
    }

    if (!acceptedCustoms) {
      setErrorMsg(
        isEn
          ? 'Please acknowledge customs duties and destination import taxes to continue.'
          : 'Harap centang persetujuan mengenai bea masuk & pajak impor negara tujuan.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/shipping/international-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: cleanPhone,
          countryCode,
          customCountry: countryCode === 'OTHER' ? customCountry.trim() : undefined,
          cityPostal: cityPostal.trim(),
          customerAddress: customerAddress.trim(),
          preferredCarrier,
          acceptedCustomsTerms: acceptedCustoms,
          items: cart.map((item) => ({ product: { id: item.product.id }, quantity: item.quantity })),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.quoteId) {
        setErrorMsg(
          data?.error ||
            (isEn
              ? 'Could not generate shipping quote. Please review your details and try again.'
              : 'Gagal membuat permintaan ongkir internasional. Periksa data Anda lalu coba lagi.'),
        );
        return;
      }
      setQuoteResult(data);
    } catch {
      setErrorMsg(
        isEn
          ? 'Unable to reach server. Please try again in a moment.'
          : 'Gagal terhubung ke server. Silakan coba lagi sebentar.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (quoteResult) {
    return (
      <div className="space-y-4 font-sans text-xs">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
          <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
            <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isEn ? 'International Quote Ready' : 'Permintaan Ongkir Internasional Siap'} ·{' '}
              <span className="font-mono">{quoteResult.quoteId}</span>
            </span>
          </div>
          <p className="text-slate-700 leading-relaxed">
            {isEn
              ? `Verified canonical parts subtotal for ${quoteResult.countryName} via ${quoteResult.carrier} (${quoteResult.metrics.chargeableWeightKg} kg chargeable). Send this verified quote directly to our team to receive exact freight & invoice options.`
              : `Subtotal part kanonik untuk tujuan ${quoteResult.countryName} via ${quoteResult.carrier} (${quoteResult.metrics.chargeableWeightKg} kg tagih) sudah diverifikasi server. Kirim langsung ke admin kami untuk mendapat ongkir final & invoice pembayaran.`}
          </p>
          <div className="rounded-lg bg-white border border-emerald-200/80 px-3 py-2 font-mono text-[11px] flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-600">{isEn ? 'Parts Subtotal:' : 'Subtotal Part:'}</span>
            <span className="font-bold text-ink">
              {formatPrice(quoteResult.subtotalIdr, { prefixEst: isEn })}
              {isEn && (
                <span className="text-slate-400 font-normal ml-1.5">
                  (Rp {quoteResult.subtotalIdr.toLocaleString('id-ID')})
                </span>
              )}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={quoteResult.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-11 rounded-xl bg-[#31634c] hover:bg-[#264e3c] px-4 py-2.5 text-white font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors"
          >
            <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isEn ? 'Send Quote via WhatsApp' : 'Kirim Quote via WhatsApp'}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
          </a>
          <a
            href={quoteResult.mailtoUrl}
            className="min-h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2.5 text-ink font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Mail className="w-4 h-4 shrink-0 text-brand" aria-hidden="true" />
            <span>{isEn ? 'Send Quote via Email' : 'Kirim Quote via Email'}</span>
          </a>
        </div>

        <button
          type="button"
          onClick={() => setQuoteResult(null)}
          className="text-xs font-semibold text-slate-500 hover:text-brand underline cursor-pointer"
        >
          {isEn ? 'Edit shipping destination details' : 'Ubah detail alamat internasional'}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 text-sm font-mono">
      <div className="rounded-xl border border-[#e5e0d4] bg-[#faf9f5] p-3 font-sans text-xs text-slate-700 leading-relaxed flex items-start gap-2.5">
        <Globe className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          {isEn
            ? 'Direct export from Indonesia to US, Europe, UK, Australia, Japan & Asia via DHL Express, FedEx, or Pos EMS. Submit your verified cart below for exact air-freight calculation & payment invoice.'
            : 'Pengiriman ekspor langsung dari Indonesia ke US, Eropa, Australia, Jepang & Asia via DHL Express, FedEx, atau Pos EMS. Kirim keranjang terverifikasi di bawah untuk estimasi ongkir resmi & invoice pembayaran.'}
        </p>
      </div>

      {restrictedItems.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3.5 font-sans text-xs text-red-800 space-y-1.5"
        >
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {isEn ? 'Restricted items for air export detected' : 'Terdapat produk tidak dapat dikirim ke luar negeri'}
          </p>
          <p className="text-[11px] leading-relaxed">
            {isEn
              ? 'Oils, fluids, aerosols, and batteries are domestic Indonesia only. Remove these item(s) to proceed with international shipping:'
              : 'Oli, cairan, aerosol, dan aki hanya melayani pengiriman domestik Indonesia. Hapus item berikut dari keranjang untuk pengiriman internasional:'}
          </p>
          <ul className="list-disc pl-4 text-[11px] font-semibold">
            {restrictedItems.map((item) => (
              <li key={item.name}>{item.name}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="intl-name" className="text-slate-600 font-bold text-xs">
          {isEn ? 'Recipient Full Name *' : 'Nama Lengkap Penerima *'}
        </label>
        <input
          id="intl-name"
          type="text"
          required
          minLength={2}
          maxLength={120}
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder={isEn ? 'e.g. Alex Miller' : 'Contoh: Alex Miller'}
          className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="intl-email" className="text-slate-600 font-bold text-xs">Email *</label>
          <input
            id="intl-email"
            type="email"
            required
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            placeholder="buyer@example.com"
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="intl-phone" className="text-slate-600 font-bold text-xs">
            {isEn ? 'International Phone / WhatsApp *' : 'No. Telepon / WA Internasional *'}
          </label>
          <input
            id="intl-phone"
            type="tel"
            required
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="+1 310 555 0199"
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="intl-country" className="text-slate-600 font-bold text-xs">
            {isEn ? 'Destination Country *' : 'Negara Tujuan *'}
          </label>
          <select
            id="intl-country"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-sans text-xs font-semibold focus:outline-none focus:border-brand"
          >
            {INTERNATIONAL_COUNTRIES.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name} ({country.region})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="intl-carrier" className="text-slate-600 font-bold text-xs">
            {isEn ? 'Preferred Carrier *' : 'Pilihan Kurir Ekspor *'}
          </label>
          <select
            id="intl-carrier"
            value={preferredCarrier}
            onChange={(e) => setPreferredCarrier(e.target.value as InternationalCarrier)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-sans text-xs font-semibold focus:outline-none focus:border-brand"
          >
            {INTERNATIONAL_CARRIERS.map((carrier) => (
              <option key={carrier} value={carrier}>
                {carrier}
              </option>
            ))}
          </select>
        </div>
      </div>

      {countryCode === 'OTHER' && (
        <div className="flex flex-col gap-1">
          <label htmlFor="intl-custom-country" className="text-slate-600 font-bold text-xs">
            {isEn ? 'Specify Destination Country *' : 'Tulis Nama Negara Tujuan *'}
          </label>
          <input
            id="intl-custom-country"
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={customCountry}
            onChange={(e) => setCustomCountry(e.target.value)}
            placeholder={isEn ? 'e.g. Sweden, Spain, South Africa' : 'Contoh: Swedia, Spanyol, Swiss'}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-sans focus:outline-none focus:border-brand"
          />
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="intl-city-postal" className="text-slate-600 font-bold text-xs">
          {isEn ? 'City, State/Province & Postal/ZIP Code *' : 'Kota, Negara Bagian & Kode Pos *'}
        </label>
        <input
          id="intl-city-postal"
          type="text"
          required
          minLength={2}
          maxLength={120}
          value={cityPostal}
          onChange={(e) => setCityPostal(e.target.value)}
          placeholder={isEn ? 'e.g. Los Angeles, CA 90210' : 'Contoh: Los Angeles, CA 90210 / Berlin 10115'}
          className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-sans focus:outline-none focus:border-brand"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="intl-address" className="text-slate-600 font-bold text-xs">
          {isEn ? 'Street Address *' : 'Alamat Lengkap Tujuan *'}
        </label>
        <textarea
          id="intl-address"
          required
          rows={2}
          minLength={5}
          maxLength={1000}
          value={customerAddress}
          onChange={(e) => setCustomerAddress(e.target.value)}
          placeholder={isEn ? 'Street name, house/suite number...' : 'Nama jalan, nomor rumah/apartemen...'}
          className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 font-sans focus:outline-none focus:border-brand"
        />
      </div>

      {/* Express Volumetric & Subtotal Box */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col gap-2 font-mono text-xs mt-1">
        <div className="flex items-center justify-between text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-sans font-semibold text-slate-700">
            <Package className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            {isEn ? 'Air Express Chargeable Weight' : 'Berat Tagih Ekspor (Volumetrik /5000)'}
          </span>
          <span className="font-bold text-slate-900">{metrics.chargeableWeightKg} kg</span>
        </div>
        <p className="font-sans text-[11px] text-slate-500">
          {isEn
            ? `Actual ${metrics.actualWeightKg} kg · Volumetric ${metrics.volumetricWeightKg} kg · Est. transit ${selectedCountry.etd}`
            : `Berat aktual ${metrics.actualWeightKg} kg · Volumetrik ${metrics.volumetricWeightKg} kg · Estimasi ${selectedCountry.etd}`}
        </p>

        {metrics.isOversized && (
          <p className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-2 font-sans text-[11px] text-amber-900 font-medium">
            {isEn
              ? 'Oversized / heavy parcel (>20 kg or ≥100 cm): air-cargo or split-box quote will be confirmed by admin.'
              : 'Paket oversized / berat (>20 kg atau ≥100 cm): admin akan menghitungkan opsi kargo udara / pecah koli terbaik.'}
          </p>
        )}

        <div className="h-px bg-slate-200 my-1" />

        <div className="flex justify-between text-slate-600">
          <span>{isEn ? 'Parts subtotal:' : 'Subtotal suku cadang:'}</span>
          <span className="font-bold text-slate-800">{formatPrice(subtotalBeforeMember)}</span>
        </div>
        {memberDiscount > 0 && (
          <div className="flex justify-between text-emerald-700">
            <span>{isEn ? `Member Discount ${MEMBER_DISCOUNT_RATE * 100}%:` : `Diskon Member ${MEMBER_DISCOUNT_RATE * 100}%:`}</span>
            <span className="font-bold">− {formatPrice(memberDiscount)}</span>
          </div>
        )}
        <div className="flex justify-between items-center text-sm text-slate-900 pt-1 border-t border-slate-200">
          <span className="font-bold">{isEn ? 'Parts Total (excl. freight):' : 'Total Part (belum ongkir):'}</span>
          <span className="text-brand font-black">{formatPrice(finalSubtotal, { prefixEst: isEn })}</span>
        </div>
        {isEn && (
          <p className="font-sans text-[11px] text-slate-500">
            Canonical catalog total: Rp {finalSubtotal.toLocaleString('id-ID')} (1 USD ≈ Rp {idrPerUsd.toLocaleString('id-ID')}).
          </p>
        )}
      </div>

      {/* Customs & Import Duties Disclosure */}
      <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 font-sans text-[11px] text-slate-700 leading-relaxed cursor-pointer">
        <input
          type="checkbox"
          checked={acceptedCustoms}
          onChange={(e) => setAcceptedCustoms(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 rounded accent-brand cursor-pointer"
        />
        <span>
          {isEn
            ? 'I understand that destination import duties, VAT/sales tax, and local customs clearance fees are the responsibility of the buyer, and international export covers dry non-liquid parts only.'
            : 'Saya memahami bahwa bea masuk, pajak impor (VAT/sales tax), dan biaya kepabeanan negara tujuan menjadi tanggung jawab pembeli, serta pengiriman ekspor hanya mencakup suku cadang kering (non-cairan/non-aki).'}
        </span>
      </label>

      {errorMsg && (
        <p role="alert" className="font-sans text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {errorMsg}
        </p>
      )}

      <p className="font-sans text-[11px] text-slate-500">
        {isEn
          ? 'Your contact and shipping details are strictly used to prepare your international freight quote under Indonesia PDP Law (UU PDP).'
          : 'Data kontak dan alamat hanya dipakai untuk menghitung estimasi ongkir internasional dan menghubungi Anda sesuai UU PDP.'}
      </p>

      <button
        type="submit"
        disabled={submitting || restrictedItems.length > 0}
        className="button-feedback w-full min-h-11 py-3 bg-brand enabled:hover:bg-brand-hover text-white font-sans font-bold text-xs rounded-xl mt-1 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
      >
        <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          {submitting
            ? (isEn ? 'Preparing Verified Quote...' : 'Memverifikasi Permintaan...')
            : (isEn ? 'Request International Shipping Quote' : 'Minta Estimasi Ongkir Internasional')}
        </span>
      </button>
    </form>
  );
}
