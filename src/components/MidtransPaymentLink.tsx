import { useState, type FormEvent } from 'react';
import type { Order } from '../types';
import { formatPaymentDeadline, qrisLinkCutoff, QRIS_MAX_IDR } from '../lib/orders';

export default function MidtransPaymentLink({ order, onCreated }: { order: Order; onCreated: (order: Order) => void }) {
  const link = order.paymentDetails?.midtrans;
  const [fee, setFee] = useState(link ? String(order.shippingFee) : '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.id)}/payment-link`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shippingFee: Number(fee) }),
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
  const oldLink = link && (link.channel !== 'other_qris' || link.expiresAt !== qrCutoff);

  return (
    <section className="rounded-xl border border-slate-200 p-4 space-y-3">
      <h3 className="font-bold">QRIS Midtrans {link?.environment === 'sandbox' && '(Sandbox)'}</h3>
      {qrCutoff ? <>
        <p>Batas bayar {formatPaymentDeadline(order.paymentDueAt!)}.</p>
        <p>Buka link sebelum {formatPaymentDeadline(qrCutoff)} agar QRIS sempat dibayar.</p>
      </> : <p>Pesanan lama ini mendapat waktu bayar 24 jam sejak ongkir dikonfirmasi.</p>}
      {oldLink ? <p>Pesanan ini memakai tautan dengan batas bayar berbeda. Periksa detail di Midtrans.</p> : qrCutoff && Date.parse(qrCutoff) <= Date.now() ? <p>Waktu untuk membuka QRIS baru sudah habis.</p> : (
        <form onSubmit={create} className="space-y-3">
          <label className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
            <span>Ongkir final (Rp)</span>
            <input className="w-full sm:w-44 min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5" type="number" min="0" max={QRIS_MAX_IDR - order.subtotal} step="1" required value={fee}
              disabled={busy || !!link} onChange={e => setFee(e.target.value)} />
          </label>
          {fee !== '' && <p>Total final Rp {(Math.round(order.subtotal) + Number(fee)).toLocaleString('id-ID')}</p>}
          <p>Ongkir terkunci setelah QRIS dibuat.</p>
          <button className="rounded bg-slate-950 px-3 py-2 text-white disabled:opacity-50" disabled={busy} type="submit">
            {busy ? 'Membuat tautan…' : 'Konfirmasi ongkir dan buat QRIS'}
          </button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
