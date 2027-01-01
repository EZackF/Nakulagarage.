import { useState, useEffect } from 'react';
import { Package, Clock, ChevronDown, MapPin } from 'lucide-react';
import { Order } from '../types';
import { hasRealPartNumber } from '../lib/product-csv';
import PaymentStatus from './PaymentStatus';

const orderStatusLabel: Record<Order['status'], string> = {
  Pending: 'Belum Bayar', Paid: 'Lunas', Processing: 'Diproses', Shipped: 'Dikirim',
  Delivered: 'Sampai', Cancelled: 'Dibatalkan', Expired: 'Lewat Batas Bayar'
};

interface OrderHistoryProps {
  isMember: boolean;
  defaultEmail?: string;
  guestOrderToken?: string;
}

export default function OrderHistory({ isMember, defaultEmail = '', guestOrderToken = '' }: OrderHistoryProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [guestEmail, setGuestEmail] = useState(defaultEmail);
  const [emailStatus, setEmailStatus] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const showMemberOrders = !guestOrderToken && isMember;
  const [guestReceipt] = useState(() => {
    try { return sessionStorage.getItem('ng-guest-payment'); } catch { return null; }
  });

  const loadOrders = async (path: string, options: RequestInit = {}) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(path, options);
      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) throw new Error(data.error || 'Riwayat pesanan gagal dimuat.');
      setOrders(data);
      setSearched(true);
    } catch (err) {
      setOrders([]);
      setSearched(false);
      setError(err instanceof Error ? err.message : 'Riwayat pesanan gagal dimuat.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (showMemberOrders) void loadOrders('/api/orders/customer');
  }, [showMemberOrders]);

  const requestGuestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setEmailStatus('');
    setError('');
    try {
      const res = await fetch('/api/orders/guest/request-link', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: guestEmail })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tautan gagal diminta. Coba lagi.');
      setEmailStatus(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tautan gagal diminta. Coba lagi.');
    } finally {
      setSending(false);
    }
  };

  const actionClass = 'min-h-11 rounded-lg bg-brand px-4 text-sm font-bold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60';
  const guestForm = !showMemberOrders && !searched && (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-sm">
      <h1 className="text-lg font-bold text-slate-900">Lacak pesanan tamu</h1>
      {!guestOrderToken && guestReceipt && <PaymentStatus token={guestReceipt} />}
      {guestOrderToken && (
        <button type="button" className={actionClass} onClick={() => void loadOrders('/api/orders/guest/view', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: guestOrderToken })
        })}>Lihat pesanan</button>
      )}
      <form onSubmit={requestGuestLink} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 font-bold text-slate-700">
          Email saat checkout
          <input type="email" autoComplete="email" required value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} className="min-h-11 rounded-lg border border-slate-300 bg-slate-50 px-3 font-normal text-slate-900" />
        </label>
        <button type="submit" disabled={sending} className={actionClass}>{sending ? 'Mengirim…' : 'Kirim tautan ke email'}</button>
      </form>
      {emailStatus && <p role="status" className="text-slate-700">{emailStatus}</p>}
    </div>
  );

  const toggleExpandOrder = (id: string) => {
    setExpandedOrderId(prev => (prev === id ? null : id));
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'Pending': return 'bg-amber-50 text-amber-600 border-amber-200';
      case 'Paid': return 'bg-emerald-50 text-emerald-600 border-emerald-200';
      case 'Processing': return 'bg-blue-50 text-blue-600 border-blue-200';
      case 'Shipped': return 'bg-indigo-50 text-indigo-600 border-indigo-200';
      case 'Delivered': return 'bg-teal-50 text-emerald-700 border-emerald-300';
      default: return 'bg-slate-100 text-slate-600';
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 font-mono">
        <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin" />
        <p role="status" className="text-xs text-slate-600 uppercase tracking-widest">Memuat riwayat pesanan…</p>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="feature-enter flex flex-col gap-4 max-w-2xl mx-auto font-sans w-full">
        {guestForm}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {error && showMemberOrders && (
          <button type="button" className={actionClass} onClick={() => void loadOrders('/api/orders/customer')}>Coba lagi</button>
        )}
        {searched && (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center flex flex-col items-center justify-center gap-4 shadow-sm">
            <Package className="w-12 h-12 text-slate-300" />
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Tidak Ada Transaksi</h3>
              <p className="text-xs text-slate-500 mt-1 font-sans">
                {showMemberOrders
                  ? 'Belum ada pesanan di akun ini.'
                  : 'Tidak ada pesanan tamu untuk email ini.'}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="feature-enter flex flex-col gap-5 max-w-4xl mx-auto font-sans">
      <h2 className="text-base font-bold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-3 flex items-center gap-2">
        <Clock className="w-5 h-5 text-brand" /> Riwayat Pesanan
      </h2>

      <div className="flex flex-col gap-4">
        {orders.map((order) => {
          const isExpanded = expandedOrderId === order.id;

          return (
            <div key={order.id} className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              
              {/* HEADER KARTU (RINGKASAN UTAMA) */}
              <button type="button" aria-expanded={isExpanded}
                onClick={() => toggleExpandOrder(order.id)}
                className="w-full text-left p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 cursor-pointer hover:bg-slate-50/50 transition select-none"
              >
                <span className="space-y-1">
                  <span className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-slate-900">{order.id}</span>
                    <span className={`px-2 py-0.5 border rounded text-[9px] font-mono font-bold uppercase ${getStatusBadgeClass(order.status)}`}>
                      {orderStatusLabel[order.status] ?? order.status}
                    </span>
                  </span>
                  <span className="block text-[10px] text-slate-400 font-mono">
                    Tanggal Order: {new Date(order.createdAt).toLocaleDateString('id-ID')}
                  </span>
                </span>

                <span className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto">
                  <span className="text-left sm:text-right font-mono">
                    <span className="text-[9px] text-slate-400 block font-bold uppercase">{order.status === 'Pending' && !order.paymentDetails?.midtrans?.url ? 'Estimasi total' : 'Total tagihan'}</span>
                    <span className="text-sm font-black text-brand">Rp {(order.total ?? 0).toLocaleString('id-ID')}</span>
                  </span>
                  <ChevronDown aria-hidden="true" className={`w-4 h-4 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                </span>
              </button>

              {order.status === 'Pending' && order.paymentToken && (
                <PaymentStatus order={order} token={order.paymentToken} onUpdate={summary => {
                  setOrders(previous => previous.map(item => item.id === order.id ? { ...item, ...summary } : item));
                }} />
              )}
              {/* Rincian Detail Transaksi (Collapse/Expand) */}
              {isExpanded && (
                <div className="feature-enter border-t border-slate-100 bg-slate-50/50 p-4 sm:p-5 flex flex-col gap-5">
                  
                  {/* List Barang yang dibeli */}
                  <div className="space-y-2.5">
                    <p className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">Item yang Dibeli:</p>
                    <div className="flex flex-col gap-2">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="bg-white border border-slate-200 rounded-lg p-3 flex justify-between items-center text-xs">
                          <div className="space-y-0.5">
                            <h4 className="font-bold text-slate-800 font-sans">{item.product.name}</h4>
                            <p className="text-[10px] text-slate-400 font-mono">
                              {hasRealPartNumber(item.product.partNumber) ? `Part No: ${item.product.partNumber} • ` : ''}Qty: {item.quantity} unit
                            </p>
                          </div>
                          <span className="font-mono font-bold text-slate-700">
                            Rp {((item.product?.price ?? 0) * item.quantity).toLocaleString('id-ID')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Informasi Pengiriman */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                    <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-1">
                      <p className="text-[9px] text-slate-400 font-bold uppercase">Tujuan Pengiriman:</p>
                      <p className="font-bold text-slate-800 font-sans">{order.customerName}</p>
                      <p className="text-slate-500 text-[10px] leading-relaxed font-sans">{order.customerAddress}</p>
                      <p>{[order.destinationCityName, order.destinationProvince].filter(Boolean).join(', ')}</p>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-1">
                      <p className="text-[9px] text-slate-400 font-bold uppercase">Kurir & Resi:</p>
                      <p className="font-bold text-slate-800">{order.shippingCourier} {order.selectedService}</p>
                      <p className="text-slate-500 text-[10px]">
                        No. Resi: <span className="font-bold text-slate-800">{order.trackingNumber || 'Belum Dibuat'}</span>
                      </p>
                    </div>
                  </div>

                  {/* Riwayat Pelacakan Kurir Real-Time */}
                  <div className="space-y-2.5">
                    <p className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">Status Pelacakan Paket:</p>
                    <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col gap-4 font-mono">
                      {order.trackingHistory && order.trackingHistory.map((h, hIdx) => (
                        <div key={hIdx} className="flex gap-3 text-xs relative">
                          {/* Garis Vertikal Linimasa */}
                          {hIdx !== order.trackingHistory.length - 1 && (
                            <div className="absolute left-[5px] top-4 bottom-[-16px] w-[1px] bg-slate-200" />
                          )}
                          <div className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${hIdx === 0 ? 'bg-brand animate-pulse' : 'bg-slate-300'}`} />
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-800">{h.status}</span>
                              <span className="text-[9px] text-slate-400">{new Date(h.timestamp).toLocaleString('id-ID')}</span>
                            </div>
                            <p className="text-[10px] text-slate-400 flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 shrink-0" /> {h.location}
                            </p>
                            <p className="text-[10px] text-slate-600 leading-relaxed font-sans pt-0.5">{h.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              )}

            </div>
          );
        })}
      </div>
    </div>
  );
}
