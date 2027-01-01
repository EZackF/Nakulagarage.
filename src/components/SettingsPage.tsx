import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  ChevronRight,
  ClipboardList,
  Globe,
  HelpCircle,
  LogIn,
  Mail,
  MessageSquare,
  RotateCcw,
  Settings,
  ShieldCheck,
  Truck,
  User,
  UserPlus,
} from 'lucide-react';
import UserProfile from './UserProfile';
import { STORE_FAQS, STORE_FAQS_EN } from '../data/faq';
import { STORE_POLICIES, STORE_POLICIES_EN, type PolicyTabId } from '../data/policies';
import { useLocale } from '../lib/LocaleContext';
import { MEMBER_DISCOUNT_RATE } from '../lib/pricing';
import { whatsappLink } from '../lib/whatsapp';

export type SettingsSection = 'account' | 'language' | 'faq';

interface SettingsPageProps {
  section: SettingsSection;
  onChangeSection: (section: SettingsSection) => void;
  currentUser: any;
  onProfileUpdate: (updatedUser: any) => void;
  onLogout: () => void;
  onLogoutAll: () => void;
  onPasswordChanged: (message: string) => void;
  onForgotPassword: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenOrders: () => void;
  onOpenPolicy: (tab: PolicyTabId) => void;
  onBackToCatalog: () => void;
}

const POLICY_CARD_META: Array<{ id: PolicyTabId; icon: typeof Truck; label: string; en: string }> = [
  { id: 'shipping', icon: Truck, label: 'Pengiriman (ID & Global)', en: 'Shipping (ID & Global)' },
  { id: 'returns', icon: RotateCcw, label: 'Garansi & Retur', en: 'Warranty & Returns' },
  { id: 'privacy', icon: ShieldCheck, label: 'Privasi Data (UU PDP)', en: 'Privacy Policy' },
];

export default function SettingsPage({
  section,
  onChangeSection,
  currentUser,
  onProfileUpdate,
  onLogout,
  onLogoutAll,
  onPasswordChanged,
  onForgotPassword,
  onOpenLogin,
  onOpenRegister,
  onOpenOrders,
  onOpenPolicy,
  onBackToCatalog,
}: SettingsPageProps) {
  const { locale, isEn, setLocale, idrPerUsd } = useLocale();
  const faqs = isEn ? STORE_FAQS_EN : STORE_FAQS;
  const policiesMap = isEn ? STORE_POLICIES_EN : STORE_POLICIES;

  const tabs: Array<{ id: SettingsSection; icon: typeof User; label: string; shortLabel: string }> = [
    { id: 'account', icon: User, label: isEn ? 'Account' : 'Akun', shortLabel: isEn ? 'Account' : 'Akun' },
    { id: 'language', icon: Globe, label: isEn ? 'Language & Currency' : 'Bahasa & Kurs', shortLabel: isEn ? 'Language' : 'Bahasa' },
    { id: 'faq', icon: HelpCircle, label: isEn ? 'FAQ & Help' : 'FAQ & Bantuan', shortLabel: 'FAQ' },
  ];

  return (
    <div className="feature-enter max-w-3xl mx-auto space-y-5 font-sans">
      {/* Header Pengaturan */}
      <div className="rounded-2xl border border-[#ded9cd] bg-white p-4 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="size-10 shrink-0 rounded-xl bg-brand-tint border border-brand-border text-brand grid place-items-center"
              aria-hidden="true"
            >
              <Settings className="w-5 h-5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-ink leading-snug">
                {isEn ? 'Settings' : 'Pengaturan'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {isEn
                  ? 'Manage your account, language & currency, and FAQ & store policies.'
                  : 'Kelola akun, bahasa & mata uang, serta FAQ dan kebijakan toko.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToCatalog}
            className="btn-ghost inline-flex min-h-9 items-center gap-1.5 px-3 text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            <span>{isEn ? 'Catalog' : 'Katalog'}</span>
          </button>
        </div>

        {/* Navigasi 3 Tab Pengaturan */}
        <div
          role="tablist"
          aria-label={isEn ? 'Settings sections' : 'Menu pengaturan'}
          className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2"
        >
          {tabs.map(({ id, icon: Icon, label, shortLabel }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeSection(id)}
                className={`inline-flex min-h-10 items-center justify-center sm:justify-start gap-1.5 rounded-xl border px-2.5 sm:px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-brand bg-brand text-white shadow-xs'
                    : 'border-slate-200 bg-[#faf9f5] text-slate-700 hover:border-brand-border hover:text-brand'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{shortLabel}</span>
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: AKUN */}
      {section === 'account' && (
        currentUser ? (
          <UserProfile
            currentUser={currentUser}
            onProfileUpdate={onProfileUpdate}
            onLogout={onLogout}
            onLogoutAll={onLogoutAll}
            onPasswordChanged={onPasswordChanged}
            onForgotPassword={onForgotPassword}
          />
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xs space-y-5">
            <div className="flex items-start gap-3.5">
              <span
                className="size-11 shrink-0 rounded-xl bg-brand-tint border border-brand-border text-brand grid place-items-center"
                aria-hidden="true"
              >
                <User className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-ink">
                  {isEn ? 'Sign in to your NakulaGarage account' : 'Masuk ke akun NakulaGarage'}
                </h2>
                <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-slate-600">
                  {isEn
                    ? `Members enjoy a ${MEMBER_DISCOUNT_RATE * 100}% member discount, saved shipping addresses, wishlist sync, verified reviews, and unified order history.`
                    : `Member mendapatkan diskon khusus ${MEMBER_DISCOUNT_RATE * 100}%, alamat pengiriman tersimpan, sinkronisasi wishlist, ulasan terverifikasi, dan riwayat pesanan lengkap.`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenLogin}
                className="btn-primary min-h-11 px-4 text-xs inline-flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isEn ? 'Sign In' : 'Masuk ke Akun'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenRegister}
                className="btn-secondary min-h-11 px-4 text-xs inline-flex items-center justify-center gap-2"
              >
                <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isEn ? 'Create New Account' : 'Daftar Akun Baru'}</span>
              </button>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <p className="text-slate-600">
                {isEn
                  ? 'Ordered as a guest without an account?'
                  : 'Pernah checkout sebagai tamu tanpa mendaftar?'}
              </p>
              <button
                type="button"
                onClick={onOpenOrders}
                className="inline-flex items-center gap-1.5 font-bold text-brand hover:underline cursor-pointer self-start sm:self-auto"
              >
                <ClipboardList className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isEn ? 'Track Guest Order' : 'Lacak Pesanan Tamu'}</span>
              </button>
            </div>
          </section>
        )
      )}

      {/* TAB 2: BAHASA & KURS */}
      {section === 'language' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xs space-y-5">
          <div>
            <h2 className="text-base font-bold text-ink">
              {isEn ? 'Language & Display Currency' : 'Bahasa & Mata Uang Tampilan'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {isEn
                ? 'Choose your preferred storefront language and currency display. Your choice is saved automatically in this browser.'
                : 'Pilih bahasa antarmuka dan tampilan kurs yang paling nyaman. Pilihan tersimpan otomatis di browser ini dan dapat diubah kapan saja tanpa login.'}
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label={isEn ? 'Select language and currency' : 'Pilih bahasa dan mata uang'}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            {([
              {
                id: 'id' as const,
                badge: 'ID · Rp',
                title: 'Bahasa Indonesia (IDR)',
                desc: 'Tampilan Bahasa Indonesia dengan harga kanonik Rupiah (Rp) untuk pengiriman domestik Indonesia.',
                descEn: 'Indonesian storefront with canonical Indonesian Rupiah (Rp) pricing for domestic shipping.',
              },
              {
                id: 'en' as const,
                badge: 'EN · USD',
                title: 'English (Estimated USD)',
                desc: `Antarmuka Bahasa Inggris dengan estimasi kurs USD (1 USD ≈ Rp ${idrPerUsd.toLocaleString('id-ID')}) untuk pembeli internasional.`,
                descEn: `English storefront with estimated USD display (1 USD ≈ Rp ${idrPerUsd.toLocaleString('id-ID')}) for international buyers.`,
              },
            ]).map((opt) => {
              const selected = locale === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setLocale(opt.id)}
                  className={`flex flex-col items-start text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                    selected
                      ? 'border-brand bg-brand-tint ring-1 ring-brand-border'
                      : 'border-slate-200 bg-[#faf9f5] hover:border-brand-border'
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-mono font-bold text-ink">
                      <Globe className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                      {opt.badge}
                    </span>
                    {selected && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand">
                        <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        {isEn ? 'Active' : 'Aktif'}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-sm font-bold text-ink">{opt.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {isEn ? opt.descEn : opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-[#e5e0d4] bg-[#faf9f5] p-4 text-xs text-slate-600 leading-relaxed space-y-1">
            <p className="font-bold text-ink">
              {isEn ? 'Currency & International Orders Note' : 'Catatan Kurs & Pesanan Luar Negeri'}
            </p>
            <p>
              {isEn
                ? `All canonical catalog prices are maintained in Indonesian Rupiah (IDR). Displayed USD prices are estimates at 1 USD ≈ Rp ${idrPerUsd.toLocaleString('id-ID')}. You can also share direct English links using ?lang=en.`
                : `Seluruh harga resmi di sistem menggunakan Rupiah (IDR). Tampilan USD bersifat estimasi (1 USD ≈ Rp ${idrPerUsd.toLocaleString('id-ID')}). Untuk pembeli luar negeri, tautan langsung berbahasa Inggris dapat diakses lewat parameter ?lang=en.`}
            </p>
          </div>
        </section>
      )}

      {/* TAB 3: FAQ & BANTUAN */}
      {section === 'faq' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xs space-y-6">
          <div>
            <h2 className="text-base font-bold text-ink">
              {isEn ? 'Frequently Asked Questions' : 'Pertanyaan Umum (FAQ)'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {isEn
                ? 'Answers on OEM/NOS part authenticity, fitment verification, domestic & worldwide shipping, and return protection.'
                : 'Informasi mengenai keaslian part OEM/NOS, cek kecocokan mobil, pengiriman domestik & internasional, serta klaim retur.'}
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {faqs.map((item) => (
              <details key={item.question} className="group py-3 first:pt-0 last:pb-0">
                <summary className="cursor-pointer list-none flex items-center justify-between gap-3 text-sm font-semibold text-slate-900">
                  <span>{item.question}</span>
                  <ChevronRight
                    className="w-4 h-4 shrink-0 text-slate-400 transition-transform group-open:rotate-90"
                    aria-hidden="true"
                  />
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.answer}</p>
              </details>
            ))}
          </div>

          <div className="pt-5 border-t border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              {isEn ? 'Store Policies' : 'Kebijakan Toko'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {POLICY_CARD_META.map(({ id, icon: Icon, label, en }) => {
                const policy = policiesMap[id];
                return (
                  <div
                    key={id}
                    className="flex flex-col justify-between rounded-xl border border-[#e5e0d4] bg-[#faf9f5] p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <span
                          className="size-7 shrink-0 rounded-lg bg-brand-tint border border-brand-border/80 text-brand grid place-items-center"
                          aria-hidden="true"
                        >
                          <Icon className="w-3.5 h-3.5" strokeWidth={2} />
                        </span>
                        <h4 className="font-bold text-ink text-xs leading-snug">{isEn ? en : label}</h4>
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-600">{policy.summary}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPolicy(id)}
                      className="mt-3 inline-flex items-center gap-1 self-start text-[11px] font-bold text-brand hover:text-brand-hover cursor-pointer"
                    >
                      <span>{isEn ? 'Read full policy' : 'Baca selengkapnya'}</span>
                      <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              {isEn ? 'Still have questions about fitment or international freight?' : 'Masih ada pertanyaan soal kecocokan part atau ongkir?'}
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={whatsappLink(
                  isEn
                    ? 'Hi NakulaGarage, I need assistance with a spare part or shipping quote.'
                    : 'Halo NakulaGarage, saya butuh bantuan mengenai suku cadang atau pengiriman.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#31634c] hover:bg-[#264e3c] px-3.5 py-1.5 text-xs font-bold text-white transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isEn ? 'WhatsApp Support' : 'Chat WhatsApp'}</span>
              </a>
              <a
                href="mailto:nakulagarage8@gmail.com"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors"
              >
                <Mail className="w-3.5 h-3.5 shrink-0 text-brand" aria-hidden="true" />
                <span>Email</span>
              </a>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
