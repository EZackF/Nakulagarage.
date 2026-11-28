import React, { useState, useEffect } from 'react';
import { MessageSquare, Send, CheckCircle2, ShieldAlert } from 'lucide-react';

export default function FeatureSuggestion({ userToken }: { userToken: string | null }) {
  const [partName, setPartName] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [notes, setNotes] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchSuggestions = async () => {
    if (!userToken) return;
    try {
      const res = await fetch('/api/suggestions/my', {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      if (res.ok) setSuggestions(await res.json());
    } catch (e) {}
  };

  useEffect(() => { fetchSuggestions(); }, [userToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const res = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            ...(userToken ? { 'Authorization': `Bearer ${userToken}` } : {})
        },
        body: JSON.stringify({ partName, brand, model, notes, contactInfo })
      });
      if (!res.ok) throw new Error('Gagal mengirim saran.');
      setSuccess('Saran Anda berhasil dikirim!');
      setPartName(''); setBrand(''); setModel(''); setNotes(''); setContactInfo('');
      fetchSuggestions();
    } catch (e) {
      setError('Gagal mengirim saran.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white rounded-2xl border border-slate-200">
      <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
        <MessageSquare className="w-5 h-5 text-[#EB1C24]" />
        Saran Suku Cadang Toyota
      </h2>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 mb-8">
        <div className="grid grid-cols-2 gap-4">
          <input required placeholder="Nama Part (e.g. Headlamp)" className="border rounded-lg p-2" value={partName} onChange={e=>setPartName(e.target.value)} />
          <input required placeholder="Brand (e.g. Toyota)" className="border rounded-lg p-2" value={brand} onChange={e=>setBrand(e.target.value)} />
        </div>
        <input required placeholder="Model (e.g. AE86)" className="border rounded-lg p-2" value={model} onChange={e=>setModel(e.target.value)} />
        <textarea placeholder="Catatan Tambahan" className="border rounded-lg p-2" value={notes} onChange={e=>setNotes(e.target.value)} />
        <input required placeholder="Info Kontak (Email/WA)" className="border rounded-lg p-2" value={contactInfo} onChange={e=>setContactInfo(e.target.value)} />
        
        {error && <p className="text-red-500 text-xs">{error}</p>}
        {success && <p className="text-emerald-500 text-xs flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> {success}</p>}
        
        <button disabled={loading} className="py-2 bg-[#EB1C24] text-white rounded-lg font-bold">
          {loading ? 'Mengirim...' : 'Kirim Saran'}
        </button>
      </form>

      <div className="border-t pt-6">
        <h3 className="font-bold mb-4">Riwayat Saran Anda</h3>
        {suggestions.length === 0 ? <p className="text-xs text-slate-400">Belum ada saran.</p> : (
            <div className="space-y-3">
                {suggestions.map(s => (
                    <div key={s.id} className="p-3 border rounded-lg text-xs flex justify-between items-center">
                        <div>
                            <p className="font-bold">{s.partName} - {s.model}</p>
                            <p className="text-slate-500">{s.status}</p>
                        </div>
                    </div>
                ))}
            </div>
        )}
      </div>
    </div>
  );
}
