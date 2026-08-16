import React, { useState, useEffect, useRef } from 'react';
import { ShoppingCart, Wrench, Truck, LayoutDashboard, MessageSquare, Heart, Trash2, Plus, Minus, CreditCard, QrCode, MapPin, Sparkles, Clock, ChevronRight, CheckCircle, Package, ArrowLeft, Phone, Mail, Lock, Unlock, ShieldAlert, Search, User as UserIcon, LogOut, ChevronDown, Menu, Grid3x3 } from 'lucide-react';
import { Product, CartItem, Order, OrderStatus } from './types';
import ProductCatalog from './components/ProductCatalog';
import AdminDashboard from './components/AdminDashboard';
import OrderHistory from './components/OrderHistory'; // Mengimpor Komponen Riwayat Pesanan
import UserProfile from './components/UserProfile'; // Mengimpor Komponen Edit Profil & Alamat
import CategoryPanel from './components/CategoryPanel';

export default function App() {
  // DIPERBARUI: Menambahkan tab 'wishlist' ke daftar tipe tab yang valid
  const [activeTab, setActiveTab] = useState<'catalog' | 'cart' | 'admin' | 'history' | 'profile' | 'wishlist' | 'auth'>('catalog');
  const [role, setRole] = useState<'customer' | 'admin'>('customer');
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  
  // State untuk pencarian global di header (Diletakkan di Header)
  const [searchTermGlobal, setSearchTermGlobal] = useState('');

  // BARU: State Kategori Merek Global agar bisa dikendalikan murni lewat Google Bookmark Bar di Header
  const [selectedCategoryGlobal, setSelectedCategoryGlobal] = useState('Semua');

  // API Synced States
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Cart Local State — persisted across sessions
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('ng-cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Checkout Form State
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [shippingCourier, setShippingCourier] = useState<'JNE' | 'POS Indonesia' | 'J&T'>('JNE');
  const [paymentMethod, setPaymentMethod] = useState<'Virtual Account' | 'QRIS'>('Virtual Account');
  const [bankCode, setBankCode] = useState('BCA');

  // RajaOngkir real-time shipping cost state
  const [destinationCity, setDestinationCity] = useState('');
  const [destinationCityName, setDestinationCityName] = useState('');
  const [destinationProvince, setDestinationProvince] = useState('');
  const [citySearchResults, setCitySearchResults] = useState<Array<{city_id: string; city_name: string; province: string}>>([]);
  const [citySearchQuery, setCitySearchQuery] = useState('');
  const [showClaudeChat, setShowClaudeChat] = useState(false);
  const [isSearchingCity, setIsSearchingCity] = useState(false);
  const [realShippingCost, setRealShippingCost] = useState<number | null>(null);
  const [shippingOptions, setShippingOptions] = useState<Array<{service: string; description: string; cost: Array<{value: number; etd: string; note: string}>; etd: string}>>([]);
  const [isLoadingShipping, setIsLoadingShipping] = useState(false);

  // Checkout Completion Modal / Invoice state
  const [activeInvoice, setActiveInvoice] = useState<Order | null>(null);
  const [showCheckoutSuccess, setShowCheckoutSuccess] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);

  // Loading & Toast State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('info');
  const [showToast, setShowToast] = useState(false);

  // State untuk autentikasi customer
  const [userToken, setUserToken] = useState<string | null>(localStorage.getItem('userToken'));
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [showUserAuthModal, setShowUserAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [showAuthPanel, setShowAuthPanel] = useState(false);
  const [authToken, setAuthToken] = useState('');
  const [devResetLink, setDevResetLink] = useState<string | null>(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  // Panel kategori slide-in
  const [showCatPanel, setShowCatPanel] = useState(false);
  
  // State Input Form Auth
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authAddress, setAuthAddress] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  // BARU: Struktur Data Merek dan Seri Klasik JDM (Dipindah ke App.tsx untuk Bookmark)
  const brandModels: Record<string, string[]> = {
    'Toyota': ['Corolla', 'Corona', 'Carina', 'Celica', 'Soluna', 'Land Cruiser', 'Starlet', 'Levin', 'Trueno'],
    'Mitsubishi': ['Lancer', 'Galant', 'Pajero', 'Colt', 'Eterna'],
    'Suzuki': ['Jimny', 'Carry', 'Swift', 'Katana', 'Forsa'],
    'Daihatsu': ['Charade', 'Taft', 'Zebra', 'Feroza', 'Hijet'],
    'Honda': ['Civic', 'Accord', 'Prelude', 'CR-X', 'Integra', 'NSX', 'Super Cub'],
    'Yamaha': ['RX-King', 'F1ZR', 'TZR', 'SR400', 'Alfa']
  } as Record<string, string[]>;

  // Debounce timer ref for city search
  const citySearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced city search effect
  useEffect(() => {
    if (citySearchTimerRef.current) clearTimeout(citySearchTimerRef.current);
    if (citySearchQuery.length < 2) {
      setCitySearchResults([]);
      return;
    }
    citySearchTimerRef.current = setTimeout(() => {
      searchCities(citySearchQuery);
    }, 300);
    return () => {
      if (citySearchTimerRef.current) clearTimeout(citySearchTimerRef.current);
    };
  }, [citySearchQuery]);

  // Recalculate shipping when destination city or courier changes
  useEffect(() => {
    if (destinationCity && cartWeightGrams > 0) {
      calculateShipping();
    }
  }, [destinationCity, shippingCourier]);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('admin') === 'true' || window.location.hash === '#admin-login') {
      setShowAdminLogin(true);
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    }

    // Jika ada ?token= di URL (dari link email reset), langsung buka form reset & isi token
    const resetToken = urlParams.get('token');
    if (resetToken) {
      setAuthToken(resetToken);
      setAuthMode('reset');
      setShowAuthPanel(true);
      setActiveTab('auth');
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    }

    const token = localStorage.getItem('adminToken');
    if (token) {
      setRole('admin');
    }
    
    fetchInitialData();

    const pollInterval = setInterval(() => {
      fetchOrdersOnly();
    }, 5000);
    return () => clearInterval(pollInterval);
  }, []);

  // Efek untuk fetch data profil customer jika token login tersedia
  useEffect(() => {
    if (userToken) {
      fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${userToken}` }
      })
      .then(res => {
        if (res.ok) return res.json();
        throw new Error();
      })
      .then(data => {
        setCurrentUser(data);
      })
      .catch(() => {
        localStorage.removeItem('userToken');
        setUserToken(null);
        setCurrentUser(null);
      });
    } else {
      setCurrentUser(null);
    }
  }, [userToken]);

  // Efek untuk otomatis autofill data checkout jika customer sudah login
  useEffect(() => {
    if (currentUser) {
      setCustomerName(currentUser.name || '');
      setCustomerEmail(currentUser.email || '');
      setCustomerPhone(currentUser.phone || '');
      setCustomerAddress(currentUser.address || '');
    } else {
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
      setCustomerAddress('');
    }
  }, [currentUser]);

  const fetchInitialData = async () => {
    setIsLoading(true);
    try {
      const prodRes = await fetch('/api/products');
      const prodData = await prodRes.json();
      setProducts(prodData);

      const token = localStorage.getItem('adminToken');
      if (token) {
        const orderRes = await fetch('/api/orders', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (orderRes.ok) {
          const orderData = await orderRes.json();
          setOrders(orderData);
        }
      }
    } catch (e) {
      console.error('Error connecting to backend API:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchOrdersOnly = async () => {
    const token = localStorage.getItem('adminToken');
    if (!token) return;

    try {
      const res = await fetch('/api/orders', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
        
        if (activeInvoice) {
          const freshInvoice = data.find((o: Order) => o.id === activeInvoice.id);
          if (freshInvoice && freshInvoice.status !== activeInvoice.status) {
            setActiveInvoice(freshInvoice);
          }
        }
      }
    } catch (e) {
      console.error('Error polling fresh orders:', e);
    }
  };

  // Persist cart to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem('ng-cart', JSON.stringify(cart));
    } catch {
      // Quota exceeded or private mode — silently ignore
    }
  }, [cart]);

  // Cart operations
  const handleAddToCart = (product: Product) => {
    handleAddToCartWithFeedback(product, 1, true);
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    setCart((prev: CartItem[]) => {
      return prev
        .map((item: CartItem) => {
          if (item.product.id === productId) {
            const nextQty = item.quantity + delta;
            if (nextQty <= 0) return null;
            if (nextQty > item.product.stock) return item;
            return { ...item, quantity: nextQty };
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null);
    });
  };

  const handleRemoveFromCart = (productId: string) => {
    setCart((prev: CartItem[]) => prev.filter((item) => item.product.id !== productId));
  };

  // RajaOngkir city search function
  const searchCities = async (query: string) => {
    if (query.length < 2) { setCitySearchResults([]); return; }
    setIsSearchingCity(true);
    try {
      const res = await fetch(`/api/shipping/cities?search=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (data.cities) setCitySearchResults(data.cities.slice(0, 10));
    } catch (e) { console.error(e); }
    finally { setIsSearchingCity(false); }
  };

  // RajaOngkir shipping cost calculator
  const calculateShipping = async () => {
    if (!destinationCity || cartWeightGrams === 0) return;
    const courierMap: Record<string, string> = { 'JNE': 'jne', 'J&T': 'j&t', 'POS Indonesia': 'pos' };
    setIsLoadingShipping(true);
    try {
      const res = await fetch('/api/shipping/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: destinationCity,
          weight: cartWeightGrams,
          courier: courierMap[shippingCourier] || 'jne'
        })
      });
      const data = await res.json();
      // Backend returns array of {service, description, cost, etd}
      if (Array.isArray(data) && data.length > 0) {
        setShippingOptions(data.map((d: any) => ({
          service: d.service,
          description: d.description,
          cost: [{ value: d.cost, etd: d.etd, note: '' }],
          etd: d.etd
        })));
        const cheapest = data.reduce((a: any, b: any) => a.cost < b.cost ? a : b);
        setRealShippingCost(cheapest.cost);
      }
    } catch (e) { console.error('Ongkir error:', e); setRealShippingCost(null); }
    finally { setIsLoadingShipping(false); }
  };

  // Order Placement (Checkout)
  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    setIsSubmitting(true);
    try {
      const payload = {
        customerName,
        customerEmail,
        customerPhone,
        customerAddress,
        items: cart,
        shippingCourier,
        shippingFee: realShippingCost ?? calculatedShippingFee,
        paymentMethod,
        bankCode,
        destination_city_id: destinationCity || undefined,
        destination_city_name: destinationCityName || undefined,
        destination_province: destinationProvince || undefined
      };

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userToken) {
        headers['Authorization'] = `Bearer ${userToken}`;
      }

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      const newOrder = await res.json();
      if (res.ok) {
        setOrders((prev: Order[]) => [newOrder, ...prev]);
        setActiveInvoice(newOrder);
        setShowCheckoutSuccess(true);
        setCart([]);
        
        const prodRes = await fetch('/api/products');
        const updatedProds = await prodRes.json();
        setProducts(updatedProds);

        // Redirect ke WhatsApp dengan data form + order setelah berhasil disimpan ke DB
        const cartItemsText = cart.map((item: CartItem) =>
          `${item.quantity}x ${item.product.name} (Rp ${Math.round(item.product.price).toLocaleString('id-ID')})`
        ).join('%0A');

        const waMessage = [
          '*🔔 PESANAN BARU dari NakulaGarage*',
          '',
          `*ID Pesanan: ${newOrder.id || '-'}*`,
          '*Status: Menunggu Pembayaran*',
          '',
          '*🧾 Detail Pesan:*',
          `Nama: ${customerName}`,
          `Email: ${customerEmail}`,
          `Telepon: ${customerPhone}`,
          `Alamat: ${customerAddress}`,
          `Kota: ${destinationCityName || '-'}, ${destinationProvince || '-'}`,
          '',
          '*🛒 Barang yang Dipesan:*',
          cartItemsText,
          '',
          `Subtotal: Rp ${Math.round(cartSubtotal).toLocaleString('id-ID')}`,
          `Ongkir: Rp ${Math.round(realShippingCost ?? calculatedShippingFee).toLocaleString('id-ID')}`,
          `*Total: Rp ${Math.round(cartTotal).toLocaleString('id-ID')}*`,
          '',
          `Metode Bayar: ${paymentMethod}${paymentMethod === 'Virtual Account' ? ` (${bankCode})` : ''}`,
          `Kurir: ${shippingCourier}`,
          '',
          'Saya sudah melakukan pembayaran via WhatsApp ini.',
        ].join('%0A');

        const waUrl = `https://wa.me/6282112770776?text=${encodeURIComponent(waMessage)}`;

        // Buka tab WA + refresh produk
        setTimeout(() => {
          window.open(waUrl, '_blank');
        }, 1000);
      } else {
        triggerToast(newOrder.error || 'Gagal membuat pesanan', 'error');
      }
    } catch (e) {
      console.error(e);
      triggerToast('Terjadi kesalahan koneksi server. Periksa koneksi internet Anda.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSimulateInvoicePayment = async () => {
    if (!activeInvoice) return;
    setIsVerifyingPayment(true);
    try {
      const res = await fetch(`/api/orders/${activeInvoice.id}/pay`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        await fetchOrdersOnly();
      } else {
        triggerToast(data.error, 'error');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setTimeout(() => setIsVerifyingPayment(false), 800);
    }
  };

  // Admin: Add New Product
  const handleAddProduct = async (prodData: Omit<Product, 'id'>): Promise<Product | null> => {
    const token = localStorage.getItem('adminToken');
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}` 
        },
        body: JSON.stringify(prodData)
      });
      const data = await res.json();
      if (res.ok) {
        setProducts((prev: Product[]) => [...prev, data]);
        return data;
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  };

  // Admin: Update Product
  const handleUpdateProduct = async (id: string, prodData: Partial<Product>): Promise<Product | null> => {
    const token = localStorage.getItem('adminToken');
    try {
      const res = await fetch(`/api/products/${id}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(prodData)
      });
      const data = await res.json();
      if (res.ok) {
        setProducts((prev: Product[]) => prev.map((p: Product) => (p.id === id ? data : p)));
        return data;
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  };

  // Admin: Delete Product
  const handleDeleteProduct = async (id: string): Promise<boolean> => {
    const token = localStorage.getItem('adminToken');
    try {
      const res = await fetch(`/api/products/${id}`, { 
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        setProducts((prev: Product[]) => prev.filter((p: Product) => p.id !== id));
        return true;
      }
    } catch (e) {
      console.error(e);
    }
    return false;
  };

  // Admin: Update Status manually (termasuk input resi manual)
  const handleUpdateOrderStatus = async (
    id: string,
    status: OrderStatus,
    loc?: string,
    desc?: string,
    trackingNumber?: string
  ): Promise<Order | null> => {
    const token = localStorage.getItem('adminToken');
    try {
      const res = await fetch(`/api/orders/${id}/update-status`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status, location: loc, description: desc, trackingNumber })
      });
      const data = await res.json();
      if (res.ok) {
        setOrders((prev: Order[]) => prev.map((o: Order) => (o.id === id ? data : o)));
        return data;
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  };

  // Admin/Track: Trigger simulation
  const handleTriggerSimulation = async (id: string): Promise<Order | null> => {
    const token = localStorage.getItem('adminToken');
    try {
      const res = await fetch(`/api/orders/${id}/simulate-tracking`, { 
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();
      if (res.ok) {
        setOrders((prev: Order[]) => prev.map((o: Order) => (o.id === id ? data.order : o)));
        return data.order;
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  };

  const handleAdminLogout = () => {
    localStorage.removeItem('adminToken');
    setRole('customer');
    setActiveTab('catalog');
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    setIsLoggingIn(true);

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: adminPin })
      });
      const data = await res.json();

      if (res.ok && data.success) {
        localStorage.setItem('adminToken', data.token);
        setRole('admin');
        setActiveTab('admin');
        setShowAdminLogin(false);
        setAdminPin('');
      } else {
        setPinError(data.error || 'Password yang Anda masukkan salah. Silakan coba lagi.');
      }
    } catch (err) {
      setPinError('Gagal melakukan verifikasi ke server.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const switchAuthMode = (mode: 'login' | 'register' | 'forgot' | 'reset', options?: { clearForm?: boolean }) => {
    setAuthMode(mode);
    setAuthError('');
    setDevResetLink(null);
    if (options?.clearForm) {
      resetAuthForm();
    }
  };

  const closeAuth = () => {
    setActiveTab('catalog');
    switchAuthMode('login', { clearForm: true });
  };

  // Eksekusi Login, Registrasi & Forgot Password Customer dari Frontend
  const handleUserAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setIsAuthLoading(true);

    if (authMode === 'forgot') {
      // Forgot password — kirim email, backend kirim reset link
      try {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: authEmail })
        });
        const data = await res.json();
        if (res.ok) {
          setDevResetLink(data.resetLink || null);
          triggerToast(data.resetLink ? 'Dev mode: klik link reset di bawah.' : 'Link reset password telah dikirim ke email Anda.', 'success');
          switchAuthMode('login');
          setAuthEmail('');
        } else {
          setAuthError(data.error || 'Gagal mengirim email reset.');
        }
      } catch (err: any) {
        setAuthError('Gagal terhubung ke server backend.');
      } finally {
        setIsAuthLoading(false);
      }
      return;
    }

    if (authMode === 'reset') {
      // Reset password — verifikasi token + set password baru
      try {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: authToken, password: authPassword })
        });
        const data = await res.json();
        if (res.ok) {
          triggerToast('Password berhasil diubah. Silakan masuk dengan password baru.', 'success');
          switchAuthMode('login');
          setAuthToken('');
          setAuthPassword('');
        } else {
          setAuthError(data.error || 'Gagal mereset password.');
        }
      } catch (err: any) {
        setAuthError('Gagal terhubung ke server backend.');
      } finally {
        setIsAuthLoading(false);
      }
      return;
    }

    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payload = authMode === 'login' 
      ? { email: authEmail, password: authPassword }
      : { email: authEmail, password: authPassword, name: authName, phone: authPhone, address: authAddress };

    console.log("Mengirim request autentikasi ke:", endpoint, "dengan data:", payload);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const data = await res.json();
      console.log("Respons diterima dari server:", data);

      if (res.ok) {
        if (authMode === 'login') {
          localStorage.setItem('userToken', data.token);
          setUserToken(data.token);
          setCurrentUser(data.user);
          setShowAuthPanel(false);
          resetAuthForm();
        } else {
          triggerToast('Registrasi berhasil! Silakan masuk kembali.', 'success');
          switchAuthMode('login');
          setAuthPassword('');
        }
      } else {
        setAuthError(data.error || 'Autentikasi ditolak oleh server.');
      }
    } catch (err: any) {
      console.error("Gagal melakukan fetch autentikasi:", err);
      setAuthError('Gagal terhubung ke server backend. Pastikan server.ts Anda menyala.');
    } finally {
      setIsAuthLoading(false);
    }
  };

  const resetAuthForm = () => {
    setAuthEmail('');
    setAuthPassword('');
    setAuthName('');
    setAuthPhone('');
    setAuthAddress('');
    setAuthToken('');
    setAuthError('');
    setDevResetLink(null);
  };

  // Toast Notification Helper
  const triggerToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 4000);
  };

  // Add to cart with immediate feedback toast
  const handleAddToCartWithFeedback = (product: Product, quantity: number = 1, showToast: boolean = false) => {
    setCart((prev: CartItem[]) => {
      const existing = prev.find((item: CartItem) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((item: CartItem) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + quantity } : item
        );
      }
      return [...prev, { product, quantity }];
    });
    if (showToast) {
      triggerToast(`✓ ${product.name} dimasukkan ke keranjang`, 'success');
    }
  };

  const handleUserLogout = () => {
    const confirmLogout = window.confirm("Apakah Anda yakin ingin keluar dari akun NakulaGarage Anda? 🏁");
    if (confirmLogout) {
      localStorage.removeItem('userToken');
      setUserToken(null);
      setCurrentUser(null);
      setActiveTab('catalog'); // Otomatis kembali ke katalog utama setelah logout
    }
  };

  const handleBuyNow = (product: Product, quantity?: number) => {
    handleAddToCart(product);
    if (quantity && quantity > 1) {
      setCart((prev) =>
        prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: quantity } : item
        )
      );
    }
    setActiveTab('cart');
  };

  // Pricing math helper
  const cartSubtotal = cart.reduce((sum: number, item: CartItem) => sum + item.product.price * item.quantity, 0);
  const cartWeightGrams = cart.reduce((sum: number, item: CartItem) => sum + item.product.weight * item.quantity, 0);
  const baseCourierRate = shippingCourier === 'JNE' ? 9000 : shippingCourier === 'J&T' ? 10000 : 8000;
  const calculatedShippingFee = cart.length > 0 ? baseCourierRate * Math.ceil(cartWeightGrams / 1000) : 0;
  const cartTotal = cartSubtotal + (realShippingCost ?? calculatedShippingFee);

  // Brand dropdown state for header
  const [openHeaderBrand, setOpenHeaderBrand] = useState<string | null>(null);
  const brandDropdownRef = useRef<HTMLDivElement>(null);

  // Close header brand dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (brandDropdownRef.current && !brandDropdownRef.current.contains(e.target as Node)) {
        setOpenHeaderBrand(null);
      }
    }
    if (openHeaderBrand) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [openHeaderBrand]);

  // Kategori sidebar state (removed - CategorySidebar component removed)
  // BrandModels and header brand dropdown state (removed along with Kategori button)

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col font-sans selection:bg-[#EB1C24] selection:text-white">
      
      {/* Top Banner indicating Admin Mode is Active */}
      {role === 'admin' && (
        <div className="bg-slate-900 text-white font-mono text-[11px] py-2 px-4 flex justify-between items-center border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-bold uppercase text-[#EB1C24]">MODE BACKOFFICE ADMIN AKTIF</span>
            <span className="text-slate-400 hidden sm:inline">| Anda dapat memantau pesanan, mengelola inventaris, dan melacak logistik secara real-time.</span>
          </div>
          <button
            onClick={handleAdminLogout}
            className="px-2 py-0.5 bg-[#EB1C24] hover:bg-[#CC141B] rounded text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
          >
            <Lock className="w-3 h-3" /> Kembali ke Customer Mode
          </button>
        </div>
      )}

      {/* HEADER PREMIUM JDM RACING GRADIENT */}
      <header className="bg-gradient-to-r from-[#80080C] via-[#C01620] via-50% to-[#EB1C24] text-white sticky top-0 z-50 shadow-lg border-b border-red-900/40">
        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 py-3.5 flex items-center justify-between gap-4">
          
          {/* Logo Brand "NG" Merah Bulat Tebal Sesuai Foto (Tanpa Tanda Kurung) */}
          <div className="flex items-center gap-3 cursor-pointer group animate-in slide-in-from-left duration-300" onClick={() => { setActiveTab('catalog'); setSelectedCategoryGlobal('Semua'); setSearchTermGlobal(''); }}>
            <div className="bg-[#EB1C24] text-white font-sans font-black text-xl w-12 h-12 rounded-[18px] flex items-center justify-center shadow-sm border border-white/10 transition-all duration-300 hover:scale-105 active:scale-95 select-none shrink-0">
              NG
            </div>
            <div>
              <h1 className="font-sans font-extrabold text-white text-lg uppercase tracking-tight leading-none">
                NakulaGarage
              </h1>
              <p className="text-[10px] text-red-100/80 font-mono tracking-wider mt-1">RETRO TOYOTA SPAREPARTS & RESTORATION</p>
            </div>
          </div>

          {/* Kolom Pencarian Global di Header (LEBAR MAKSIMAL DINAMIS) */}
          {activeTab === 'catalog' && (
            <div className="relative flex-1 max-w-md mx-6 hidden md:block animate-in fade-in duration-300">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchTermGlobal}
                onChange={(e) => setSearchTermGlobal(e.target.value)}
                placeholder="Cari sparepart atau Kode OEM (e.g. 4A-GE, 12040)..."
                className="search-input pl-10 pr-3 py-2 text-xs rounded-xl shadow-inner font-mono h-10 transition-all duration-200"
              />
            </div>
          )}

          {/* Controls Keranjang Belanja, Profil Customer, & Status */}
          <div className="flex items-center gap-3">
            {role === 'admin' && (
              <span className="md:hidden text-[9px] bg-slate-900 text-white font-mono font-bold px-2 py-1 rounded-md border border-white/20">ADMIN</span>
            )}
            
            {/* TOMBOL KEMBALI KE KATALOG CONDITIONAL (LENTUR & HALUS) */}
            {activeTab !== 'catalog' && (
              <button
                onClick={() => { setActiveTab('catalog'); setSelectedCategoryGlobal('Semua'); setSearchTermGlobal(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                className="px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer bg-white/10 hover:bg-white/20 border border-white/25 text-white animate-in fade-in duration-200"
              >
                ← Katalog Parts
              </button>
            )}

            {/* TOMBOL KE BACKOFFICE ADMIN DARI KATALOG */}
            {role === 'admin' && activeTab === 'catalog' && (
              <button
                onClick={() => setActiveTab('admin')}
                className="px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer bg-[#EB1C24] hover:bg-[#CC141B] text-white shadow-sm animate-in fade-in duration-200"
                title="Kembali ke Backoffice Admin"
              >
                Backoffice →
              </button>
            )}

            {/* Kontrol Tombol Login / Info Akun Customer */}
            {currentUser ? (
              <div className="flex items-center gap-2">
                {/* Tombol Riwayat Pembelian */}
                <button
                  onClick={() => setActiveTab('history')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                    activeTab === 'history' 
                      ? 'bg-white text-[#D11A2A] shadow-md font-extrabold' 
                      : 'bg-white/10 hover:bg-white/20 border border-white/25 text-white'
                  }`}
                >
                  Riwayat
                </button>

                {/* Nama Pengguna Interaktif (Clickable) */}
                <button
                  onClick={() => setActiveTab('profile')}
                  title="Klik untuk ubah profil & alamat pengiriman Anda"
                  className={`hidden sm:inline text-xs font-mono font-bold px-3 py-1.5 rounded-lg border transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                    activeTab === 'profile'
                      ? 'bg-white text-[#D11A2A] border-white/20 shadow-md font-extrabold'
                      : 'bg-slate-950/40 hover:bg-slate-950/60 text-white border-white/10'
                  }`}
                >
                  Hi, {currentUser.name.split(' ')[0]} 🏁
                </button>

                <button
                  onClick={handleUserLogout}
                  title="Logout"
                  className="p-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white shadow-xs transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer hover:border-red-500 hover:text-red-500"
                >
                  <LogOut className="w-4.5 h-4.5 text-white" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => { switchAuthMode('login', { clearForm: true }); setActiveTab('auth'); }}
                className="p-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white shadow-xs transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer flex items-center gap-1 text-xs font-mono font-bold"
              >
                <UserIcon className="w-4.5 h-4.5 text-white" /> <span className="hidden sm:inline">Masuk</span>
              </button>
            )}

            {/* Wishlist Button */}
            <button
              onClick={() => { setActiveTab(activeTab === 'wishlist' ? 'catalog' : 'wishlist'); }}
              className={`relative p-2.5 rounded-xl transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer ${activeTab === 'wishlist'
                ? 'bg-[#EB1C24] text-white shadow-sm'
                : 'bg-white/10 hover:bg-white/20 border border-white/25 text-white'}`}
              title="Lihat produk yang disukai"
            >
              <Heart className={`w-5 h-5 ${activeTab === 'wishlist' ? 'fill-white' : 'text-white'}`} />
            </button>

            <button
              onClick={() => setActiveTab('cart')}
              className="relative p-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer"
            >
              <ShoppingCart className="w-5 h-5 text-white" />
              {cart.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-slate-900 text-white font-mono font-bold text-[10px] rounded-full flex items-center justify-center animate-pulse border-2 border-[#D11A2A]">
                  {cart.reduce((sum, item) => sum + item.quantity, 0)}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ROW 2: PREMIUM BOOKMARK BAR — JDM CHROME STYLE */}
        {activeTab === 'catalog' && (
          <div className="bookmark-bar">
            <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 py-2 flex items-center gap-1.5 overflow-x-auto md:overflow-visible scrollbar-none">
              
              {/* Tombol Semua Parts */}
              <button
                onClick={() => {
                  setSelectedCategoryGlobal('Semua');
                  setSearchTermGlobal('');
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-sans font-extrabold uppercase transition-all duration-200 tracking-wider shrink-0 cursor-pointer ${
                  selectedCategoryGlobal === 'Semua' && searchTermGlobal === ''
                    ? 'bg-white text-[#D11A2A] shadow-sm'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                Semua Parts
              </button>

              <div className="h-4 w-px bg-white/20 mx-1 hidden sm:block shrink-0" />

              {/* Looping Merek Mobil JDM (DIPERBAIKI: md:overflow-visible ditambahkan agar tidak terpotong) */}
              {/* Looping Merek Mobil JDM — Click-toggle dropdown */}
              <div ref={brandDropdownRef} className="flex gap-1.5 overflow-x-auto md:overflow-visible scrollbar-none w-full">
                {Object.entries(brandModels).map(([brand, models]) => {
                  const isBrandActive = openHeaderBrand === brand;
                  
                  return (
                    <div key={brand} className="relative shrink-0 sm:shrink">
                      {/* Tombol Merek — Click to toggle */}
                      <button
                        onClick={() => setOpenHeaderBrand(openHeaderBrand === brand ? null : brand)}
                        className={`brand-pill ${isBrandActive ? 'active' : 'inactive'}`}
                      >
                        {brand} 
                        <ChevronDown className={`w-3 h-3 opacity-60 transition-transform duration-200 ${isBrandActive ? 'rotate-180' : ''}`} />
                      </button>

                      {/* Dropdown List Seri Mobil Klasik — Shown on click */}
                      {openHeaderBrand === brand && (
                        <div className="dropdown-glass absolute left-0 mt-1 rounded-xl p-2 w-44 animate-scale-in z-50">
                          <p className="text-[8px] font-mono text-slate-400 font-bold uppercase tracking-wider pb-1 border-b border-slate-100 mb-1 px-1.5">Pilih Seri Klasik:</p>
                          <div className="flex flex-col gap-0.5">
                            <button
                              onClick={() => { setSearchTermGlobal(''); setSelectedCategoryGlobal(brand); setOpenHeaderBrand(null); }}
                              className="w-full text-left px-2 py-1.5 rounded-lg text-[10.5px] font-semibold transition cursor-pointer text-slate-600 hover:bg-red-50 hover:text-[#D11A2A]"
                            >
                              Semua {brand}
                            </button>
                            {models.map((model) => (
                              <button
                                key={model}
                                onClick={() => { setSearchTermGlobal(model); setSelectedCategoryGlobal('Semua'); setOpenHeaderBrand(null); }}
                                className={`w-full text-left px-2 py-1.5 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                                  searchTermGlobal.toLowerCase() === model.toLowerCase()
                                    ? 'bg-red-50 text-[#D11A2A] font-extrabold'
                                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#D11A2A]'
                                }`}
                              >
                                {model}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

            </div>
          </div>
        )}
      </header>

      {/* Hero Accent Bar di bawah Header */}
      <div className="bg-gradient-to-r from-slate-900 via-red-950 to-slate-900 h-1 w-full border-b border-red-900/20" />

      {/* MAIN CONTAINER LAYOUT */}
      <main className="flex-1 w-full mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 2xl:px-24 py-8">
        
        {/* Loading overlay */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 font-mono">
            <div className="w-10 h-10 border-4 border-[#EB1C24] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-500 animate-pulse uppercase tracking-widest">BOOTING NAKULA AUTOMOTIVE CORE...</p>
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            
            {/* TAB RENDERING VIEW */}
            {activeTab === 'catalog' && (
              <ProductCatalog 
                products={products} 
                onAddToCart={handleAddToCart}
                onBuyNow={handleBuyNow}
                searchTerm={searchTermGlobal}
                setSearchTerm={setSearchTermGlobal}
                selectedCategory={selectedCategoryGlobal}
                setSelectedCategory={setSelectedCategoryGlobal}
                isAdmin={role === 'admin'}
                userToken={userToken}
                wishlistIds={wishlistIds}
                onToggleLike={(id: string) => { setWishlistIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]); }}
                onOpenCategory={() => setShowCatPanel(true)}
              />
            )}

            {/* Wishlist Tab: Show only liked products */}
            {activeTab === 'wishlist' && userToken && (
              <ProductCatalog
                products={products}
                onAddToCart={handleAddToCart}
                onBuyNow={handleBuyNow}
                searchTerm={searchTermGlobal}
                setSearchTerm={setSearchTermGlobal}
                selectedCategory={selectedCategoryGlobal}
                setSelectedCategory={setSelectedCategoryGlobal}
                isAdmin={role === 'admin'}
                userToken={userToken}
                wishlistIds={wishlistIds}
                onToggleLike={(id: string) => { setWishlistIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]); }}
                onOpenCategory={() => setShowCatPanel(true)}
                isWishlistView={true}
              />
            )}

            {/* Render Komponen Riwayat Pesanan Saya */}
            {activeTab === 'history' && userToken && (
              <OrderHistory userToken={userToken} />
            )}

            {/* Render Komponen Edit Profil & Alamat */}
            {activeTab === 'profile' && userToken && currentUser && (
              <UserProfile 
                userToken={userToken} 
                currentUser={currentUser} 
                onProfileUpdate={setCurrentUser} 
              />
            )}

            {/* AMAN: Enkapsulasi perenderan Admin Dashboard secara ketat di sisi client */}
            {activeTab === 'admin' && (
              role === 'admin' && localStorage.getItem('adminToken') ? (
                <AdminDashboard
                  products={products}
                  orders={orders}
                  onAddProduct={handleAddProduct}
                  onUpdateProduct={handleUpdateProduct}
                  onDeleteProduct={handleDeleteProduct}
                  onUpdateOrderStatus={handleUpdateOrderStatus}
                  onTriggerSimulation={handleTriggerSimulation}
                />
              ) : (
                <div className="text-center py-20 font-mono text-xs text-red-500 bg-white border border-slate-200 rounded-2xl max-w-md mx-auto p-6 shadow-sm">
                  <ShieldAlert className="w-12 h-12 text-[#EB1C24] mx-auto mb-3 animate-bounce" />
                  <h3 className="font-bold text-slate-800 text-sm">AKSES DITOLAK</h3>
                  <p className="text-xs text-slate-500 mt-1 font-sans">
                    Sesi administrator Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.
                  </p>
                </div>
              )
            )}

            {activeTab === 'cart' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                
                {/* Left side: Shopping Cart List */}
                <div className="lg:col-span-2 flex flex-col gap-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                    <h2 className="text-base font-bold text-slate-900 font-sans mb-4 uppercase tracking-wider flex items-center gap-2">
                      <ShoppingCart className="w-5 h-5 text-[#EB1C24]" /> Keranjang Belanja Suku Cadang JDM
                    </h2>

                    {cart.length === 0 ? (
                      <div className="py-16 text-center flex flex-col items-center justify-center gap-4">
                        <ShoppingCart className="w-12 h-12 text-slate-300" />
                        <div>
                          <p className="font-bold text-slate-800 text-sm">Keranjang Belanja Kosong</p>
                          <p className="text-xs text-slate-500 mt-1">Silakan kunjungi Katalog Parts kami untuk memilih suku cadang restorasi Toyota AE86.</p>
                        </div>
                        <button
                          onClick={() => setActiveTab('catalog')}
                          className="px-5 py-2.5 bg-gradient-to-r from-[#EB1C24] to-[#CC141B] hover:shadow-md hover:shadow-red-600/10 text-white text-xs font-bold rounded-lg transition-all duration-300 cursor-pointer"
                        >
                          Lihat Katalog Suku Cadang
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-4">
                        {cart.map((item: CartItem) => (
                          <div
                            key={item.product.id}
                            className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-slate-300 transition-all duration-200"
                          >
                            <div className="flex items-center gap-3">
                              <img
                                src={item.product.image}
                                alt={item.product.name}
                                className="w-14 h-14 object-cover rounded-lg shrink-0 border border-slate-200"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
    e.currentTarget.src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="#f1f5f9" width="200" height="200"/><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="95">Gambar tidak</text><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="115">tersedia</text></svg>');
    e.currentTarget.onerror = null;
  }}
                              />
                              <div>
                                <span className="px-1.5 py-0.5 bg-red-50 text-[9px] font-mono font-bold text-[#EB1C24] border border-red-100 rounded">
                                  Part: {item.product.partNumber}
                                </span>
                                <h4 className="font-bold text-slate-900 text-sm mt-1 font-sans line-clamp-1">{item.product.name}</h4>
                                <p className="text-[11px] font-mono text-slate-500 mt-0.5">Berat: {item.product.weight} gram • Sisa Stok: {item.product.stock}</p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto font-mono text-xs">
                              <div className="flex items-center gap-1 bg-white rounded-lg p-1 border border-slate-200 shadow-xs">
                                <button
                                  onClick={() => handleUpdateCartQty(item.product.id, -1)}
                                  className="p-1 hover:text-[#EB1C24] text-slate-400 transition-all duration-200 cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-8 text-center text-slate-800 font-bold">{item.quantity}</span>
                                <button
                                  onClick={() => handleUpdateCartQty(item.product.id, 1)}
                                  className="p-1 hover:text-[#EB1C24] text-slate-400 transition-all duration-200 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="text-left sm:text-right min-w-[120px]">
                                <p className="text-[#EB1C24] font-bold">Rp {(item.product.price * item.quantity).toLocaleString('id-ID')}</p>
                                <p className="text-[10px] text-slate-400 mt-0.5">Rp {item.product.price.toLocaleString('id-ID')} / unit</p>
                              </div>

                              <button
                                onClick={() => handleRemoveFromCart(item.product.id)}
                                className="text-slate-400 hover:text-[#EB1C24] transition-all duration-200 p-1 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right side: Checkout Form */}
                <div className="flex flex-col gap-6">
                  {cart.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 shadow-sm">
                      <h3 className="text-sm font-bold text-slate-900 font-sans uppercase tracking-wider pb-2 border-b border-slate-200">
                        Formulir Pengiriman & Bayar Otomatis
                      </h3>

                      <form onSubmit={handlePlaceOrder} className="flex flex-col gap-3 text-sm font-mono">
                        <div className="flex flex-col gap-1">
                          <label className="text-slate-600 font-bold">Nama Lengkap Penerima *</label>
                          <input
                            type="text"
                            required
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="Contoh: Takumi Fujiwara"
                            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-[#EB1C24] focus:ring-2 focus:ring-[#EB1C24]/10 hover:bg-slate-100/50 transition-all duration-200"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <label className="text-slate-600 font-bold">Email *</label>
                            <input
                              type="email"
                              required
                              value={customerEmail}
                              onChange={(e) => setCustomerEmail(e.target.value)}
                              placeholder="takumi@86.com"
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-[#EB1C24] focus:ring-2 focus:ring-[#EB1C24]/10 hover:bg-slate-100/50 transition-all duration-200"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-slate-600 font-bold">No. Telepon *</label>
                            <input
                              type="tel"
                              required
                              value={customerPhone}
                              onChange={(e) => setCustomerPhone(e.target.value)}
                              placeholder="0812XXXXXXXX"
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-[#EB1C24] focus:ring-2 focus:ring-[#EB1C24]/10 hover:bg-slate-100/50 transition-all duration-200"
                            />
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-slate-600 font-bold">Alamat Pengiriman Suku Cadang *</label>
                          <textarea
                            required
                            rows={3}
                            value={customerAddress}
                            onChange={(e) => setCustomerAddress(e.target.value)}
                            placeholder="Tulis alamat detail, RT/RW, Kecamatan, Kota, Kode Pos..."
                            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-[#EB1C24] focus:ring-2 focus:ring-[#EB1C24]/10 hover:bg-slate-100/50 transition-all duration-200 font-sans"
                          />
                        </div>

                        {/* City Search with RajaOngkir Autocomplete */}
                        <div className="flex flex-col gap-1 relative">
                          <label className="text-slate-500 font-bold">Kota/Kabupaten Tujuan *</label>
                          <div className="relative">
                            <MapPin className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400 z-10" />
                            <input
                              type="text"
                              value={destinationCityName || citySearchQuery}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCitySearchQuery(val);
                                if (destinationCity) {
                                  setDestinationCity('');
                                  setDestinationCityName('');
                                  setDestinationProvince('');
                                  setRealShippingCost(null);
                                  setShippingOptions([]);
                                }
                              }}
                              placeholder="Cari kota tujuan (minimal 2 huruf)..."
                              className="bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-2 text-slate-800 focus:outline-none focus:border-[#EB1C24] focus:ring-2 focus:ring-[#EB1C24]/10 hover:bg-slate-100/50 transition-all duration-200 w-full"
                            />
                            {isSearchingCity && (
                              <div className="absolute right-3 top-2.5">
                                <div className="w-4 h-4 border-2 border-[#EB1C24] border-t-transparent rounded-full animate-spin" />
                              </div>
                            )}
                          </div>
                          {/* Selected city badge */}
                          {destinationCityName && (
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                                <CheckCircle className="w-3 h-3" /> {destinationCityName}, {destinationProvince}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setDestinationCity('');
                                  setDestinationCityName('');
                                  setDestinationProvince('');
                                  setCitySearchQuery('');
                                  setRealShippingCost(null);
                                  setShippingOptions([]);
                                }}
                                className="text-[9px] text-slate-400 hover:text-[#EB1C24] font-mono font-bold cursor-pointer"
                              >
                                ✕ Hapus
                              </button>
                            </div>
                          )}
                          {/* Autocomplete dropdown */}
                          {!destinationCity && citySearchResults.length > 0 && (
                            <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-40 max-h-48 overflow-y-auto">
                              {citySearchResults.map((city) => (
                                <button
                                  key={city.city_id}
                                  type="button"
                                  onClick={() => {
                                    setDestinationCity(city.city_id);
                                    setDestinationCityName(city.city_name);
                                    setDestinationProvince(city.province);
                                    setCitySearchQuery('');
                                    setCitySearchResults([]);
                                  }}
                                  className="w-full text-left px-3 py-2 text-[11px] font-mono text-slate-700 hover:bg-red-50 hover:text-[#EB1C24] transition-all duration-150 cursor-pointer border-b border-slate-100 last:border-0 flex items-center gap-2"
                                >
                                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="font-bold">{city.city_name}</span>
                                  <span className="text-[10px] text-slate-400">• {city.province}</span>
                                </button>
                              ))}
                            </div>
                          )}
                          {!destinationCity && citySearchQuery.length >= 2 && !isSearchingCity && citySearchResults.length === 0 && (
                            <p className="text-[10px] text-slate-400 font-mono">Kota tidak ditemukan. Coba kata kunci lain.</p>
                          )}
                        </div>

                        {/* Shipping Service Options from RajaOngkir */}
                        {destinationCity && shippingOptions.length > 0 && (
                          <div className="flex flex-col gap-1.5 mt-1">
                            <label className="text-slate-500 font-bold text-[11px]">PILIH LAYANAN PENGIRIMAN {shippingCourier}:</label>
                            <div className="flex flex-col gap-1.5">
                              {shippingOptions.map((option, idx) => {
                                const isSelected = realShippingCost === option.cost[0]?.value;
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                      setRealShippingCost(option.cost[0]?.value ?? null);
                                    }}
                                    className={`w-full text-left px-3 py-2 rounded-lg border transition-all duration-200 cursor-pointer flex items-center justify-between ${
                                      isSelected
                                        ? 'bg-red-50 border-[#EB1C24] shadow-sm'
                                        : 'bg-slate-50 border-slate-200 hover:border-slate-300 hover:bg-white'
                                    }`}
                                  >
                                    <div className="flex flex-col">
                                      <span className={`text-[11px] font-bold font-mono ${isSelected ? 'text-[#EB1C24]' : 'text-slate-700'}`}>
                                        {option.service} — {option.description}
                                      </span>
                                      <span className="text-[10px] text-slate-500 font-mono">
                                        Estimasi: {option.cost[0]?.etd || '-'} hari
                                      </span>
                                    </div>
                                    <span className={`text-[11px] font-bold font-mono ${isSelected ? 'text-[#EB1C24]' : 'text-slate-700'}`}>
                                      Rp {(option.cost[0]?.value ?? 0).toLocaleString('id-ID')}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Loading shipping calculation */}
                        {destinationCity && isLoadingShipping && (
                          <div className="flex items-center gap-2 py-2 px-3 bg-slate-50 rounded-lg border border-slate-200">
                            <div className="w-4 h-4 border-2 border-[#EB1C24] border-t-transparent rounded-full animate-spin" />
                            <span className="text-[11px] text-slate-500 font-mono">Menghitung ongkos kirim via RajaOngkir...</span>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <label className="text-slate-500 font-bold">Kurir Logistik 3PL</label>
                            <select
                              value={shippingCourier}
                              onChange={(e) => setShippingCourier(e.target.value as any)}
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 text-xs focus:outline-none focus:border-[#EB1C24] focus:ring-2 focus:ring-[#EB1C24]/10 transition-all duration-200"
                            >
                              <option value="JNE">JNE Express (Reguler)</option>
                              <option value="J&T">J&T Express (Kilat)</option>
                              <option value="POS Indonesia">POS Indonesia (Retro)</option>
                            </select>
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-slate-500 font-bold">Metode Pembayaran</label>
                            <select
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value as any)}
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 text-xs focus:outline-none focus:border-[#EB1C24] focus:ring-2 focus:ring-[#EB1C24]/10 transition-all duration-200"
                            >
                              <option value="Virtual Account">Virtual Account (Bank)</option>
                              <option value="QRIS">QRIS (Gopay/OVO/Dana)</option>
                            </select>
                          </div>
                        </div>

                        {paymentMethod === 'Virtual Account' && (
                          <div className="flex flex-col gap-1 bg-slate-50 p-2.5 rounded-lg border border-slate-200 transition-all duration-200 font-sans">
                            <label className="text-slate-500 text-[10px] font-bold">PILIH REKENING BANK VIRTUAL:</label>
                            <select
                              value={bankCode}
                              onChange={(e) => setBankCode(e.target.value)}
                              className="bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-800 text-[11px] mt-1 focus:outline-none focus:border-[#EB1C24]"
                            >
                              <option value="BCA">BCA Virtual Account</option>
                              <option value="Mandiri">Mandiri Virtual Account</option>
                              <option value="BNI">BNI Virtual Account</option>
                              <option value="BRI">BRI Virtual Account</option>
                            </select>
                          </div>
                        )}

                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col gap-2 font-mono text-xs mt-2">
                          <div className="flex justify-between text-slate-500">
                            <span>Subtotal Suku Cadang:</span>
                            <span className="text-slate-800 font-bold">Rp {cartSubtotal.toLocaleString('id-ID')}</span>
                          </div>
                          <div className="flex justify-between text-slate-500">
                            <span>Ongkos Kirim ({Math.ceil(cartWeightGrams/1000)} kg):</span>
                            {isLoadingShipping ? (
                              <span className="text-slate-400 font-bold flex items-center gap-1">
                                <span className="w-3 h-3 border-2 border-[#EB1C24] border-t-transparent rounded-full animate-spin" /> Menghitung...
                              </span>
                            ) : realShippingCost !== null ? (
                              <span className="text-slate-800 font-bold">Rp {realShippingCost.toLocaleString('id-ID')} <span className="text-[9px] text-emerald-600 font-bold">(RajaOngkir)</span></span>
                            ) : (
                              <span className="text-slate-800 font-bold">Rp {calculatedShippingFee.toLocaleString('id-ID')} <span className="text-[9px] text-slate-400">(estimasi)</span></span>
                            )}
                          </div>
                          <div className="h-px bg-slate-200 my-1" />
                          <div className="flex justify-between items-center text-sm text-slate-800">
                            <span className="font-bold">Total Pembayaran:</span>
                            <span className="text-[#EB1C24] font-black">Rp {cartTotal.toLocaleString('id-ID')}</span>
                          </div>
                        </div>

                        {/* TOMBOL CHECKOUT LENTUR & BERSINAR */}
                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className={`w-full py-3.5 bg-gradient-to-r from-[#EB1C24] to-[#CC141B] hover:from-[#CC141B] hover:to-[#B31015] text-white font-bold font-sans rounded-xl transition-all duration-300 ease-out shadow-md shadow-red-600/10 hover:shadow-lg hover:shadow-red-600/20 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 uppercase tracking-wider mt-2 cursor-pointer text-center flex items-center justify-center gap-2 ${
                            isSubmitting ? 'opacity-70 cursor-not-allowed hover:translate-y-0 active:scale-100 shadow-none' : ''
                          }`}
                        >
                          {isSubmitting ? (
                            <>
                              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                              Memproses Pesanan...
                            </>
                          ) : (
                            'Checkout & Ambil Kode Bayar'
                          )}
                        </button>
                      </form>
                    </div>
                  )}
                </div>

              </div>
            )}

          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 py-2.5 px-6 flex justify-around items-center z-45 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] pb-safe">
        <button
          onClick={() => setActiveTab('catalog')}
          className={`flex flex-col items-center gap-1 transition-all duration-300 cursor-pointer ${
            activeTab === 'catalog' ? 'text-[#EB1C24] font-bold' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShoppingCart className="w-5 h-5" />
          <span className="text-[9px] font-mono tracking-wide uppercase">Katalog</span>
        </button>

        {/* Wishlist tab - only for logged in users */}
        {userToken && currentUser && (
          <button
            onClick={() => setActiveTab('wishlist')}
            className={`flex flex-col items-center gap-1 transition-all duration-300 cursor-pointer ${
              activeTab === 'wishlist' ? 'text-[#EB1C24] font-bold' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Heart className={`w-5 h-5 ${activeTab === 'wishlist' ? 'fill-current' : ''}`} />
            <span className="text-[9px] font-mono tracking-wide uppercase">Wishlist</span>
          </button>
        )}

        {/* AMAN: Tombol Admin di navigasi mobile dikunci ketat dengan verifikasi token */}
        {role === 'admin' && localStorage.getItem('adminToken') && (
          <button
            onClick={() => setActiveTab('admin')}
            className={`flex flex-col items-center gap-1 transition-all duration-300 cursor-pointer ${
              activeTab === 'admin' ? 'text-[#EB1C24] font-bold' : 'text-slate-500 hover:text-slate-800'
          }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span className="text-[9px] font-mono tracking-wide uppercase">Admin</span>
          </button>
        )}
      </div>

      {/* CategorySidebar removed */}

      {/* CategoryPanel slide-in dari kanan */}
      <CategoryPanel
        isOpen={showCatPanel}
        onClose={() => setShowCatPanel(false)}
        onSelect={(label) => {
          setSelectedCategoryGlobal(label);
          setActiveTab('catalog');
          setShowCatPanel(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* FOOTER */}
      <footer className={`bg-white border-t border-slate-200 py-8 mt-auto font-mono text-xs ${activeTab === 'auth' ? 'hidden' : ''}`}>
        <div className="w-full mx-auto px-4 sm:px-6 lg:px-8 xl:px-16 2xl:px-24 flex flex-col md:flex-row justify-between items-center gap-4 text-slate-500">
          <div>
            <p className="font-bold text-slate-900 uppercase font-sans">NakulaGarage</p>
            <p className="text-[10px] mt-1">Preserving Retro and Classic Toyota JDM Heritage with Precision Spareparts.</p>
          </div>
          <div className="flex gap-4">
            <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5 text-[#EB1C24]" /> 0812-8686-4AGE</span>
            <span className="flex items-center gap-1"><Mail className="w-3.5 h-3.5 text-[#EB1C24]" /> parts@nakulagarage.com</span>
          </div>
          <div className="flex flex-col items-center md:items-end gap-1">
            <p className="text-[10px]">&copy; 2026 NakulaGarage. JDM Toyota Restorations.</p>
            {role === 'admin' && (
              <div className="flex items-center gap-2 mt-1">
                <a
                  href="https://wa.me/6282112770776?text=Halo%20Admin%20NakulaGarage%2C%20saya%20butuh%20bantuan%20dengan%20pesanan%20saya."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 bg-[#25D366] hover:bg-[#128C7E] text-white text-[10px] font-bold uppercase px-3 py-1.5 rounded-lg transition-all duration-300 cursor-pointer"
                  title="Hubungi Admin via WhatsApp"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Hubungi Admin
                </a>
                <button
                  onClick={handleAdminLogout}
                  className="text-[10px] text-slate-400 hover:text-[#EB1C24] transition-all duration-300 font-bold uppercase flex items-center gap-1 cursor-pointer"
                >
                  <Unlock className="w-3 h-3 text-emerald-500" /> Mode Admin Aktif (Keluar)
                </button>
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* FLOATING WHATSAPP BUTTON — selalu terlihat (kecuali saat auth) */}
      {activeTab !== 'auth' && (
        <a
          href="https://wa.me/6282112770776?text=Halo%20NakulaGarage%2C%20saya%20butuh%20bantuan."
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-24 right-4 z-50 flex items-center gap-2 bg-[#25D366] hover:bg-[#128C7E] text-white font-bold text-xs px-4 py-3 rounded-full shadow-lg shadow-emerald-600/30 transition-all duration-300 cursor-pointer group"
          title="Chat dengan kami di WhatsApp"
          aria-label="Chat WhatsApp NakulaGarage"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 shrink-0" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
          </svg>
          Chat Admin
        </a>
      )}

      {/* ADMIN LOGIN MODAL */}
      {showAdminLogin && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-sm font-sans relative shadow-2xl">
            <div className="text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-[#EB1C24] mb-1">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 uppercase">Akses Portal Backoffice Admin</h3>
              <p className="text-xs text-slate-500">
                Gunakan password administrator Anda untuk masuk ke panel pengelolaan toko.
              </p>
            </div>

            <form onSubmit={handleAdminLoginSubmit} className="mt-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-slate-500 text-xs font-bold font-mono">PASSWORD ADMINISTRATOR</label>
                <input
                  type="password"
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  placeholder="Masukkan password admin"
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono text-slate-800 focus:outline-none focus:border-[#EB1C24] text-sm"
                  disabled={isLoggingIn}
                  autoFocus
                />
                {pinError && (
                  <p className="text-[11px] text-red-500 mt-1 flex items-center gap-1 font-mono font-bold leading-tight">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" /> {pinError}
                  </p>
                )}
              </div>

              <div className="flex gap-2.5 mt-2">
                <button
                  type="button"
                  disabled={isLoggingIn}
                  onClick={() => setShowAdminLogin(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-all duration-300 cursor-pointer font-sans animate-in fade-in"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="flex-1 py-2.5 bg-[#EB1C24] hover:bg-[#CC141B] text-white text-xs font-bold rounded-lg transition-all duration-300 cursor-pointer flex items-center justify-center font-sans"
                >
                  {isLoggingIn ? 'Memproses...' : 'Masuk Portal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AUTH TAB — one viewport, no card container */}
      {activeTab === 'auth' && (
        <div className="fixed inset-0 z-50 h-screen w-full overflow-hidden bg-gradient-to-b from-white via-slate-50 to-red-50/40 font-sans text-slate-800">
          <div className="flex h-full w-full flex-col gap-4 overflow-hidden px-4 py-5 sm:px-8">
            <section className="shrink-0 bg-gradient-to-r from-[#80080C] via-[#C01620] to-[#EB1C24] px-5 py-4 text-white sm:px-8">
              <div className="mx-auto flex max-w-6xl items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
                  <UserIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-2xl font-extrabold leading-tight">SIGN IN</h3>
                  <p className="text-sm text-red-100">Masuk untuk checkout kilat, lacak paket, dan klaim deal member eksklusif.</p>
                </div>
              </div>
            </section>

            <section className="mx-auto grid w-full max-w-6xl shrink-0 grid-cols-3 gap-x-4 gap-y-3 px-2 sm:gap-x-6">
              <div className="flex gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#EB1C24]"><CheckCircle className="h-4 w-4" /></span><div><p className="text-sm font-bold">Checkout sekali klik</p><p className="text-xs text-slate-500">Alamat & pengiriman otomatis terisi — tanpa isi form ulang.</p></div></div>
              <div className="flex gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#EB1C24]"><MapPin className="h-4 w-4" /></span><div><p className="text-sm font-bold">Alamat tersimpan</p><p className="text-xs text-slate-500">Simpan rumah, bengkel, & workshop — ganti tujuan tinggal pilih.</p></div></div>
              <div className="flex gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#EB1C24]"><Clock className="h-4 w-4" /></span><div><p className="text-sm font-bold">Riwayat pesanan</p><p className="text-xs text-slate-500">Semua order part klasikmu tercatat rapi — gampang diurut ulang.</p></div></div>
              <div className="flex gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#EB1C24]"><Truck className="h-4 w-4" /></span><div><p className="text-sm font-bold">Lacak paket real-time</p><p className="text-xs text-slate-500">Status kurir terpantau langsung — tahu persis part kamu sampai mana.</p></div></div>
              <div className="flex gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#EB1C24]"><Heart className="h-4 w-4" /></span><div><p className="text-sm font-bold">Wishlist tersimpan</p><p className="text-xs text-slate-500">Part incaranmu aman di wishlist — pantau harga & stok kapan saja.</p></div></div>
              <div className="flex gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-[#EB1C24]"><Sparkles className="h-4 w-4" /></span><div><p className="text-sm font-bold">Deal eksklusif member</p><p className="text-xs text-slate-500">Harga khusus & promo part JDM yang hanya buat member.</p></div></div>
            </section>

            <section className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 grid-cols-2 gap-12 border-t border-slate-200 px-2 pt-4 sm:px-3">
              <div className="flex flex-col justify-center gap-4">
                <div><p className="text-sm font-bold uppercase tracking-widest text-[#EB1C24]">New Customer?</p><h4 className="mt-1 text-xl font-extrabold text-slate-900">Buat akun gratis</h4><p className="mt-1 text-sm text-slate-600">Checkout kilat, part incaran tersimpan, promo member — semua gratis. Daftar sekarang.</p></div>
                <button type="button" onClick={() => switchAuthMode('register', { clearForm: true })} className="w-fit rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700">Create Account</button>
                <button type="button" onClick={closeAuth} className="w-fit text-sm font-bold text-slate-600 hover:text-[#EB1C24]">← Kembali ke Katalog</button>
              </div>

              <div className="flex min-h-0 flex-col justify-center">
                {authMode === 'forgot' ? (
                  <form onSubmit={handleUserAuthSubmit} className="space-y-3">
                    <div><h4 className="text-xl font-extrabold">Lupa password?</h4><p className="mt-1 text-sm text-slate-500">Masukkan email untuk mendapatkan link reset.</p></div>
                    <label className="block text-sm font-bold">Email Address<input type="email" required value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="nama@email.com" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    {authError && <p className="flex items-center gap-1 text-xs font-bold text-red-600"><ShieldAlert className="h-4 w-4" />{authError}</p>}
                    <div className="flex items-center justify-between gap-3"><button type="button" onClick={() => { switchAuthMode('login'); }} className="text-xs font-bold text-[#EB1C24] hover:underline">← Kembali ke Sign In</button><button type="submit" disabled={isAuthLoading} className="rounded-lg bg-[#EB1C24] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{isAuthLoading ? 'Mengirim...' : 'Kirim Link'}</button></div>
                    {devResetLink && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                        <p className="text-xs font-bold text-amber-800">🔧 Mode Dev (email belum dikonfigurasi) — link reset:</p>
                        <a href={devResetLink} className="mt-1 block break-all text-xs font-bold text-[#EB1C24] underline">{devResetLink}</a>
                      </div>
                    )}
                  </form>
                ) : authMode === 'register' ? (
                  <form onSubmit={handleUserAuthSubmit} className="grid grid-cols-2 gap-x-3 gap-y-2">
                    <div className="col-span-2 flex items-center justify-between"><h4 className="text-xl font-extrabold">Buat Akun Baru</h4><button type="button" onClick={() => { switchAuthMode('login', { clearForm: true }); }} className="text-xs font-bold text-[#EB1C24] hover:underline">Sudah punya akun?</button></div>
                    <label className="text-sm font-bold">Nama Lengkap<input type="text" required value={authName} onChange={(e) => setAuthName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    <label className="text-sm font-bold">No. Telepon / WA<input type="tel" required value={authPhone} onChange={(e) => setAuthPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    <label className="text-sm font-bold">Email Address<input type="email" required value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    <label className="text-sm font-bold">Password<input type="password" required value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    <label className="col-span-2 text-sm font-bold">Alamat Pengiriman<textarea required rows={2} value={authAddress} onChange={(e) => setAuthAddress(e.target.value)} className="mt-1 w-full resize-none rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    {authError && <p className="col-span-2 flex items-center gap-1 text-xs font-bold text-red-600"><ShieldAlert className="h-4 w-4" />{authError}</p>}
                    <button type="submit" disabled={isAuthLoading} className="col-span-2 mt-1 rounded-lg bg-[#EB1C24] py-2 text-sm font-bold text-white disabled:opacity-60">{isAuthLoading ? 'Memproses...' : 'Daftar Sekarang'}</button>
                  </form>
                ) : authMode === 'reset' ? (
                  <form onSubmit={handleUserAuthSubmit} className="space-y-3">
                    <h4 className="text-xl font-extrabold">Reset Password</h4>
                    <label className="block text-sm font-bold">Token Reset<input type="text" required value={authToken} onChange={(e) => setAuthToken(e.target.value)} placeholder="Masukkan token dari email" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    <label className="block text-sm font-bold">Password Baru<input type="password" required value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder="Password baru" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    {authError && <p className="flex items-center gap-1 text-xs font-bold text-red-600"><ShieldAlert className="h-4 w-4" />{authError}</p>}
                    <div className="flex items-center justify-between gap-3"><button type="button" onClick={() => { switchAuthMode('login', { clearForm: true }); }} className="text-xs font-bold text-[#EB1C24] hover:underline">← Kembali ke Sign in</button><button type="submit" disabled={isAuthLoading} className="rounded-lg bg-[#EB1C24] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{isAuthLoading ? 'Memproses...' : 'Reset Password'}</button></div>
                  </form>
                ) : (
                  <form onSubmit={handleUserAuthSubmit} className="space-y-3">
                    <h4 className="text-xl font-extrabold">Masuk ke akun Anda</h4>
                    <label className="block text-sm font-bold">Email Address<input type="email" required value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="nama@email.com" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    <label className="block text-sm font-bold">Password<input type="password" required value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder="Masukkan password" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#EB1C24]" /></label>
                    {authError && <p className="flex items-center gap-1 text-xs font-bold text-red-600"><ShieldAlert className="h-4 w-4" />{authError}</p>}
                    <div className="flex items-center justify-between gap-3"><button type="button" onClick={() => { switchAuthMode('forgot'); }} className="text-xs font-bold text-[#EB1C24] hover:underline">Lupa password?</button><button type="submit" disabled={isAuthLoading} className="rounded-lg bg-[#EB1C24] px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{isAuthLoading ? 'Memproses...' : 'Sign In'}</button></div>
                    <button type="button" onClick={() => { switchAuthMode('register', { clearForm: true }); }} className="block text-xs font-bold text-[#EB1C24] hover:underline">Belum punya akun? Daftar di sini</button>
                  </form>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* CHECKOUT SUCCESS MODAL */}
      {showCheckoutSuccess && activeInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-lg overflow-hidden font-mono relative shadow-2xl animate-in fade-in zoom-in-95 duration-300">
            
            <div className="flex justify-between items-start pb-4 border-b border-slate-200 mb-4">
              <div>
                <span className="text-[9px] bg-red-50 border border-red-200 px-2 py-0.5 rounded text-[#EB1C24] font-bold uppercase tracking-widest">
                  PORTAL PEMBAYARAN OTOMATIS NakulaGarage
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1 font-sans">Tagihan Suku Cadang {activeInvoice.id}</h3>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 font-bold">TGL ORDER:</span>
                <p className="text-[11px] text-slate-850 font-bold">{new Date(activeInvoice.createdAt).toLocaleDateString('id-ID')}</p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col items-center gap-4 mb-5 text-center">
              
              {activeInvoice.status === 'Pending' ? (
                <>
                  <p className="text-xs text-slate-500 max-w-sm font-sans">
                    Silakan transfer pembayaran otomatis Anda sebesar nilai di bawah ini untuk mengonfirmasi pengiriman.
                  </p>
                  
                  <div className="text-2xl font-black text-[#EB1C24]">
                    Rp {activeInvoice.total.toLocaleString('id-ID')}
                  </div>

                  {activeInvoice.paymentMethod === 'Virtual Account' ? (
                    <div className="w-full bg-white border border-slate-200 rounded-lg p-4 flex flex-col gap-2 shadow-xs">
                      <p className="text-[10px] text-slate-400 uppercase font-bold">NOMOR VIRTUAL ACCOUNT {activeInvoice.paymentDetails.bankCode}:</p>
                      <div className="text-base font-bold text-slate-800 tracking-widest flex items-center justify-center gap-2 bg-slate-50 border border-slate-100 py-2 rounded">
                        <span>{activeInvoice.paymentDetails.vaNumber}</span>
                      </div>
                      <p className="text-[9px] text-[#EB1C24] font-bold mt-1 uppercase">Terbuka untuk verifikasi instan dari M-Banking Anda.</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-40 h-40 bg-white p-3 rounded-lg flex items-center justify-center border-4 border-[#EB1C24] shadow-xs">
                        <div className="grid grid-cols-5 gap-1.5 w-full h-full">
                          <div className="bg-slate-950 rounded-sm" /><div className="bg-slate-950 rounded-sm" /><div className="bg-white" /><div className="bg-slate-950 rounded-sm" /><div className="bg-slate-950 rounded-sm" />
                          <div className="bg-slate-950 rounded-sm" /><div className="bg-white" /><div className="bg-slate-950 rounded-sm" /><div className="bg-white" /><div className="bg-slate-950 rounded-sm" />
                          <div className="bg-white" /><div className="bg-slate-950 rounded-sm" /><div className="bg-slate-950 rounded-sm" /><div className="bg-slate-950 rounded-sm" /><div className="bg-white" />
                          <div className="bg-slate-950 rounded-sm" /><div className="bg-white" /><div className="bg-slate-950 rounded-sm" /><div className="bg-white" /><div className="bg-slate-950 rounded-sm" />
                          <div className="bg-slate-950 rounded-sm" /><div className="bg-slate-950 rounded-sm" /><div className="bg-white" /><div className="bg-slate-950 rounded-sm" /><div className="bg-slate-950 rounded-sm" />
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-[#EB1C24] bg-red-50 px-2 py-0.5 rounded border border-red-200 uppercase tracking-widest">QRIS AUTOMATIC</span>
                    </div>
                  )}

                  <div className="w-full h-px bg-slate-200 my-1" />

                  <button
                    onClick={handleSimulateInvoicePayment}
                    disabled={isVerifyingPayment}
                    className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-100 disabled:text-slate-400 text-white font-sans text-xs font-bold rounded-xl transition-all duration-300 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-95 shadow-xs cursor-pointer flex items-center justify-center gap-2"
                  >
                    {isVerifyingPayment ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>MEMVERIFIKASI TRANSAKSI...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle className="w-4 h-4" />
                        <span>SIMULASIKAN PEMBAYARAN INSTAN (AUTO) ⚡</span>
                      </>
                    )}
                  </button>
                  <p className="text-[10px] text-slate-500 font-sans">Sistem NakulaGarage memantau pembayaran otomatis ini setiap 5 detik.</p>
                </>
              ) : (
                <div className="py-6 flex flex-col items-center gap-4 text-emerald-600">
                  <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-500 flex items-center justify-center animate-bounce">
                    <CheckCircle className="w-8 h-8 text-emerald-600" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-slate-900 font-sans uppercase">PEMBAYARAN TERVERIFIKASI!</h4>
                    <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto font-sans">
                      Dana otomatis dicocokkan secara real-time. Pesanan Anda dipindahkan ke divisi packing gudang logistik.
                    </p>
                  </div>
                </div>
              )}

            </div>

            <div className="flex gap-2.5 font-sans">
              <button
                onClick={() => {
                  setShowCheckoutSuccess(false);
                  setActiveTab('catalog');
                }}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-all duration-300 hover:bg-slate-200 active:scale-95 cursor-pointer"
              >
                Kembali Belanja
              </button>
              
              <button
                onClick={() => {
                  setShowCheckoutSuccess(false);
                }}
                className="flex-1 py-2.5 bg-[#EB1C24] hover:bg-[#CC141B] text-white text-xs font-bold rounded-lg transition-all duration-300 hover:-translate-y-0.5 active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                Lacak Pengiriman <ChevronRight className="w-4 h-4" />
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Toast Notification */}
      {showToast && (
        <div className="fixed top-4 right-4 z-[9999] animate-in slide-in-from-right duration-300">
          <div className={`px-4 py-3 rounded-xl shadow-lg border font-sans text-sm flex items-center gap-2 max-w-sm ${
            toastType === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' :
            toastType === 'error' ? 'bg-red-50 border-red-200 text-red-800' :
            'bg-blue-50 border-blue-200 text-blue-800'
          }`}>
            <span>{toastType === 'success' ? '✅' : toastType === 'error' ? '❌' : 'ℹ️'}</span>
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

    </div>
  );
}