import { useEffect, useRef, useState } from 'react';
import type { Order } from '../types';
import { formatPaymentDeadline, qrisLinkCutoff } from '../lib/orders';

type Summary = Pick<Order, 'id' | 'status' | 'total' | 'shippingFee' | 'paymentDueAt' | 'paymentDetails'>;

interface Props {
  order?: Summary;
  admin?: boolean;
  token?: string;
  onUpdate?: (summary: Summary) => void;
}

export default function PaymentStatus({ order, token, onUpdate, admin }: Props) {
  const [summary, setSummary] = useState(order);
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const checking = useRef(false);

  async function refresh() {
    if (!token || checking.current) return;
    checking.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/orders/payment-status', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
      });
      if (response.status === 403 || response.status === 404) {
        setError('Akses pembayaran berakhir. Buka kembali riwayat pesanan atau minta tautan lewat email.');
        return;
      }
      if (!response.ok) throw new Error();
      const next: Summary = await response.json();
      setSummary(next);
      onUpdate?.(next);
    } catch {
      setError('Status belum dapat diperiksa. Coba lagi sebentar.');
    } finally {
      checking.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!order) void refresh();
  }, [token]);

  useEffect(() => {
    if (summary?.status !== 'Pending' || !summary.paymentDetails.midtrans?.url) return;
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [summary, token]);

  const link = summary?.paymentDetails?.midtrans;
  const channelLabel = link?.channel === 'credit_card'
    ? 'Kartu Kredit'
    : link?.channel && link.channel !== 'other_qris'
      ? 'Virtual Account'
      : 'QRIS';
  const openUntil = summary?.paymentDueAt && qrisLinkCutoff(summary.paymentDueAt);
  const closed = openUntil && +openUntil <= Date.now();
  const pending = summary?.status === 'Pending';
  const cancelled = summary?.status === 'Cancelled' || summary?.status === 'Expired';
  return (
    <div className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
      {summary && <>
        {!order && <p className="font-mono text-xs">{summary.id}</p>}
        {pending ? <>
          <p>{link?.url ? 'Total akhir' : 'Estimasi total'} <strong>Rp {summary.total.toLocaleString('id-ID')}</strong></p>
          {link?.url && <p>Ongkir Rp {summary.shippingFee.toLocaleString('id-ID')}</p>}
          {closed ? <p>Waktu membuka tautan pembayaran baru sudah habis. Cek status jika kamu sudah membayar.</p>
            : link?.url ? <>
              {openUntil && <p>Buka tautan {channelLabel} sebelum {formatPaymentDeadline(openUntil)}.</p>}
              <a href={link.url} target="_blank" rel="noopener noreferrer"
                className="inline-block rounded-lg bg-brand px-4 py-3 font-bold text-white">
                {admin ? `Buka halaman ${channelLabel}` : `Bayar dengan ${channelLabel}`}{link.environment === 'sandbox' && ' (Sandbox)'}
              </a>
              {admin && <button type="button" className="ml-3 min-h-11 underline" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link.url!);
                  setCopyMessage('Tautan disalin.');
                } catch { setCopyMessage('Salin dengan klik kanan pada tautan.'); }
              }}>Salin link</button>}
              {copyMessage && <p role="status">{copyMessage}</p>}
            </> : <p>Menunggu konfirmasi ongkir dari admin. Cek status untuk membuka QRIS setelah ongkir final.</p>}
          {summary.paymentDueAt && <p className="text-xs">Batas bayar {formatPaymentDeadline(summary.paymentDueAt)}</p>}
        </> : <p role="status" className="font-bold">{cancelled ? 'Pesanan sudah ditutup.' : 'Pembayaran lunas.'}</p>}
      </>}
      {token && (pending || !summary) && <button type="button" className="min-h-11 font-bold underline" disabled={busy}
        onClick={() => void refresh()}>{busy ? 'Memeriksa…' : 'Cek status pembayaran'}</button>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
    </div>
  );
}
