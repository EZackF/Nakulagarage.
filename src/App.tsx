import { catalogCategory, catalogUrl } from './lib/catalog-url';
import { leaveProduct } from './lib/leave-product';
import { productPath } from './lib/product-url';
import { hasRealPartNumber } from './lib/product-csv';
import { toStorefrontImageUrl } from './lib/media-url';
import logoMark from './assets/logo-mark.png';
import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ShoppingCart, LayoutDashboard, MessageSquare, Heart, Trash2, Plus, Minus, MapPin, ChevronRight, CheckCircle, Lock, ShieldAlert, User as UserIcon, LogOut, Grid3x3, Home, ClipboardList, X, Settings } from 'lucide-react';
import { Product, CartItem, Order, OrderStatus } from './types';
import ProductCatalog from './components/ProductCatalog';
import CategoryPanel from './components/CategoryPanel';
import BrandMenu from './components/BrandMenu';
import SearchBar from './components/SearchBar';
import AuthScreen from './components/AuthScreen';
import Footer from './components/Footer';
import PolicyModal from './components/PolicyModal';
import type { SettingsSection } from './components/SettingsPage';
import { useLocale } from './lib/LocaleContext';
import type { PolicyTabId } from './data/policies';
import { calculateSubtotal, getUnitPrice, MEMBER_DISCOUNT_RATE } from './lib/pricing';
import PaymentStatus from './components/PaymentStatus';
import { betterAuthClient } from './lib/better-auth-client';
import { whatsappLink } from './lib/whatsapp';
import { normalizePhone } from './lib/phone';
import type { CourierLabel, ShippingOption } from './lib/shipping';

const AdminDashboard = lazy(() => import('./components/AdminDashboard'));
const OrderHistory = lazy(() => import('./components/OrderHistory'));
const SettingsPage = lazy(() => import('./components/SettingsPage'));
const InternationalCheckoutForm = lazy(() => import('./components/InternationalCheckoutForm'));
const SHIPPING_CONFIRMATION = 'Setelah admin mengonfirmasi ongkir, buka Pesanan untuk membayar dengan QRIS Midtrans.';
const WHATSAPP_ICON_PATH = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z';

const initialQuery = new URLSearchParams(location.search);
export default function App() {
  const { isEn, formatPrice, idrPerUsd } = useLocale();
  const reduceMotion = useReducedMotion();
  const startsOnFaq = location.pathname === '/faq' || location.pathname === '/faq/';
  // DIPERBARUI: Menambahkan tab 'wishlist' ke daftar tipe tab yang valid
  const [activeTab, updateActiveTab] = useState<'catalog' | 'cart' | 'admin' | 'history' | 'profile' | 'wishlist' | 'auth'>(startsOnFaq ? 'profile' : 'catalog');
  const [lastVisibleTab, setLastVisibleTab] = useState<'catalog' | 'cart' | 'admin' | 'history' | 'profile' | 'wishlist'>(startsOnFaq ? 'profile' : 'catalog');
  const [settingsSection, setSettingsSection] = useState<SettingsSection>(startsOnFaq ? 'faq' : 'account');
  const [authReason, setAuthReason] = useState<'default' | 'wishlist'>('default');
  const [checkoutRegion, setCheckoutRegion] = useState<'domestic' | 'international'>('domestic');
  const [activePolicy, setActivePolicy] = useState<PolicyTabId | null>(null);
  const [activeProductId, setActiveProductId] = useState<string | null>(() => document.getElementById('root')?.dataset.product || null);
  const setActiveTab = (tab: typeof activeTab) => {
    const onProductPage = !!activeProductId || !!document.getElementById('root')?.dataset.product;
    const update = () => {
      if (tab !== 'auth') setLastVisibleTab(tab);
      if (onProductPage && tab !== 'auth') {
        setActiveProductId(null);
        leaveProduct(false);
        if (location.pathname.startsWith('/produk/')) {
          window.history.pushState(null, '', '/');
        }
      } else if (tab !== 'profile' && (location.pathname === '/faq' || location.pathname === '/faq/')) {
        window.history.replaceState(null, '', '/');
      }
      updateActiveTab(tab);
    };
    if (tab === 'auth' || activeTab === 'auth') {
      update();
      return;
    }
    const surface = onProductPage
      ? document.querySelector<HTMLElement>('.product-detail-motion')
      : activeTab === 'cart' && tab !== 'cart'
        ? document.querySelector<HTMLElement>('.cart-view-motion')
        : null;
    if (!surface?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      update();
      return;
    }
    surface.getAnimations().find(animation => animation.id === 'storefront-exit')?.cancel();
    const exit = surface.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(4px)' }], {
      id: 'storefront-exit', duration: 130, easing: 'ease-in', fill: 'forwards',
    });
    void exit.finished.then(() => {
      update();
    }, () => {});
  };
  const openSettings = (section: SettingsSection = 'account') => {
    setShowCatPanel(false);
    setSettingsSection(section);
    setActiveTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openProductDetail = (product: Pick<Product, 'id' | 'slug' | 'name'>) => {
    leaveProduct(false);
    const root = document.getElementById('root');
    if (root) root.dataset.product = product.id;
    setActiveProductId(product.id);
    updateActiveTab('catalog');
    const nextUrl = productPath(product);
    if (location.pathname !== nextUrl) window.history.pushState({ productId: product.id }, '', nextUrl);
    document.title = `${product.name} | NakulaGarage`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [role, setRole] = useState<'customer' | 'admin'>('customer');
  const [wantsAdmin] = useState(() =>
    new URLSearchParams(window.location.search).get('admin') === 'true' || window.location.hash === '#admin-login'
  );
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutDialog, setLogoutDialog] = useState<'customer' | 'all-devices' | 'admin' | null>(null);
  const [logoutError, setLogoutError] = useState('');
  const logoutDialogRef = useRef<HTMLDivElement>(null);
  const logoutCancelRef = useRef<HTMLButtonElement>(null);
  const logoutReturnFocusRef = useRef<HTMLElement | null>(null);
  const returnFocusAfterLogoutRef = useRef(false);

  const openLogoutConfirmation = (kind: NonNullable<typeof logoutDialog>) => {
    logoutReturnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setLogoutError('');
    setLogoutDialog(kind);
  };

  const closeLogoutConfirmation = () => {
    if (isLoggingOut) return;
    returnFocusAfterLogoutRef.current = true;
    setLogoutDialog(null);
  };

  useEffect(() => {
    if (!logoutDialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    logoutCancelRef.current?.focus();

    const handleDialogKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isLoggingOut) {
        event.preventDefault();
        closeLogoutConfirmation();
        return;
      }
      if (event.key !== 'Tab' || !logoutDialogRef.current) return;
      const focusable = [...logoutDialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleDialogKeydown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleDialogKeydown);
    };
  }, [logoutDialog, isLoggingOut]);
  
  // State untuk pencarian global di header (Diletakkan di Header)
  const [searchTermGlobal, setSearchTermGlobal] = useState(initialQuery.get('q') || '');

  // BARU: State Kategori Merek Global agar bisa dikendalikan murni lewat Google Bookmark Bar di Header
  const [selectedCategoryGlobal, setSelectedCategoryGlobal] = useState(catalogCategory(location.pathname)?.label || initialQuery.get('kategori') || 'Semua');

  // Filter merek & model mobil (daftar di src/data/carBrands.ts). Terpisah dari kategori sparepart
  // sehingga bisa dikombinasikan, mis. "Toyota Kijang" + "Kaki-Kaki & Rem".
  const [selectedBrandGlobal, setSelectedBrandGlobal] = useState(initialQuery.get('merek') || '');
  const [selectedModelGlobal, setSelectedModelGlobal] = useState(initialQuery.get('model') || '');
  const [selectedCondition, setSelectedCondition] = useState<'' | 'New' | 'Used' | 'NOS'>('');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [catalogSort, setCatalogSort] = useState<'newest' | 'price_asc' | 'price_desc' | 'discount_desc'>('newest');

  // API Synced States
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);

  // Cart Local State — persisted across sessions with defensive schema validation
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('ng-cart');
      if (!saved) return [];
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) {
        localStorage.removeItem('ng-cart');
        return [];
      }
      return parsed.filter((item): item is CartItem =>
        !!item && typeof item === 'object'
        && typeof (item as CartItem).product?.id === 'string'
        && typeof (item as CartItem).product?.name === 'string'
        && typeof (item as CartItem).product?.price === 'number' && Number.isFinite((item as CartItem).product.price) && (item as CartItem).product.price >= 0
        && typeof (item as CartItem).product?.stock === 'number' && Number.isFinite((item as CartItem).product.stock)
        && Number.isSafeInteger((item as CartItem).quantity) && (item as CartItem).quantity >= 1 && (item as CartItem).quantity <= 999
      );
    } catch {
      try { localStorage.removeItem('ng-cart'); } catch { /* ignore */ }
      return [];
    }
  });
  const cartRef = useRef<CartItem[]>(cart);
  cartRef.current = cart;

  // Checkout Form State
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  // RajaOngkir real-time shipping cost state
  const [destinationCity, setDestinationCity] = useState('');
  const [destinationCityName, setDestinationCityName] = useState('');
  const [destinationProvince, setDestinationProvince] = useState('');
  const [citySearchResults, setCitySearchResults] = useState<Array<{city_id: string; city_name: string; province: string}>>([]);
  const [citySearchQuery, setCitySearchQuery] = useState('');
  const [isSearchingCity, setIsSearchingCity] = useState(false);
  const [realShippingCost, setRealShippingCost] = useState<number | null>(null);
  const [selectedShippingCourier, setSelectedShippingCourier] = useState<CourierLabel | null>(null);
  const [selectedShippingService, setSelectedShippingService] = useState<string | null>(null);
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([]);
  const [isLoadingShipping, setIsLoadingShipping] = useState(false);
  const autoResolvedCityRef = useRef('');

  // Checkout Completion Modal / Invoice state
  const [activeInvoice, setActiveInvoice] = useState<Order | null>(null);
  const [showCheckoutSuccess, setShowCheckoutSuccess] = useState(false);

  // Loading & Toast State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const checkoutInFlight = useRef(false);
  const checkoutAttempt = useRef('');
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('info');
  const [showToast, setShowToast] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  // State untuk autentikasi customer
  const sessionRestore = useRef<AbortController | null>(null);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const isMember = !!currentUser;
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [linkEmail, setLinkEmail] = useState('');
  const [authToken, setAuthToken] = useState('');
  const [guestOrderToken, setGuestOrderToken] = useState('');
  const [wishlist, setWishlist] = useState<{ key: string; ids: string[] } | null>(null);
  const wishlistKey = currentUser?.id ? `ng-wishlist:${currentUser.id}` : '';
  const wishlistIds = wishlist?.key === wishlistKey ? wishlist.ids : [];
  useEffect(() => {
    if (!wishlistKey) {
      setWishlist(null);
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(wishlistKey) ?? '[]');
      setWishlist({ key: wishlistKey, ids: Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : [] });
    } catch {
      setWishlist({ key: wishlistKey, ids: [] });
    }
  }, [wishlistKey]);

  const toggleWishlist = (id: string) => {
    if (wishlist?.key !== wishlistKey || !wishlistKey) return;
    const ids = wishlistIds.includes(id) ? wishlistIds.filter(item => item !== id) : [...wishlistIds, id];
    setWishlist({ key: wishlistKey, ids });
    try {
      localStorage.setItem(wishlistKey, JSON.stringify(ids));
    } catch {
      triggerToast('Wishlist tidak bisa disimpan di browser ini.', 'error');
    }
  };
  // Panel kategori slide-in
  const [showCatPanel, setShowCatPanel] = useState(false);

  // Di HP, baris merek sembunyi saat scroll turun dan muncul lagi saat scroll naik (baris logo tetap menempel).
  // Jaga agar rubber-band bounce iOS Safari (di atas/bawah halaman) dan perubahan tinggi header tidak memicu kedipan.
  const [brandBarHidden, setBrandBarHidden] = useState(false);
  useEffect(() => {
    if (activeTab !== 'catalog') {
      setBrandBarHidden(false);
      return;
    }
    const mobileQuery = window.matchMedia('(max-width: 767px)');
    let anchorY = Math.max(0, window.scrollY);
    let lastToggleAt = 0;
    const onScroll = () => {
      if (!mobileQuery.matches) return;
      const y = Math.max(0, window.scrollY);
      if (y < 64) {
        setBrandBarHidden(false);
        anchorY = y;
        return;
      }
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (maxY > 0 && y >= maxY - 24) return;
      const now = performance.now();
      if (now - lastToggleAt < 240) {
        anchorY = y;
        return;
      }
      if (y > 96 && y - anchorY > 20) {
        setBrandBarHidden(true);
        anchorY = y;
        lastToggleAt = now;
      } else if (anchorY - y > 20) {
        setBrandBarHidden(false);
        anchorY = y;
        lastToggleAt = now;
      }
    };
    const onViewportChange = (e: MediaQueryListEvent) => {
      if (!e.matches) setBrandBarHidden(false);
      anchorY = Math.max(0, window.scrollY);
    };
    if (!mobileQuery.matches) setBrandBarHidden(false);
    window.addEventListener('scroll', onScroll, { passive: true });
    mobileQuery.addEventListener('change', onViewportChange);
    return () => {
      window.removeEventListener('scroll', onScroll);
      mobileQuery.removeEventListener('change', onViewportChange);
    };
  }, [activeTab]);
  
  // State Input Form Auth
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authAddress, setAuthAddress] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  const resetCatalogFilters = () => {
    setSelectedCategoryGlobal('Semua');
    setSearchTermGlobal('');
    setSelectedBrandGlobal('');
    setSelectedModelGlobal('');
    setSelectedCondition('');
    setOnlyInStock(false);
    setCatalogSort('newest');
  };
  const selectCar = (brand: string, model: string) => {
    setActiveProductId(null);
    leaveProduct();
    setSelectedBrandGlobal(brand);
    setSelectedModelGlobal(brand ? model : '');
  };
  const openOrderHistory = () => {
    setGuestOrderToken('');
    setActiveTab('history');
  };

  useEffect(() => {
    const query = citySearchQuery.trim();
    setCitySearchResults([]);
    if (query.length < 2) {
      setIsSearchingCity(false);
      return;
    }
    const controller = new AbortController();
    setIsSearchingCity(true);
    const timer = setTimeout(() => searchCities(query, controller.signal), 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [citySearchQuery]);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const socialAuthError = urlParams.get('error');
    const socialLinkReturn = urlParams.has('social-link');
    if (socialLinkReturn || urlParams.has('social-login') || socialAuthError === 'signup_disabled') {
      if (socialLinkReturn) {
        setActiveTab('profile');
        if (socialAuthError) {
          triggerToast('Akun belum bisa ditautkan. Pastikan email kedua akun sama dan bisa diakses.', 'error');
        }
      } else if (socialAuthError) {
        setActiveTab('auth');
        const messages: Record<string, string> = {
          signup_disabled: 'Akun ini belum terdaftar. Buka tab Daftar untuk membuat akun.',
          account_not_linked: 'Masuk dengan email, lalu hubungkan akun ini dari profil.',
          email_not_verified: 'Verifikasi email lewat tautan yang kami kirim, lalu masuk lagi. Cek folder spam juga.',
          email_not_found: 'Facebook tidak mengirim email. Daftar atau masuk dengan email.',
        };
        setAuthError(Object.hasOwn(messages, socialAuthError) ? messages[socialAuthError] : 'Belum bisa masuk. Coba lagi atau masuk dengan email.');
      }
      const url = new URL(window.location.href);
      for (const param of ['social-link', 'social-login', 'error', 'error_description']) url.searchParams.delete(param);
      window.history.replaceState({}, document.title, url);
    }
    if (wantsAdmin) {
      setShowAdminLogin(true);
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    }

    // Jika ada ?token= di URL (dari link email reset), langsung buka form reset & isi token
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const guestToken = fragment.get('guestOrderToken');
    if (guestToken) {
      setGuestOrderToken(guestToken);
      setActiveTab('history');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    const resetToken = fragment.get('token') ?? urlParams.get('token');
    if (resetToken) {
      setAuthToken(resetToken);
      setAuthMode('reset');
      setActiveTab('auth');
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    }

    try { localStorage.removeItem('adminToken'); } catch { /* Legacy storage may be unavailable. */ }
    const controller = new AbortController();
    fetch('/api/admin/session', { signal: controller.signal }).then(res => {
      if (!res.ok || controller.signal.aborted) return;
      setRole('admin');
      if (wantsAdmin) {
        setActiveTab('admin');
        setShowAdminLogin(false);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (role !== 'admin' || activeTab !== 'admin') return;
    const controller = new AbortController();
    const refresh = () => {
      if (!document.hidden) void fetchOrdersOnly(controller.signal);
    };
    void fetchOrdersOnly(controller.signal);
    const pollInterval = setInterval(refresh, 30_000);
    const onVisibility = () => { if (!document.hidden) void fetchOrdersOnly(controller.signal); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      controller.abort();
      clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [role, activeTab]);

  const refreshCustomerSession = useCallback(() => {
    sessionRestore.current?.abort();
    const controller = new AbortController();
    sessionRestore.current = controller;
    void fetch('/api/auth/me', { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(user => { if (!controller.signal.aborted) setCurrentUser(user); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try { localStorage.removeItem('userToken'); } catch { /* Legacy storage may be disabled. */ }
    refreshCustomerSession();
    return () => sessionRestore.current?.abort();
  }, [refreshCustomerSession]);

  // Efek untuk otomatis autofill data checkout jika customer sudah login
  useEffect(() => {
    autoResolvedCityRef.current = '';
    if (currentUser) {
      setCustomerName(currentUser.name || '');
      setCustomerEmail(currentUser.email || '');
      setCustomerPhone(normalizePhone(currentUser.phone || '') || currentUser.phone || '');
      setCustomerAddress(currentUser.address || '');
    } else {
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
      setCustomerAddress('');
      setCitySearchQuery('');
      setCitySearchResults([]);
      setDestinationCity('');
      setDestinationCityName('');
      setDestinationProvince('');
      setSelectedShippingCourier(null);
      setSelectedShippingService(null);
      setRealShippingCost(null);
      setShippingOptions([]);
    }
  }, [currentUser]);

  // Saat member membuka keranjang dengan kota tersimpan, cocokkan otomatis ke destinationCity agar ongkir & tombol checkout langsung aktif
  useEffect(() => {
    const savedCity = currentUser?.city?.trim() || '';
    if (activeTab !== 'cart' || cart.length === 0 || destinationCity || savedCity.length < 2) return;
    if (autoResolvedCityRef.current === savedCity) return;
    autoResolvedCityRef.current = savedCity;
    const controller = new AbortController();
    let settled = false;
    void fetch(`/api/shipping/cities?search=${encodeURIComponent(savedCity)}`, { signal: controller.signal })
      .then(res => (res.ok ? res.json() : []))
      .then((data) => {
        if (controller.signal.aborted || !Array.isArray(data)) return;
        settled = true;
        const normalized = savedCity.toLowerCase();
        const match = data.find((c: any) => String(c.city_name || '').trim().toLowerCase() === normalized)
          ?? (data.length === 1 ? data[0] : null);
        if (match?.id) {
          setDestinationCity(String(match.id));
          setDestinationCityName(String(match.city_name));
          setDestinationProvince(String(match.province || ''));
          setCitySearchQuery('');
          setCitySearchResults([]);
        } else {
          setCitySearchQuery(savedCity);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          settled = true;
          setCitySearchQuery(savedCity);
        }
      });
    return () => {
      controller.abort();
      if (!settled) autoResolvedCityRef.current = '';
    };
  }, [activeTab, cart.length, currentUser?.city, destinationCity]);

  // Sinkronkan tombol Back/Forward browser untuk detail produk & filter katalog
  useEffect(() => {
    const onPopState = () => {
      const match = location.pathname.match(/^\/produk\/([^/]+)\/?$/);
      const root = document.getElementById('root');
      if (match) {
        const id = decodeURIComponent(match[1]);
        if (root) root.dataset.product = id;
        setActiveProductId(id);
        updateActiveTab('catalog');
      } else if (location.pathname === '/faq' || location.pathname === '/faq/') {
        setActiveProductId(null);
        leaveProduct(false);
        setSettingsSection('faq');
        updateActiveTab('profile');
      } else {
        setActiveProductId(null);
        leaveProduct(false);
        updateActiveTab('catalog');
        const q = new URLSearchParams(location.search);
        setSelectedCategoryGlobal(catalogCategory(location.pathname)?.label || q.get('kategori') || 'Semua');
        setSelectedBrandGlobal(q.get('merek') || '');
        setSelectedModelGlobal(q.get('model') || '');
        setSearchTermGlobal(q.get('q') || '');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Segarkan harga, diskon, dan stok keranjang dari server saat membuka halaman keranjang (chunk 24 agar item >24 tidak hilang)
  useEffect(() => {
    const snapshot = cartRef.current;
    if (activeTab !== 'cart' || snapshot.length === 0) return;
    const ids = Array.from(new Set(snapshot.map(item => item?.product?.id).filter((id): id is string => !!id)));
    if (!ids.length) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const freshById = new Map<string, Product>();
        for (let i = 0; i < ids.length; i += 24) {
          const chunk = ids.slice(i, i + 24);
          const res = await fetch('/api/catalog/wishlist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: chunk }),
            signal: controller.signal,
          });
          if (!res.ok) return;
          const data = await res.json();
          if (controller.signal.aborted || !Array.isArray(data?.items)) return;
          for (const p of data.items as Product[]) freshById.set(p.id, p);
        }
        const current = cartRef.current;
        const next: CartItem[] = [];
        let changed = false;
        let removedCount = 0;
        for (const item of current) {
          const fresh = freshById.get(item.product.id);
          if (!fresh || fresh.stock <= 0) {
            changed = true;
            removedCount++;
            continue;
          }
          const qty = Math.min(item.quantity, fresh.stock);
          if (qty !== item.quantity || fresh.price !== item.product.price
            || fresh.discountPercent !== item.product.discountPercent || fresh.stock !== item.product.stock) {
            changed = true;
          }
          next.push({ product: fresh, quantity: qty });
        }
        if (changed) setCart(next);
        if (removedCount > 0) {
          triggerToast(`${removedCount} item di keranjang dihapus karena stok habis atau tidak lagi tersedia.`, 'info');
        }
      } catch {
        // Keep current cart snapshot if offline
      }
    })();
    return () => controller.abort();
  }, [activeTab]);

  // Tutup modal login admin dengan tombol Escape
  useEffect(() => {
    if (!showAdminLogin) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !isLoggingIn) setShowAdminLogin(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showAdminLogin, isLoggingIn]);

  const filterKey = JSON.stringify([activeTab, selectedCategoryGlobal, selectedBrandGlobal, selectedModelGlobal, searchTermGlobal, selectedCondition, onlyInStock, catalogSort]);
  const [pagination, setPagination] = useState(() => ({ key: filterKey, page: Number(initialQuery.get('halaman')) || 1 }));
  const requestedPage = pagination.key === filterKey && Number.isSafeInteger(pagination.page) && pagination.page > 0 && pagination.page < 1e8 ? pagination.page : 1;
  const [counts, setCounts] = useState({ total: 0, pages: 1, page: 1 });
  const [deals, setDeals] = useState<Product[]>([]);
  const [revision, setRevision] = useState(0);
  const fetchCatalog = () => setRevision(r => r + 1);
  const detailId = activeProductId || document.getElementById('root')?.dataset.product;
  const wishlistBody = activeTab === 'wishlist' ? JSON.stringify({ ids: wishlistIds }) : undefined;
  const pageUrl = (page: number) => catalogUrl(selectedCategoryGlobal, page, selectedBrandGlobal, selectedModelGlobal, searchTermGlobal);
  const [loadedTab, setLoadedTab] = useState('');
  useEffect(() => {
    if (activeTab !== 'catalog' || detailId) return;
    const controller = new AbortController();
    fetch('/api/catalog/deals', { signal: controller.signal }).then(r => r.ok ? r.json() : []).then(data => {
      if (!controller.signal.aborted) setDeals(data);
    }).catch(() => {});
    return () => controller.abort();
  }, [activeTab, detailId, revision]);

  useEffect(() => {
    if (!['catalog', 'wishlist', 'admin'].includes(activeTab)) return;
    const controller = new AbortController();
    const { signal } = controller;
    const params = new URLSearchParams({
      page: String(requestedPage),
      category: selectedCategoryGlobal,
      brand: selectedBrandGlobal,
      model: selectedModelGlobal,
      search: searchTermGlobal,
      ...(selectedCondition && { condition: selectedCondition }),
      ...(onlyInStock && { inStock: '1' }),
      ...(catalogSort !== 'newest' && { sort: catalogSort }),
    });
    const isAdmin = activeTab === 'admin';
    const single = activeTab === 'catalog' && detailId;
    const url = isAdmin ? '/api/admin/products' : single ? '/api/catalog/product/' + encodeURIComponent(detailId)
      : '/api/catalog' + (wishlistBody ? '/wishlist' : '') + '?' + params;
    setCatalogError(false);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(url, wishlistBody
          ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: wishlistBody, signal } : { signal });
        if (isAdmin && response.status === 401) {
          if (!signal.aborted) clearAdminView();
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (signal.aborted) return;
        setLoadedTab(activeTab);
        setProducts(isAdmin || single ? data : data.items);
        if (!isAdmin && !single) {
          setCounts({ total: data.total, page: data.page, pages: data.pages });
          setPagination({ key: filterKey, page: data.page });
          if (activeTab === 'catalog') {
            const url = pageUrl(data.page);
            const currentLang = new URLSearchParams(location.search).get('lang');
            let browserUrl = url;
            if (currentLang === 'en' || currentLang === 'id') {
              const parsed = new URL(url, window.location.origin);
              parsed.searchParams.set('lang', currentLang);
              browserUrl = parsed.pathname + parsed.search;
            }
            if (browserUrl !== location.pathname + location.search) window.history.replaceState(null, '', browserUrl);
            const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
            if (canonical) canonical.href = new URL(url, canonical.href).href;
            document.title = url === '/' ? 'NakulaGarage | Toko Suku Cadang Mobil Baru, OEM, NOS & Bekas'
              : (selectedCategoryGlobal === 'Semua' ? 'Katalog suku cadang' : selectedCategoryGlobal)
                + (data.page > 1 ? ' · Halaman ' + data.page : '') + ' | NakulaGarage';
            document.querySelector('meta[name="robots"]')?.setAttribute('content',
              searchTermGlobal || selectedBrandGlobal || selectedModelGlobal || !data.total ? 'noindex, follow' : 'index, follow');
          }
        }
      } catch {
        if (!signal.aborted) setCatalogError(true);
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    }, searchTermGlobal ? 180 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filterKey, requestedPage, detailId, wishlistBody, revision]);

  const fetchOrdersOnly = async (signal: AbortSignal) => {
    try {
      const res = await fetch('/api/orders', { signal });
      if (signal.aborted) return;
      if (res.status === 401) {
        clearAdminView();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (!signal.aborted) setOrders(data);
      }
    } catch (e) {
      if (!signal.aborted) console.error('Error polling fresh orders:', e);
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
  const handleAddToCart = (product: Product, quantity: number = 1) => {
    handleAddToCartWithFeedback(product, quantity, true);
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
  const searchCities = async (query: string, signal: AbortSignal) => {
    try {
      const res = await fetch(`/api/shipping/cities?search=${encodeURIComponent(query)}`, { signal });
      const data = await res.json();
      // Server returns an array of { id, city_name, province }
      if (!signal.aborted && Array.isArray(data)) {
        setCitySearchResults(data.slice(0, 10).map((c: any) => ({ city_id: String(c.id), city_name: c.city_name, province: c.province })));
      }
    } catch (e) { if (!signal.aborted) console.error(e); }
    finally { if (!signal.aborted) setIsSearchingCity(false); }
  };

  // RajaOngkir shipping cost calculator (multi-courier: JNE/JTR, POS/Kargo, Lion/Bigpack, J&T, SiCepat)
  const calculateShipping = async (signal: AbortSignal) => {
    setIsLoadingShipping(true);
    try {
      const res = await fetch('/api/shipping/calculate', {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: destinationCity,
          weight: cartWeightGrams,
          courier: 'all'
        })
      });
      const data = await res.json();
      if (signal.aborted) return;
      if (Array.isArray(data) && data.length > 0) {
        const list = data as ShippingOption[];
        setShippingOptions(list);
        const pick = list.find(d => d.courier === selectedShippingCourier && d.service === selectedShippingService)
          ?? list[0];
        setRealShippingCost(pick.cost);
        setSelectedShippingCourier(pick.courier);
        setSelectedShippingService(pick.service);
      }
    } catch (e) { if (!signal.aborted) console.error('Ongkir error:', e); }
    finally { if (!signal.aborted) setIsLoadingShipping(false); }
  };

  // Order Placement (Checkout)
  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkoutInFlight.current || cart.length === 0) return;
    if (!destinationCity) {
      triggerToast('Pilih kota atau kabupaten tujuan dari daftar.', 'error');
      return;
    }

    checkoutInFlight.current = true;
    setIsSubmitting(true);
    try {
      const payload = {
        memberCheckout: isMember,
        customerName,
        customerEmail,
        customerPhone: normalizePhone(customerPhone),
        customerAddress,
        // Server menghitung harga, stok, dan ongkir sendiri; client hanya mengirim id + jumlah
        items: pricedCart.map(item => ({
          product: { id: item.product.id },
          quantity: item.quantity
        })),
        shippingCourier: selectedShippingCourier || undefined,
        shippingService: selectedShippingService || undefined,
        destination_city_id: destinationCity,
        destination_city_name: destinationCityName,
        destination_province: destinationProvince
      };

      const body = JSON.stringify(payload);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
      const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      const storageKey = 'ng-checkout-attempt';
      let savedAttempt = checkoutAttempt.current;
      try {
        savedAttempt ||= sessionStorage.getItem(storageKey) ?? '';
      } catch { /* Keep retries in memory when storage is blocked. */ }
      const checkoutKey = savedAttempt.startsWith(fingerprint + ':') ? savedAttempt.split(':')[1] : crypto.randomUUID();
      checkoutAttempt.current = fingerprint + ':' + checkoutKey;
      try {
        sessionStorage.setItem(storageKey, checkoutAttempt.current);
      } catch { /* The in-memory key still protects retries on this page. */ }

      const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Idempotency-Key': checkoutKey };


      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body
      });

      const newOrder = await res.json();
      if (res.ok) {
        checkoutAttempt.current = '';
        try {
          sessionStorage.removeItem(storageKey);
          if (!isMember && newOrder.paymentToken) sessionStorage.setItem('ng-guest-payment', newOrder.paymentToken);
        } catch { /* Storage may be blocked. */ }
        if (newOrder.status === 'Cancelled' || newOrder.status === 'Expired') {
          triggerToast('Pesanan sebelumnya sudah ditutup. Kirim checkout lagi untuk membuat pesanan baru.', 'error');
          void fetchCatalog();
          return;
        }
        setOrders((prev: Order[]) => [newOrder, ...prev.filter(order => order.id !== newOrder.id)]);
        setActiveInvoice(newOrder);
        setShowCheckoutSuccess(true);
        if (isMember) refreshCustomerSession();
        setCart([]);
        
        void fetchCatalog();
      } else {
        triggerToast(newOrder.error || 'Gagal membuat pesanan', 'error');
      }
    } catch (e) {
      console.error(e);
      triggerToast('Checkout belum terkonfirmasi. Coba lagi dengan data pesanan yang sama.', 'error');
    } finally {
      checkoutInFlight.current = false;
      setIsSubmitting(false);
    }
  };

  // Admin: Add New Product
  const handleAddProduct = async (prodData: Omit<Product, 'id'>): Promise<Product | null> => {
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prodData)
      });
      const data = await res.json();
      if (res.ok) {
        setProducts((prev: Product[]) => [...prev, data]);
        return data;
      }
      triggerToast(data.error || 'Gagal menambahkan produk.', 'error');
    } catch (e) {
      console.error(e);
      triggerToast('Gagal terhubung saat menambahkan produk.', 'error');
    }
    return null;
  };

  // Admin: Update Product
  const handleUpdateProduct = async (id: string, prodData: Partial<Product>): Promise<Product | null> => {
    try {
      const res = await fetch(`/api/products/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prodData)
      });
      const data = await res.json();
      if (res.ok) {
        setProducts((prev: Product[]) => prev.map((p: Product) => (p.id === id ? data : p)));
        return data;
      }
      if (res.status === 409) void fetchCatalog();
      triggerToast(data.error || 'Gagal memperbarui produk.', 'error');
    } catch (e) {
      console.error(e);
      triggerToast('Gagal terhubung saat memperbarui produk.', 'error');
    }
    return null;
  };

  // Admin: Delete Product
  const handleDeleteProduct = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/products/${id}`, { 
        method: 'DELETE'
      });
      if (res.ok) {
        setProducts((prev: Product[]) => prev.filter((p: Product) => p.id !== id));
        return true;
      }
      const data = await res.json();
      triggerToast(data.error || 'Gagal menghapus produk.', 'error');
    } catch (e) {
      console.error(e);
      triggerToast('Gagal terhubung saat menghapus produk.', 'error');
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
    try {
      const res = await fetch(`/api/orders/${id}/update-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, location: loc, description: desc, trackingNumber })
      });
      const data = await res.json();
      if (res.ok) {
        setOrders((prev: Order[]) => prev.map((o: Order) => (o.id === id ? data : o)));
        if (data.status === 'Cancelled') void fetchCatalog();
        return data;
      }
      triggerToast(data.error || 'Gagal menyimpan status pesanan.', 'error');
    } catch (e) {
      triggerToast('Gagal terhubung saat menyimpan status pesanan.', 'error');
    }
    return null;
  };

  const clearAdminView = () => {
    setOrders([]);
    setRole('customer');
    setActiveTab('catalog');
  };

  const handleAdminLogout = async (): Promise<boolean> => {
    if (isLoggingOut) return false;
    setIsLoggingOut(true);
    try {
      const res = await fetch('/api/admin/logout', { method: 'POST' });
      if (!res.ok) throw new Error('Logout failed');
      clearAdminView();
      return true;
    } catch {
      setLogoutError('Sesi admin belum berhasil dicabut. Coba lagi.');
      return false;
    } finally {
      setIsLoggingOut(false);
    }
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
    setLinkEmail('');
    setAuthMode(mode);
    setAuthError('');
    if (options?.clearForm) {
      resetAuthForm();
    }
  };

  const displayTab = activeTab === 'auth' ? lastVisibleTab : activeTab;

  const openAuth = (reason: 'default' | 'wishlist' = 'default', mode: 'login' | 'register' | 'forgot' | 'reset' = 'login') => {
    setShowCatPanel(false);
    setAuthReason(reason);
    switchAuthMode(mode, { clearForm: true });
    setActiveTab('auth');
  };

  const closeAuth = () => {
    setAuthReason('default');
    setActiveTab(lastVisibleTab);
    switchAuthMode('login', { clearForm: true });
  };

  // Eksekusi Login, Registrasi & Forgot Password Customer dari Frontend
  const acceptLogin = (data: { user: { id: string; name: string } }) => {
    setLinkEmail('');
    sessionRestore.current?.abort();
    setCurrentUser(data.user);
    refreshCustomerSession();
    resetAuthForm();
    const targetTab = authReason === 'wishlist' ? 'wishlist' : lastVisibleTab;
    setAuthReason('default');
    setActiveTab(targetTab);
    triggerToast(`Selamat datang, ${data.user?.name?.split(' ')[0] ?? 'member'}!`, 'success');
  };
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
          triggerToast(data.message, 'info');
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
          refreshCustomerSession();
          triggerToast(data.message, 'success');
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

    try {
      if (authMode === 'login') {
        const { data, error } = await betterAuthClient.signIn.email({ email: authEmail, password: authPassword });
        if (error || !data?.user) {
          setAuthError(error?.code === 'EMAIL_NOT_VERIFIED'
            ? 'Buka tautan verifikasi di email sebelum masuk. Cek folder Spam jika belum terlihat.'
            : error?.message || 'Email atau password salah.');
        } else {
          acceptLogin(data);
        }
      } else {
        const { error } = await betterAuthClient.signUp.email({
          email: authEmail,
          password: authPassword,
          name: authName,
          fetchOptions: { body: { phone: normalizePhone(authPhone), address: authAddress } },
        });
        if (error) {
          setAuthError(error.message || 'Pendaftaran ditolak oleh server.');
        } else {
          triggerToast('Verifikasi email sebelum masuk. Jika tautan belum tiba, pilih Kirim ulang email verifikasi.', 'info');
          switchAuthMode('login');
          setAuthPassword('');
        }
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
  };

  // Toast Notification Helper
  const triggerToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
    toastTimerRef.current = setTimeout(() => setShowToast(false), 4000);
  };

  // Add to cart with immediate feedback toast; total quantity never exceeds stock
  const handleAddToCartWithFeedback = (product: Product, quantity: number = 1, showToast: boolean = false) => {
    const inCart = cart.find((item: CartItem) => item.product?.id === product.id)?.quantity ?? 0;
    const added = Math.min(quantity, product.stock - inCart);
    if (added <= 0) {
      triggerToast(`Stok ${product.name} di keranjang sudah maksimal (${product.stock} unit).`, 'error');
      return;
    }
    setCart((prev: CartItem[]) => {
      const existing = prev.find((item: CartItem) => item.product?.id === product.id);
      if (existing) {
        return prev.map((item: CartItem) =>
          item.product?.id === product.id ? { ...item, quantity: item.quantity + added } : item
        );
      }
      return [...prev, { product, quantity: added }];
    });
    if (showToast) {
      triggerToast(
        added < quantity ? `Hanya ${added} unit ${product.name} ditambahkan (sisa stok).` : `✓ ${added} unit ${product.name} dimasukkan ke keranjang`,
        added < quantity ? 'info' : 'success'
      );
    }
  };

  const handleUserLogout = () => openLogoutConfirmation('customer');

  const confirmLogout = async () => {
    if (!logoutDialog || isLoggingOut) return;
    if (logoutDialog === 'admin') {
      const loggedOut = await handleAdminLogout();
      if (!loggedOut) return;
    } else {
      setIsLoggingOut(true);
      try {
        if (logoutDialog === 'all-devices') {
          const response = await fetch('/api/auth/logout-all', { method: 'POST' });
          if (!response.ok) throw new Error();
          // The sessions are already revoked. This clears the Better Auth cookie.
          await betterAuthClient.signOut({}).catch(() => {});
        } else {
          const { error } = await betterAuthClient.signOut({});
          if (error) throw new Error('Better Auth logout failed');
          const response = await fetch('/api/auth/logout', { method: 'POST' });
          if (!response.ok) throw new Error();
        }
      } catch {
        setLogoutError('Gagal keluar. Silakan coba lagi.');
        return;
      } finally {
        setIsLoggingOut(false);
      }
      sessionRestore.current?.abort();
      setCurrentUser(null);
      setActiveTab('catalog'); // Otomatis kembali ke katalog utama setelah logout
    }
    closeLogoutConfirmation();
    triggerToast(logoutDialog === 'admin' ? 'Anda keluar dari mode admin.'
      : logoutDialog === 'all-devices' ? 'Kamu sudah keluar dari semua perangkat.'
        : 'Sesi akun telah diakhiri.', 'success');
  };

  const handleBuyNow = (product: Product, quantity: number = 1) => {
    handleAddToCart(product, quantity);
    setActiveTab('cart');
  };

  // Pricing math helper — same functions the server uses (src/lib/pricing.ts)

  const pricedCart = cart.filter((item: CartItem) => item?.product);
  const subtotalBeforeMember = calculateSubtotal(pricedCart, false);
  const cartSubtotal = calculateSubtotal(pricedCart, isMember);
  const memberDiscount = subtotalBeforeMember - cartSubtotal;
  const cartWeightGrams = pricedCart.reduce((sum: number, item: CartItem) => sum + (item.product.weight ?? 0) * item.quantity, 0);
  const baseCourierRate = 9000;
  const calculatedShippingFee = cart.length > 0 ? baseCourierRate * Math.max(1, Math.ceil(cartWeightGrams / 1000)) : 0;
  const cartTotal = cartSubtotal + (realShippingCost ?? calculatedShippingFee);
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Recalculate shipping when the destination or the cart weight changes (not when a service is picked)
  useEffect(() => {
    setShippingOptions([]);
    setRealShippingCost(null);
    if (!destinationCity || destinationCity.startsWith('id:') || cartWeightGrams === 0) {
      setSelectedShippingCourier(null);
      setSelectedShippingService(null);
      setIsLoadingShipping(false);
      return;
    }
    const controller = new AbortController();
    void calculateShipping(controller.signal);
    return () => controller.abort();
  }, [destinationCity, cartWeightGrams]);


  // Kategori sidebar state (removed - CategorySidebar component removed)
  // BrandModels and header brand dropdown state (removed along with Kategori button)

  return (
    <div className="min-h-[100dvh] bg-paper text-ink flex flex-col font-sans selection:bg-brand selection:text-white pb-mobile-nav md:pb-0">
      
      {/* Top Banner indicating Admin Mode is Active */}
      {role === 'admin' && (
        <div className="bg-slate-900 text-white font-mono text-[11px] py-2 px-4 flex justify-between items-center border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-bold uppercase text-brand">MODE BACKOFFICE ADMIN AKTIF</span>
            <span className="text-slate-400 hidden sm:inline">| Pantau pesanan, atur stok, dan perbarui status pengiriman.</span>
          </div>
          <button
            onClick={() => openLogoutConfirmation('admin')}
            className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 text-[11px] font-bold transition hover:border-red-300/70 hover:bg-red-500/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span className="sm:hidden">Keluar admin</span>
            <span className="hidden sm:inline">Keluar dari mode admin</span>
          </button>
        </div>
      )}

      <header className="bg-ink text-white sticky top-0 z-50 border-b border-black/10 pt-safe">
        <div className="relative">
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-2.5 sm:py-3 flex items-center justify-between gap-2.5 sm:gap-3 lg:gap-4">
          
          <div className="flex items-center gap-2 lg:gap-3 shrink-0 min-w-0">
            <button type="button" className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer" onClick={() => { setActiveTab('catalog'); resetCatalogFilters(); }}>
              <img src={logoMark} alt="" width={36} height={36} className="size-9 shrink-0 rounded-md bg-[#faf8ec] object-cover" />
              <span className="truncate text-base font-bold tracking-tight sm:text-lg">NakulaGarage</span>
            </button>

            <button
              type="button"
              data-category-trigger="true"
              onClick={() => setShowCatPanel(open => !open)}
              aria-expanded={showCatPanel}
              aria-label={isEn ? 'Spare parts categories' : 'Kategori suku cadang'}
              title={isEn ? 'Spare parts categories' : 'Kategori suku cadang'}
              className={`button-feedback hidden md:inline-flex h-10 items-center gap-1.5 px-2.5 lg:px-3 rounded-lg text-[13px] font-medium cursor-pointer ${
                showCatPanel || selectedCategoryGlobal !== 'Semua'
                  ? 'bg-brand text-white font-semibold'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Grid3x3 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">{isEn ? 'Categories' : 'Kategori'}</span>
            </button>
          </div>

          {/* Kolom Pencarian Global di Header (desktop; di HP pakai kolom cari di katalog) */}
          <SearchBar
            variant="header"
            value={searchTermGlobal}
            onChange={(nextValue) => {
              if (activeTab !== 'catalog') setActiveTab('catalog');
              setActiveProductId(null);
              leaveProduct();
              setSearchTermGlobal(nextValue);
            }}
            onSubmitQuery={(nextValue) => {
              if (activeTab !== 'catalog') setActiveTab('catalog');
              setActiveProductId(null);
              leaveProduct();
              setSearchTermGlobal(nextValue);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSelectProduct={(p) => openProductDetail({ id: p.id, slug: p.slug ?? undefined, name: p.name })}
            ariaLabel={isEn ? 'Search from header' : 'Cari dari header'}
            className="flex-1 max-w-2xl hidden md:block"
          />

          {/* Controls Keranjang Belanja, Profil/Pengaturan, & Status */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {role === 'admin' && (
              <span className="md:hidden text-[9px] bg-slate-900 text-white font-mono font-bold px-2 py-1 rounded-md border border-white/20">ADMIN</span>
            )}
            <a
              href={whatsappLink(isEn ? 'Hi NakulaGarage, I need help with a spare part.' : 'Halo NakulaGarage, saya butuh bantuan.')}
              target="_blank"
              rel="noopener noreferrer"
              className="button-feedback inline-flex md:hidden min-h-9 items-center gap-1.5 rounded-lg bg-[#31634c] hover:bg-[#264e3c] px-3 text-xs font-bold text-white cursor-pointer"
              aria-label="Chat WhatsApp NakulaGarage"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path d={WHATSAPP_ICON_PATH} />
              </svg>
              <span>Chat</span>
            </a>
            
            {/* Tombol kembali ke katalog (desktop lebar; di tablet/HP lewat logo atau navigasi bawah) */}
            {activeTab !== 'catalog' && (
              <button
                type="button"
                onClick={() => { setActiveTab('catalog'); resetCatalogFilters(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                className="button-feedback hidden xl:inline-flex h-10 items-center px-2.5 rounded-lg text-[13px] font-medium cursor-pointer text-white/80 hover:text-white hover:bg-white/10"
              >
                {isEn ? '← Catalog' : '← Katalog'}
              </button>
            )}

            {/* Tombol ke Backoffice admin (desktop; di HP ada di navigasi bawah) */}
            {role === 'admin' && activeTab === 'catalog' && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className="button-feedback hidden md:inline-flex h-10 items-center px-3 rounded-lg text-[13px] font-semibold cursor-pointer bg-brand hover:bg-brand-hover text-white shadow-xs"
                title="Kembali ke Backoffice Admin"
              >
                Backoffice
              </button>
            )}

            {/* Tombol Pesanan / Riwayat Pembelian (desktop; di HP ada di navigasi bawah) */}
            <button
              type="button"
              onClick={openOrderHistory}
              className={`button-feedback hidden md:inline-flex h-10 items-center px-2.5 lg:px-3 rounded-lg text-[13px] font-medium cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white/15 text-white font-semibold'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              {currentUser ? (isEn ? 'History' : 'Riwayat') : (isEn ? 'Orders' : 'Pesanan')}
            </button>

            {/* Wishlist Button (desktop; di HP ada di navigasi bawah) */}
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  openAuth('wishlist');
                } else {
                  setActiveTab(activeTab === 'wishlist' ? 'catalog' : 'wishlist');
                }
              }}
              className={`button-feedback relative hidden md:grid size-10 place-items-center rounded-lg cursor-pointer ${
                activeTab === 'wishlist'
                  ? 'bg-white/15 text-white'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
              title={isEn ? 'View saved wishlist' : 'Lihat produk yang disukai'}
              aria-label="Wishlist"
            >
              <Heart className={`w-[18px] h-[18px] ${activeTab === 'wishlist' ? 'fill-white text-white' : ''}`} />
              {wishlistIds.length > 0 && (
                <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-brand text-white font-sans font-bold text-[10px] leading-none rounded-full flex items-center justify-center ring-2 ring-ink">
                  {wishlistIds.length > 99 ? '99+' : wishlistIds.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('cart')}
              aria-label={isEn ? 'Shopping cart' : 'Keranjang belanja'}
              title={isEn ? 'Shopping cart' : 'Keranjang belanja'}
              className={`button-feedback relative hidden md:grid size-10 place-items-center rounded-lg cursor-pointer ${
                activeTab === 'cart'
                  ? 'bg-white/15 text-white'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <ShoppingCart className="w-[18px] h-[18px]" />
              {cartItemCount > 0 && (
                <span key={cartItemCount} className="cart-count-change absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-brand text-white font-sans font-bold text-[10px] leading-none rounded-full flex items-center justify-center ring-2 ring-ink">
                  {cartItemCount > 99 ? '99+' : cartItemCount}
                </span>
              )}
            </button>

            <div className="hidden lg:block h-5 w-px bg-white/15 mx-1" aria-hidden="true" />

            {/* Kontrol Tombol Pengaturan & Akun (terbuka untuk tamu & member) */}
            <button
              type="button"
              onClick={() => openSettings('account')}
              data-settings-trigger="true"
              aria-label={isEn ? 'Settings and account' : 'Pengaturan dan akun'}
              title={isEn ? 'Settings: Account, Language & Currency, FAQ' : 'Pengaturan: Akun, Bahasa & Kurs, FAQ'}
              className={`button-feedback hidden md:inline-flex h-10 items-center gap-1.5 text-[13px] font-semibold px-3.5 rounded-lg cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-white text-ink shadow-xs'
                  : currentUser
                    ? 'bg-white/12 hover:bg-white/20 text-white border border-white/15'
                    : 'bg-white hover:bg-[#f7f6f2] text-ink shadow-xs'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="max-w-24 truncate">
                {currentUser ? `Hi, ${currentUser.name.split(' ')[0]}` : (isEn ? 'Settings' : 'Pengaturan')}
              </span>
            </button>
          </div>
          </div>

          <CategoryPanel
            isOpen={showCatPanel}
            selectedCategory={selectedCategoryGlobal}
            onClose={() => setShowCatPanel(false)}
            onSelect={(label) => {
              setActiveProductId(null);
              leaveProduct();
              setSelectedCategoryGlobal(label);
              setActiveTab('catalog');
              setShowCatPanel(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>

        {/* ROW 2: Menu merek & model mobil (di HP sembunyi saat scroll turun & saat buka detail produk) */}
        {displayTab === 'catalog' && (
          <div
            className={
              detailId
                ? 'max-md:hidden'
                : brandBarHidden
                ? 'transition-[max-height,opacity] duration-200 ease-out max-md:max-h-0 max-md:overflow-hidden max-md:opacity-0 max-md:pointer-events-none md:max-h-none md:opacity-100 md:overflow-visible'
                : 'transition-[max-height,opacity] duration-200 ease-out max-md:max-h-16 max-md:opacity-100 md:max-h-none md:opacity-100'
            }
          >
            <BrandMenu
              selectedBrand={selectedBrandGlobal}
              selectedModel={selectedModelGlobal}
              isAllActive={selectedCategoryGlobal === 'Semua' && searchTermGlobal === '' && !selectedBrandGlobal}
              onSelectAll={resetCatalogFilters}
              onSelectBrand={(brand) => { setSearchTermGlobal(''); selectCar(brand, ''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              onSelectModel={(brand, model) => { setSearchTermGlobal(''); selectCar(brand, model); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            />
          </div>
        )}
      </header>

      {/* MAIN CONTAINER LAYOUT */}
      <main id="main-content" tabIndex={-1} inert={activeTab === 'auth' || undefined} className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-8">
        
        <Suspense fallback={<p role="status" className="py-12 text-center text-sm text-slate-500">Memuat halaman...</p>}>
        {/* Loading overlay */}
        {(displayTab === 'catalog' || displayTab === 'wishlist') && (isLoading || (loadedTab !== displayTab && !catalogError)) ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 font-mono">
            <div className="w-10 h-10 border-4 border-brand border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-slate-600" role="status">Memuat katalog…</p>
          </div>
        ) : (displayTab === 'catalog' || displayTab === 'wishlist') && catalogError ? (
          <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-8 text-center">
            <div role="alert">
              <h1 className="text-lg font-bold text-slate-900">Katalog gagal dimuat</h1>
              <p className="mt-1 text-sm text-slate-600">Katalog sedang tidak tersedia. Silakan coba lagi.</p>
            </div>
            <button type="button" onClick={fetchCatalog} className="min-h-11 rounded-lg bg-brand px-4 text-sm font-bold text-white hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2">
              Coba lagi
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-6 sm:gap-8">
            
            {/* TAB RENDERING VIEW */}
            {displayTab === 'catalog' && (
              <ProductCatalog 
                products={products} specialDeals={deals} counts={counts} pageUrl={pageUrl}
                onPage={page => setPagination({ key: filterKey, page })}
                onAddToCart={handleAddToCart}
                onBuyNow={handleBuyNow}
                searchTerm={searchTermGlobal}
                setSearchTerm={setSearchTermGlobal}
                selectedCategory={selectedCategoryGlobal}
                setSelectedCategory={setSelectedCategoryGlobal}
                isAdmin={role === 'admin'}
                isMember={isMember}
                wishlistIds={wishlistIds}
                onToggleLike={toggleWishlist}
                onGuestWishlistAttempt={() => triggerToast('Masuk ke akun untuk menyimpan produk ke wishlist.', 'info')}
                onOpenProduct={openProductDetail}
                onCloseDetail={() => setActiveTab('catalog')}
                selectedBrand={selectedBrandGlobal}
                selectedModel={selectedModelGlobal}
                onSelectCar={selectCar}
                onResetFilters={resetCatalogFilters}
                selectedCondition={selectedCondition}
                setSelectedCondition={setSelectedCondition}
                onlyInStock={onlyInStock}
                setOnlyInStock={setOnlyInStock}
                catalogSort={catalogSort}
                setCatalogSort={setCatalogSort}
                activeProductId={detailId || null}
                onOpenPolicy={setActivePolicy}
                onOpenFaq={() => openSettings('faq')}
              />
            )}

            {/* Wishlist Tab: Show only liked products */}
            {displayTab === 'wishlist' && isMember && (
              <ProductCatalog
                products={products} counts={counts} onPage={page => setPagination({ key: filterKey, page })}
                onAddToCart={handleAddToCart}
                onBuyNow={handleBuyNow}
                searchTerm={searchTermGlobal}
                setSearchTerm={setSearchTermGlobal}
                selectedCategory={selectedCategoryGlobal}
                setSelectedCategory={setSelectedCategoryGlobal}
                isAdmin={role === 'admin'}
                isMember={isMember}
                wishlistIds={wishlistIds}
                onToggleLike={toggleWishlist}
                onOpenProduct={openProductDetail}
                onCloseDetail={() => setActiveTab('catalog')}
                selectedBrand={selectedBrandGlobal}
                selectedModel={selectedModelGlobal}
                onSelectCar={selectCar}
                onResetFilters={resetCatalogFilters}
                selectedCondition={selectedCondition}
                setSelectedCondition={setSelectedCondition}
                onlyInStock={onlyInStock}
                setOnlyInStock={setOnlyInStock}
                catalogSort={catalogSort}
                setCatalogSort={setCatalogSort}
                activeProductId={detailId || null}
                isWishlistView={true}
              />
            )}

            {/* Render Komponen Riwayat Pesanan Saya */}
            {displayTab === 'history' && (
              <OrderHistory key={guestOrderToken ? 'guest-link' : 'history'} isMember={isMember} defaultEmail={customerEmail} guestOrderToken={guestOrderToken} />
            )}

            {/* Render Halaman Pengaturan (Akun, Bahasa & Kurs, FAQ & Bantuan) */}
            {displayTab === 'profile' && (
              <SettingsPage
                section={settingsSection}
                onChangeSection={setSettingsSection}
                currentUser={currentUser}
                onProfileUpdate={setCurrentUser}
                onLogout={handleUserLogout}
                onLogoutAll={() => openLogoutConfirmation('all-devices')}
                onPasswordChanged={(message) => {
                  sessionRestore.current?.abort();
                  setCurrentUser(null);
                  switchAuthMode('login', { clearForm: true });
                  setActiveTab('auth');
                  triggerToast(message, 'success');
                }}
                onForgotPassword={() => {
                  switchAuthMode('forgot', { clearForm: true });
                  setAuthEmail(currentUser?.email || '');
                  setActiveTab('auth');
                }}
                onOpenLogin={() => {
                  switchAuthMode('login', { clearForm: true });
                  openAuth('default');
                }}
                onOpenRegister={() => {
                  switchAuthMode('register', { clearForm: true });
                  openAuth('default');
                }}
                onOpenOrders={openOrderHistory}
                onOpenPolicy={setActivePolicy}
                onBackToCatalog={() => {
                  setActiveTab('catalog');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {/* AMAN: Enkapsulasi perenderan Admin Dashboard secara ketat di sisi client */}
            {displayTab === 'admin' && (
              role === 'admin' ? (
                <AdminDashboard
                  products={products}
                  orders={orders}
                  onAddProduct={handleAddProduct}
                  onUpdateProduct={handleUpdateProduct}
                  onDeleteProduct={handleDeleteProduct}
                  onUpdateOrderStatus={handleUpdateOrderStatus}
                  onRefreshProducts={() => { void fetchCatalog(); }}
                  isLoadingProducts={loadedTab !== 'admin'}
                  productsLoadError={catalogError}
                />
              ) : (
                <div className="text-center py-20 font-mono text-xs text-red-500 bg-white border border-slate-200 rounded-2xl max-w-md mx-auto p-6 shadow-sm">
                  <ShieldAlert className="w-12 h-12 text-brand mx-auto mb-3" />
                  <h3 className="font-bold text-slate-800 text-sm">AKSES DITOLAK</h3>
                  <p className="text-xs text-slate-500 mt-1 font-sans">
                    Sesi administrator Anda tidak valid atau telah kedaluwarsa. Silakan login kembali.
                  </p>
                </div>
              )
            )}

            {displayTab === 'cart' && (
              <div className="cart-view-motion grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-8">
                
                {/* Left side: Shopping Cart List */}
                <div className="lg:col-span-2 flex flex-col gap-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-5 shadow-xs">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 font-sans mb-4 uppercase tracking-wider flex items-center gap-2">
                      <ShoppingCart className="w-5 h-5 text-brand shrink-0" /> Keranjang Belanja Suku Cadang
                    </h2>

                    {cart.length === 0 ? (
                      <div className="py-16 text-center flex flex-col items-center justify-center gap-4">
                        <ShoppingCart className="w-12 h-12 text-slate-300" />
                        <div>
                          <p className="font-bold text-slate-800 text-sm">Keranjang Belanja Kosong</p>
                          <p className="text-xs text-slate-500 mt-1">Belum ada suku cadang yang dipilih. Cari part yang Anda butuhkan di katalog.</p>
                        </div>
                        <button
                          onClick={() => setActiveTab('catalog')}
                          className="px-5 py-2.5 bg-brand hover:bg-brand-hover text-white text-xs font-bold rounded-lg transition-all duration-300 cursor-pointer"
                        >
                          Lihat Katalog Suku Cadang
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-4">
                        {cart.filter(item => item?.product).map((item: CartItem) => (
                          <div
                            key={item.product.id}
                            className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-slate-300 transition-all duration-200"
                          >
                            <div className="flex items-center gap-3 min-w-0 w-full sm:w-auto">
                              <img
                                src={toStorefrontImageUrl(item.product.image)}
                                alt={item.product.name}
                                className="w-14 h-14 object-cover rounded-lg shrink-0 border border-slate-200"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
    e.currentTarget.src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="#f1f5f9" width="200" height="200"/><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="95">Gambar tidak</text><text fill="#94a3b8" font-family="sans-serif" font-size="14" text-anchor="middle" x="100" y="115">tersedia</text></svg>');
    e.currentTarget.onerror = null;
  }}
                              />
                              <div className="min-w-0">
                                {hasRealPartNumber(item.product?.partNumber) && (
                                  <span className="px-1.5 py-0.5 bg-red-50 text-[9px] font-mono font-bold text-brand border border-red-100 rounded">
                                    Part: {item.product.partNumber}
                                  </span>
                                )}
                                <h4 className="font-bold text-slate-900 text-sm mt-1 font-sans line-clamp-1">{item.product?.name || 'Produk tidak tersedia'}</h4>
                                <p className="text-[11px] font-mono text-slate-500 mt-0.5">Berat: {(item.product?.weight ?? 0)} gram • Sisa Stok: {(item.product?.stock ?? 0)}</p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-6 w-full sm:w-auto font-mono text-xs">
                              <div className="flex items-center gap-1 bg-white rounded-lg p-1 border border-slate-200 shadow-xs">
                                <button
                                  onClick={() => handleUpdateCartQty(item.product.id, -1)}
                                  aria-label="Kurangi jumlah"
                                  className="min-h-9 min-w-9 sm:min-h-7 sm:min-w-7 grid place-items-center hover:text-brand text-slate-400 transition-all duration-200 cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span key={item.quantity} className="cart-count-change w-8 text-center text-slate-800 font-bold">{item.quantity}</span>
                                <button
                                  onClick={() => handleUpdateCartQty(item.product.id, 1)}
                                  aria-label="Tambah jumlah"
                                  className="min-h-9 min-w-9 sm:min-h-7 sm:min-w-7 grid place-items-center hover:text-brand text-slate-400 transition-all duration-200 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="text-right sm:min-w-[120px]">
                                <p className="text-brand font-bold">{formatPrice(getUnitPrice(item.product, false) * item.quantity)}</p>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  {item.product.discountPercent > 0 && (
                                    <span className="line-through mr-1">{formatPrice(item.product.price)}</span>
                                  )}
                                  {formatPrice(getUnitPrice(item.product, false))} / unit
                                </p>
                              </div>

                              <button
                                onClick={() => handleRemoveFromCart(item.product.id)}
                                aria-label="Hapus dari keranjang"
                                className="text-slate-400 hover:text-brand transition-all duration-200 p-2 sm:p-1 cursor-pointer"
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
                    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4 shadow-sm">
                      <div className="pb-2 border-b border-slate-200 space-y-3">
                        <h3 className="text-sm font-bold text-slate-900 font-sans uppercase tracking-wider">
                          {isEn ? 'Shipping & Checkout' : 'Formulir Pengiriman & Pemesanan'}
                        </h3>
                        <div
                          role="tablist"
                          aria-label={isEn ? 'Select shipping destination region' : 'Pilih wilayah tujuan pengiriman'}
                          className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#f3f0e8] p-1 border border-[#ded9cd]"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={checkoutRegion === 'domestic'}
                            onClick={() => setCheckoutRegion('domestic')}
                            className={`min-h-9 rounded-lg px-2.5 py-1.5 text-xs font-bold font-sans transition-colors cursor-pointer ${
                              checkoutRegion === 'domestic'
                                ? 'bg-white text-ink shadow-xs'
                                : 'text-slate-600 hover:text-ink'
                            }`}
                          >
                            {isEn ? 'Indonesia (Domestic)' : 'Indonesia (Domestik)'}
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={checkoutRegion === 'international'}
                            onClick={() => setCheckoutRegion('international')}
                            className={`min-h-9 rounded-lg px-2.5 py-1.5 text-xs font-bold font-sans transition-colors cursor-pointer ${
                              checkoutRegion === 'international'
                                ? 'bg-white text-brand shadow-xs'
                                : 'text-slate-600 hover:text-ink'
                            }`}
                          >
                            {isEn ? 'Worldwide Export' : 'Luar Negeri (Global)'}
                          </button>
                        </div>
                      </div>

                      {checkoutRegion === 'international' ? (
                        <InternationalCheckoutForm
                          cart={cart}
                          isMember={isMember}
                          defaultName={customerName}
                          defaultEmail={customerEmail}
                        />
                      ) : (
                      <form onSubmit={handlePlaceOrder} className="flex flex-col gap-3 text-sm font-mono">
                        <div className="flex flex-col gap-1">
                          <label htmlFor="checkout-name" className="text-slate-600 font-bold">Nama Lengkap Penerima *</label>
                          <input
                            id="checkout-name"
                            type="text"
                            required
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="Contoh: Budi Santoso"
                            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 hover:bg-slate-100/50 transition-all duration-200"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <label htmlFor="checkout-email" className="text-slate-600 font-bold">Email *</label>
                            <input
                              id="checkout-email"
                              type="email"
                              required
                              value={customerEmail}
                              onChange={(e) => setCustomerEmail(e.target.value)}
                              placeholder="nama@email.com"
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 hover:bg-slate-100/50 transition-all duration-200"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label htmlFor="checkout-phone" className="text-slate-600 font-bold">No. Telepon *</label>
                            <input
                              id="checkout-phone"
                              type="tel"
                              required
                              value={customerPhone}
                              onChange={(e) => setCustomerPhone(e.target.value)}
                              placeholder="0812XXXXXXXX"
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 hover:bg-slate-100/50 transition-all duration-200"
                            />
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label htmlFor="checkout-address" className="text-slate-600 font-bold">Alamat Pengiriman Suku Cadang *</label>
                          <textarea
                            id="checkout-address"
                            required
                            rows={3}
                            maxLength={2000}
                            value={customerAddress}
                            onChange={(e) => setCustomerAddress(e.target.value)}
                            placeholder="Tulis alamat detail, RT/RW, Kecamatan, Kota, Kode Pos..."
                            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 hover:bg-slate-100/50 transition-all duration-200 font-sans"
                          />
                        </div>

                        {/* City Search with RajaOngkir Autocomplete */}
                        <div className="flex flex-col gap-1 relative">
                          <label htmlFor="destination-city" className="text-slate-600 font-bold">Kota/Kabupaten Tujuan *</label>
                          <div className="relative">
                            <MapPin className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400 z-10" />
                            <input
                              id="destination-city"
                              type="text"
                              required
                              aria-describedby={destinationCity ? undefined : 'destination-city-hint'}
                              value={destinationCityName || citySearchQuery}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCitySearchQuery(val);
                                if (destinationCity) {
                                  setDestinationCity('');
                                  setDestinationCityName('');
                                  setDestinationProvince('');
                                  setSelectedShippingCourier(null);
                                  setSelectedShippingService(null);
                                  setRealShippingCost(null);
                                  setShippingOptions([]);
                                }
                              }}
                              placeholder="Cari kota tujuan (minimal 2 huruf)..."
                              className="bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-2 text-slate-800 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 hover:bg-slate-100/50 transition-all duration-200 w-full"
                            />
                            {isSearchingCity && (
                              <div className="absolute right-3 top-2.5">
                                <div className="w-4 h-4 border-2 border-brand border-t-transparent rounded-full animate-spin" />
                              </div>
                            )}
                          </div>
                          {!destinationCity && (
                            <p id="destination-city-hint" className="text-xs text-slate-600">Ketik nama kota, lalu pilih dari daftar.</p>
                          )}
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
                                  setSelectedShippingCourier(null);
                                  setSelectedShippingService(null);
                                  setCitySearchQuery('');
                                  setRealShippingCost(null);
                                  setShippingOptions([]);
                                }}
                                className="text-[9px] text-slate-400 hover:text-brand font-mono font-bold cursor-pointer"
                              >
                                ✕ Hapus
                              </button>
                            </div>
                          )}
                          {/* Autocomplete dropdown */}
                          {!destinationCity && citySearchResults.length > 0 && (
                            <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-40 max-h-48 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch]">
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
                                  className="w-full text-left px-3 py-2 text-[11px] font-mono text-slate-700 hover:bg-red-50 hover:text-brand transition-all duration-150 cursor-pointer border-b border-slate-100 last:border-0 flex items-center gap-2"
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

                        {/* Shipping Service Options from RajaOngkir (Reguler & Kargo) */}
                        {destinationCity && shippingOptions.length > 0 && (
                          <div className="flex flex-col gap-1.5 mt-1">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-slate-500 font-bold text-[11px]">PILIH KURIR &amp; LAYANAN:</label>
                              {shippingOptions.some(o => o.isCargo) && cartWeightGrams >= 5000 && (
                                <span className="text-[10px] font-sans font-semibold text-brand">Kargo tersedia untuk part berat</span>
                              )}
                            </div>
                            <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] pr-0.5">
                              {shippingOptions.map((option) => {
                                const isSelected = selectedShippingCourier === option.courier && selectedShippingService === option.service;
                                return (
                                  <button
                                    key={`${option.courierCode}-${option.service}`}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() => {
                                      setSelectedShippingCourier(option.courier);
                                      setSelectedShippingService(option.service);
                                      setRealShippingCost(option.cost);
                                    }}
                                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all duration-200 cursor-pointer flex items-center justify-between gap-2 ${
                                      isSelected
                                        ? 'bg-red-50 border-brand shadow-sm'
                                        : 'bg-slate-50 border-slate-200 hover:border-slate-300 hover:bg-white'
                                    }`}
                                  >
                                    <div className="flex flex-col min-w-0">
                                      <span className={`text-[11px] font-bold font-mono flex items-center gap-1.5 flex-wrap ${isSelected ? 'text-brand' : 'text-slate-800'}`}>
                                        <span>{option.courier} · {option.service}</span>
                                        {option.isCargo && (
                                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-sans font-bold uppercase tracking-wide text-amber-800">
                                            Kargo
                                          </span>
                                        )}
                                      </span>
                                      <span className="text-[10px] text-slate-500 font-sans mt-0.5 truncate">
                                        {option.description} · Estimasi {option.etd}
                                      </span>
                                    </div>
                                    <span className={`text-[11px] font-bold font-mono shrink-0 ${isSelected ? 'text-brand' : 'text-slate-800'}`}>
                                      Rp {option.cost.toLocaleString('id-ID')}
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
                            <div className="w-4 h-4 border-2 border-brand border-t-transparent rounded-full animate-spin" />
                            <span className="text-[11px] text-slate-500 font-mono">Menghitung ongkos kirim via RajaOngkir...</span>
                          </div>
                        )}

                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col gap-2 font-mono text-xs mt-2">
                          <div className="flex justify-between text-slate-500">
                            <span>Subtotal Suku Cadang:</span>
                            <span className="text-slate-800 font-bold">Rp {subtotalBeforeMember.toLocaleString('id-ID')}</span>
                          </div>
                          {memberDiscount > 0 && (
                            <div className="flex justify-between text-emerald-700">
                              <span>{isEn ? `Member Discount ${MEMBER_DISCOUNT_RATE * 100}%:` : `Diskon Member ${MEMBER_DISCOUNT_RATE * 100}%:`}</span>
                              <span className="font-bold">− {formatPrice(memberDiscount)}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-slate-500">
                            <span>
                              {isEn ? 'Estimated shipping' : 'Estimasi ongkir'} ({selectedShippingCourier ? `${selectedShippingCourier}, ` : ''}{Math.max(1, Math.ceil(cartWeightGrams / 1000))} kg):
                            </span>
                            {isLoadingShipping ? (
                              <span className="text-slate-400 font-bold flex items-center gap-1">
                                <span className="w-3 h-3 border-2 border-green-600 border-t-transparent rounded-full animate-spin" /> {isEn ? 'Calculating...' : 'Menghitung...'}
                              </span>
                            ) : (
                              <span className="text-slate-800 font-bold">
                                {formatPrice(realShippingCost ?? calculatedShippingFee ?? 0)}
                              </span>
                            )}
                          </div>
                          <div className="h-px bg-slate-200 my-1" />
                          <div className="flex justify-between items-center text-sm text-slate-800">
                            <span className="font-bold">{isEn ? 'Estimated total:' : 'Estimasi total:'}</span>
                            <span className="text-green-600 font-black">
                              {formatPrice(cartTotal ?? 0, { prefixEst: isEn })}
                            </span>
                          </div>
                          {isEn && (
                            <p className="font-sans text-[11px] text-slate-500">
                              USD display is an estimate (1 USD ≈ Rp {idrPerUsd.toLocaleString('id-ID')}); canonical checkout settles in IDR (Rp {(cartTotal ?? 0).toLocaleString('id-ID')}). International buyers may request a DHL/FedEx/EMS quote via WhatsApp.
                            </p>
                          )}
                          <p className="font-sans text-slate-600">{SHIPPING_CONFIRMATION}</p>
                        </div>

                        {isMember && <p className="text-xs text-slate-600">Nama penerima, nomor HP, dan alamat pengiriman akan disimpan ke profil setelah pesanan dibuat.</p>}
                        <p className="font-sans text-[11px] text-slate-500">Data pengiriman hanya kami pakai untuk memproses pesanan, pengiriman kurir, dan kabar transaksi sesuai UU PDP.</p>

                        <button
                          type="submit"
                          disabled={!destinationCity || isSubmitting || isLoadingShipping}
                          className={`button-feedback w-full py-3.5 bg-[#31634c] enabled:hover:bg-[#264e3c] text-white font-semibold rounded-lg mt-2 text-center flex items-center justify-center gap-2 ${
                            !destinationCity || isSubmitting || isLoadingShipping
                              ? 'opacity-70 cursor-not-allowed'
                              : 'cursor-pointer'
                          }`}
                        >
                          {isSubmitting ? (
                            <>
                              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                              Memproses Pesanan...
                            </>
                          ) : (
                            isEn ? 'Create QRIS Order' : 'Buat pesanan QRIS'
                          )}
                        </button>
                      </form>
                      )}
                    </div>
                  )}
                </div>

              </div>
            )}

          </div>
        )}
        </Suspense>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi utama"
        inert={activeTab === 'auth' || undefined}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-6px_24px_-8px_rgba(37,39,36,0.12)] px-1.5 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex justify-around items-stretch gap-0.5">
          {([
            { key: 'catalog', label: isEn ? 'Home' : 'Beranda', icon: Home, onClick: () => { setShowCatPanel(false); setActiveTab('catalog'); window.scrollTo({ top: 0, behavior: 'smooth' }); }, show: true },
            { key: 'category', label: isEn ? 'Categories' : 'Kategori', icon: Grid3x3, onClick: () => setShowCatPanel(open => !open), show: true },
            { key: 'cart', label: isEn ? 'Cart' : 'Keranjang', icon: ShoppingCart, onClick: () => { setShowCatPanel(false); setActiveTab('cart'); }, show: true, badge: cartItemCount },
            { key: 'wishlist', label: 'Wishlist', icon: Heart, onClick: () => { if (currentUser) { setShowCatPanel(false); setActiveTab('wishlist'); } else { openAuth('wishlist'); } }, show: true, badge: currentUser ? wishlistIds.length : 0 },
            { key: 'history', label: isEn ? 'Orders' : 'Pesanan', icon: ClipboardList, onClick: () => { setShowCatPanel(false); openOrderHistory(); }, show: true },
            { key: 'admin', label: 'Admin', icon: LayoutDashboard, onClick: () => { setShowCatPanel(false); setActiveTab('admin'); }, show: role === 'admin' },
            { key: 'profile', label: isEn ? 'Settings' : 'Pengaturan', icon: Settings, onClick: () => openSettings('account'), show: true },
          ] as Array<{ key: string; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; onClick: () => void; show: boolean; badge?: number }>)
            .filter((item) => item.show)
            .map(({ key, label, icon: Icon, onClick, badge }) => {
              const active = key === 'category' ? showCatPanel : displayTab === key && !showCatPanel;
              return (
                <motion.button
                  key={key}
                  type="button"
                  data-category-trigger={key === 'category' ? 'true' : undefined}
                  onClick={onClick}
                  aria-current={active ? 'page' : undefined}
                  whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                  className="relative flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 px-0.5 min-h-[54px] rounded-xl cursor-pointer select-none touch-manipulation"
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      aria-hidden="true"
                      className="absolute inset-x-0.5 inset-y-0.5 rounded-xl bg-brand-tint"
                      transition={reduceMotion ? { duration: 0.1 } : { type: 'spring', stiffness: 480, damping: 34, mass: 0.7 }}
                    />
                  )}
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-indicator"
                      aria-hidden="true"
                      className="absolute -top-1 left-1/2 -translate-x-1/2 h-[2.5px] w-6 rounded-full bg-brand"
                      transition={reduceMotion ? { duration: 0.1 } : { type: 'spring', stiffness: 480, damping: 34, mass: 0.7 }}
                    />
                  )}
                  <motion.span
                    className={`relative z-10 flex items-center justify-center transition-colors duration-200 ${active ? 'text-brand' : 'text-slate-500'}`}
                    animate={reduceMotion ? undefined : { scale: active ? 1.08 : 1, y: active ? -1 : 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  >
                    <Icon
                      className={`w-[20px] h-[20px] ${active && key === 'wishlist' ? 'fill-current' : ''}`}
                      strokeWidth={active ? 2.2 : 1.8}
                    />
                    {!!badge && (
                      <motion.span
                        key={badge}
                        initial={reduceMotion ? false : { scale: 0.7 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                        className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 bg-brand text-white font-sans font-bold text-[9px] leading-none rounded-full flex items-center justify-center ring-2 ring-white"
                      >
                        {badge > 99 ? '99+' : badge}
                      </motion.span>
                    )}
                  </motion.span>
                  <span className={`relative z-10 text-[10px] sm:text-[11px] leading-tight transition-colors duration-200 ${active ? 'font-bold text-brand' : 'font-medium text-slate-500'}`}>
                    {label}
                  </span>
                </motion.button>
              );
            })}
        </div>
      </nav>

      {/* CategoryPanel mounted inside header Row 1 (mega-dropdown on desktop, bottom sheet on mobile) */}

      <AnimatePresence onExitComplete={() => {
        if (!returnFocusAfterLogoutRef.current) return;
        returnFocusAfterLogoutRef.current = false;
        const opener = logoutReturnFocusRef.current;
        if (opener?.isConnected) opener.focus();
        else document.getElementById('main-content')?.focus();
      }}>
        {logoutDialog && (
          <motion.div
            key="logout-backdrop"
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[3px]"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.1 : 0.18, ease: 'easeOut' }}
            onMouseDown={(event) => { if (event.target === event.currentTarget) closeLogoutConfirmation(); }}
          >
            <motion.div
              ref={logoutDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="logout-dialog-title"
              aria-describedby="logout-dialog-description"
              className="w-full max-w-md overflow-hidden rounded-2xl border border-white/70 bg-white shadow-[0_24px_80px_-24px_rgba(15,23,42,.5)]"
              initial={{ opacity: 0, y: reduceMotion ? 0 : 14, scale: reduceMotion ? 1 : 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: reduceMotion ? 0 : 8, scale: reduceMotion ? 1 : 0.985 }}
              transition={reduceMotion ? { duration: 0.1 } : { type: 'spring', stiffness: 360, damping: 30, mass: 0.8 }}
            >
              <div className="flex items-start gap-3.5 p-5 sm:p-6">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-700 ring-1 ring-red-100" aria-hidden="true">
                  <LogOut className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1 pt-0.5">
                  <h2 id="logout-dialog-title" className="text-base font-bold tracking-tight text-slate-900">
                    {logoutDialog === 'admin' ? 'Keluar dari mode admin?'
                      : logoutDialog === 'all-devices' ? 'Keluar dari semua perangkat?' : 'Keluar dari akun?'}
                  </h2>
                  <p id="logout-dialog-description" className="mt-1 text-sm leading-relaxed text-slate-600">
                    {logoutDialog === 'admin'
                      ? 'Sesi backoffice akan dicabut dan kamu kembali ke katalog customer.'
                      : logoutDialog === 'all-devices'
                        ? 'Kamu perlu masuk lagi di semua browser dan perangkat yang memakai akun ini.'
                        : 'Sesi akun berakhir di perangkat ini. Keranjang tetap tersimpan dan riwayat pesanan tetap terhubung ke akunmu.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeLogoutConfirmation}
                  disabled={isLoggingOut}
                  aria-label="Tutup konfirmasi keluar"
                  className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {logoutError && (
                <p role="alert" className="mx-5 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-relaxed text-red-800 sm:mx-6">
                  {logoutError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5 p-5 pt-4 sm:p-6 sm:pt-4">
                <button
                  ref={logoutCancelRef}
                  type="button"
                  onClick={closeLogoutConfirmation}
                  disabled={isLoggingOut}
                  className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-wait disabled:opacity-60"
                >
                  Tetap masuk
                </button>
                <button
                  type="button"
                  onClick={confirmLogout}
                  disabled={isLoggingOut}
                  className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 active:scale-[.98] disabled:cursor-wait disabled:bg-red-400"
                >
                  {isLoggingOut ? 'Mencabut sesi…' : logoutDialog === 'admin' ? 'Keluar admin' : 'Keluar'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FOOTER */}
      <Footer
        inert={activeTab === 'auth'}
        isMember={isMember}
        onGoHome={() => {
          setShowCatPanel(false);
          setActiveTab('catalog');
          resetCatalogFilters();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSelectCategory={(label) => {
          setActiveProductId(null);
          leaveProduct();
          setSelectedCategoryGlobal(label);
          setActiveTab('catalog');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAllCategories={() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          setShowCatPanel(true);
        }}
        onOpenOrders={openOrderHistory}
        onOpenCart={() => {
          setShowCatPanel(false);
          setActiveTab('cart');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenPolicy={setActivePolicy}
        onOpenFaq={() => openSettings('faq')}
      />

      <PolicyModal
        activePolicy={activePolicy}
        onChangePolicy={setActivePolicy}
        onClose={() => setActivePolicy(null)}
      />

      {/* FLOATING WHATSAPP BUTTON — desktop/tablet (di HP pindah ke header agar tidak menutupi kolom cari/konten) */}
      {activeTab !== 'auth' && (
        <a
          href={whatsappLink('Halo NakulaGarage, saya butuh bantuan.')}
          target="_blank"
          rel="noopener noreferrer"
          className="whatsapp-fab hidden md:flex fixed bottom-6 right-4 z-30 items-center justify-center gap-2 bg-[#31634c] hover:bg-[#264e3c] text-white font-bold text-xs rounded-lg px-4 py-3 shadow-md transition-colors cursor-pointer"
          title="Chat dengan kami di WhatsApp"
          aria-label="Chat WhatsApp NakulaGarage"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 shrink-0" aria-hidden="true">
            <path d={WHATSAPP_ICON_PATH} />
          </svg>
          <span>Chat Admin</span>
        </a>
      )}

      {/* ADMIN LOGIN MODAL */}
      {showAdminLogin && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onMouseDown={(e) => { if (e.target === e.currentTarget && !isLoggingIn) setShowAdminLogin(false); }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="admin-login-title" className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-sm font-sans relative shadow-2xl">
            <div className="text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-brand mb-1">
                <Lock className="w-6 h-6" />
              </div>
              <h3 id="admin-login-title" className="text-base font-bold text-slate-900 uppercase">Akses Portal Backoffice Admin</h3>
              <p className="text-xs text-slate-500">
                Masukkan password admin untuk membuka panel toko.
              </p>
            </div>

            <form onSubmit={handleAdminLoginSubmit} className="mt-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="admin-pin-input" className="text-slate-500 text-xs font-bold font-mono">PASSWORD ADMINISTRATOR</label>
                <input
                  id="admin-pin-input"
                  type="password"
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  placeholder="Masukkan password admin"
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono text-slate-800 focus:outline-none focus:border-brand text-sm"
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
                  className="flex-1 py-2.5 bg-brand hover:bg-brand-hover text-white text-xs font-bold rounded-lg transition-all duration-300 cursor-pointer flex items-center justify-center font-sans"
                >
                  {isLoggingIn ? 'Memproses...' : 'Masuk Portal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AUTH TAB (smooth enter/exit overlay without blanking page behind it) */}
      <AnimatePresence>
        {activeTab === 'auth' && (
          <AuthScreen
            key="auth-screen"
            reason={authReason}
            linkEmail={linkEmail}
            mode={authMode}
            onSwitchMode={switchAuthMode}
            onSubmit={handleUserAuthSubmit}
            onClose={closeAuth}
            isLoading={isAuthLoading}
            error={authError}
            email={authEmail} setEmail={setAuthEmail}
            password={authPassword} setPassword={setAuthPassword}
            name={authName} setName={setAuthName}
            phone={authPhone} setPhone={setAuthPhone}
            address={authAddress} setAddress={setAuthAddress}
            token={authToken} setToken={setAuthToken}
          />
        )}
      </AnimatePresence>

      {/* CHECKOUT SUCCESS MODAL */}
      {showCheckoutSuccess && activeInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] font-mono relative shadow-2xl animate-in fade-in zoom-in-95 duration-300">
            
            <div className="flex justify-between items-start gap-3 pb-4 border-b border-slate-200 mb-4">
              <div className="min-w-0">
                <span className="text-[9px] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-emerald-700 font-bold uppercase tracking-widest">
                  KONFIRMASI PESANAN QRIS
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-1 font-sans break-all">Pesanan {activeInvoice.id}</h3>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 font-bold">TGL ORDER:</span>
                <p className="text-[11px] text-slate-850 font-bold">{new Date(activeInvoice.createdAt).toLocaleDateString('id-ID')}</p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col items-center gap-3 mb-5 text-center">
              <div className="w-14 h-14 rounded-full bg-emerald-50 border-2 border-emerald-500 flex items-center justify-center">
                <CheckCircle className="w-7 h-7 text-emerald-600" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900 font-sans uppercase">PESANAN BERHASIL DIBUAT!</h4>
              </div>
              <PaymentStatus order={activeInvoice} token={activeInvoice.paymentToken} />
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 font-sans">
              <button
                onClick={() => {
                  setShowCheckoutSuccess(false);
                  setActiveTab('catalog');
                }}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-all duration-300 active:scale-95 cursor-pointer"
              >
                Kembali Belanja
              </button>
              
              <button
                onClick={() => { setShowCheckoutSuccess(false); openOrderHistory(); }}
                className="flex-1 rounded-lg bg-brand px-4 py-3 text-xs font-bold text-white"
              >
                Lihat pesanan
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Toast Notification */}
      <AnimatePresence>
        {showToast && (
          <motion.aside
            key={`${toastType}-${toastMessage}`}
            initial={{ opacity: 0, y: reduceMotion ? 0 : -12, scale: reduceMotion ? 1 : 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -8, scale: reduceMotion ? 1 : 0.98 }}
            transition={reduceMotion ? { duration: 0.1 } : { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }}
            className="fixed left-3 right-3 top-3 z-[9999] pt-safe sm:left-auto sm:right-5 sm:top-5 sm:w-[min(25rem,calc(100vw-2.5rem))]"
          >
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_55px_-20px_rgba(15,23,42,.45)]">
              <div className="flex items-start gap-3 p-3.5 sm:p-4">
                <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  toastType === 'success' ? 'bg-emerald-50 text-emerald-700' :
                  toastType === 'error' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'
                }`} aria-hidden="true">
                  {toastType === 'success' ? <CheckCircle className="h-5 w-5" /> :
                    toastType === 'error' ? <ShieldAlert className="h-5 w-5" /> : <MessageSquare className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-sm font-bold text-slate-900">
                    {toastType === 'success' ? 'Berhasil' : toastType === 'error' ? 'Perlu diperiksa' : 'Informasi'}
                  </p>
                  <p role={toastType === 'error' ? 'alert' : 'status'} aria-live={toastType === 'error' ? 'assertive' : 'polite'} className="mt-0.5 text-sm leading-snug text-slate-600">
                    {toastMessage}
                  </p>
                  {toastType === 'success' && toastMessage.toLowerCase().includes('keranjang') && (
                    <button type="button" onClick={() => { setShowToast(false); setActiveTab('cart'); }} className="mt-2 text-xs font-bold text-brand underline decoration-brand/30 underline-offset-4 transition hover:decoration-brand">
                      Lihat keranjang
                    </button>
                  )}
                </div>
                <button type="button" onClick={() => setShowToast(false)} aria-label="Tutup notifikasi" className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-brand">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <motion.div
                aria-hidden="true"
                className={`h-0.5 origin-left ${toastType === 'success' ? 'bg-emerald-500' : toastType === 'error' ? 'bg-red-500' : 'bg-blue-500'}`}
                initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: reduceMotion ? 0 : 4, ease: 'linear' }}
              />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

    </div>
  );
}
