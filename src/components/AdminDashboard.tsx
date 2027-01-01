import React, { useState, useEffect } from 'react';
import { LayoutDashboard, ShoppingBag, PlusCircle, Trash2, Edit, DollarSign, Package, CheckSquare, Layers, RefreshCcw, AlertTriangle, Save, X, Camera, MapPin, Phone, Mail, FileText, Bell, ShieldCheck, Search, TrendingUp, BarChart3, Activity, Download, Printer, ClipboardList, ChevronDown, FileSpreadsheet } from 'lucide-react';
import { Product, Order, SalesMetrics, OrderStatus, PartRequest } from '../types';
import { SPAREPART_CATEGORIES } from '../data/categories';
import { toOfficialCategoryLabel } from '../lib/categoryFilter';
import { hasRealPartNumber } from '../lib/product-csv';
import { MAX_RAW_IMAGE_BYTES, MAX_UPLOAD_IMAGE_BYTES, optimizeImageForUpload } from '../lib/image-optimize';
import { formatPaymentDeadline } from '../lib/orders';
import AdminCsvImportModal from './AdminCsvImportModal';
import MidtransPaymentLink from './MidtransPaymentLink';
import PaymentStatus from './PaymentStatus';
import { LineChart, Line, BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

interface AdminDashboardProps {
  products: Product[];
  orders: Order[];
  onAddProduct: (prodData: Omit<Product, 'id'>) => Promise<Product | null>;
  onUpdateProduct: (id: string, prodData: Partial<Product>) => Promise<Product | null>;
  onDeleteProduct: (id: string) => Promise<boolean>;
  onUpdateOrderStatus: (id: string, status: OrderStatus, loc?: string, desc?: string, trackingNumber?: string) => Promise<Order | null>;
  onRefreshProducts?: () => void;
  isLoadingProducts?: boolean;
  productsLoadError?: boolean;
}

// Bunyi notifikasi ringan berbasis Web Audio API (tanpa URL eksternal sehingga lolos CSP)
function playOrderNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tones = [
      { freq: 880, start: now, duration: 0.12 },
      { freq: 1174.66, start: now + 0.13, duration: 0.18 },
    ];
    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone.freq, tone.start);
      gain.gain.setValueAtTime(0.08, tone.start);
      gain.gain.exponentialRampToValueAtTime(0.001, tone.start + tone.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(tone.start);
      osc.stop(tone.start + tone.duration);
    }
    window.setTimeout(() => { void ctx.close().catch(() => {}); }, 500);
  } catch {
    // Browser autoplay policy atau Web Audio tidak tersedia
  }
}

function csvCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^\s*[=+\-@\t\r]/.test(str)) str = "'" + str;
  return `"${str.replace(/"/g, '""')}"`;
}

function downloadOrdersCsv(rows: Order[]) {
  const header = ['Invoice ID', 'Tanggal', 'Pelanggan', 'Email', 'HP', 'Kota', 'Status', 'Metode', 'Kurir', 'Resi', 'Subtotal', 'Ongkir', 'Total'];
  const lines = [
    header.map(csvCell).join(','),
    ...rows.map(o => [
      o.id, new Date(o.createdAt).toISOString(), o.customerName, o.customerEmail, o.customerPhone,
      [o.destinationCityName, o.destinationProvince].filter(Boolean).join(', '),
      o.status, o.paymentMethod, o.shippingCourier, o.trackingNumber, o.subtotal, o.shippingFee ?? 0, o.total,
    ].map(csvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nakulagarage-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminDashboard({
  products,
  orders,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onRefreshProducts,
  isLoadingProducts = false,
  productsLoadError = false,
}: AdminDashboardProps) {
  const previousStock = React.useRef(0);
  const [activeTab, setActiveTab] = useState<'overview' | 'orders' | 'inventory' | 'requests'>('overview');
  const [metrics, setMetrics] = useState<SalesMetrics>({
    totalRevenue: 0,
    totalOrders: 0,
    totalItemsSold: 0,
    topProducts: []
  });

  // Sales chart data states
  const [salesWeekly, setSalesWeekly] = useState<{name: string; revenue: number; orders: number}[]>([]);
  const [salesMonthly, setSalesMonthly] = useState<{name: string; revenue: number; orders: number}[]>([]);
  const [salesYearly, setSalesYearly] = useState<{name: string; revenue: number; orders: number}[]>([]);
  const [chartLoading, setChartLoading] = useState(false);

  // Product form states
  const [isEditing, setIsEditing] = useState<string | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [formName, setFormName] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formImages, setFormImages] = useState<string[]>([]);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [formCategory, setFormCategory] = useState(SPAREPART_CATEGORIES[0].label);
  const [formSku, setFormSku] = useState('');
  const [formPartNumber, setFormPartNumber] = useState('');
  const [formCompatibility, setFormCompatibility] = useState('');
  const [formFitmentYears, setFormFitmentYears] = useState('');
  const [formFitmentVariant, setFormFitmentVariant] = useState('');
  const [formStock, setFormStock] = useState('');
  const [formWeight, setFormWeight] = useState('');
  
  // DITAMBAHKAN: States untuk dimensi produk (Panjang, Lebar, Tinggi)
  const [formLength, setFormLength] = useState('');
  const [formWidth, setFormWidth] = useState('');
  const [formHeight, setFormHeight] = useState('');

  // DITAMBAHKAN: State untuk kondisi barang (Baru/Bekas/NOS) & diskon Special Deals
  const [formCondition, setFormCondition] = useState<'New' | 'Used' | 'NOS'>('New');
  const [formDiscountPercent, setFormDiscountPercent] = useState('');

  
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingDeleteProduct, setPendingDeleteProduct] = useState<Product | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [orderPage, setOrderPage] = useState(1);
  const [partRequests, setPartRequests] = useState<PartRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  const showErrorNotice = (msg: string) => {
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(''), 5000);
  };

  // Search & Filter states for product inventory
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // Order detail update overlay states
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [orderStatusVal, setOrderStatusVal] = useState<OrderStatus>('Pending');
  const [orderLocVal, setOrderLocVal] = useState('');
  const [orderDescVal, setOrderDescVal] = useState('');
  // DITAMBAHKAN: State untuk input nomor resi manual
  const [orderTrackingVal, setOrderTrackingVal] = useState('');
  const [savingOrderStatus, setSavingOrderStatus] = useState(false);

  // =========================================================================
  // LOGIKA BARU NOTIFIKASI REAL-TIME: Berbasis ID Transaksi Terakhir (Sangat Stabil)
  // =========================================================================
  const [lastOrderId, setLastOrderId] = useState<string | null>(null);
  const [newOrderAlert, setNewOrderAlert] = useState<Order | null>(null);

  // DETAIL FORMULIR: State untuk menampilkan detail formulir pembeli
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);

  // Full kategori sparepart dari CategoryPanel (13 kategori utama)
  const categories = SPAREPART_CATEGORIES.map(cat => cat.label);

  // Hanya muat ulang metrik & chart ketika status/total order benar-benar berubah (bukan tiap polling kosong)
  const orderSignature = orders.map(o => `${o.id}:${o.status}:${o.total}`).join('|');
  useEffect(() => {
    void fetchMetrics();
    void fetchChartData();
  }, [orderSignature]);

  useEffect(() => {
    setViewingOrder(current => {
      if (!current) return null;
      const latest = orders.find(order => order.id === current.id);
      return latest && (latest.status !== current.status || (!current.paymentDetails?.midtrans?.url && latest.paymentDetails?.midtrans?.url))
        ? latest : current;
    });
  }, [orders]);

  // NOTIFIKASI REAL-TIME: Efek pendeteksi pesanan baru masuk berbasis ID
  useEffect(() => {
    if (orders.length > 0) {
      const latestOrder = orders[0];

      // Picu notifikasi HANYA JIKA ini bukan muatan pertama kali, 
      // dan ID transaksi teratas berbeda dengan ID terakhir yang dicatat (ada order baru nyata)
      if (lastOrderId && latestOrder.id !== lastOrderId) {
        setNewOrderAlert(latestOrder);
        playOrderNotificationChime();
      }

      // Catat ID transaksi teratas saat ini ke dalam memori state
      setLastOrderId(latestOrder.id);
    }
  }, [orders, lastOrderId]);
  // =========================================================================

  useEffect(() => {
    if (activeTab !== 'requests') return;
    const controller = new AbortController();
    setLoadingRequests(true);
    void fetch('/api/admin/part-requests', { signal: controller.signal })
      .then(r => (r.ok ? r.json() : []))
      .then(data => { if (!controller.signal.aborted && Array.isArray(data)) setPartRequests(data); })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setLoadingRequests(false); });
    return () => controller.abort();
  }, [activeTab]);

  const updatePartRequestStatus = async (id: string, status: PartRequest['status']) => {
    try {
      const res = await fetch(`/api/admin/part-requests/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        showErrorNotice(data.error || 'Gagal memperbarui status permintaan part.');
        return;
      }
      setPartRequests(prev => prev.map(r => (r.id === id ? data : r)));
    } catch {
      showErrorNotice('Gagal terhubung saat memperbarui permintaan part.');
    }
  };

  const handlePrintInvoice = () => {
    document.body.classList.add('printing-invoice');
    const cleanup = () => document.body.classList.remove('printing-invoice');
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
    window.setTimeout(cleanup, 1500);
  };

  const filteredOrders = orders.filter(o => {
    const q = orderSearch.trim().toLowerCase();
    const matchQ = !q || o.id.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q)
      || o.customerEmail.toLowerCase().includes(q) || o.trackingNumber.toLowerCase().includes(q);
    const matchStatus = !orderStatusFilter || o.status === orderStatusFilter;
    return matchQ && matchStatus;
  });
  const ORDERS_PER_PAGE = 20;
  const orderPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const safeOrderPage = Math.min(orderPage, orderPages);
  const pagedOrders = filteredOrders.slice((safeOrderPage - 1) * ORDERS_PER_PAGE, safeOrderPage * ORDERS_PER_PAGE);

  // Logic filtering produk (termasuk SKU internal di panel admin)
  const filteredProducts = products.filter(p => {
    const q = productSearch.trim().toLowerCase();
    const matchesSearch = !q ||
                          p.name.toLowerCase().includes(q) ||
                          (p.sku ?? '').toLowerCase().includes(q) ||
                          (p.partNumber ?? '').toLowerCase().includes(q) ||
                          p.category.toLowerCase().includes(q);
    const matchesCategory = categoryFilter === '' || p.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const fetchMetrics = async () => {
    try {
      const res = await fetch('/api/metrics');
      const data = await res.json();
      if (res.ok) {
        setMetrics(data);
      }
    } catch (e) {
      console.error('Error fetching admin metrics:', e);
    }
  };

  // Fetch sales chart data from backend
  const fetchChartData = async () => {
    setChartLoading(true);
    try {
      const res = await fetch('/api/admin/sales-chart');
      const data = await res.json();
      if (res.ok) {
        setSalesWeekly(data.weekly || []);
        setSalesMonthly(data.monthly || []);
        setSalesYearly(data.yearly || []);
      }
    } catch (e) {
      console.error('Error fetching sales chart data:', e);
    } finally {
      setChartLoading(false);
    }
  };

  const resetForm = () => {
    setIsEditing(null);
    setIsAddingNew(false);
    setFormName('');
    setFormPrice('');
    setFormDesc('');
    setFormImages([]);
    setFormCategory(SPAREPART_CATEGORIES[0].label);
    setFormSku('');
    setFormPartNumber('');
    setFormCompatibility('');
    setFormFitmentYears('');
    setFormFitmentVariant('');
    setFormStock('');
    setFormWeight('');
    // DITAMBAHKAN: Reset form dimensi
    setFormLength('');
    setFormWidth('');
    setFormHeight('');
    // DITAMBAHKAN: Reset kondisi & diskon
    setFormCondition('New');
    setFormDiscountPercent('');
  };

  // Upload satu file ke backend (/api/upload), backend yang lempar ke Cloudflare R2, balik berupa URL
  const uploadImageFile = async (file: File): Promise<string | null> => {
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        showErrorNotice(`Gagal upload "${file.name}": ${data.error || 'Terjadi kesalahan.'}`);
        return null;
      }
      return data.url as string;
    } catch (err) {
      showErrorNotice(`Gagal upload "${file.name}". Cek koneksi internet Anda.`);
      return null;
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files) as File[];

    // Batasi ukuran foto mentah maksimal 25MB sebelum dikompresi ke WebP di browser
    const oversizedFiles = files.filter(file => file.size > MAX_RAW_IMAGE_BYTES);
    if (oversizedFiles.length > 0) {
      showErrorNotice(`Ukuran foto mentah maksimal 25MB per file (${oversizedFiles.length} foto dilewati).`);
    }

    const validFiles = files.filter(file => file.size <= MAX_RAW_IMAGE_BYTES);
    if (validFiles.length === 0) {
      e.target.value = '';
      return;
    }

    const currentCount = formImages.length;
    const allowedNewCount = 9 - currentCount;

    if (allowedNewCount <= 0) {
      showErrorNotice('Maksimal 9 foto untuk satu produk.');
      e.target.value = '';
      return;
    }

    const filesToProcess = validFiles.slice(0, allowedNewCount);
    e.target.value = '';

    setIsUploadingImages(true);
    try {
      // Optimalkan (resize & konversi ke WebP) lalu unggah ke Cloudflare R2 secara paralel
      const uploadedUrls = await Promise.all(
        filesToProcess.map(async (file) => {
          const optimized = await optimizeImageForUpload(file);
          if (optimized.size > MAX_UPLOAD_IMAGE_BYTES) {
            showErrorNotice(`Ukuran "${file.name}" setelah optimasi masih melebihi 5MB.`);
            return null;
          }
          return uploadImageFile(optimized);
        })
      );
      const successfulUrls = uploadedUrls.filter((url): url is string => url !== null);
      setFormImages(prev => [...prev, ...successfulUrls].slice(0, 9));
    } finally {
      setIsUploadingImages(false);
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setFormImages(prev => prev.filter((_, i) => i !== indexToRemove));
  };

  const handleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName || !formPrice || !formStock) return;

    const mainImage = formImages.length > 0 ? formImages[0] : 'https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&q=80&w=400';

    const prodData = {
      name: formName,
      price: Number(formPrice),
      description: formDesc,
      image: mainImage,
      images: formImages.length > 0 ? formImages : [mainImage],
      category: formCategory,
      sku: formSku.trim() || null,
      partNumber: formPartNumber.trim() || '-',
      compatibility: formCompatibility,
      fitmentYears: formFitmentYears,
      fitmentVariant: formFitmentVariant,
      stock: Number(formStock),
      weight: Number(formWeight) || 500,
      // DITAMBAHKAN: Mengirimkan dimensi produk ke backend
      length: Number(formLength) || 0,
      width: Number(formWidth) || 0,
      height: Number(formHeight) || 0,
      // DITAMBAHKAN: Kondisi barang & diskon Special Deals
      condition: formCondition,
      discountPercent: Math.min(100, Math.max(0, Number(formDiscountPercent) || 0))
    };

    if (isEditing) {
      const { stock, ...changes } = prodData;
      const updates = stock === previousStock.current ? changes : { ...changes, stock, previousStock: previousStock.current };
      const updated = await onUpdateProduct(isEditing, updates);
      if (updated) {
        setSuccessMsg('Suku cadang berhasil diperbarui!');
        resetForm();
      }
    } else {
      const created = await onAddProduct(prodData);
      if (created) {
        setSuccessMsg('Suku cadang baru berhasil ditambahkan ke katalog!');
        resetForm();
      }
    }

    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleEditClick = (p: Product) => {
    setIsEditing(p.id);
    setIsAddingNew(true);
    setFormName(p.name);
    setFormPrice(p.price.toString());
    setFormDesc(p.description);
    setFormImages(p.images || (p.image ? [p.image] : []));
    setFormCategory(toOfficialCategoryLabel(p.category));
    setFormSku(p.sku ?? '');
    setFormPartNumber(p.partNumber?.trim() || '-');
    setFormCompatibility(p.compatibility);
    setFormFitmentYears(p.fitmentYears ?? '');
    setFormFitmentVariant(p.fitmentVariant ?? '');
    previousStock.current = p.stock;
    setFormStock(p.stock.toString());
    setFormWeight(p.weight.toString());
    // DITAMBAHKAN: Memuat dimensi lama saat mengedit produk
    setFormLength(p.length ? p.length.toString() : '0');
    setFormWidth(p.width ? p.width.toString() : '0');
    setFormHeight(p.height ? p.height.toString() : '0');
    // DITAMBAHKAN: Memuat kondisi & diskon lama saat mengedit produk
    setFormCondition(p.condition || 'New');
    setFormDiscountPercent(p.discountPercent ? p.discountPercent.toString() : '');
  };

  const handleDeleteClick = (p: Product) => {
    setPendingDeleteProduct(p);
  };

  const confirmDeleteProduct = async () => {
    if (!pendingDeleteProduct) return;
    const target = pendingDeleteProduct;
    setPendingDeleteProduct(null);
    const ok = await onDeleteProduct(target.id);
    if (ok) {
      setSuccessMsg(`Suku cadang "${target.name}" berhasil dihapus.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    }
  };

  const handleUpdateStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updatingOrderId || savingOrderStatus) return;

    setSavingOrderStatus(true);
    try {
      const updated = await onUpdateOrderStatus(updatingOrderId, orderStatusVal, orderLocVal, orderDescVal, orderTrackingVal);
      if (updated) setUpdatingOrderId(null);
    } finally {
      setSavingOrderStatus(false);
    }
  };

  const lowStockProducts = products.filter(p => p.stock <= 5);
  const updatingOrder = orders.find(order => order.id === updatingOrderId);
  const waitingForQRIS = updatingOrder?.status === 'Pending' && ['QRIS', 'Virtual Account', 'Credit Card'].includes(updatingOrder.paymentMethod);
  const canCancelOrder = updatingOrder?.status === 'Pending';
  const updatingClosedOrder = updatingOrder?.status === 'Expired' || updatingOrder?.status === 'Cancelled';

  return (
    <div className="flex flex-col gap-6 relative">
      
      {/* NOTIFIKASI REAL-TIME: Banner Toast Melayang saat ada order baru masuk */}
      {newOrderAlert && (
        <div className="fixed top-4 left-3 right-3 sm:left-auto sm:top-6 sm:right-6 bg-slate-900 border border-amber-500/30 text-white rounded-2xl p-4 sm:p-5 shadow-2xl z-50 flex items-start gap-3 sm:gap-4 sm:max-w-sm">
          <div className="w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0">
            <Bell className="w-5 h-5 text-amber-500 animate-pulse" />
          </div>
          <div className="flex-1 text-xs">
            <div className="flex justify-between items-center mb-1">
              <span className="font-mono font-bold text-amber-500">TRANSAKSI BARU MASUK!</span>
              <button type="button" onClick={() => setNewOrderAlert(null)} aria-label="Tutup notifikasi pesanan" className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="font-sans font-bold text-sm text-slate-100">{newOrderAlert.customerName}</p>
            <p className="text-slate-400 mt-1">ID: {newOrderAlert.id} • Rp {(newOrderAlert.total ?? 0).toLocaleString('id-ID')}</p>
            <button 
              onClick={() => {
                setViewingOrder(newOrderAlert);
                setNewOrderAlert(null);
              }}
              className="text-brand font-bold mt-2 hover:underline block"
            >
              Lihat Detail Formulir &rarr;
            </button>
          </div>
        </div>
      )}

      {/* Admin Subheader & Navigation tabs */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 font-sans flex items-center gap-2">
            <LayoutDashboard className="w-5 h-5 text-brand shrink-0" /> NakulaGarage Backoffice
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">Kelola katalog suku cadang, pantau transaksi &amp; resi kurir, dan proses permintaan part.</p>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 w-full md:w-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`min-h-10 sm:min-h-9 px-3 sm:px-4 rounded-md text-xs font-mono font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'overview' ? 'bg-brand text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" /> Overview
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`min-h-10 sm:min-h-9 px-3 sm:px-4 rounded-md text-xs font-mono font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'orders' ? 'bg-brand text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" /> Transaksi ({orders.length})
          </button>
          <button
            onClick={() => setActiveTab('inventory')}
            className={`min-h-10 sm:min-h-9 px-3 sm:px-4 rounded-md text-xs font-mono font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'inventory' ? 'bg-brand text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5 shrink-0" /> Stok &amp; Katalog
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`min-h-10 sm:min-h-9 px-3 sm:px-4 rounded-md text-xs font-mono font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              activeTab === 'requests' ? 'bg-brand text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 shrink-0" /> Request Part
          </button>
        </div>
      </div>

      {successMsg && (
        <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-5 py-3 rounded-lg text-sm font-mono flex items-center gap-2">
          <CheckSquare className="w-4 h-4" /> {successMsg}
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-5 py-3 rounded-lg text-sm font-mono flex items-center justify-between gap-2">
          <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} aria-label="Tutup pesan error" className="p-1"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Tab 1: Overview Dashboard */}
      {activeTab === 'overview' && (
        <div className="feature-enter flex flex-col gap-6">
          {/* Sales Counters Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between shadow-sm">
              <div>
                <p className="text-xs font-mono text-slate-500 uppercase">Total Pendapatan</p>
                <h3 className="text-xl font-bold text-slate-900 mt-1 font-sans">Rp {(metrics?.totalRevenue ?? 0).toLocaleString('id-ID')}</h3>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between shadow-sm">
              <div>
                <p className="text-xs font-mono text-slate-500 uppercase">Jumlah Invoice</p>
                <h3 className="text-xl font-bold text-slate-900 mt-1 font-sans">{metrics.totalOrders} Transaksi</h3>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                <ShoppingBag className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between shadow-sm">
              <div>
                <p className="text-xs font-mono text-slate-500 uppercase">Suku Cadang Terjual</p>
                <h3 className="text-xl font-bold text-slate-900 mt-1 font-sans">{metrics.totalItemsSold} Unit</h3>
              </div>
              <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                <Package className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between shadow-sm">
              <div>
                <p className="text-xs font-mono text-slate-500 uppercase">Peringatan Stok Low</p>
                <h3 className={`text-xl font-bold mt-1 font-sans ${lowStockProducts.length > 0 ? 'text-brand animate-pulse' : 'text-slate-900'}`}>
                  {lowStockProducts.length} Items
                </h3>
              </div>
              <div className="w-10 h-10 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-brand">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Sales Charts Section */}
          <div className="flex flex-col gap-6">
            {/* Weekly Sales Line Chart */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900 font-sans uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-brand" /> Penjualan Mingguan (7 Hari Terakhir)
                </h3>
                {chartLoading && <div className="animate-pulse flex items-center gap-1 text-xs text-slate-500"><div className="w-4 h-4 border-2 border-brand border-t-transparent rounded-full" /> Memuat...</div>}
              </div>
              {salesWeekly.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-8 text-center">Belum ada data penjualan mingguan.</p>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={salesWeekly} margin={{ top: 5, right: 4, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                    <YAxis yAxisId="left" width={54} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(val) => `Rp ${(val/1000).toFixed(0)}k`} />
                    <YAxis yAxisId="right" width={26} orientation="right" allowDecimals={false} tick={{ fontSize: 10, fill: '#3b82f6' }} axisLine={false} tickLine={false} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: 'white' }}
                      formatter={(value, name) =>
                        name === 'Jumlah Order'
                          ? [`${Number(value ?? 0).toLocaleString('id-ID')} order`, 'Jumlah Order']
                          : [`Rp ${Number(value ?? 0).toLocaleString('id-ID')}`, 'Omset']
                      }
                      labelFormatter={(label) => `Hari: ${label}`}
                    />
                    <Legend />
                    <Line 
                      type="monotone" 
                      dataKey="revenue" 
                      yAxisId="left"
                      stroke="var(--color-brand)"
                      strokeWidth={2} 
                      dot={{ r: 4, fill: 'var(--color-brand)', strokeWidth: 2 }}
                      activeDot={{ r: 6, fill: 'var(--color-brand)' }}
                      name="Omset (Rp)"
                    />
                    <Line 
                      type="monotone" 
                      dataKey="orders" 
                      yAxisId="right"
                      stroke="#3b82f6" 
                      strokeWidth={2} 
                      strokeDasharray="5 5"
                      dot={{ r: 3, fill: '#3b82f6', strokeWidth: 2 }}
                      activeDot={{ r: 5, fill: '#3b82f6' }}
                      name="Jumlah Order"
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Monthly Sales Bar Chart */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900 font-sans uppercase tracking-wider flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-brand" /> Penjualan Bulanan (12 Bulan Terakhir)
                </h3>
              </div>
              {salesMonthly.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-8 text-center">Belum ada data penjualan bulanan.</p>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={salesMonthly} margin={{ top: 5, right: 4, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                    <YAxis yAxisId="left" width={54} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(val) => `Rp ${(val/1000000).toFixed(1)}M`} />
                    <YAxis yAxisId="right" width={26} orientation="right" allowDecimals={false} tick={{ fontSize: 10, fill: '#3b82f6' }} axisLine={false} tickLine={false} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: 'white' }}
                      formatter={(value, name) =>
                        name === 'Jumlah Order'
                          ? [`${Number(value ?? 0).toLocaleString('id-ID')} order`, 'Jumlah Order']
                          : [`Rp ${Number(value ?? 0).toLocaleString('id-ID')}`, 'Omset']
                      }
                      labelFormatter={(label) => `Bulan: ${label}`}
                    />
                    <Legend />
                    <Bar yAxisId="left" dataKey="revenue" fill="var(--color-brand)" radius={[4, 4, 0, 0]} name="Omset (Rp)" />
                    <Bar yAxisId="right" dataKey="orders" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Jumlah Order" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Yearly Sales Area Chart */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900 font-sans uppercase tracking-wider flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-brand" /> Penjualan Tahunan (5 Tahun Terakhir)
                </h3>
              </div>
              {salesYearly.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-8 text-center">Belum ada data penjualan tahunan.</p>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <AreaChart data={salesYearly} margin={{ top: 5, right: 8, left: 0, bottom: 5 }}>
                    <defs>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-brand)" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="var(--color-brand)" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                    <YAxis width={54} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(val) => `Rp ${(val/1000000).toFixed(1)}M`} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: 'white' }}
                      formatter={(value) => [`Rp ${Number(value ?? 0).toLocaleString('id-ID')}`, 'Omset']}
                      labelFormatter={(label) => `Tahun: ${label}`}
                    />
                    <Legend />
                    <Area 
                      type="monotone" 
                      dataKey="revenue" 
                      stroke="var(--color-brand)"
                      strokeWidth={2} 
                      fillOpacity={1} 
                      fill="url(#colorRevenue)"
                      name="Omset (Rp)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Products SVG Chart Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-4 font-sans uppercase tracking-wider">Top Selling Parts (Berdasarkan Omset)</h3>
              
              {metrics.topProducts.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-8 text-center">Belum ada data penjualan suku cadang yang dilunasi.</p>
              ) : (
                <div className="flex flex-col gap-4">
                  {metrics.topProducts.slice(0, 4).map((item, idx) => {
                    const maxRevenue = Math.max(...metrics.topProducts.map(p => p.revenue)) || 1;
                    const pct = (item.revenue / maxRevenue) * 100;
                    return (
                      <div key={idx} className="flex flex-col gap-1">
                        <div className="flex justify-between items-center gap-3 text-xs">
                          <span className="text-slate-800 font-medium truncate min-w-0 flex-1">{item.name}</span>
                          <span className="text-brand font-mono font-bold shrink-0">Rp {(item?.revenue ?? 0).toLocaleString('id-ID')}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-brand rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-[10px] text-slate-500 font-mono truncate">{item.quantity} Unit</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Critical Low Stock Inventory Warnings */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-4 font-sans uppercase tracking-wider flex items-center gap-1.5 text-brand">
                <AlertTriangle className="w-4 h-4 text-brand" /> Restock Alert (Sisa &lt;= 5 Pcs)
              </h3>

              <div className="flex flex-col gap-2">
                {lowStockProducts.length === 0 ? (
                  <p className="text-xs text-emerald-600 italic py-8 text-center">Seluruh persediaan suku cadang dalam kondisi aman.</p>
                ) : (
                  lowStockProducts.map(p => (
                    <div key={p.id} className="flex justify-between items-center gap-3 bg-slate-50 p-3 rounded-lg border border-slate-100 font-mono text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="text-slate-800 font-medium break-words">{p.name}</p>
                        <p className="text-[10px] text-slate-400 mt-1 break-all">
                          {[
                            p.sku ? `SKU: ${p.sku}` : '',
                            hasRealPartNumber(p.partNumber) ? `Part OEM: ${p.partNumber}` : '',
                          ].filter(Boolean).join(' • ') || p.category}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="px-2 py-0.5 bg-red-50 border border-red-200 text-brand font-bold rounded whitespace-nowrap">
                          Sisa: {p.stock} pcs
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Orders List */}
      {activeTab === 'orders' && (
        <div className="feature-enter bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-sans uppercase tracking-wider">Daftar Transaksi Suku Cadang</h3>
              <p className="text-xs font-mono text-slate-500">Menampilkan {filteredOrders.length} dari {orders.length} transaksi</p>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
              <div className="relative flex-1 sm:flex-initial sm:w-56">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={e => { setOrderSearch(e.target.value); setOrderPage(1); }}
                  placeholder="Cari ID, nama, email, resi..."
                  className="w-full min-h-10 sm:h-9 pl-8 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:border-brand focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <select
                    aria-label="Filter status transaksi"
                    value={orderStatusFilter}
                    onChange={e => { setOrderStatusFilter(e.target.value); setOrderPage(1); }}
                    className="w-full appearance-none min-h-10 sm:h-9 pl-3 pr-8 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:border-brand focus:outline-none cursor-pointer"
                  >
                    <option value="">Semua Status</option>
                    {(['Pending', 'Paid', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Expired'] as const).map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                </div>
                <button
                  type="button"
                  disabled={filteredOrders.length === 0}
                  onClick={() => downloadOrdersCsv(filteredOrders)}
                  className="inline-flex min-h-10 sm:h-9 items-center justify-center gap-1.5 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Download className="w-3.5 h-3.5" /> Ekspor CSV
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Orders Card List */}
          <div className="md:hidden flex flex-col gap-3">
            {pagedOrders.length === 0 ? (
              <p className="py-8 text-center text-xs font-mono text-slate-400 italic">Tidak ada transaksi yang cocok.</p>
            ) : (
              pagedOrders.map((o) => (
                <div key={o.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-slate-900 break-all">{o.id}</p>
                      <p className="font-bold text-slate-800 mt-0.5">{o.customerName}</p>
                      <p className="text-[11px] font-mono text-slate-500 break-all">{o.customerEmail}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                      o.status === 'Delivered'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : o.status === 'Shipped'
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : o.status === 'Pending'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}>
                      {o.status === 'Cancelled' ? 'Dibatalkan' : o.status === 'Expired' ? 'Lewat Batas Bayar' : o.status}
                    </span>
                  </div>
                  <div className="text-slate-600 space-y-0.5 border-y border-slate-200/80 py-2">
                    {o.items.map((item, idx) => (
                      <p key={idx} className="truncate">• {item.product.name} (x{item.quantity})</p>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <div className="min-w-0">
                      <span className="text-slate-700 font-bold">{o.shippingCourier}</span>
                      <span className="block text-[10px] text-slate-500 truncate">{o.trackingNumber || 'Menunggu pickup'}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-brand font-bold text-sm">Rp {(o.total ?? 0).toLocaleString('id-ID')}</p>
                      <p className="text-[10px] text-slate-500">{o.paymentMethod}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 pt-1">
                    <button
                      onClick={() => setViewingOrder(o)}
                      className="min-h-10 bg-slate-900 hover:bg-slate-800 text-white font-sans text-xs font-bold px-3 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" /> Lihat Formulir
                    </button>
                    {o.status !== 'Cancelled' && o.status !== 'Expired' && !(o.status === 'Pending' && o.paymentDetails?.midtrans) && (
                      <button
                        onClick={() => {
                          setUpdatingOrderId(o.id);
                          setOrderStatusVal(o.status === 'Pending' && ['QRIS', 'Virtual Account', 'Credit Card'].includes(o.paymentMethod) ? 'Cancelled' : o.status);
                          setOrderLocVal('');
                          setOrderDescVal('');
                          setOrderTrackingVal(o.trackingNumber || '');
                        }}
                        className="min-h-10 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-sans text-xs font-semibold px-3 rounded-lg transition cursor-pointer"
                      >
                        {o.status === 'Pending' && ['QRIS', 'Virtual Account', 'Credit Card'].includes(o.paymentMethod) ? 'Batalkan pesanan' : 'Ubah Status Manual'}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Invoice ID</th>
                  <th className="py-3 px-4">Pelanggan</th>
                  <th className="py-3 px-4">Sparepart</th>
                  <th className="py-3 px-4">Metode Bayar</th>
                  <th className="py-3 px-4">Total</th>
                  <th className="py-3 px-4">Logistik 3PL</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {pagedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400 italic">Tidak ada transaksi yang cocok.</td>
                  </tr>
                ) : (
                  pagedOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 font-bold text-slate-800">{o.id}</td>
                      <td className="py-3 px-4 font-sans">
                        <p className="font-bold text-slate-800">{o.customerName}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5 font-mono">{o.customerEmail}</p>
                      </td>
                      <td className="py-3 px-4">
                        {o.items.map((item, idx) => (
                          <div key={idx} className="truncate max-w-[150px] text-slate-600 font-sans" title={item.product.name}>
                            • {item.product.name} (x{item.quantity})
                          </div>
                        ))}
                      </td>
                      <td className="py-3 px-4 text-[11px] font-sans">
                        <span className="text-slate-800 font-semibold">{o.paymentMethod}</span>
                        {o.paymentMethod === 'Virtual Account' && o.paymentDetails.bankCode && o.paymentDetails.vaNumber && (
                          <span className="block text-[9px] text-brand mt-0.5 font-mono">{o.paymentDetails.bankCode}: {o.paymentDetails.vaNumber}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-brand font-bold">
                        Rp {(o.total ?? 0).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-4 font-sans">
                        <span className="text-slate-800 font-bold">{o.shippingCourier}</span>
                        {o.trackingNumber ? (
                          <span className="block text-[9px] text-brand mt-0.5 font-mono">{o.trackingNumber}</span>
                        ) : (
                          <span className="block text-[9px] text-slate-400 mt-0.5 font-mono">Menunggu pickup</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          o.status === 'Delivered'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : o.status === 'Shipped'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : o.status === 'Pending'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}>
                          {o.status === 'Cancelled' ? 'Dibatalkan' : o.status === 'Expired' ? 'Lewat Batas Bayar' : o.status}
                        </span>
                        {o.status === 'Pending' && o.paymentDueAt && (
                          <p className="mt-1 text-[10px] text-slate-600">{formatPaymentDeadline(o.paymentDueAt)}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 flex flex-col gap-1 items-stretch max-w-[150px] mx-auto">
                        <button
                          onClick={() => setViewingOrder(o)}
                          className="bg-slate-900 hover:bg-slate-850 text-white font-sans text-[10px] font-bold py-1 px-2 rounded transition text-center cursor-pointer flex items-center justify-center gap-1"
                        >
                          <FileText className="w-3 h-3" /> Lihat Formulir
                        </button>
                        {o.status !== 'Cancelled' && o.status !== 'Expired' && !(o.status === 'Pending' && o.paymentDetails?.midtrans) && <button
                          onClick={() => {
                            setUpdatingOrderId(o.id);
                            setOrderStatusVal(o.status === 'Pending' && ['QRIS', 'Virtual Account', 'Credit Card'].includes(o.paymentMethod) ? 'Cancelled' : o.status);
                            setOrderLocVal('');
                            setOrderDescVal('');
                            setOrderTrackingVal(o.trackingNumber || '');
                          }}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-sans text-[10px] py-1 px-2 rounded transition text-center cursor-pointer"
                        >
                          {o.status === 'Pending' && ['QRIS', 'Virtual Account', 'Credit Card'].includes(o.paymentMethod) ? 'Batalkan pesanan' : 'Ubah Status Manual'}
                        </button>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {orderPages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 text-xs font-mono">
              <button type="button" disabled={safeOrderPage <= 1} onClick={() => setOrderPage(p => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-50 cursor-pointer">Sebelumnya</button>
              <span>Halaman {safeOrderPage} / {orderPages}</span>
              <button type="button" disabled={safeOrderPage >= orderPages} onClick={() => setOrderPage(p => Math.min(orderPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-50 cursor-pointer">Berikutnya</button>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Part Requests (FeatureSuggestion) */}
      {activeTab === 'requests' && (
        <div className="feature-enter bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 font-sans uppercase tracking-wider">Permintaan Cari Part Pelanggan</h3>
              <p className="text-xs text-slate-500 mt-0.5">Daftar part yang diminta pelanggan dari katalog.</p>
            </div>
            <span className="text-xs font-mono text-slate-500 shrink-0">{partRequests.length} permintaan</span>
          </div>
          {loadingRequests ? (
            <p className="py-10 text-center text-xs font-mono text-slate-400">Memuat permintaan part...</p>
          ) : partRequests.length === 0 ? (
            <p className="py-10 text-center text-xs font-mono text-slate-400 italic">Belum ada permintaan part dari pelanggan.</p>
          ) : (
            <div className="space-y-3">
              {partRequests.map(req => (
                <div key={req.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="font-bold text-slate-900 text-sm break-words">{req.partName}</p>
                    <p className="font-mono text-slate-600 break-words">{req.brand} · {req.model}</p>
                    <p className="text-slate-700 break-all">Kontak: <span className="font-semibold">{req.contactInfo}</span></p>
                    {req.notes && <p className="text-slate-600 break-words">{req.notes}</p>}
                    <p className="text-[10px] font-mono text-slate-400">{new Date(req.createdAt).toLocaleString('id-ID')}</p>
                  </div>
                  <div className="shrink-0 w-full sm:w-auto sm:self-start">
                    <select
                      aria-label={`Status permintaan ${req.partName}`}
                      value={req.status}
                      onChange={e => void updatePartRequestStatus(req.id, e.target.value as PartRequest['status'])}
                      className="w-full sm:w-auto min-h-10 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 focus:border-brand focus:outline-none"
                    >
                      <option value="pending">pending</option>
                      <option value="planned">planned</option>
                      <option value="in stock">in stock</option>
                      <option value="discontinued">discontinued</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Products Catalog Inventory Management */}
      {activeTab === 'inventory' && (
        <div className="feature-enter flex flex-col gap-6">
          {/* Full-width catalog table header */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-sans uppercase tracking-wider flex items-center gap-1.5">
                <Package className="w-5 h-5 text-brand shrink-0" /> Katalog Inventori
              </h3>
              <p className="text-xs text-slate-500 mt-1">Kelola stok, detail suku cadang, unggah foto, dan kecocokan model mobil.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 self-stretch sm:self-auto">
              <button
                type="button"
                onClick={() => setShowCsvModal(true)}
                className="min-h-11 px-4 py-3 bg-white hover:bg-slate-50 border border-slate-300 hover:border-slate-400 text-slate-800 text-xs font-bold uppercase tracking-wider rounded-xl transition flex items-center gap-2 cursor-pointer justify-center"
              >
                <FileSpreadsheet className="w-4 h-4 text-brand shrink-0" /> Import / Export CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setIsAddingNew(true);
                }}
                className="min-h-11 px-5 py-3 bg-brand hover:bg-brand-hover text-white text-xs font-bold uppercase tracking-wider rounded-xl transition flex items-center gap-2 cursor-pointer justify-center"
              >
                <PlusCircle className="w-4 h-4" /> Tambah Suku Cadang Baru
              </button>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row gap-3 sm:gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Cari nama, SKU, part number, kategori..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="w-full min-h-10 pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition-all"
              />
            </div>
            <div className="relative w-full sm:w-52">
              <select
                aria-label="Filter kategori inventori"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full appearance-none min-h-10 pl-3.5 pr-9 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono text-slate-800 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition-all cursor-pointer"
              >
                <option value="">Semua Kategori</option>
                {Array.from(new Set(products.map(p => p.category))).map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" aria-hidden="true" />
            </div>
          </div>

          {/* Full-width Product list table */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 mb-4 pb-3 border-b border-slate-100">
              <h4 className="text-xs font-mono font-bold text-slate-500 uppercase">DAFTAR AKTIF INVENTORI ({filteredProducts.length} ITEM)</h4>
              <span className="hidden sm:inline text-[11px] text-slate-400 font-mono italic">Pencet ikon ubah/hapus di kanan untuk mengelola item</span>
            </div>
            
            <div className="sm:overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] sm:max-h-[600px] sm:pr-2">
              <div className="flex flex-col gap-3">
                {filteredProducts.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-12 text-center font-mono">Tidak ada suku cadang yang cocok dengan filter.</p>
                ) : (
                  filteredProducts.map((p) => (
                    <div key={p.id} className="bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3.5 sm:gap-4 transition">
                      <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 w-full sm:flex-1">
                        <div className="relative shrink-0">
                          <img
                            src={p.image}
                            alt={p.name}
                            className="w-16 h-16 object-cover rounded-lg border border-slate-200 bg-white"
                            referrerPolicy="no-referrer"
                          />
                          {p.images && p.images.length > 1 && (
                            <span className="absolute -bottom-1 -right-1 bg-slate-900 text-white font-mono font-bold text-[9px] px-1.5 py-0.5 rounded-full border border-white">
                              +{p.images.length}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 bg-red-50 text-brand font-mono font-bold text-[9px] border border-red-100 rounded">
                              {p.category}
                            </span>
                            {p.sku && (
                              <span className="font-mono text-[10px] text-white font-bold bg-slate-800 px-1.5 py-0.5 rounded break-all max-w-full">
                                SKU: {p.sku}
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-slate-500 font-bold bg-white px-1.5 py-0.5 rounded border border-slate-200 break-all max-w-full">
                              Part OEM: {hasRealPartNumber(p.partNumber) ? p.partNumber : '-'}
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-900 text-sm mt-1.5 font-sans leading-tight break-words">{p.name}</h4>
                          <p className="text-[11px] font-mono text-slate-500 mt-1 break-words">
                            Kecocokan: <span className="text-slate-700 font-semibold">{p.compatibility || '-'}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 w-full sm:w-auto font-mono text-xs pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/70">
                        <div className="text-left sm:text-right min-w-0">
                          <p className="text-brand font-bold text-sm">Rp {(p?.price ?? 0).toLocaleString('id-ID')}</p>
                          <p className={`text-[10px] mt-1 ${p.stock <= 5 ? 'text-brand font-bold' : 'text-slate-500'}`}>
                            Stok: <span className="font-bold">{p.stock}</span> pcs • Berat: {p.weight}g
                          </p>
                          <p className="text-[9px] text-slate-400 font-mono mt-0.5">
                            Ukuran: {p.length || 0} × {p.width || 0} × {p.height || 0} cm
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleEditClick(p)}
                            aria-label={`Ubah ${p.name}`}
                            className="min-h-10 min-w-10 grid place-items-center bg-white border border-slate-200 text-slate-600 hover:border-brand hover:text-brand rounded-lg transition cursor-pointer shadow-xs"
                            title="Ubah Suku Cadang"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteClick(p)}
                            aria-label={`Hapus ${p.name}`}
                            className="min-h-10 min-w-10 grid place-items-center bg-white border border-slate-200 text-red-600 hover:border-red-400 hover:bg-red-50 rounded-lg transition cursor-pointer shadow-xs"
                            title="Hapus Suku Cadang"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* DEDICATED FULL FOCUS MODAL FOR ADDING & EDITING PRODUCTS */}
          {isAddingNew && (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-6 z-50 overflow-hidden">
              <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[calc(100dvh-1.25rem)] shadow-2xl flex flex-col min-h-0">
                {/* Modal Header */}
                <div className="p-4 sm:p-6 border-b border-slate-200 flex justify-between items-start gap-3 bg-slate-50 rounded-t-2xl">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      {isEditing ? <Edit className="w-5 h-5 text-brand shrink-0" /> : <PlusCircle className="w-5 h-5 text-brand shrink-0" />}
                      <span className="break-words">{isEditing ? 'Ubah Informasi Suku Cadang' : 'Tambahkan Suku Cadang Baru'}</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">Input detail spesifikasi, harga, stok, dan kecocokan suku cadang mobil.</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Tutup form produk"
                    onClick={resetForm}
                    className="min-h-10 min-w-10 grid place-items-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Content Form */}
                <form onSubmit={handleProductSubmit} className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-4 sm:p-8">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
                    
                    {/* Left Column: Multi-Photo Finder Uploader (5 Cols) */}
                    <div className="lg:col-span-5 flex flex-col gap-4">
                      <div>
                        <label className="text-slate-800 text-xs font-bold uppercase tracking-wider block mb-1">
                          Galeri Foto Produk ({formImages.length} / 9) <span className="text-brand">*</span>
                        </label>
                        <p className="text-[11px] text-slate-500">Mendukung unggahan maksimal 9 foto (otomatis dioptimalkan ke WebP agar ringan). Foto pertama otomatis menjadi cover utama di katalog.</p>
                        {isUploadingImages && (
                          <p className="text-[11px] text-brand font-semibold mt-1">Mengoptimalkan (WebP) &amp; mengunggah foto ke cloud storage...</p>
                        )}
                      </div>

                      {/* Hidden input file for Native Finder */}
                      <input
                        type="file"
                        id="product-images-input"
                        multiple
                        accept="image/*"
                        onChange={handleImageFileChange}
                        disabled={isUploadingImages}
                        className="hidden"
                      />

                      {/* Upload Box Dropzone / Button */}
                      {formImages.length === 0 ? (
                        <label
                          htmlFor="product-images-input"
                          className="border-2 border-dashed border-slate-300 hover:border-brand rounded-2xl p-8 flex flex-col items-center justify-center gap-3 text-center transition cursor-pointer bg-slate-50 hover:bg-red-50/20 group h-64"
                        >
                          <div className="w-12 h-12 rounded-full bg-white border border-slate-200 group-hover:bg-red-50 flex items-center justify-center text-slate-400 group-hover:text-brand transition shadow-xs">
                            <Camera className="w-6 h-6" />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 text-sm">MASUKKAN FOTO PRODUK</p>
                            <p className="text-[11px] text-slate-500 mt-1 font-mono leading-tight">Tekan untuk membuka pencari berkas (finder).<br />Maksimal 9 foto.</p>
                          </div>
                        </label>
                      ) : (
                        <div className="flex flex-col gap-3">
                          {/* Image Grid Preview */}
                          <div className="grid grid-cols-3 gap-3">
                            {formImages.map((img, idx) => (
                              <div key={idx} className="relative aspect-square bg-slate-100 rounded-xl overflow-hidden border border-slate-200 group">
                                <img src={img} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
                                
                                {/* Primary Cover Stamp */}
                                {idx === 0 && (
                                  <span className="absolute top-1 left-1 bg-brand text-white text-[8px] font-bold font-mono px-1.5 py-0.5 rounded shadow-xs uppercase tracking-wider scale-95 origin-top-left">
                                    Cover Utama
                                  </span>
                                )}

                                <span className="absolute bottom-1 left-1 bg-slate-900/60 text-white text-[8px] font-bold font-mono px-1 py-0.5 rounded scale-95 origin-bottom-left">
                                  {idx + 1}/9
                                </span>

                                <button
                                  type="button"
                                  onClick={() => handleRemoveImage(idx)}
                                  className="absolute top-1 right-1 p-1 bg-white hover:bg-brand text-slate-700 hover:text-white rounded-full transition shadow-sm cursor-pointer"
                                  title="Hapus Foto"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}

                            {/* Additional trigger inside grid if count < 9 */}
                            {formImages.length < 9 && (
                              <label
                                htmlFor="product-images-input"
                                className="aspect-square border-2 border-dashed border-slate-300 hover:border-brand rounded-xl flex flex-col items-center justify-center gap-1.5 cursor-pointer transition bg-slate-50 hover:bg-red-50/10 text-slate-400 hover:text-brand"
                              >
                                <Camera className="w-5 h-5" />
                                <span className="text-[9px] font-bold uppercase tracking-wider font-mono">Tambah Foto</span>
                              </label>
                            )}
                          </div>

                          <div className="flex justify-between items-center bg-slate-50 border border-slate-200 rounded-lg p-2.5 mt-1">
                            <span className="text-[10px] text-slate-500 font-mono">Bisa tambah foto lagi hingga maksimal 9 foto</span>
                            <label
                              htmlFor="product-images-input"
                              className="text-[10px] bg-white border border-slate-200 hover:border-brand hover:text-brand font-bold py-1 px-2.5 rounded transition cursor-pointer text-brand"
                            >
                              Buka Finder
                            </label>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right Column: Detailed form inputs (7 Cols) */}
                    <div className="lg:col-span-7 flex flex-col gap-4 text-xs">
                      
                      {/* Product Name */}
                      <div className="flex flex-col gap-1">
                        <label className="text-slate-800 font-bold font-mono">Nama Suku Cadang *</label>
                        <input
                          type="text"
                          required
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          placeholder="Contoh: Lampu Depan Sprinter Trueno AE86 Retractable"
                          className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 text-xs focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-sans text-sm"
                        />
                      </div>

                      {/* Price and Stock */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1 min-w-0">
                          <label className="text-slate-800 font-bold font-mono">Harga (Rupiah) *</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-sans font-bold">Rp</span>
                            <input
                              type="number"
                              required
                              value={formPrice}
                              onChange={(e) => setFormPrice(e.target.value)}
                              placeholder="Contoh: 1200000"
                              className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-mono font-bold"
                            />
                          </div>
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <label className="text-slate-800 font-bold font-mono">Stok Persediaan *</label>
                          <input
                            type="number"
                            required
                            value={formStock}
                            onChange={(e) => setFormStock(e.target.value)}
                            placeholder="Contoh: 10"
                            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-mono font-bold"
                          />
                        </div>
                      </div>

                      {/* DITAMBAHKAN: Kondisi Barang & Diskon Special Deals */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1 min-w-0">
                          <label className="text-slate-800 font-bold font-mono">Kondisi Barang *</label>
                          <select
                            required
                            value={formCondition}
                            onChange={(e) => setFormCondition(e.target.value as 'New' | 'Used' | 'NOS')}
                            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-sans text-xs"
                          >
                            <option value="New">Baru (New)</option>
                            <option value="Used">Bekas (Used)</option>
                            <option value="NOS">NOS (New Old Stock)</option>
                          </select>
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <label className="text-slate-800 font-bold font-mono">Diskon Special Deals (%)</label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={formDiscountPercent}
                              onChange={(e) => setFormDiscountPercent(e.target.value)}
                              placeholder="Contoh: 15 (kosongkan jika tidak diskon)"
                              className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg pl-3 pr-8 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-mono font-bold"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-[10px]">%</span>
                          </div>
                          <span className="text-[10px] text-slate-400 mt-0.5">
                            Isi 0 atau kosongkan untuk harga normal. Isi &gt; 0 supaya suku cadang otomatis tampil di bagian "Special Deals Parts" di katalog.
                          </span>
                        </div>
                      </div>

                      {/* SKU (Internal) & Part Number (OEM) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1 min-w-0">
                          <label htmlFor="product-sku" className="text-slate-800 font-bold font-mono">SKU (Internal)</label>
                          <input
                            id="product-sku"
                            type="text"
                            maxLength={100}
                            value={formSku}
                            onChange={(e) => setFormSku(e.target.value)}
                            placeholder="Contoh: NG-TYT-001"
                            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-mono"
                          />
                          <span className="text-[10px] text-slate-500">
                            Kode inventori internal toko (unik, tidak ditampilkan ke pembeli).
                          </span>
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <label htmlFor="product-part-number" className="text-slate-800 font-bold font-mono">Part Number (OEM)</label>
                          <input
                            id="product-part-number"
                            type="text"
                            maxLength={100}
                            value={formPartNumber}
                            onChange={(e) => setFormPartNumber(e.target.value)}
                            placeholder="Contoh: 81510-12160 (atau - jika tidak ada)"
                            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-mono"
                          />
                          <span className="text-[10px] text-slate-500">
                            Kode pabrikan/OEM sparepart. Kosongkan atau isi "-" jika tidak ada (jangan isi SKU).
                          </span>
                        </div>
                      </div>

                      {/* Category & Weight */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1 min-w-0">
                          <label htmlFor="product-category" className="text-slate-800 font-bold font-mono">Kategori Suku Cadang</label>
                          <select
                            id="product-category"
                            value={formCategory}
                            onChange={(e) => setFormCategory(e.target.value)}
                            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-sans text-xs"
                          >
                            {categories.map((cat, i) => (
                              <option key={i} value={cat}>{cat}</option>
                            ))}
                          </select>
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <label htmlFor="product-weight" className="text-slate-800 font-bold font-mono">Estimasi Berat Suku Cadang (Gram) *</label>
                          <div className="relative">
                            <input
                              id="product-weight"
                              type="number"
                              required
                              value={formWeight}
                              onChange={(e) => setFormWeight(e.target.value)}
                              placeholder="Contoh: 1200"
                              className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg pl-3 pr-12 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-mono"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-[10px]">Gram</span>
                          </div>
                        </div>
                      </div>
                      <fieldset className="min-w-0 rounded-lg border border-slate-200 p-3">
                        <legend className="px-1 font-bold text-slate-800">Kecocokan kendaraan</legend>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="flex flex-col gap-1 sm:col-span-2">
                            <span>Model kendaraan</span>
                            <input value={formCompatibility} onChange={e => setFormCompatibility(e.target.value)}
                              maxLength={255} placeholder="Contoh: Toyota Corolla Levin AE86"
                              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 focus:border-brand focus:outline-none" />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Tahun kendaraan</span>
                            <input value={formFitmentYears} onChange={e => setFormFitmentYears(e.target.value)}
                              maxLength={64} placeholder="Contoh: 1983–1987"
                              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 focus:border-brand focus:outline-none" />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span>Varian kendaraan</span>
                            <input value={formFitmentVariant} onChange={e => setFormFitmentVariant(e.target.value)}
                              maxLength={120} placeholder="Contoh: GT-Apex"
                              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 focus:border-brand focus:outline-none" />
                          </label>
                        </div>
                        <p className="mt-2 text-xs text-slate-600">Kosongkan detail yang belum bisa dipastikan.</p>
                      </fieldset>

                      {/* DITAMBAHKAN: Kolom Input Baru untuk Dimensi Suku Cadang (Panjang, Lebar, Tinggi) */}
                      <div className="grid grid-cols-3 gap-2 sm:gap-3">
                        <div className="flex flex-col gap-1 min-w-0">
                          <label className="text-slate-800 font-bold font-mono">Panjang *</label>
                          <div className="relative">
                            <input
                              type="number"
                              required
                              value={formLength}
                              onChange={(e) => setFormLength(e.target.value)}
                              placeholder="0"
                              className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg pl-2.5 pr-7 py-2 text-slate-800 focus:outline-none focus:border-brand transition font-mono"
                            />
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-[9px]">cm</span>
                          </div>
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <label className="text-slate-800 font-bold font-mono">Lebar *</label>
                          <div className="relative">
                            <input
                              type="number"
                              required
                              value={formWidth}
                              onChange={(e) => setFormWidth(e.target.value)}
                              placeholder="0"
                              className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg pl-2.5 pr-7 py-2 text-slate-800 focus:outline-none focus:border-brand transition font-mono"
                            />
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-[9px]">cm</span>
                          </div>
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <label className="text-slate-800 font-bold font-mono">Tinggi *</label>
                          <div className="relative">
                            <input
                              type="number"
                              required
                              value={formHeight}
                              onChange={(e) => setFormHeight(e.target.value)}
                              placeholder="0"
                              className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-lg pl-2.5 pr-7 py-2 text-slate-800 focus:outline-none focus:border-brand transition font-mono"
                            />
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-[9px]">cm</span>
                          </div>
                        </div>
                      </div>

                      {/* Description */}
                      <div className="flex flex-col gap-1">
                        <label className="text-slate-800 font-bold font-mono">Deskripsi & Spesifikasi Lengkap Suku Cadang</label>
                        <textarea
                          rows={5}
                          value={formDesc}
                          onChange={(e) => setFormDesc(e.target.value)}
                          placeholder="Berikan spesifikasi teknis, petunjuk instalasi, dan kondisi fisik suku cadang secara detail..."
                          className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition font-sans text-xs leading-relaxed"
                        />
                      </div>

                    </div>
                  </div>

                  {/* Modal Action Buttons Footer */}
                  <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 sm:justify-end pt-5 mt-6 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={resetForm}
                      className="min-h-11 px-5 py-3 bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition cursor-pointer text-xs"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isUploadingImages}
                      className="min-h-11 px-6 py-3 bg-brand hover:bg-brand-hover disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer text-xs uppercase tracking-wider"
                    >
                      <Save className="w-4 h-4" />
                      {isUploadingImages ? 'Menunggu Upload Foto...' : (isEditing ? 'Simpan Perubahan Suku Cadang' : 'Publish Suku Cadang Baru')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Manual Status Modification Overlay */}
      {updatingOrderId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-md shadow-xl">
            <h3 className="text-sm font-bold text-slate-900 font-sans mb-3 flex items-center gap-1.5 uppercase">
              <RefreshCcw className="w-4 h-4 text-brand" /> Ubah Status Transaksi {updatingOrderId}
            </h3>

            <form onSubmit={handleUpdateStatusSubmit} className="flex flex-col gap-4 text-xs font-mono">
              <div className="flex flex-col gap-1">
                <label htmlFor="admin-order-status" className="text-slate-500">Pilih Status Utama *</label>
                <select
                  id="admin-order-status"
                  value={orderStatusVal}
                  onChange={(e) => setOrderStatusVal(e.target.value as OrderStatus)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 text-xs focus:outline-none focus:border-brand"
                >
                  {!waitingForQRIS && <>
                    {canCancelOrder && <option value="Pending">Pending (Menunggu Pembayaran)</option>}
                    {(updatingOrder?.paymentMethod !== 'QRIS' || updatingOrder.status === 'Paid') && <option value="Paid">Paid (Pembayaran Lunas)</option>}
                    <option value="Processing">Processing (Sedang Dipacking)</option>
                    <option value="Shipped">Shipped (Sudah di Kurir)</option>
                    <option value="Delivered">Delivered (Telah Diterima)</option>
                  </>}
                  {canCancelOrder && <option value="Cancelled">Batalkan pesanan dan kembalikan stok</option>}
                </select>
                {updatingClosedOrder && <p>Pesanan sudah ditutup.</p>}
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-slate-500">Lokasi Aktivitas (Opsional)</label>
                <input
                  type="text"
                  value={orderLocVal}
                  onChange={(e) => setOrderLocVal(e.target.value)}
                  placeholder="Contoh: Jakarta Transit Hub"
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-slate-500">Deskripsi Riwayat Aktivitas (Opsional)</label>
                <textarea
                  rows={3}
                  value={orderDescVal}
                  onChange={(e) => setOrderDescVal(e.target.value)}
                  placeholder="Contoh: Paket sedang dipindahkan ke armada JNE..."
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="order-tracking-number" className="text-slate-600">
                  Nomor resi kurir {orderStatusVal === 'Shipped' ? '(wajib)' : '(opsional)'}
                </label>
                <input
                  id="order-tracking-number"
                  type="text"
                  required={orderStatusVal === 'Shipped'}
                  maxLength={100}
                  value={orderTrackingVal}
                  onChange={(e) => setOrderTrackingVal(e.target.value)}
                  placeholder="Contoh: JNE-1234567890"
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand font-mono text-xs"
                />
              </div>

              <div className="flex gap-2.5 justify-end">
                <button
                  type="button"
                  disabled={savingOrderStatus}
                  onClick={() => setUpdatingOrderId(null)}
                  className="px-4 py-2 bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-700 rounded-lg transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingOrderStatus || updatingClosedOrder || (orderStatusVal === 'Shipped' && !orderTrackingVal.trim())}
                  className="px-4 py-2 bg-brand hover:bg-brand-hover text-white font-bold rounded-lg transition cursor-pointer"
                >
                  {savingOrderStatus ? 'Menyimpan…' : 'Simpan Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAIL FORMULIR: Jendela modal pop-up lengkap untuk melihat data sensitif pelanggan */}
      {viewingOrder && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 z-50 overflow-hidden">
          <div className="printable-invoice bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[calc(100dvh-1.25rem)] shadow-2xl flex flex-col min-h-0 font-sans">
            
            {/* Modal Header */}
            <div className="p-4 sm:p-6 border-b border-slate-200 flex justify-between items-start gap-3 bg-slate-50 rounded-t-2xl">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-wider flex items-start sm:items-center gap-2">
                  <FileText className="w-5 h-5 text-brand shrink-0 mt-0.5 sm:mt-0" />
                  <span className="break-all">Detail Formulir Pemesanan {viewingOrder.id}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">Data identitas lengkap pembeli dan alamat pengiriman logistik 3PL.</p>
              </div>
              <button
                type="button"
                aria-label="Tutup detail pesanan"
                onClick={() => setViewingOrder(null)}
                className="min-h-10 min-w-10 grid place-items-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-4 sm:p-6 space-y-5 text-xs leading-relaxed">
              
              {/* Seksi 1: Data Identitas Pelanggan */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="font-bold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> Identitas Pelanggan
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-700">
                  <div className="min-w-0">
                    <span className="text-slate-400 font-mono">Nama Lengkap:</span>
                    <p className="font-bold text-slate-900 text-sm mt-0.5 break-words">{viewingOrder.customerName}</p>
                  </div>
                  <div className="min-w-0">
                    <span className="text-slate-400 font-mono">No. Telepon:</span>
                    <p className="font-bold text-slate-900 text-sm mt-0.5 flex items-center gap-1 break-all">
                      <Phone className="w-3.5 h-3.5 text-brand shrink-0" /> {viewingOrder.customerPhone}
                    </p>
                  </div>
                  <div className="sm:col-span-2 min-w-0">
                    <span className="text-slate-400 font-mono">Alamat Email:</span>
                    <p className="font-bold text-slate-900 text-sm mt-0.5 flex items-center gap-1 break-all">
                      <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" /> {viewingOrder.customerEmail}
                    </p>
                  </div>
                </div>
              </div>

              {/* Seksi 2: Alamat Pengiriman (Sangat Sensitif) */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="font-bold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-brand" /> Alamat Pengiriman
                </h4>
                <div className="text-slate-800 bg-white border border-slate-200 p-4 rounded-lg flex items-start gap-2.5">
                  <MapPin className="w-5 h-5 text-brand shrink-0 mt-0.5" />
                  <div className="font-sans text-sm leading-relaxed">
                    <p className="font-semibold">{viewingOrder.customerAddress}</p>
                    <p>{[viewingOrder.destinationCityName, viewingOrder.destinationProvince].filter(Boolean).join(', ')}</p>
                    <p>{viewingOrder.shippingCourier} {viewingOrder.selectedService}
                      {viewingOrder.selectedServiceEtd && ` · ${viewingOrder.selectedServiceEtd}`}
                      {' · '}{viewingOrder.items.reduce((total, item) => total + (item.product.weight || 0) * item.quantity, 0).toLocaleString('id-ID')} g
                    </p>
                  </div>
                </div>
              </div>

              {/* Seksi 3: Daftar Suku Cadang yang Dibeli */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="font-bold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-brand" /> Rincian Keranjang Belanja
                </h4>
                <div className="space-y-2">
                  {viewingOrder.items.map((item, idx) => (
                    <div key={idx} className="bg-white border border-slate-200 rounded-lg p-3 flex justify-between items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 text-sm break-words">{item.product.name}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5 font-mono break-all">
                          {hasRealPartNumber(item.product.partNumber) ? `Part No: ${item.product.partNumber} • ` : ''}{item.product.category}
                        </p>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <p className="font-bold text-slate-800">{item.quantity} Unit</p>
                        <p className="text-[10px] text-slate-400">Rp {((item.product?.price ?? 0) * item.quantity).toLocaleString('id-ID')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Seksi 4: Finansial & Pembayaran */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 font-mono">
                  <p className="font-sans font-bold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-1.5">Informasi Bayar</p>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Metode:</span>
                    <span className="text-slate-800 font-bold">{viewingOrder.paymentMethod}</span>
                  </div>
                  {viewingOrder.paymentMethod === 'Virtual Account' && viewingOrder.paymentDetails.bankCode && viewingOrder.paymentDetails.vaNumber && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">VA:</span>
                      <span className="text-slate-800 font-bold">{viewingOrder.paymentDetails.bankCode}: {viewingOrder.paymentDetails.vaNumber}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-400">Status Sesi:</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      viewingOrder.status === 'Delivered' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                    }`}>{viewingOrder.status}</span>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 font-mono text-right">
                  <p className="font-sans font-bold text-slate-900 uppercase tracking-wider border-b border-slate-200 pb-1.5 text-left sm:text-right">Biaya Invoice</p>
                  <div className="flex justify-between sm:justify-end sm:gap-4">
                    <span className="text-slate-400">Subtotal:</span>
                    <span className="text-slate-800 font-bold">Rp {(viewingOrder?.subtotal ?? 0).toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between sm:justify-end sm:gap-4">
                    <span className="text-slate-400">Ongkir:</span>
                    <span className="text-slate-800">Rp {(viewingOrder?.shippingFee ?? 0).toLocaleString('id-ID')}</span>
                  </div>
                  <div className="h-px bg-slate-200 my-1" />
                  <div className="flex justify-between sm:justify-end sm:gap-4 items-center">
                    <span className="font-sans font-bold text-slate-900">TOTAL NET:</span>
                    <span className="text-brand font-black text-sm">Rp {(viewingOrder?.total ?? 0).toLocaleString('id-ID')}</span>
                  </div>
                </div>
              </div>

            </div>

            {viewingOrder.status === 'Pending' && (
              <div className="px-6 pb-5">
                {viewingOrder.paymentDetails.midtrans?.url ? (
                  <PaymentStatus admin key={viewingOrder.id} order={viewingOrder} token={viewingOrder.paymentToken}
                    onUpdate={summary => setViewingOrder(current => current?.id === summary.id ? { ...current, ...summary } : current)} />
                ) : (
                  <MidtransPaymentLink key={viewingOrder.id} order={viewingOrder} onCreated={updated => {
                    setViewingOrder(current => current?.id === updated.id ? updated : current);
                  }} />
                )}
              </div>
            )}

            {/* Modal Footer */}
            <div className="no-print p-4 sm:p-6 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={handlePrintInvoice}
                className="min-h-10 px-4 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-800 font-bold rounded-xl transition cursor-pointer text-xs inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Cetak Invoice
              </button>
              <button
                onClick={() => setViewingOrder(null)}
                className="min-h-10 px-5 py-2 bg-slate-950 hover:bg-slate-900 text-white font-bold rounded-xl transition cursor-pointer text-xs uppercase tracking-wider"
              >
                Tutup Detail
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Konfirmasi Hapus Produk In-App (pengganti confirm() bawaan browser) */}
      {pendingDeleteProduct && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div role="dialog" aria-modal="true" aria-labelledby="delete-product-title" className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <h3 id="delete-product-title" className="text-base font-bold text-slate-900">Hapus suku cadang?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Produk <strong>{pendingDeleteProduct.name}</strong>
              {pendingDeleteProduct.sku || hasRealPartNumber(pendingDeleteProduct.partNumber)
                ? ` (${pendingDeleteProduct.sku || pendingDeleteProduct.partNumber})`
                : ''}{' '}
              akan dihapus permanen dari katalog.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPendingDeleteProduct(null)} className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer">
                Batal
              </button>
              <button type="button" onClick={() => void confirmDeleteProduct()} className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-xs font-bold text-white cursor-pointer">
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {showCsvModal && (
        <AdminCsvImportModal
          products={products}
          isLoadingProducts={isLoadingProducts}
          productsLoadError={productsLoadError}
          onRetryLoadProducts={onRefreshProducts}
          onClose={() => setShowCsvModal(false)}
          onImported={(message) => {
            setSuccessMsg(message);
            setTimeout(() => setSuccessMsg(''), 5000);
            onRefreshProducts?.();
          }}
        />
      )}

    </div>
  );
}
