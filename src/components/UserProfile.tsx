import React, { useState, useEffect } from 'react';
import { User, ShieldAlert, CheckCircle2, LogOut } from 'lucide-react';
import SocialAuthButtons from './SocialAuthButtons';
import { isValidPhone, normalizePhone } from '../lib/phone';

interface UserProfileProps {
  currentUser: any;
  onProfileUpdate: (updatedUser: any) => void;
  onLogout: () => void;
  onLogoutAll: () => void;
  onPasswordChanged: (message: string) => void;
  onForgotPassword: () => void;
}

export default function UserProfile({ currentUser, onProfileUpdate, onLogout, onLogoutAll, onPasswordChanged, onForgotPassword }: UserProfileProps) {
  const [name, setName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [address, setAddress] = useState(currentUser?.address || '');
  const [city, setCity] = useState(currentUser?.city || '');
  const [district, setDistrict] = useState(currentUser?.district || '');
  const [subDistrict, setSubDistrict] = useState(currentUser?.subDistrict || '');
  const [postalCode, setPostalCode] = useState(currentUser?.postalCode || '');
  
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const handlePasswordChange = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const password = fields.get('password');
    if (password !== fields.get('confirmPassword')) {
      setPasswordError('Konfirmasi password belum sama.');
      return;
    }
    setPasswordError('');
    setChangingPassword(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: fields.get('currentPassword'), password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setPasswordError(data.error || 'Gagal mengganti password. Silakan coba lagi.');
        return;
      }
      onPasswordChanged(data.message);
    } catch {
      setPasswordError('Gagal terhubung ke server.');
    } finally {
      setChangingPassword(false);
    }
  };

  // Sinkronkan state lokal jika props currentUser berubah
  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name);
      setPhone(currentUser.phone || '');
      setAddress(currentUser.address || '');
      setCity(currentUser.city || '');
      setDistrict(currentUser.district || '');
      setSubDistrict(currentUser.subDistrict || '');
      setPostalCode(currentUser.postalCode || '');
    }
  }, [currentUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    // Validasi & normalisasi nomor HP (konsisten dengan registrasi dan checkout)
    const cleanPhone = normalizePhone(phone);
    if (phone.trim() && !isValidPhone(cleanPhone)) {
      setErrorMsg('Format nomor HP tidak valid. Gunakan 10-14 digit nomor HP Indonesia (contoh: 0812xxxxxxxx).');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/me', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ name, phone: cleanPhone, address, city, district, subDistrict, postalCode })
      });
      const data = await res.json();

      if (res.ok) {
        setSuccessMsg('Profil dan alamat berhasil disimpan.');
        onProfileUpdate(data); // Update state global di App.tsx secara real-time
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg(data.error || 'Gagal memperbarui profil.');
      }
    } catch (err) {
      setErrorMsg('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="feature-enter max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-4 sm:p-8 shadow-xs font-sans">
      <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-6">
        <div className="w-10 h-10 shrink-0 bg-red-50 border border-red-100 rounded-xl flex items-center justify-center text-brand">
          <User className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 uppercase tracking-wider">Pengaturan Profil &amp; Alamat</h2>
          <p className="text-[11px] text-slate-400 font-mono break-all">ID Akun: {currentUser?.id}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 text-xs font-mono">
        {/* Email (Read-Only) */}
        <div className="flex flex-col gap-1">
          <label className="text-slate-400 font-bold">ALAMAT EMAIL (TIDAK BISA DIUBAH)</label>
          <input
            type="email"
            disabled
            value={currentUser?.email || ''}
            className="bg-slate-50 border border-slate-200 text-slate-400 rounded-lg px-3 py-2.5 focus:outline-none cursor-not-allowed"
          />
        </div>

        {/* Nama Lengkap */}
        <div className="flex flex-col gap-1">
          <label className="text-slate-500 font-bold">NAMA LENGKAP PENERIMA *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Masukkan nama lengkap"
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-brand"
          />
        </div>

        {/* No HP */}
        <div className="flex flex-col gap-1">
          <label className="text-slate-500 font-bold">NOMOR TELEPON / WHATSAPP *</label>
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0812XXXXXXXX (Angka saja)"
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-brand"
          />
        </div>

        {/* Alamat Default */}
        <div className="flex flex-col gap-1">
          <label className="text-slate-500 font-bold">ALAMAT PENGIRIMAN BENGKEL / RUMAH *</label>
          <textarea
            required
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Jalan, RT/RW..."
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-brand font-sans text-xs leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-slate-500 font-bold">KOTA/KABUPATEN *</label>
            <input type="text" required value={city} onChange={(e) => setCity(e.target.value)} placeholder="Kota" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-brand" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-slate-500 font-bold">KECAMATAN *</label>
            <input type="text" required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Kecamatan" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-brand" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-slate-500 font-bold">KELURAHAN *</label>
            <input type="text" required value={subDistrict} onChange={(e) => setSubDistrict(e.target.value)} placeholder="Kelurahan" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-brand" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-slate-500 font-bold">KODE POS *</label>
            <input type="text" required value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="Kode Pos" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-brand" />
          </div>
        </div>

        {errorMsg && (
          <p className="text-[11px] text-red-500 mt-1 flex items-center gap-1 font-mono font-bold leading-tight">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" /> {errorMsg}
          </p>
        )}

        {successMsg && (
          <p className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1 font-mono font-bold leading-tight bg-emerald-50 border border-emerald-150 p-2.5 rounded-lg">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" /> {successMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-11 py-3 bg-brand hover:bg-brand-hover disabled:bg-slate-100 disabled:text-slate-400 text-white font-sans text-xs font-bold uppercase tracking-wider rounded-xl transition shadow-md shadow-red-600/10 mt-2 cursor-pointer text-center"
        >
          {loading ? 'Menyimpan...' : 'Simpan Perubahan'}
        </button>
      </form>

      <SocialAuthButtons mode="link" />

      <details className="mt-7 border-t border-slate-100 pt-5">
        <summary className="cursor-pointer text-sm font-bold text-slate-800">Ganti password</summary>
        <p className="mt-2 text-xs text-slate-500">Setelah disimpan, akun keluar dari semua perangkat.</p>
        <form onSubmit={handlePasswordChange} className="mt-4 space-y-3 text-sm">
          <fieldset disabled={changingPassword} className="space-y-3">
            {[
              { name: 'currentPassword', label: 'Password saat ini', autoComplete: 'current-password' },
              { name: 'password', label: 'Password baru', autoComplete: 'new-password' },
              { name: 'confirmPassword', label: 'Konfirmasi password baru', autoComplete: 'new-password' },
            ].map(({ name, label, autoComplete }) => (
              <label key={name} className="grid gap-1 text-slate-700">
                {label}
                <input type="password" name={name} autoComplete={autoComplete} required
                  className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 focus-visible:outline-brand" />
              </label>
            ))}
            <p className="text-xs text-slate-500">Minimal 8 karakter, dengan huruf besar, huruf kecil, dan angka.</p>
            {passwordError && <p role="alert" className="text-xs font-medium text-red-700">{passwordError}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <button type="submit" className="min-h-11 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-60">
                {changingPassword ? 'Menyimpan…' : 'Simpan password'}
              </button>
              <button type="button" onClick={onForgotPassword} className="min-h-11 font-semibold text-brand hover:underline">
                Reset lewat email
              </button>
            </div>
          </fieldset>
        </form>
      </details>

      <section className="mt-7 flex flex-col gap-4 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-800">Sesi akun</h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">Keranjang tetap tersimpan. Riwayat pesanan tetap terhubung ke akun ini.</p>
        </div>
        <div className="flex shrink-0 flex-col items-stretch sm:items-end gap-2">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Keluar dari akun
          </button>
          <button type="button" onClick={onLogoutAll} className="min-h-11 w-full sm:w-auto rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600">
            Keluar dari semua perangkat
          </button>
        </div>
      </section>
    </div>
  );
}
