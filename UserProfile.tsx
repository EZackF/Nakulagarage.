import React, { useState, useEffect } from 'react';
import { User, Phone, MapPin, ShieldAlert, CheckCircle2 } from 'lucide-react';

interface UserProfileProps {
  userToken: string;
  currentUser: any;
  onProfileUpdate: (updatedUser: any) => void;
}

export default function UserProfile({ userToken, currentUser, onProfileUpdate }: UserProfileProps) {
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

    // Validasi No HP sederhana (angka saja)
    const phoneRegex = /^[0-9]{10,14}$/;
    if (phone && !phoneRegex.test(phone.trim())) {
      setErrorMsg('Format nomor HP tidak valid. Gunakan 10-14 digit angka saja.');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/me', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`
        },
        body: JSON.stringify({ name, phone, address, city, district, subDistrict, postalCode })
      });
      const data = await res.json();

      if (res.ok) {
        setSuccessMsg('Profil dan alamat pengiriman Anda berhasil diperbarui!');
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
    <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs font-sans">
      <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-6">
        <div className="w-10 h-10 bg-red-50 border border-red-100 rounded-xl flex items-center justify-center text-[#EB1C24]">
          <User className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 uppercase tracking-wider">Pengaturan Profil & Alamat</h2>
          <p className="text-[11px] text-slate-400 font-mono">ID Akun: {currentUser?.id}</p>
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
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-[#EB1C24]"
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
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-[#EB1C24]"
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
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-[#EB1C24] font-sans text-xs leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-slate-500 font-bold">KOTA/KABUPATEN *</label>
            <input type="text" required value={city} onChange={(e) => setCity(e.target.value)} placeholder="Kota" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-[#EB1C24]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-slate-500 font-bold">KECAMATAN *</label>
            <input type="text" required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Kecamatan" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-[#EB1C24]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-slate-500 font-bold">KELURAHAN *</label>
            <input type="text" required value={subDistrict} onChange={(e) => setSubDistrict(e.target.value)} placeholder="Kelurahan" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-[#EB1C24]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-slate-500 font-bold">KODE POS *</label>
            <input type="text" required value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="Kode Pos" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:border-[#EB1C24]" />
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
          className="w-full py-3 bg-[#EB1C24] hover:bg-[#CC141B] disabled:bg-slate-100 disabled:text-slate-400 text-white font-sans text-xs font-bold uppercase tracking-wider rounded-xl transition shadow-md shadow-red-600/10 mt-2 cursor-pointer text-center"
        >
          {loading ? 'Menyimpan...' : 'Simpan Perubahan'}
        </button>
      </form>
    </div>
  );
}