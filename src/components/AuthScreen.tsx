import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertCircle, ArrowLeft, CheckCircle2, Clock, Eye, EyeOff, Heart, KeyRound, Loader2,
  Lock, Mail, MapPin, Phone, ShieldCheck, Sparkles, Truck, User, X,
} from 'lucide-react';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

interface AuthScreenProps {
  mode: AuthMode;
  onSwitchMode: (mode: AuthMode, options?: { clearForm?: boolean }) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  isLoading: boolean;
  error: string;
  devResetLink: string | null;
  email: string; setEmail: (v: string) => void;
  password: string; setPassword: (v: string) => void;
  name: string; setName: (v: string) => void;
  phone: string; setPhone: (v: string) => void;
  address: string; setAddress: (v: string) => void;
  token: string; setToken: (v: string) => void;
}

const BENEFITS = [
  { icon: CheckCircle2, title: 'Checkout sekali klik', desc: 'Alamat & pengiriman otomatis terisi, tanpa isi form ulang.' },
  { icon: Sparkles, title: 'Diskon member 5%', desc: 'Harga khusus member untuk semua part di katalog.' },
  { icon: Truck, title: 'Lacak paket real-time', desc: 'Pantau posisi kiriman part kamu sampai di bengkel.' },
  { icon: Clock, title: 'Riwayat pesanan rapi', desc: 'Semua order tercatat, gampang dipesan ulang.' },
  { icon: Heart, title: 'Wishlist tersimpan', desc: 'Simpan part incaran dan pantau stoknya kapan saja.' },
];

/** Aturan password sama dengan validasi di server (app.ts /api/auth/register). */
const PASSWORD_RULES = [
  { label: 'Minimal 8 karakter', test: (p: string) => p.length >= 8 },
  { label: 'Huruf besar (A-Z)', test: (p: string) => /[A-Z]/.test(p) },
  { label: 'Huruf kecil (a-z)', test: (p: string) => /[a-z]/.test(p) },
  { label: 'Angka (0-9)', test: (p: string) => /\d/.test(p) },
];

const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

export default function AuthScreen(props: AuthScreenProps) {
  const { mode, onSwitchMode, onSubmit, onClose, isLoading, error, devResetLink } = props;
  const [benefitIdx, setBenefitIdx] = useState(0);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Benefit berganti otomatis
  useEffect(() => {
    const t = setInterval(() => setBenefitIdx((i) => (i + 1) % BENEFITS.length), 3500);
    return () => clearInterval(t);
  }, []);

  // Escape menutup layar sign in
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => setTouched({}), [mode]);

  const touch = (field: string) => setTouched((t) => ({ ...t, [field]: true }));
  const isTab = mode === 'login' || mode === 'register';

  const heading = {
    login: { title: 'Selamat datang kembali', sub: 'Masuk untuk checkout kilat dan lacak pesananmu.' },
    register: { title: 'Buat akun gratis', sub: 'Daftar sekali, nikmati diskon member di setiap belanja.' },
    forgot: { title: 'Lupa password?', sub: 'Masukkan email akunmu, kami kirim link untuk reset.' },
    reset: { title: 'Buat password baru', sub: 'Masukkan token dari email dan password barumu.' },
  }[mode];

  return (
    <MotionConfig reducedMotion="user">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={heading.title}
        className="fixed inset-0 z-[60] h-[100dvh] w-full overflow-y-auto overscroll-contain bg-slate-50 font-sans text-slate-800"
      >
        <div className="min-h-full w-full grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          {/* ===== Panel brand (desktop: kiri, HP: header ringkas) ===== */}
          <aside className="relative overflow-hidden bg-gradient-to-br from-[#80080C] via-[#C01620] to-[#EB1C24] text-white px-5 pt-safe pb-6 lg:px-12 lg:py-12 flex flex-col">
            <div className="absolute inset-0 opacity-[0.07] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:18px_18px]" />
            <motion.div
              aria-hidden
              className="absolute -right-24 -bottom-24 w-72 h-72 lg:w-[28rem] lg:h-[28rem] rounded-full border-[28px] border-white/10"
              animate={{ rotate: 360 }}
              transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
            />

            <div className="relative flex items-center justify-between gap-3 pt-4 lg:pt-0">
              <button type="button" onClick={onClose} className="flex items-center gap-2.5 group cursor-pointer" aria-label="Kembali ke katalog">
                <span className="bg-white text-[#EB1C24] font-black text-base w-10 h-10 rounded-[14px] flex items-center justify-center shadow-md group-hover:scale-105 transition">NG</span>
                <span className="font-extrabold uppercase tracking-tight">NakulaGarage</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 transition cursor-pointer lg:hidden"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative mt-5 lg:mt-auto">
              <p className="hidden lg:block text-xs font-mono uppercase tracking-[0.2em] text-red-100/80">Member NakulaGarage</p>
              <h2 className="hidden lg:block text-4xl font-extrabold leading-tight mt-3 max-w-md">Part klasik incaranmu, sekali klik sampai bengkel.</h2>

              {/* Carousel benefit */}
              <div className="lg:mt-10 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-4 min-h-[84px] max-w-md">
                <AnimatePresence mode="wait">
                  {(() => {
                    const b = BENEFITS[benefitIdx];
                    const Icon = b.icon;
                    return (
                      <motion.div
                        key={benefitIdx}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.3 }}
                        className="flex gap-3"
                      >
                        <span className="w-10 h-10 shrink-0 rounded-xl bg-white text-[#EB1C24] flex items-center justify-center"><Icon className="w-5 h-5" /></span>
                        <div>
                          <p className="font-bold text-sm">{b.title}</p>
                          <p className="text-xs text-red-50/90 mt-0.5">{b.desc}</p>
                        </div>
                      </motion.div>
                    );
                  })()}
                </AnimatePresence>
              </div>
              <div className="flex gap-1.5 mt-3" role="tablist" aria-label="Keuntungan member">
                {BENEFITS.map((b, i) => (
                  <button
                    key={b.title}
                    type="button"
                    role="tab"
                    aria-selected={i === benefitIdx}
                    aria-label={b.title}
                    onClick={() => setBenefitIdx(i)}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${i === benefitIdx ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'}`}
                  />
                ))}
              </div>
            </div>

            <p className="relative hidden lg:flex items-center gap-2 text-xs text-red-100/80 mt-10">
              <ShieldCheck className="w-4 h-4" /> Data akunmu dienkripsi dan tidak dibagikan ke pihak lain.
            </p>
          </aside>

          {/* ===== Form ===== */}
          <main className="relative flex items-start lg:items-center justify-center px-4 py-6 sm:py-10 lg:px-12 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="hidden lg:flex absolute top-6 right-6 items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#EB1C24] px-3 py-2 rounded-lg hover:bg-white transition cursor-pointer"
            >
              <X className="w-4 h-4" /> Tutup
            </button>

            <motion.div
              layout
              className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-xl shadow-slate-200/60 p-5 sm:p-8 -mt-10 lg:mt-0 relative"
            >
              {/* Tab Masuk / Daftar */}
              {isTab ? (
                <div className="relative grid grid-cols-2 p-1 bg-slate-100 rounded-2xl mb-6" role="tablist">
                  {(['login', 'register'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={mode === m}
                      onClick={() => mode !== m && onSwitchMode(m)}
                      className={`relative z-10 py-2.5 text-sm font-bold rounded-xl transition-colors cursor-pointer ${mode === m ? 'text-white' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                      {mode === m && (
                        <motion.span
                          layoutId="auth-tab-pill"
                          className="absolute inset-0 -z-10 rounded-xl bg-[#EB1C24] shadow-md shadow-red-500/30"
                          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                        />
                      )}
                      {m === 'login' ? 'Masuk' : 'Daftar'}
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onSwitchMode('login')}
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#EB1C24] mb-5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Kembali ke Masuk
                </button>
              )}

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={mode}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.22 }}
                >
                  <h3 className="text-2xl font-extrabold text-slate-900 leading-tight">{heading.title}</h3>
                  <p className="text-sm text-slate-500 mt-1 mb-6">{heading.sub}</p>

                  <form onSubmit={onSubmit} noValidate={false} className="space-y-4">
                    {mode === 'login' && <LoginFields {...props} touched={touched} touch={touch} />}
                    {mode === 'register' && <RegisterFields {...props} touched={touched} touch={touch} />}
                    {mode === 'forgot' && (
                      <EmailField value={props.email} onChange={props.setEmail} touched={!!touched.email} onBlur={() => touch('email')} autoFocus />
                    )}
                    {mode === 'reset' && (
                      <>
                        <Field
                          label="Token reset"
                          icon={KeyRound}
                          value={props.token}
                          onChange={props.setToken}
                          placeholder="Tempel token dari email"
                          autoComplete="one-time-code"
                          required
                        />
                        <PasswordField
                          label="Password baru"
                          value={props.password}
                          onChange={props.setPassword}
                          autoComplete="new-password"
                          showRules
                        />
                      </>
                    )}

                    {/* Error dari server: bergetar saat muncul */}
                    <AnimatePresence>
                      {error && (
                        <motion.p
                          key={error}
                          role="alert"
                          initial={{ opacity: 0, x: 0 }}
                          animate={{ opacity: 1, x: [0, -8, 8, -5, 5, 0] }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.4 }}
                          className="flex items-start gap-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0 mt-px" /> {error}
                        </motion.p>
                      )}
                    </AnimatePresence>

                    <SubmitButton mode={mode} isLoading={isLoading} disabled={isLoading || !canSubmit(props)} />

                    {mode === 'forgot' && devResetLink && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
                        <p className="text-xs font-bold text-amber-800">Mode dev (email belum dikonfigurasi). Link reset:</p>
                        <a href={devResetLink} className="mt-1 block break-all text-xs font-bold text-[#EB1C24] underline">{devResetLink}</a>
                      </div>
                    )}
                  </form>

                  {mode === 'login' && (
                    <p className="text-center text-sm text-slate-500 mt-6">
                      Belum punya akun?{' '}
                      <button type="button" onClick={() => onSwitchMode('register')} className="font-bold text-[#EB1C24] hover:underline cursor-pointer">Daftar gratis</button>
                    </p>
                  )}
                  {mode === 'register' && (
                    <p className="text-center text-sm text-slate-500 mt-6">
                      Sudah punya akun?{' '}
                      <button type="button" onClick={() => onSwitchMode('login')} className="font-bold text-[#EB1C24] hover:underline cursor-pointer">Masuk</button>
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}

// ---------------------------------------------------------------------------

type FieldsProps = AuthScreenProps & { touched: Record<string, boolean>; touch: (f: string) => void };

function canSubmit(p: AuthScreenProps): boolean {
  switch (p.mode) {
    case 'login': return isValidEmail(p.email) && p.password.length > 0;
    case 'register':
      return !!p.name.trim() && isValidEmail(p.email) && p.phone.replace(/\D/g, '').length >= 9
        && !!p.address.trim() && PASSWORD_RULES.every((r) => r.test(p.password));
    case 'forgot': return isValidEmail(p.email);
    case 'reset': return !!p.token.trim() && PASSWORD_RULES.every((r) => r.test(p.password));
  }
}

function LoginFields(p: FieldsProps) {
  return (
    <>
      <EmailField value={p.email} onChange={p.setEmail} touched={!!p.touched.email} onBlur={() => p.touch('email')} autoFocus />
      <PasswordField
        label="Password"
        value={p.password}
        onChange={p.setPassword}
        autoComplete="current-password"
        labelAction={
          <button type="button" onClick={() => p.onSwitchMode('forgot')} className="text-xs font-bold text-[#EB1C24] hover:underline cursor-pointer">
            Lupa password?
          </button>
        }
      />
    </>
  );
}

function RegisterFields(p: FieldsProps) {
  const phoneDigits = p.phone.replace(/\D/g, '');
  return (
    <>
      <Field
        label="Nama lengkap"
        icon={User}
        value={p.name}
        onChange={p.setName}
        onBlur={() => p.touch('name')}
        placeholder="Contoh: Takumi Fujiwara"
        autoComplete="name"
        required
        autoFocus
        status={p.touched.name ? (p.name.trim() ? 'valid' : 'invalid') : undefined}
        hint={p.touched.name && !p.name.trim() ? 'Nama wajib diisi' : undefined}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <EmailField value={p.email} onChange={p.setEmail} touched={!!p.touched.email} onBlur={() => p.touch('email')} />
        <Field
          label="No. WhatsApp"
          icon={Phone}
          type="tel"
          inputMode="tel"
          value={p.phone}
          onChange={(v) => p.setPhone(v.replace(/[^\d+\s-]/g, ''))}
          onBlur={() => p.touch('phone')}
          placeholder="0812xxxxxxxx"
          autoComplete="tel"
          required
          status={p.touched.phone ? (phoneDigits.length >= 9 ? 'valid' : 'invalid') : undefined}
          hint={p.touched.phone && phoneDigits.length < 9 ? 'Minimal 9 digit' : undefined}
        />
      </div>
      <PasswordField label="Password" value={p.password} onChange={p.setPassword} autoComplete="new-password" showRules />
      <Field
        label="Alamat pengiriman"
        icon={MapPin}
        multiline
        value={p.address}
        onChange={p.setAddress}
        onBlur={() => p.touch('address')}
        placeholder="Jalan, RT/RW, kecamatan, kota, kode pos"
        autoComplete="street-address"
        required
        status={p.touched.address ? (p.address.trim() ? 'valid' : 'invalid') : undefined}
        hint={p.touched.address && !p.address.trim() ? 'Alamat wajib diisi' : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------------------

interface FieldProps {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  autoFocus?: boolean;
  multiline?: boolean;
  status?: 'valid' | 'invalid';
  hint?: string;
  labelAction?: React.ReactNode;
  trailing?: React.ReactNode;
  onKeyEvent?: (e: React.KeyboardEvent) => void;
}

function Field({
  label, icon: Icon, value, onChange, onBlur, type = 'text', inputMode, placeholder, autoComplete,
  required, autoFocus, multiline, status, hint, labelAction, trailing, onKeyEvent,
}: FieldProps) {
  const id = useMemo(() => 'f-' + label.toLowerCase().replace(/[^a-z]+/g, '-'), [label]);
  const ring =
    status === 'invalid' ? 'border-red-300 focus-within:border-red-400 focus-within:ring-red-100'
    : status === 'valid' ? 'border-emerald-300 focus-within:border-emerald-400 focus-within:ring-emerald-100'
    : 'border-slate-200 focus-within:border-[#EB1C24] focus-within:ring-red-100';
  const common = {
    id,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
    onBlur,
    placeholder,
    autoComplete,
    required,
    autoFocus,
    onKeyUp: onKeyEvent,
    onKeyDown: onKeyEvent,
    'aria-invalid': status === 'invalid' || undefined,
    'aria-describedby': hint ? `${id}-hint` : undefined,
    className: 'peer w-full bg-transparent outline-none text-sm text-slate-900 placeholder:text-slate-400',
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label htmlFor={id} className="text-xs font-bold text-slate-700">{label}</label>
        {labelAction}
      </div>
      <div className={`group flex ${multiline ? 'items-start' : 'items-center'} gap-2.5 bg-slate-50 focus-within:bg-white border rounded-xl px-3.5 py-3 ring-4 ring-transparent transition-all duration-200 ${ring}`}>
        <Icon className={`w-4 h-4 shrink-0 text-slate-400 group-focus-within:text-[#EB1C24] transition-colors ${multiline ? 'mt-0.5' : ''}`} />
        {multiline
          ? <textarea rows={2} {...common} className={common.className + ' resize-none'} />
          : <input type={type} inputMode={inputMode} {...common} />}
        {trailing}
        {!trailing && status === 'valid' && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />}
      </div>
      <AnimatePresence>
        {hint && (
          <motion.p
            id={`${id}-hint`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="text-[11px] font-semibold text-red-600 mt-1"
          >
            {hint}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function EmailField({ value, onChange, touched, onBlur, autoFocus }: {
  value: string; onChange: (v: string) => void; touched: boolean; onBlur: () => void; autoFocus?: boolean;
}) {
  const valid = isValidEmail(value);
  return (
    <Field
      label="Email"
      icon={Mail}
      type="email"
      inputMode="email"
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      placeholder="nama@email.com"
      autoComplete="email"
      required
      autoFocus={autoFocus}
      status={touched && value ? (valid ? 'valid' : 'invalid') : undefined}
      hint={touched && value && !valid ? 'Format email belum benar' : undefined}
    />
  );
}

function PasswordField({ label, value, onChange, autoComplete, showRules, labelAction }: {
  label: string; value: string; onChange: (v: string) => void; autoComplete: string; showRules?: boolean; labelAction?: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const passed = PASSWORD_RULES.filter((r) => r.test(value)).length;
  const strength = [
    { label: 'Lemah', color: 'bg-red-500', text: 'text-red-600' },
    { label: 'Lemah', color: 'bg-red-500', text: 'text-red-600' },
    { label: 'Sedang', color: 'bg-amber-500', text: 'text-amber-600' },
    { label: 'Hampir', color: 'bg-lime-500', text: 'text-lime-600' },
    { label: 'Kuat', color: 'bg-emerald-500', text: 'text-emerald-600' },
  ][passed];

  return (
    <div>
      <Field
        label={label}
        icon={Lock}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder="••••••••"
        autoComplete={autoComplete}
        required
        labelAction={labelAction}
        onKeyEvent={(e) => setCapsLock(e.getModifierState?.('CapsLock') ?? false)}
        trailing={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'}
            className="p-1 -m-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        }
      />
      {capsLock && <p className="text-[11px] font-semibold text-amber-600 mt-1">Caps Lock sedang aktif</p>}

      {showRules && value.length > 0 && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-2.5">
          <div className="flex items-center gap-2">
            <div className="flex-1 grid grid-cols-4 gap-1">
              {PASSWORD_RULES.map((_, i) => (
                <span key={i} className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <motion.span
                    className={`block h-full ${strength.color}`}
                    initial={false}
                    animate={{ width: i < passed ? '100%' : '0%' }}
                    transition={{ duration: 0.25 }}
                  />
                </span>
              ))}
            </div>
            <span className={`text-[11px] font-bold w-12 text-right ${strength.text}`}>{strength.label}</span>
          </div>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2">
            {PASSWORD_RULES.map((r) => {
              const ok = r.test(value);
              return (
                <li key={r.label} className={`flex items-center gap-1.5 text-[11px] transition-colors ${ok ? 'text-emerald-600 font-semibold' : 'text-slate-400'}`}>
                  <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${ok ? '' : 'opacity-40'}`} /> {r.label}
                </li>
              );
            })}
          </ul>
        </motion.div>
      )}
    </div>
  );
}

function SubmitButton({ mode, isLoading, disabled }: { mode: AuthMode; isLoading: boolean; disabled: boolean }) {
  const label = { login: 'Masuk', register: 'Buat Akun', forgot: 'Kirim Link Reset', reset: 'Simpan Password Baru' }[mode];
  const loading = { login: 'Memeriksa akun...', register: 'Membuat akun...', forgot: 'Mengirim...', reset: 'Menyimpan...' }[mode];
  return (
    <motion.button
      type="submit"
      disabled={disabled}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-[#C01620] to-[#EB1C24] shadow-lg shadow-red-500/25 hover:shadow-red-500/40 transition-shadow disabled:from-slate-300 disabled:to-slate-300 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
    >
      {isLoading ? <><Loader2 className="w-4 h-4 animate-spin" /> {loading}</> : label}
    </motion.button>
  );
}
