import React, { useState, useEffect } from 'react';
import { Search, MapPin, Truck, CheckCircle2, Clock, Package, HelpCircle, ArrowRight, ShieldCheck, Navigation, Phone } from 'lucide-react';
import { Order, TrackingMilestone } from '../types';

interface OrderTrackingProps {
  orders: Order[];
  onSearchOrderById: (id: string, verification: string) => Promise<Order | null>;
  onTriggerSimulation: (id: string) => Promise<Order | null>;
}

export default function OrderTracking({ orders, onSearchOrderById, onTriggerSimulation }: OrderTrackingProps) {
  const [searchId, setSearchId] = useState('');
  const [verificationInput, setVerificationInput] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSimulating, setIsSimulating] = useState(false);

  // Automatically load the latest order or seed order if any on initial load
  useEffect(() => {
    if (orders.length > 0 && !selectedOrder) {
      setSelectedOrder(orders[0]);
    }
  }, [orders, selectedOrder]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchId.trim() || !verificationInput.trim()) {
      setErrorMsg('ID Transaksi dan data verifikasi (No HP/Email) wajib diisi.');
      return;
    }

    setErrorMsg('');
    const order = await onSearchOrderById(searchId.trim().toUpperCase(), verificationInput.trim());
    if (order) {
      setSelectedOrder(order);
      setErrorMsg('');
    } else {
      setErrorMsg('Data tidak ditemukan atau info verifikasi tidak cocok. Pastikan data benar.');
      setSelectedOrder(null);
    }
  };

  const handleQuickSelect = (order: Order) => {
    setSelectedOrder(order);
    setSearchId(order.id);
    setVerificationInput(''); // Reset verification input saat select cepat
    setErrorMsg('');
  };

  const handleStepSimulation = async () => {
    if (!selectedOrder) return;
    setIsSimulating(true);
    const updated = await onTriggerSimulation(selectedOrder.id);
    if (updated) {
      setSelectedOrder(updated);
    }
    setTimeout(() => setIsSimulating(false), 500);
  };

  // Helper to determine active step percentage for our visual Map
  const getProgressPercentage = (order: Order) => {
    if (order.status === 'Pending') return 5;
    if (order.status === 'Paid') return 20;
    if (order.status === 'Processing') return 40;
    if (order.status === 'Shipped') {
      const milestones = order.trackingHistory.map(m => m.status);
      if (milestones.includes('Kurir Mengantar')) return 85;
      if (milestones.includes('Dalam Perjalanan')) return 70;
      if (milestones.includes('Tiba di Sortir')) return 55;
      return 45; // Just shipped
    }
    if (order.status === 'Delivered') return 100;
    return 10;
  };

  const currentPercent = selectedOrder ? getProgressPercentage(selectedOrder) : 0;

  return (
    <div className="flex flex-col lg:flex-row gap-6">
      {/* Left Column: Selector & Track Info */}
      <div className="lg:w-1/3 flex flex-col gap-4">
        {/* Search Box (Input Ganda Terproteksi) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="font-bold text-slate-900 text-base mb-3 font-sans">Lacak Suku Cadang JDM</h2>
          <p className="text-xs text-slate-500 mb-4">
            Masukkan ID Transaksi serta No HP/Email terdaftar untuk memantau status kurir 3PL secara real-time.
          </p>

          <form onSubmit={handleSearch} className="flex flex-col gap-3">
            {/* Input 1: ID Transaksi */}
            <div className="relative">
              <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                required
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                placeholder="Contoh: TRX-86102"
                className="w-full bg-slate-50 border border-slate-200 hover:border-slate-300 focus:border-[#EB1C24] focus:outline-none focus:ring-1 focus:ring-[#EB1C24] pl-9 pr-3 py-2.5 text-sm rounded-lg text-slate-800 transition font-mono font-bold"
              />
            </div>

            {/* Input 2: Verifikasi HP/Email */}
            <div className="relative">
              <Phone className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                required
                value={verificationInput}
                onChange={(e) => setVerificationInput(e.target.value)}
                placeholder="No HP atau Email Terdaftar"
                className="w-full bg-slate-50 border border-slate-200 hover:border-slate-300 focus:border-[#EB1C24] focus:outline-none focus:ring-1 focus:ring-[#EB1C24] pl-9 pr-3 py-2.5 text-sm rounded-lg text-slate-800 transition"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-[#EB1C24] hover:bg-[#CC141B] text-white text-sm font-bold uppercase tracking-wider rounded-lg transition shadow-md shadow-red-600/10 cursor-pointer"
            >
              Lacak Pengiriman
            </button>
          </form>

          {errorMsg && <p className="text-xs text-red-500 mt-2 font-mono font-bold">{errorMsg}</p>}
        </div>

        {/* Quick Order Selector */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <p className="text-xs font-mono text-[#EB1C24] font-bold uppercase tracking-wider mb-3">Pesanan Anda Saat Ini:</p>
          <div className="flex flex-col gap-2.5">
            {orders.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Belum ada transaksi di sesi ini.</p>
            ) : (
              orders.map((o) => (
                <button
                  key={o.id}
                  onClick={() => handleQuickSelect(o)}
                  className={`flex items-center justify-between p-3 rounded-lg border text-left transition cursor-pointer ${
                    selectedOrder?.id === o.id
                      ? 'bg-red-50 border-[#EB1C24]/30 shadow-sm'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold text-slate-800 font-mono">{o.id}</p>
                    <p className="text-xs text-slate-500 line-clamp-1">{o.items[0]?.product.name}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-mono font-bold text-[#EB1C24]">
                      Rp {(o.total ?? 0).toLocaleString('id-ID')}
                    </p>
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono mt-1 ${
                        o.status === 'Delivered'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : o.status === 'Shipped'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : o.status === 'Pending'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {o.status}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Info Box */}
        {selectedOrder && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3 font-mono text-xs shadow-sm">
            <p className="text-[#EB1C24] font-bold uppercase tracking-wider pb-2 border-b border-slate-100 flex items-center gap-1">
              <Package className="w-3.5 h-3.5 text-[#EB1C24]" /> Detail Pengiriman 3PL
            </p>
            <div className="flex justify-between">
              <span className="text-slate-500">Kurir Logistik:</span>
              <span className="text-slate-800 font-bold">{selectedOrder.shippingCourier} Express</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">No. Resi Pelacakan:</span>
              <span className="text-[#EB1C24] font-bold">{selectedOrder.trackingNumber || 'MENUNGGU PICKUP'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Berat Paket:</span>
              <span className="text-slate-800">
                {(selectedOrder.items.reduce((sum, item) => sum + (item.product.weight * item.quantity), 0) / 1000).toFixed(2)} kg
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Biaya Pengiriman:</span>
              <span className="text-slate-800">Rp {(selectedOrder.shippingFee ?? 0).toLocaleString('id-ID')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Waktu Pembayaran:</span>
              <span className="text-slate-800">{selectedOrder.paymentDetails.paidAt ? new Date(selectedOrder.paymentDetails.paidAt).toLocaleDateString('id-ID') : '-'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Tracking Map & Status Timeline */}
      <div className="flex-1 flex flex-col gap-6">
        {selectedOrder ? (
          <>
            {/* Real-time Simulated Live Logistics Map */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm overflow-hidden relative">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 font-sans flex items-center gap-1.5">
                    <Navigation className="w-4 h-4 text-[#EB1C24] animate-pulse" /> Radar Pelacakan Mitra Logistik ({selectedOrder.shippingCourier})
                  </h3>
                  <p className="text-xs text-slate-500">Animasi real-time pergerakan kurir pihak ketiga menuju kota penerima.</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleStepSimulation}
                    disabled={isSimulating || selectedOrder.status === 'Delivered'}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-850 disabled:bg-slate-200 disabled:text-slate-400 text-white font-mono text-[11px] rounded transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    Simulasikan Perjalanan Kurir ⚡
                  </button>
                </div>
              </div>

              {/* Graphical representation of Java Route (Jakarta to Destination) */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 relative flex flex-col gap-6 min-h-[160px] justify-center">
                {/* Visual Route Track */}
                <div className="absolute left-10 right-10 top-1/2 -translate-y-1/2 h-1 bg-slate-200 rounded-full">
                  <div
                    className="h-full bg-gradient-to-r from-[#EB1C24] to-red-500 transition-all duration-700 ease-out rounded-full"
                    style={{ width: `${currentPercent}%` }}
                  />
                </div>

                {/* Nodes with custom Icons & Positions */}
                <div className="flex justify-between items-center relative z-10 font-mono text-xs">
                  {/* Origin: Warehouse Jakarta */}
                  <div className="flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full border flex items-center justify-center transition ${
                      currentPercent >= 5 ? 'bg-red-50 border-[#EB1C24] text-[#EB1C24]' : 'bg-white border-slate-200 text-slate-400'
                    }`}>
                      <Package className="w-4 h-4" />
                    </div>
                    <span className="text-slate-800 mt-2 font-bold text-[10px]">Gudang Nakula</span>
                    <span className="text-slate-400 text-[9px]">Jakarta</span>
                  </div>

                  {/* Node 2: Sortir Transit Hub */}
                  <div className="flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full border flex items-center justify-center transition ${
                      currentPercent >= 55 ? 'bg-red-50 border-[#EB1C24] text-[#EB1C24]' : 'bg-white border-slate-200 text-slate-400'
                    }`}>
                      <Clock className="w-4 h-4" />
                    </div>
                    <span className="text-slate-800 mt-2 font-bold text-[10px]">Sortir Hub</span>
                    <span className="text-slate-400 text-[9px]">Logistik</span>
                  </div>

                  {/* Node 3: Out for Delivery */}
                  <div className="flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full border flex items-center justify-center transition ${
                      currentPercent >= 85 ? 'bg-red-50 border-[#EB1C24] text-[#EB1C24]' : 'bg-white border-slate-200 text-slate-400'
                    }`}>
                      <Truck className="w-4 h-4 animate-bounce" />
                    </div>
                    <span className="text-slate-800 mt-2 font-bold text-[10px]">Kurir Jalan</span>
                    <span className="text-slate-400 text-[9px]">On-Road</span>
                  </div>

                  {/* Destination: Customer Address */}
                  <div className="flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full border flex items-center justify-center transition ${
                      currentPercent >= 100 ? 'bg-emerald-50 border-emerald-500 text-emerald-600' : 'bg-white border-slate-200 text-slate-400'
                    }`}>
                      <MapPin className="w-4 h-4" />
                    </div>
                    <span className="text-slate-800 mt-2 font-bold text-[10px] line-clamp-1 max-w-[90px]">{selectedOrder.customerName}</span>
                    <span className="text-slate-400 text-[9px]">Tujuan</span>
                  </div>
                </div>

                {/* Absolute Delivery Car Indicator */}
                {currentPercent > 5 && currentPercent < 100 && (
                  <div
                    className="absolute top-[40%] -translate-y-1/2 flex flex-col items-center gap-1 transition-all duration-700 ease-out"
                    style={{ left: `calc(${currentPercent}% - 20px)` }}
                  >
                    <div className="bg-[#EB1C24] px-2 py-1 rounded shadow-lg text-[9px] font-mono text-white flex items-center gap-1 border border-red-400">
                      <Truck className="w-3 h-3 text-white" />
                      <span>{selectedOrder.shippingCourier}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Courier Delivery Guarantee Footer */}
              <div className="mt-4 p-3 bg-slate-50 border border-slate-100 rounded-lg flex items-center gap-3 text-xs">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                <p className="text-slate-600">
                  <span className="text-slate-900 font-bold">Jaminan Retro Safe:</span> Setiap sparepart Toyota dikirimkan dalam boks tebal lapis kayu khusus untuk menjaga komponen presisi (seperti radiator/piston) tetap aman dari benturan ekspedisi.
                </p>
              </div>
            </div>

            {/* Visual Tracking History Timeline */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 font-sans mb-5 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#EB1C24]" /> Riwayat Perjalanan Paket (Timeline Resmi)
              </h3>

              <div className="relative border-l-2 border-slate-100 ml-3 pl-6 flex flex-col gap-6">
                {selectedOrder.trackingHistory.map((milestone, idx) => {
                  const isLatest = idx === 0;
                  return (
                    <div key={idx} className="relative">
                      {/* Step marker */}
                      <span className={`absolute -left-[31px] top-1 w-4 h-4 rounded-full border-2 ${
                        isLatest
                          ? 'bg-[#EB1C24] border-[#EB1C24] text-white animate-ping'
                          : 'bg-white border-slate-400 text-slate-400'
                      }`} />
                      <span className={`absolute -left-[31px] top-1 w-4 h-4 rounded-full border-2 ${
                        isLatest
                          ? 'bg-[#EB1C24] border-red-500 text-white'
                          : 'bg-white border-slate-400 text-slate-400'
                      }`} />

                      <div className="bg-slate-50 p-4 border border-slate-200 rounded-lg">
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1.5 mb-2">
                          <p className={`text-xs font-bold font-mono tracking-wider uppercase ${isLatest ? 'text-[#EB1C24]' : 'text-slate-500'}`}>
                            {milestone.status}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {new Date(milestone.timestamp ?? 0).toLocaleString('id-ID')}
                          </p>
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed mb-1">{milestone.description}</p>
                        <p className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#EB1C24]" /> Lokasi: <span className="text-slate-800 font-semibold">{milestone.location}</span>
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center flex flex-col items-center justify-center shadow-sm">
            <Search className="w-12 h-12 text-slate-400 mb-4" />
            <h3 className="font-bold text-slate-800 text-base mb-1 font-sans">Belum Ada Transaksi yang Dipilih</h3>
            <p className="text-xs text-slate-500 max-w-sm">
              Silakan cari Nomor Transaksi (e.g. TRX-86102) atau tambahkan produk baru ke dalam keranjang untuk melacak logistik suku cadang retro Anda.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}