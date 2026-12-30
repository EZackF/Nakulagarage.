import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2,
  Lock, Mail, MapPin, Phone, User, X,
} from 'lucide-react';
import SocialAuthButtons from './SocialAuthButtons';
import logoMark from '../assets/logo-mark.png';
import { betterAuthClient } from '../lib/better-auth-client';
import { isValidPhone } from '../lib/phone';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const SMOOTH_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SMOOTH_EXIT: [number, number, number, number] = [0.4, 0, 1, 1];

interface AuthScreenProps {
  mode: AuthMode;
  reason?: 'default' | 'wishlist';
  linkEmail: string;
  onSwitchMode: (mode: AuthMode, options?: { clearForm?: boolean }) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  isLoading: boolean;
  error: string;
  email: string; setEmail: (v: string) => void;
  password: string; setPassword: (v: string) => void;
  name: string; setName: (v: string) => void;
  phone: string; setPhone: (v: string) => void;
  address: string; setAddress: (v: string) => void;
  token: string; setToken: (v: string) => void;
}

/** Aturan password sama dengan validasi di server (app.ts /api/auth/register). */
const PASSWORD_RULES = [
  { label: 'Minimal 8 karakter', test: (p: string) => p.length >= 8 },
  { label: 'Huruf besar (A-Z)', test: (p: string) => /[A-Z]/.test(p) },
  { label: 'Huruf kecil (a-z)', test: (p: string) => /[a-z]/.test(p) },
  { label: 'Angka (0-9)', test: (p: string) => /\d/.test(p) },
];

const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

export default function AuthScreen(props: AuthScreenProps) {
  const { mode, reason = 'default', onSwitchMode, onSubmit, onClose, isLoading, error } = props;
  const reduceMotion = useReducedMotion();
  const [resending, setResending] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<{ email: string; message: string }>();

  async function resendVerification() {
    const email = props.email.trim();
    setResending(true);
    setVerificationNotice(undefined);
    try {
      let reference: string | null = null;
      const { error } = await betterAuthClient.sendVerificationEmail({
        email,
        fetchOptions: { onResponse: ({ response }) => { reference = response.headers.get('X-Verification-Reference'); } },
      });
      const message = error
        ? 'Belum bisa meminta tautan baru. Coba lagi beberapa saat.'
        : 'Jika akun belum terverifikasi, cek Inbox dan Spam untuk tautan baru.';
      setVerificationNotice({ email, message: reference ? `${message} Kode bantuan: ${reference}` : message });
    } catch {
      setVerificationNotice({ email, message: 'Gagal terhubung. Coba kirim ulang.' });
    } finally {
      setResending(false);
    }
  }
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Escape menutup layar sign in
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => setTouched({}), [mode]);

  const touch = (field: string) => setTouched((t) => ({ ...t, [field]: true }));
  const isTab = mode === 'login' || mode === 'register';

  const heading = props.linkEmail
    ? { title: 'Hubungkan akun Google', sub: 'Masukkan password akun toko ' + props.linkEmail + ' untuk memakai wishlist dan pesanan yang sama.' }
    : reason === 'wishlist' && mode === 'login'
      ? { title: 'Simpan wishlist-mu', sub: 'Masuk dulu supaya produk incaranmu tersimpan di akun dan mudah dibuka lagi.' }
      : reason === 'wishlist' && mode === 'register'
        ? { title: 'Daftar untuk simpan wishlist', sub: 'Buat akun sekali untuk menyimpan wishlist dan dapat diskon member tiap belanja.' }
        : {
            login: { title: 'Selamat datang kembali', sub: 'Masuk untuk melihat wishlist dan riwayat pesanan.' },
            register: { title: 'Buat akun gratis', sub: 'Daftar sekali untuk dapat diskon member tiap belanja.' },
            forgot: { title: 'Lupa password?', sub: 'Masukkan email akunmu, kami kirim link untuk reset.' },
            reset: { title: 'Buat password baru', sub: 'Masukkan token dari email dan password barumu.' },
          }[mode];

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        role="dialog"
        aria-modal="true"
        data-lenis-prevent
        aria-label={heading.title}
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
        animate={reduceMotion
          ? { opacity: 1, transition: { duration: 0.1 } }
          : { opacity: 1, y: 0, transition: { duration: 0.28, ease: SMOOTH_OUT } }}
        exit={reduceMotion
          ? { opacity: 0, transition: { duration: 0.1 } }
          : { opacity: 0, y: 18, transition: { duration: 0.2, ease: SMOOTH_EXIT } }}
        className="fixed inset-0 z-[60] w-full overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] bg-paper font-sans text-slate-800 will-change-[transform,opacity]"
      >
        <div className="min-h-full bg-paper">
          <header className="flex items-center justify-between gap-4 border-b border-white/10 bg-ink px-4 pt-safe text-white sm:px-8">
            <button type="button" onClick={onClose} className="flex min-h-16 items-center gap-2.5 text-base font-bold cursor-pointer" aria-label="Kembali ke katalog">
              <img src={logoMark} alt="" width={36} height={36} className="size-9 shrink-0 rounded-md bg-[#faf8ec] object-cover" />
              NakulaGarage
            </button>
            <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-11 place-items-center rounded-md hover:bg-white/10 cursor-pointer">
              <X className="size-5" />
            </button>
          </header>

          <div className="flex justify-center px-4 py-6 sm:py-12">
            <motion.div
              layout
              initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.985 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: reduceMotion
                  ? { duration: 0.1 }
                  : { duration: 0.28, delay: 0.05, ease: SMOOTH_OUT },
              }}
              className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-5 sm:p-8 shadow-sm"
            >
              {/* Tab Masuk / Daftar */}
              {props.linkEmail ? null : isTab ? (
                <div className="relative grid grid-cols-2 p-1 bg-slate-100 rounded-2xl mb-6" role="tablist">
                  {(['login', 'register'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={mode === m}
                      onClick={() => mode !== m && onSwitchMode(m)}
                      className={`button-feedback relative z-10 py-2.5 text-sm font-bold rounded-xl cursor-pointer ${mode === m ? 'text-white' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                      {mode === m && (
                        <motion.span
                          layoutId="auth-tab-pill"
                          className="absolute inset-0 -z-10 rounded-xl bg-brand"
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
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand mb-5 cursor-pointer"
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

                  {isTab && !props.linkEmail && (
                    <SocialAuthButtons mode={mode} disabled={isLoading} />
                  )}
                  <form onSubmit={onSubmit} noValidate={false} className="space-y-4">
                    {props.linkEmail && <PasswordField label="Password akun toko" value={props.password} onChange={props.setPassword} autoComplete="current-password" />}
                    {mode === 'login' && !props.linkEmail && <LoginFields {...props} touched={touched} touch={touch} />}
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

                    <SubmitButton linking={!!props.linkEmail} mode={mode} isLoading={isLoading} disabled={isLoading || !canSubmit(props)} />
                    {mode === 'login' && !props.linkEmail && (
                      <div>
                        <button type="button" onClick={resendVerification}
                          disabled={resending || isLoading || !isValidEmail(props.email)}
                          className="min-h-11 text-sm font-semibold text-brand hover:underline disabled:opacity-50">
                          {resending ? 'Meminta tautan…' : 'Kirim ulang email verifikasi'}
                        </button>
                        {verificationNotice?.email === props.email.trim() && (
                          <p role="status" className="text-sm text-slate-600">{verificationNotice.message}</p>
                        )}
                      </div>
                    )}
                  </form>

                  {props.linkEmail && <button className="mt-4 text-sm font-semibold text-brand" onClick={() => onSwitchMode('forgot')}>Lupa password akun toko?</button>}
                  {mode === 'login' && !props.linkEmail && (
                    <p className="text-center text-sm text-slate-500 mt-6">
                      Belum punya akun?{' '}
                      <button type="button" onClick={() => onSwitchMode('register')} className="font-bold text-brand hover:underline cursor-pointer">Daftar gratis</button>
                    </p>
                  )}
                  {mode === 'register' && (
                    <p className="text-center text-sm text-slate-500 mt-6">
                      Sudah punya akun?{' '}
                      <button type="button" onClick={() => onSwitchMode('login')} className="font-bold text-brand hover:underline cursor-pointer">Masuk</button>
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </div>
        </div>
      </motion.div>
    </MotionConfig>
  );
}

// ---------------------------------------------------------------------------

type FieldsProps = AuthScreenProps & { touched: Record<string, boolean>; touch: (f: string) => void };

function canSubmit(p: AuthScreenProps): boolean {
  switch (p.mode) {
    case 'login': return isValidEmail(p.email) && p.password.length > 0;
    case 'register':
      return !!p.name.trim() && isValidEmail(p.email) && isValidPhone(p.phone)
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
          <button type="button" onClick={() => p.onSwitchMode('forgot')} className="text-xs font-bold text-brand hover:underline cursor-pointer">
            Lupa password?
          </button>
        }
      />
    </>
  );
}

function RegisterFields(p: FieldsProps) {
  const phoneValid = isValidPhone(p.phone);
  return (
    <>
      <Field
        label="Nama lengkap"
        icon={User}
        value={p.name}
        onChange={p.setName}
        onBlur={() => p.touch('name')}
        placeholder="Contoh: Budi Santoso"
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
          status={p.touched.phone ? (phoneValid ? 'valid' : 'invalid') : undefined}
          hint={p.touched.phone && !phoneValid ? 'Gunakan 10–14 digit nomor HP Indonesia (mis. 0812xxxxxxxx)' : undefined}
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
      <p className="text-[11px] text-slate-500">Data akun, nomor WhatsApp, dan alamat hanya kami pakai untuk memproses pesanan sesuai UU PDP.</p>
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
    : 'border-slate-200 focus-within:border-brand focus-within:ring-red-100';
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
        <Icon className={`w-4 h-4 shrink-0 text-slate-400 group-focus-within:text-brand transition-colors ${multiline ? 'mt-0.5' : ''}`} />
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

function SubmitButton({ mode, isLoading, disabled, linking }: { linking: boolean; mode: AuthMode; isLoading: boolean; disabled: boolean }) {
  const label = linking ? 'Hubungkan dan masuk' : { login: 'Masuk', register: 'Buat Akun', forgot: 'Kirim Link Reset', reset: 'Simpan Password Baru' }[mode];
  const loading = { login: 'Memeriksa akun...', register: 'Membuat akun...', forgot: 'Mengirim...', reset: 'Menyimpan...' }[mode];
  return (
    <button
      type="submit"
      disabled={disabled}
      className="button-feedback w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-bold text-white bg-brand enabled:hover:bg-brand-hover disabled:bg-slate-300 disabled:cursor-not-allowed cursor-pointer"
    >
      {isLoading ? <><Loader2 className="w-4 h-4 animate-spin" /> {loading}</> : label}
    </button>
  );
}
