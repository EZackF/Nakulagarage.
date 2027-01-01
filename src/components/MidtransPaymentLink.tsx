import { useEffect, useState, type FormEvent } from 'react';
import type { MidtransChannel, Order } from '../types';
import { formatPaymentDeadline, qrisLinkCutoff, QRIS_MAX_IDR } from '../lib/orders';

interface ChannelOption {
  id: MidtransChannel;
  label: string;
  maxAmount: number;
}

const DEFAULT_CHANNELS: ChannelOption[] = [
  { id: 'other_qris', label: 'QRIS', maxAmount: QRIS_MAX_IDR },
];

export default function MidtransPaymentLink({ order, onCreated }: { order: Order; onCreated: (order: Order) => void }) {
  const link = order.paymentDetails?.midtrans;
  const [channels, setChannels] = useState<ChannelOption[]>(DEFAULT_CHANNELS);
  const [channelsLoaded, setChannelsLoaded] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState<MidtransChannel>(link?.channel ?? 'other_qris');
  const [fee, setFee] = useState(link ? String(order.shippingFee) : '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/payment-channels')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data?.channels) && data.channels.length > 0) {
          const list: ChannelOption[] = data.channels;
          setChannels(list);
          if (!link) {
            const subtotal = Math.round(order.subtotal);
            const fitting = list.find((c) => c.maxAmount >= subtotal) ?? list[0];
            setSelectedChannel((prev) => {
              const cur = list.find((c) => c.id === prev);
              return cur && cur.maxAmount >= subtotal ? prev : fitting.id;
            });
          }
        }
      })
      .catch(() => {})
      .finally(() => { if (active) setChannelsLoaded(true); });
    return () => { active = false; };
  }, [link, order.subtotal]);

  const currentChannel = channels.find((c) => c.id === selectedChannel) ?? channels[0];

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.id)}/payment-link`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shippingFee: Number(fee), channel: selectedChannel }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.paymentDetails?.midtrans?.url) {
        setMessage(result?.error ?? 'Tautan gagal dibuat. Muat ulang pesanan dan coba lagi.');
        return;
      }
      onCreated(result);
    } catch {
      setMessage('Koneksi gagal. Coba lagi dengan ongkir yang sama.');
    } finally {
      setBusy(false);
    }
  }

  const qrCutoff = order.paymentDueAt ? qrisLinkCutoff(order.paymentDueAt).toISOString() : null;
  const oldLink = Boolean(link && (link.expiresAt !== qrCutoff || (channelsLoaded && !channels.some((c) => c.id === link.channel))));
  const maxFee = Math.max(0, currentChannel.maxAmount - Math.round(order.subtotal));

  return (
    <section className="rounded-xl border border-slate-200 p-4 space-y-3">
      <h3 className="font-bold">
        Pembayaran Midtrans ({currentChannel.label}) {link?.environment === 'sandbox' && '(Sandbox)'}
      </h3>
      {qrCutoff ? <>
        <p>Batas bayar {formatPaymentDeadline(order.paymentDueAt!)}.</p>
        <p>Buka link sebelum {formatPaymentDeadline(qrCutoff)} agar pembayaran sempat diselesaikan.</p>
      </> : <p>Pesanan lama ini mendapat waktu bayar 24 jam sejak ongkir dikonfirmasi.</p>}
      {oldLink ? <p>Pesanan ini memakai tautan dengan kanal atau batas bayar berbeda. Periksa detail di Midtrans.</p> : qrCutoff && Date.parse(qrCutoff) <= Date.now() ? <p>Waktu untuk membuka tautan pembayaran baru sudah habis.</p> : (
        <form onSubmit={create} className="space-y-3">
          {channels.length > 1 && (
            <label className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
              <span>Metode Midtrans</span>
              <select
                value={selectedChannel}
                disabled={busy || !!link}
                onChange={(e) => setSelectedChannel(e.target.value as MidtransChannel)}
                className="w-full sm:w-64 min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.label} (maks Rp {ch.maxAmount.toLocaleString('id-ID')})
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
            <span>Ongkir final (Rp)</span>
            <input className="w-full sm:w-44 min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5" type="number" min="0" max={maxFee} step="1" required value={fee}
              disabled={busy || !!link} onChange={e => setFee(e.target.value)} />
          </label>
          {fee !== '' && <p>Total final Rp {(Math.round(order.subtotal) + Number(fee)).toLocaleString('id-ID')}</p>}
          <p>Ongkir &amp; kanal terkunci setelah tautan dibuat.</p>
          <button className="rounded bg-slate-950 px-3 py-2 text-white disabled:opacity-50" disabled={busy} type="submit">
            {busy ? 'Membuat tautan…' : `Konfirmasi ongkir & buat link ${currentChannel.label}`}
          </button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
