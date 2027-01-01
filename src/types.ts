export type ProductCondition = 'New' | 'Used' | 'NOS';

export interface Product {
  id: string;
  slug?: string | null;
  /** Internal admin-only inventory code — never expose to storefront buyers. */
  sku?: string | null;
  name: string;
  price: number;
  description: string;
  image: string;
  images?: string[];
  category: string;
  partNumber: string;
  compatibility: string;
  fitmentYears?: string | null;
  fitmentVariant?: string | null;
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

export type OrderStatus = 'Pending' | 'Paid' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled' | 'Expired';

export interface TrackingMilestone {
  status: string;
  location: string;
  timestamp: string;
  description: string;
}

export type MidtransChannel =
  | 'other_qris'
  | 'bca_va'
  | 'bni_va'
  | 'bri_va'
  | 'echannel'
  | 'permata_va'
  | 'credit_card';

export interface PaymentLink {
  id: string;
  channel: MidtransChannel;
  environment: 'sandbox' | 'production';
  expiresAt: string;
  url?: string;
}

export interface Order {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  destinationCityId?: string | null;
  destinationCityName?: string | null;
  destinationProvince?: string | null;
  selectedService?: string | null;
  selectedServiceEtd?: string | null;
  items: CartItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  paymentDueAt?: string | null;
  paymentToken?: string;
  paymentMethod: 'Virtual Account' | 'QRIS' | 'Credit Card' | 'WhatsApp'; // Older invoices retain their original method.
  paymentDetails: {
    bankCode?: string;
    vaNumber?: string;
    qrData?: string;
    paidAt?: string;
    midtrans?: PaymentLink;
    purchaseId?: string;
  };
  shippingCourier: 'JNE' | 'POS Indonesia' | 'J&T' | 'SiCepat' | 'Lion Parcel' | 'TIKI';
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

export interface ProductReview {
  id: string;
  rating: number;
  title?: string | null;
  content: string;
  isVerified: boolean;
  authorName: string;
  createdAt: string;
}

export interface PartRequest {
  id: string;
  partName: string;
  brand: string;
  model: string;
  notes?: string | null;
  contactInfo: string;
  status: 'pending' | 'planned' | 'in stock' | 'discontinued';
  createdAt: string;
  updatedAt: string;
}

export type CsvImportMode = 'upsert' | 'stock_price';

export interface CsvImportRowPreview {
  rowNumber: number;
  action: 'create' | 'update' | 'error';
  id?: string;
  sku?: string | null;
  partNumber?: string;
  name?: string;
  price?: number;
  previousPrice?: number;
  stock?: number;
  previousStock?: number;
  discountPercent?: number;
  message: string;
  errors?: string[];
}

export interface CsvImportPreviewResponse {
  dryRun: true;
  mode: CsvImportMode;
  unknownHeaders: string[];
  summary: {
    totalRows: number;
    validRows: number;
    createCount: number;
    updateCount: number;
    errorCount: number;
  };
  rows: CsvImportRowPreview[];
}

export interface CsvImportCommitResponse {
  dryRun: false;
  logId: string;
  status: 'COMPLETED' | 'FAILED';
  mode: CsvImportMode;
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  successRows: number;
  failedRows: number;
  errors: Array<{
    rowNumber: number;
    sku?: string | null;
    message: string;
  }>;
}

export interface CsvImportLogEntry {
  id: string;
  filename: string;
  status: string;
  totalRows: number;
  successRows: number;
  failedRows: number;
  errors: Array<{
    rowNumber?: number;
    sku?: string | null;
    message: string;
  }>;
  createdAt: string;
  completedAt: string | null;
}
