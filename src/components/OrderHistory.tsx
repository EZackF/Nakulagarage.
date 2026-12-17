import React, { useState, useEffect } from 'react';
import { Package, Clock, ChevronDown, ChevronUp, MapPin } from 'lucide-react';
import { Order } from '../types';

interface OrderHistoryProps {
  userToken: string | null;
  defaultEmail?: string;
  defaultPhone?: string;
}

// Member: riwayat berdasarkan akun. Guest: wajib email + nomor HP saat checkout (server menolak email saja).
export default function OrderHistory({ userToken, defaultEmail = '', defaultPhone = '' }: OrderHistoryProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [guestEmail, setGuestEmail] = useState(defaultEmail);
  const [guestPhone, setGuestPhone] = useState(defaultPhone);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const loadOrders = (query: string, headers?: Record<string, string>) => {
    setLoading(true);
    fetch(`/api/orders/customer${query}`, { headers })
      .then(res => {
        if (!res.ok) throw new Error('Failed to load orders');
        return res.json();
      })
      .then((data: Order[]) => {
        setOrders(Array.isArray(data) ? data : []);
      })
      .catch(err => {
        console.error('Order history fetch error:', err);
        setOrders([]);
      })
      .finally(() => {
        setLoading(false);
        setSearched(true);
      });
  };

  const loadGuestOrders = (email: string, phone: string) =>
    loadOrders(`?email=${encodeURIComponent(email.trim())}&phone=${encodeURIComponent(phone.trim())}`);

  useEffect(() => {
    if (userToken) loadOrders('', { Authorization: `Bearer ${userToken}` });
    else if (defaultEmail && defaultPhone) loadGuestOrders(defaultEmail, defaultPhone);
  }, [userToken]);

  const guestForm = !userToken && (
    <form
      onSubmit={(e) => { e.preventDefault(); loadGuestOrders(guestEmail, guestPhone); }}
      className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3 sm:items-end shadow-sm text-xs"
    >
      <label className="flex-1 flex flex-col gap-1 font-bold text-slate-600">
        Email saat checkout
        <input type="email" required value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-normal text-slate-800 focus:outline-none focus:border-[#EB1C24]" />
      </label>
      <label className="flex-1 flex flex-col gap-1 font-bold text-slate-600">
        No. HP saat checkout
        <input type="tel" required value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-normal text-slate-800 focus:outline-none focus:border-[#EB1C24]" />
      </label>
      <button type="submit" className="px-4 py-2 bg-[#EB1C24] hover:bg-[#CC141B] text-white font-bold rounded-lg cursor-pointer">Cari Pesanan</button>
    </form>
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
        <div className="w-8 h-8 border-4 border-[#EB1C24] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-slate-400 uppercase tracking-widest">Memuat Riwayat Suku Cadang...</p>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col gap-4 max-w-2xl mx-auto font-sans w-full">
        {guestForm}
        {(userToken || searched) && (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center flex flex-col items-center justify-center gap-4 shadow-sm">
            <Package className="w-12 h-12 text-slate-300 animate-pulse" />
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Tidak Ada Transaksi</h3>
              <p className="text-xs text-slate-500 mt-1 font-sans">
                {userToken
                  ? 'Anda belum pernah memesan suku cadang restorasi retro di NakulaGarage menggunakan akun ini.'
                  : 'Tidak ada pesanan dengan email dan nomor HP tersebut.'}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 max-w-4xl mx-auto font-sans">
      {guestForm}
      <h2 className="text-base font-bold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-3 flex items-center gap-2">
        <Clock className="w-5 h-5 text-[#EB1C24]" /> Riwayat Pembelian Suku Cadang JDM Anda
      </h2>

      <div className="flex flex-col gap-4">
        {orders.map((order) => {
          const isExpanded = expandedOrderId === order.id;

          return (
            <div key={order.id} className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              
              {/* HEADER KARTU (RINGKASAN UTAMA) */}
              <div 
                onClick={() => toggleExpandOrder(order.id)}
                className="p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 cursor-pointer hover:bg-slate-50/50 transition select-none"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-slate-900">{order.id}</span>
                    <span className={`px-2 py-0.5 border rounded text-[9px] font-mono font-bold uppercase ${getStatusBadgeClass(order.status)}`}>
                      {order.status === 'Paid' ? 'Lunas' : order.status === 'Processing' ? 'Diproses' : order.status === 'Shipped' ? 'Dikirim' : order.status === 'Delivered' ? 'Sampai' : 'Belum Bayar'}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-mono">
                    Tanggal Order: {new Date(order.createdAt).toLocaleDateString('id-ID')}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto">
                  <div className="text-left sm:text-right font-mono">
                    <span className="text-[9px] text-slate-400 block font-bold uppercase">Total Tagihan:</span>
                    <span className="text-sm font-black text-[#EB1C24]">Rp {(order.total ?? 0).toLocaleString('id-ID')}</span>
                  </div>
                  <div className="text-slate-400">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </div>
              </div>

              {/* Rincian Detail Transaksi (Collapse/Expand) */}
              {isExpanded && (
                <div className="border-t border-slate-100 bg-slate-50/50 p-4 sm:p-5 flex flex-col gap-5">
                  
                  {/* List Barang yang dibeli */}
                  <div className="space-y-2.5">
                    <p className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">Item yang Dibeli:</p>
                    <div className="flex flex-col gap-2">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="bg-white border border-slate-200 rounded-lg p-3 flex justify-between items-center text-xs">
                          <div className="space-y-0.5">
                            <h4 className="font-bold text-slate-800 font-sans">{item.product.name}</h4>
                            <p className="text-[10px] text-slate-400 font-mono">Part No: {item.product.partNumber} • Qty: {item.quantity} unit</p>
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
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-1">
                      <p className="text-[9px] text-slate-400 font-bold uppercase">Kurir & Resi:</p>
                      <p className="font-bold text-slate-800">{order.shippingCourier} (Reguler)</p>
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
                          <div className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${hIdx === 0 ? 'bg-[#EB1C24] animate-pulse' : 'bg-slate-300'}`} />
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