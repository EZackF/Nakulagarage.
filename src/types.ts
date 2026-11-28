export type ProductCondition = 'New' | 'Used' | 'NOS';

export interface Product {
  id: string;
  name: string;
  price: number;
  description: string;
  image: string;
  images?: string[];
  category: string;
  partNumber: string;
  compatibility: string;
  stock: number;
  weight: number; // in grams
  length: number; // DITAMBAHKAN: dalam cm
  width: number;  // DITAMBAHKAN: dalam cm
  height: number; // DITAMBAHKAN: dalam cm
  condition: ProductCondition; // Baru / Bekas / NOS (New Old Stock)
  discountPercent: number; // 0-100. Kalau > 0, produk masuk ke "Special Deals Parts"
  isFeatured?: boolean; // Produk unggulan untuk "Classic of the Month"
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type OrderStatus = 'Pending' | 'Paid' | 'Processing' | 'Shipped' | 'Delivered';

export interface TrackingMilestone {
  status: string;
  location: string;
  timestamp: string;
  description: string;
}

export interface Order {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  destinationCityId?: string;
  destinationCityName?: string;
  destinationProvince?: string;
  items: CartItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  paymentMethod: 'Virtual Account' | 'QRIS';
  paymentDetails: {
    bankCode?: string;
    vaNumber?: string;
    qrData?: string;
    paidAt?: string;
  };
  shippingCourier: 'JNE' | 'POS Indonesia' | 'J&T';
  trackingNumber: string;
  trackingHistory: TrackingMilestone[];
  createdAt: string;
}

export interface SalesMetrics {
  totalRevenue: number;
  totalOrders: number;
  totalItemsSold: number;
  topProducts: { name: string; quantity: number; revenue: number }[];
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  thinking?: string;
  createdAt: string;
}
