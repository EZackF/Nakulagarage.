import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import crypto from 'crypto'; // Untuk membuat nama file unik
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cors from 'cors'; // DITAMBAHKAN: Mengimpor CORS
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { OrderStatus, Product, Order, SalesMetrics } from './src/types.js';
import { calculateSubtotal, getUnitPrice } from './src/lib/pricing.js';
import { PrismaClient } from '@prisma/client';
import multer from 'multer';

// Extend Express Request to include user from JWT middleware
declare global {
  namespace Express {
    interface Request {
      user?: { userId: string; role?: string; [key: string]: any };
    }
  }
}

dotenv.config();

const prisma = new PrismaClient();

export const app = express();

// ==========================================
// SECURITY CONFIGURATIONS (Helmet, CORS, & Rate Limiting)
// ==========================================
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://cdn.jsdelivr.net", "https://unpkg.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      connectSrc: ["'self'", "https://rajaongkir.komerce.id"],
      frameSrc: ["'self'", "https://accounts.google.com"],
    },
  },
}));

// DITAMBAHKAN: Memasang proteksi CORS untuk membatasi akses API hanya dari domain web Anda sendiri
app.use(cors({
  origin: (origin, callback) => {
    const allowedOrigins = [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'https://nakulagarage-wixr-one.vercel.app',
      'https://nakulagarage-wixr.vercel.app',
      'https://nakulagarage-ezackfs-projects.vercel.app',
      'https://nakulagarage-biyopih30-ezackfs-projects.vercel.app',
      'https://nakulagarage-ldqg5b7g0-ezackfs-projects.vercel.app', // ← Tambahkan ini
      'https://nakulagarage-fxpen29vk-ezackfs-projects.vercel.app',
      'https://nakulagarage.com',
      'https://www.nakulagarage.com',
    ];
    // Allow requests with no origin (like mobile apps, curl, etc.)
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
}));

// Global rate limiter untuk membatasi requests spam secara umum
const globalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 menit
  max: 100, // Maksimal 100 request per menit per IP
  message: { error: 'Terlalu banyak permintaan dari IP ini. Silakan coba lagi nanti.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Strict rate limiter for sensitive endpoints (checkout, admin login)
const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 10, // Maksimal 10 request per 15 menit per IP
  message: { error: 'Terlalu banyak percobaan. Silakan coba lagi dalam 15 menit.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', globalLimiter);

// Limiter khusus untuk Login Admin (mencegah brute force)
const loginLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 menit
  max: 5, // Maksimal 5x coba per menit per IP
  message: { error: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 1 menit.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Limiter khusus untuk Autentikasi Pengguna/Customer
const userAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 15, // Maksimal 15 percobaan registrasi/login per 15 menit per IP
  message: { error: 'Terlalu banyak percobaan akses akun. Silakan tunggu beberapa saat.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Limiter khusus untuk RajaOngkir Shipping API (mencegah eksploitasi API key)
const shippingLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 menit
  max: 20, // Maksimal 20 request per menit per IP untuk pencarian kota & ongkir
  message: { error: 'Terlalu banyak permintaan shipping. Silakan tunggu beberapa saat.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// KEAMANAN: Membatasi request body
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '2mb', extended: true }));

// ==========================================
// KONFIGURASI CLOUD STORAGE (Cloudflare R2)
// ==========================================
const r2Client = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID as string,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY as string,
  },
});

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const upload = multer({
  storage: multer.memoryStorage(), // File disimpan sementara di RAM, langsung diteruskan ke R2
  limits: { fileSize: 5 * 1024 * 1024 }, // Maksimal 5MB per file
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      return cb(new Error('Format file harus JPG, PNG, WEBP, atau GIF.'));
    }
    cb(null, true);
  },
});


// ==========================================
// MIDDLEWARE AUTENTIKASI (ADMIN & CUSTOMER)
// ==========================================
const getBearerToken = (req: any): string | null => {
  const header = req.headers['authorization'];
  return typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null;
};

// Returns the session payload only if it is a session token of the given role.
// Password-reset tokens (`purpose`) share JWT_SECRET, so they must never count as sessions.
const verifySession = (token: string | null, role: 'admin' | 'customer'): any | null => {
  if (!token) return null;
  try {
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET as string, { algorithms: ['HS256'] });
    if (decoded.role !== role || decoded.purpose) return null;
    if (role === 'customer' && !decoded.userId) return null;
    return decoded;
  } catch {
    return null;
  }
};

const requireRole = (role: 'admin' | 'customer', missingMessage: string) => (req: any, res: any, next: any) => {
  const token = getBearerToken(req);
  if (!token) return res.status(401).json({ error: missingMessage });
  const session = verifySession(token, role);
  if (!session) return res.status(403).json({ error: 'Sesi habis atau token tidak valid.' });
  req.user = session;
  next();
};

const authenticateAdmin = requireRole('admin', 'Akses ditolak. Token keamanan tidak ditemukan.');
const authenticateUser = requireRole('customer', 'Sesi berakhir, silakan masuk kembali.');
const getOptionalCustomerId = (req: any): string | null => verifySession(getBearerToken(req), 'customer')?.userId ?? null;

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!
));

class OrderInputError extends Error {}

const ORDER_STATUSES: OrderStatus[] = ['Pending', 'Paid', 'Processing', 'Shipped', 'Delivered'];
const PAID_STATUSES: string[] = ['Paid', 'Processing', 'Shipped', 'Delivered'];

// ==========================================
// ENDPOINT UPLOAD GAMBAR (Admin -> Cloudflare R2)
// ==========================================
app.post('/api/upload', authenticateAdmin, upload.single('file'), async (req, res) => {
  try {
    const file = (req as any).file;

    if (!file) {
      return res.status(400).json({ error: 'Tidak ada file yang dikirim.' });
    }

    // Nama file unik: timestamp + random hex, jaga ekstensi asli
    const ext = path.extname(file.originalname) || '.jpg';
    const uniqueName = `products/${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;

    await r2Client.send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: uniqueName,
      Body: file.buffer,
      ContentType: file.mimetype,
    }));

    const publicUrl = `${process.env.R2_PUBLIC_URL}/${uniqueName}`;

    res.status(201).json({ url: publicUrl });
  } catch (error: any) {
    console.error('Error uploading file to R2:', error);

    // Multer melempar error duluan lewat middleware kalau fileFilter/limit gagal,
    // tapi kalau lolos ke sini berarti errornya dari proses upload ke R2
    res.status(500).json({ error: 'Gagal mengupload gambar ke penyimpanan cloud.' });
  }
});

// Tangani error dari multer (fileFilter & limit fileSize) khusus untuk endpoint upload,
// supaya frontend dapat pesan JSON yang rapi, bukan HTML error default Express.
app.use('/api/upload', (err: any, req: any, res: any, next: any) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Ukuran file melebihi batas maksimal 5MB.' });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  if (err) {
    return res.status(400).json({ error: err.message || 'Format file tidak didukung.' });
  }
  next();
});

// ==========================================
// ENDPOINT AUTENTIKASI ADMIN (LOGIN)
// ==========================================
app.post('/api/admin/login', loginLimiter, async (req, res) => {
  const { pin } = req.body;

  if (!pin) {
    return res.status(400).json({ error: 'PIN wajib diisi.' });
  }

  try {
    const adminHash = process.env.ADMIN_PIN_HASH?.trim();
    const jwtSecret = process.env.JWT_SECRET?.trim();
    const cleanPin = String(pin).trim();

    if (!adminHash || !jwtSecret) {
      return res.status(500).json({ error: 'Konfigurasi server belum lengkap.' });
    }

    const isMatch = await bcrypt.compare(cleanPin, adminHash);

    if (!isMatch) {
      return res.status(401).json({ error: 'PIN yang dimasukkan tidak cocok.' });
    }

    const token = jwt.sign({ role: 'admin' }, jwtSecret, { expiresIn: '2h' });

    res.json({ success: true, token, role: 'admin' });
  } catch (error) {
    console.error('Error Admin Login:', error);
    res.status(500).json({ error: 'Terjadi kegagalan proses di server.' });
  }
});

// ==========================================
// BARU: ENDPOINT AUTENTIKASI CUSTOMER (OPSIONAL)
// ==========================================

// 1. Registrasi Akun Customer
app.post('/api/auth/register', userAuthLimiter, async (req, res) => {
  const { email, password, name, phone, address } = req.body;

  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Nama, email, dan password wajib diisi.' });
  }

  // VALIDASI: kekuatan password minimal
  const cleanPassword = String(password);
  if (cleanPassword.length < 8) {
    return res.status(400).json({ error: 'Password minimal 8 karakter.' });
  }
  if (!/[A-Z]/.test(cleanPassword) || !/[a-z]/.test(cleanPassword) || !/[0-9]/.test(cleanPassword)) {
    return res.status(400).json({ error: 'Password harus mengandung huruf besar, huruf kecil, dan angka.' });
  }

  try {
    const cleanEmail = String(email).trim().toLowerCase();
    
    // Cek apakah email sudah terdaftar
    const existingUser = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email ini sudah terdaftar.' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Buat User Baru
    await prisma.user.create({
      data: {
        email: cleanEmail,
        password: hashedPassword,
        name,
        phone: phone || '',
        address: address || '',
      }
    });

    res.status(201).json({ success: true, message: 'Registrasi berhasil! Silakan login.' });
  } catch (error) {
    console.error('Error User Register:', error);
    res.status(500).json({ error: 'Gagal melakukan pendaftaran akun.' });
  }
});

// 2. Login Akun Customer
app.post('/api/auth/login', userAuthLimiter, async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email dan password wajib diisi.' });
  }

  try {
    const cleanEmail = String(email).trim().toLowerCase();

    // Cari User di Database
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user) {
      return res.status(401).json({ error: 'Email atau password salah.' });
    }

    // Verifikasi password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Email atau password salah.' });
    }

    // Buat token JWT untuk sesi customer (Berlaku 7 Hari)
    const token = jwt.sign({ userId: user.id, role: 'customer' }, process.env.JWT_SECRET as string, { expiresIn: '7d' });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        address: user.address
      }
    });
  } catch (error) {
    console.error('Error User Login:', error);
    res.status(500).json({ error: 'Terjadi kegagalan login di server.' });
  }
});

// 3. Ambil data profil aktif (DIPULIHKAN 🏁)
app.get('/api/auth/me', authenticateUser, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });

    if (!user) {
      return res.status(404).json({ error: 'User tidak ditemukan.' });
    }

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      address: user.address,
      city: user.city,
      district: user.district,
      subDistrict: user.subDistrict,
      postalCode: user.postalCode
    });
  } catch (error) {
    console.error('⚠️ DETAIL ERROR DI GET /api/auth/me:', error);
    res.status(403).json({ error: 'Sesi tidak valid.' });
  }
});

// 4. Update data profil customer aktif
app.put('/api/auth/me', authenticateUser, async (req, res) => {
  try {
    const { name, phone, address, city, district, subDistrict, postalCode } = req.body;

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Nama wajib diisi.' });
    }

    // Update data di database MySQL menggunakan Prisma
    const updatedUser = await prisma.user.update({
      where: { id: req.user!.userId },
      data: {
        name: name.trim(),
        phone: phone ? String(phone).trim() : '',
        address: address ? String(address).trim() : '',
        city: city ? String(city).trim() : '',
        district: district ? String(district).trim() : '',
        subDistrict: subDistrict ? String(subDistrict).trim() : '',
        postalCode: postalCode ? String(postalCode).trim() : '',
      }
    });

    // Kembalikan profil terbaru ke frontend
    res.json({
      id: updatedUser.id,
      name: updatedUser.name,
      email: updatedUser.email,
      phone: updatedUser.phone,
      address: updatedUser.address,
      city: updatedUser.city,
      district: updatedUser.district,
      subDistrict: updatedUser.subDistrict,
      postalCode: updatedUser.postalCode
    });
  } catch (error) {
    console.error('⚠️ Error updating user profile:', error);
    res.status(403).json({ error: 'Sesi tidak valid atau gagal memperbarui profil.' });
  }
});

// ==========================================
// API: PRODUCTS
// ==========================================
app.get('/api/products', async (req, res) => {
  try {
    const products = await prisma.product.findMany({ orderBy: { createdAt: 'desc' } });

    const formatted = products.map(p => ({
      ...p,
      images: p.images ? JSON.parse(p.images) : []
    }));

    res.json(formatted);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Gagal memuat daftar produk.' });
  }
});

const VALID_CONDITIONS = ['New', 'Used', 'NOS'];

app.post('/api/products', authenticateAdmin, async (req, res) => {
  const { name, price, description, image, images, category, partNumber, compatibility, stock, weight, length, width, height, condition, discountPercent } = req.body;
  if (!name || !price || !category) {
    return res.status(400).json({ error: 'Name, price, and category are required' });
  }

  // VALIDASI: kondisi barang harus salah satu dari New/Used/NOS
  const cleanCondition = condition && VALID_CONDITIONS.includes(condition) ? condition : 'New';

  // VALIDASI: diskon harus angka 0-100
  const cleanDiscount = Math.min(100, Math.max(0, Number(discountPercent) || 0));

  try {
    const imageList = images && images.length > 0 ? images : [image];

    // VALIDASI: pastikan yang dikirim adalah URL, bukan base64
    for (const img of imageList) {
      if (typeof img !== 'string' || img.startsWith('data:image')) {
        return res.status(400).json({ error: 'Format foto tidak valid. Foto harus diupload dulu lewat /api/upload.' });
      }
    }

    const newProduct = await prisma.product.create({
      data: {
        name,
        price: Number(price),
        description: description || '',
        image: image || imageList[0],
        images: JSON.stringify(imageList),
        category,
        partNumber: partNumber || 'N/A',
        compatibility: compatibility || 'Toyota Classic / Retro',
        stock: Number(stock) || 0,
        weight: Number(weight) || 500,
        length: Number(length) || 0,
        width: Number(width) || 0,
        height: Number(height) || 0,
        condition: cleanCondition,
        discountPercent: cleanDiscount
      }
    });
    res.status(201).json({
      ...newProduct,
      images: imageList
    });
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ error: 'Gagal menambahkan produk ke database.' });
  }
});

app.put('/api/products/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, price, description, image, images, category, partNumber, compatibility, stock, weight, length, width, height, condition, discountPercent } = req.body;

  // VALIDASI: kalau field dikirim, pastikan nilainya valid; kalau tidak dikirim, biarkan undefined (tidak diubah)
  const cleanCondition = condition !== undefined
    ? (VALID_CONDITIONS.includes(condition) ? condition : 'New')
    : undefined;

  const cleanDiscount = discountPercent !== undefined
    ? Math.min(100, Math.max(0, Number(discountPercent) || 0))
    : undefined;

  try {
    const updatedProduct = await prisma.product.update({
      where: { id },
      data: {
        name,
        price: price !== undefined ? Number(price) : undefined,
        description,
        image,
        images: images !== undefined ? JSON.stringify(images) : undefined,
        category,
        partNumber,
        compatibility,
        stock: stock !== undefined ? Number(stock) : undefined,
        weight: weight !== undefined ? Number(weight) : undefined,
        length: length !== undefined ? Number(length) : undefined,
        width: width !== undefined ? Number(width) : undefined,
        height: height !== undefined ? Number(height) : undefined,
        condition: cleanCondition,
        discountPercent: cleanDiscount
      }
    });
    res.json({
      ...updatedProduct,
      images: updatedProduct.images ? JSON.parse(updatedProduct.images) : undefined
    });
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({ error: 'Gagal mengedit produk di database.' });
  }
});

app.delete('/api/products/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.product.delete({ where: { id } });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Gagal menghapus produk.' });
  }
});

// ==========================================
// API: ORDERS
// ==========================================
app.get('/api/orders', authenticateAdmin, async (req, res) => {
  try {
    const dbOrders = await prisma.order.findMany({ orderBy: { createdAt: 'desc' } });
    
    const formattedOrders: Order[] = dbOrders.map(o => ({
      ...o,
      status: o.status as OrderStatus,
      paymentMethod: o.paymentMethod as 'Virtual Account' | 'QRIS',
      shippingCourier: o.shippingCourier as 'JNE' | 'POS Indonesia' | 'J&T',
      items: JSON.parse(o.items),
      paymentDetails: JSON.parse(o.paymentDetails),
      trackingHistory: JSON.parse(o.trackingHistory),
      createdAt: o.createdAt.toISOString()
    }));
    res.json(formattedOrders);
  } catch (e) {
    res.status(500).json({ error: 'Gagal memuat transaksi.' });
  }
});

// GET /api/orders/customer — Riwayat pesanan.
// Customer login: berdasarkan akun. Guest: wajib email + nomor HP yang dipakai saat checkout.
app.get('/api/orders/customer', async (req, res) => {
  try {
    const userId = getOptionalCustomerId(req);
    let where: Record<string, string>;
    if (userId) {
      where = { userId };
    } else {
      const { email, phone } = req.query;
      if (typeof email !== 'string' || !email.includes('@') || typeof phone !== 'string' || !phone.trim()) {
        return res.status(400).json({ error: 'Masukkan email dan nomor HP yang dipakai saat checkout.' });
      }
      where = { customerEmail: email.toLowerCase().trim(), customerPhone: phone.trim() };
    }
    const dbOrders = await prisma.order.findMany({ where, orderBy: { createdAt: 'desc' } });
    const formattedOrders: Order[] = dbOrders.map(o => ({
      ...o,
      status: o.status as OrderStatus,
      paymentMethod: o.paymentMethod as 'Virtual Account' | 'QRIS',
      shippingCourier: o.shippingCourier as 'JNE' | 'POS Indonesia' | 'J&T',
      items: JSON.parse(o.items),
      paymentDetails: JSON.parse(o.paymentDetails),
      trackingHistory: JSON.parse(o.trackingHistory),
      createdAt: o.createdAt.toISOString()
    }));
    res.json(formattedOrders);
  } catch (e) {
    console.error('Error fetching customer orders:', e);
    res.status(500).json({ error: 'Gagal memuat riwayat pesanan' });
  }
});

app.post('/api/orders', strictLimiter, async (req, res) => {
  const { customerName, customerEmail, customerPhone, customerAddress, destination, items, shippingService } = req.body;

  if (typeof customerName !== 'string' || !customerName.trim() || !customerEmail
    || typeof customerAddress !== 'string' || !customerAddress.trim() || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Mohon lengkapi data pemesanan.' });
  }

  // Only product id + quantity are trusted from the client; price, weight and stock come from the DB.
  if (items.length > 50) {
    return res.status(400).json({ error: 'Maksimal 50 jenis barang per pesanan.' });
  }
  const quantities = new Map<string, number>();
  for (const item of items) {
    const id = item?.product?.id;
    const qty = item?.quantity;
    if (typeof id !== 'string' || quantities.has(id) || !Number.isInteger(qty) || qty < 1 || qty > 999) {
      return res.status(400).json({ error: 'Data barang pada pesanan tidak valid.' });
    }
    quantities.set(id, qty);
  }

  // KEAMANAN VALIDASI FORM INPUT SISI SERVER (REGEX)
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phoneRegex = /^[0-9]{10,14}$/;

  const cleanEmail = String(customerEmail || '').trim().toLowerCase();
  const cleanPhone = String(customerPhone || '').trim();

  if (!emailRegex.test(cleanEmail)) {
    return res.status(400).json({ error: 'Format alamat email tidak valid.' });
  }

  if (!phoneRegex.test(cleanPhone)) {
    return res.status(400).json({ error: 'Format nomor HP tidak valid. Harus berupa 10-14 digit angka saja.' });
  }

  try {
    // Token tidak valid/kedaluwarsa → checkout tetap lanjut sebagai guest
    const userId = getOptionalCustomerId(req);

    const ids = [...quantities.keys()];
    const dbProducts = await prisma.product.findMany({ where: { id: { in: ids } } });
    if (dbProducts.length !== ids.length) {
      return res.status(400).json({ error: 'Sebagian produk sudah tidak tersedia. Muat ulang keranjang Anda.' });
    }
    const lines = dbProducts.map(product => ({ product, quantity: quantities.get(product.id)! }));
    const subtotal = calculateSubtotal(lines, !!userId);
    const totalWeight = lines.reduce((sum, l) => sum + l.product.weight * l.quantity, 0);

    // Ongkir dihitung di server: RajaOngkir (JNE) jika tersedia, selain itu flat-rate yang sama dengan frontend.
    let shippingFee = 9000 * Math.ceil(totalWeight / 1000);
    let selectedService: string | null = null;
    let selectedServiceEtd: string | null = null;
    const destinationCityId = req.body.destination_city_id || destination?.cityId || null;
    const apiKey = process.env.RAJAONGKIR_API_KEY;
    if (apiKey && apiKey !== 'your-rajaongkir-api-key' && destinationCityId) {
      try {
        const costs = await fetchShippingCosts(apiKey, String(destinationCityId), totalWeight, 'jne');
        const pick = costs.find(c => c.service === shippingService)
          ?? costs.reduce<ShippingCost | undefined>((a, b) => (!a || b.cost < a.cost ? b : a), undefined);
        if (pick) {
          shippingFee = pick.cost;
          selectedService = pick.service;
          selectedServiceEtd = pick.etd;
        }
      } catch (error: any) {
        console.error('RajaOngkir gagal, memakai ongkir flat-rate:', error.message);
      }
    }

    const paymentDetails: Record<string, any> = {};
    const orderId = 'TRX-' + crypto.randomUUID().slice(0, 8).toUpperCase();

    const initialTracking = [
      {
        status: 'Menunggu Pembayaran',
        location: 'NakulaGarage WhatsApp Order',
        timestamp: new Date().toISOString(),
        description: 'Pesanan berhasil dibuat. Silakan lanjutkan konfirmasi pembayaran melalui WhatsApp.'
      }
    ];

    // Snapshot dari DB (bukan dari client), tanpa gambar agar kolom tidak membengkak
    const orderItems = lines.map(({ product: p, quantity }) => ({
      quantity,
      product: {
        id: p.id,
        name: p.name,
        price: getUnitPrice(p, !!userId),
        originalPrice: p.price,
        discountPercent: p.discountPercent,
        category: p.category,
        partNumber: p.partNumber,
        weight: p.weight
      }
    }));

    // Stok dikurangi secara kondisional di dalam transaksi supaya dua checkout bersamaan tidak oversell.
    const newOrder = await prisma.$transaction(async (tx) => {
      for (const { product, quantity } of lines) {
        const { count } = await tx.product.updateMany({
          where: { id: product.id, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } }
        });
        if (count === 0) throw new OrderInputError(`Stok ${product.name} tidak mencukupi untuk ${quantity} unit.`);
      }
      return tx.order.create({
        data: {
          id: orderId,
          customerName: customerName.trim(),
          customerEmail: cleanEmail,
          customerPhone: cleanPhone,
          customerAddress: customerAddress.trim(),
          destinationCityId: destinationCityId ? String(destinationCityId) : null,
          destinationCityName: req.body.destination_city_name || destination?.cityName || null,
          destinationProvince: req.body.destination_province || destination?.province || null,
          selectedService,
          selectedServiceEtd,
          items: JSON.stringify(orderItems),
          subtotal,
          shippingFee,
          total: subtotal + shippingFee,
          status: 'Pending',
          paymentMethod: 'WhatsApp',
          paymentDetails: JSON.stringify(paymentDetails),
          shippingCourier: 'JNE',
          trackingNumber: '',
          trackingHistory: JSON.stringify(initialTracking),
          userId
        }
      });
    });

    res.status(201).json({
      ...newOrder,
      status: newOrder.status as OrderStatus,
      paymentMethod: newOrder.paymentMethod as 'Virtual Account' | 'QRIS',
      shippingCourier: newOrder.shippingCourier as 'JNE' | 'POS Indonesia' | 'J&T',
      items: orderItems,
      paymentDetails,
      trackingHistory: initialTracking,
      createdAt: newOrder.createdAt.toISOString()
    });

    // ==========================================
    // ORDER CONFIRMATION EMAIL (via Resend)
    // ==========================================
    const orderItemsHtml = orderItems
      .map((item) => `<tr><td style="padding:6px;font-size:13px">${escapeHtml(item.product.name)} (${escapeHtml(item.product.partNumber || 'N/A')})</td><td style="padding:6px;font-size:13px;text-align:center">x${item.quantity}</td><td style="padding:6px;font-size:13px;text-align:right">Rp ${item.product.price.toLocaleString('id-ID')}</td></tr>`)
      .join('');
    const totalItems = orderItems.reduce((s, i) => s + i.quantity, 0);

    const confirmationHtml = `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:520px;margin:auto;background:#fff;border:1px solid #eee;border-radius:12px;overflow:hidden">
  <div style="background:#EB1C24;padding:16px 20px">
    <span style="color:#fff;font-size:18px;font-weight:bold">NakulaGarage</span>
    <span style="color:#fff;font-size:13px;margin-left:8px">• JDM Toyota Spare Parts</span>
  </div>
  <div style="padding:24px">
    <h3 style="margin:0 0 16px 0;color:#1e293b;font-size:17px">Konfirmasi Pesanan</h3>
    <p style="margin:0 0 12px 0;font-size:14px">Halo ${escapeHtml(customerName)},</p>
    <p style="margin:0 0 16px 0;font-size:14px">Pesanan Anda <strong>${orderId}</strong> telah kami terima dan sedang diproses.</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px;margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px">
        <span style="color:#64748b">Total Barang</span>
        <span style="font-weight:bold">${totalItems} item${totalItems > 1 ? 's' : ''}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px">
        <span style="color:#64748b">Subtotal</span>
        <span>Rp ${subtotal.toLocaleString('id-ID')}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px">
        <span style="color:#64748b">Ongkir (JNE)</span>
        <span>Rp ${shippingFee.toLocaleString('id-ID')}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:15px;font-weight:bold;border-top:1px solid #e2e8f0;padding-top:10px;margin-top:10px">
        <span>Total</span>
        <span style="color:#EB1C24">Rp ${(subtotal + shippingFee).toLocaleString('id-ID')}</span>
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <thead><tr><th style="text-align:left;padding:6px;border-bottom:1px solid #eee">Produk</th><th style="text-align:center;padding:6px;border-bottom:1px solid #eee">Qty</th><th style="text-align:right;padding:6px;border-bottom:1px solid #eee">Harga</th></tr></thead>
      <tbody>${orderItemsHtml}</tbody>
    </table>
  </div>
  <div style="background:#f8fafc;padding:14px 20px;font-size:11px;color:#94a3b8;border-top:1px solid #eee">
    &copy; 2026 NakulaGarage — All rights reserved.
  </div>
</div>`;

    await sendEmail(
      cleanEmail,
      `Konfirmasi Pesanan ${orderId} — NakulaGarage`,
      confirmationHtml
    ).catch(err => console.error('Order confirmation email failed:', err?.message || err));
  } catch (error) {
    console.error(error);
    // Respons 201 mungkin sudah terkirim sebelum email gagal dibuat
    if (res.headersSent) return;
    if (error instanceof OrderInputError) return res.status(400).json({ error: error.message });
    res.status(500).json({ error: 'Terjadi kesalahan sistem saat membuat pesanan.' });
  }
});

// DIKUNCI: Simulasi kurir 3PL majukan rute
app.post('/api/orders/:id/simulate-tracking', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) return res.status(404).json({ error: 'Order tidak ditemukan.' });

    const history = JSON.parse(order.trackingHistory);

    if (order.status === 'Pending' || order.status === 'Belum Dibayar') {
      const paymentDetails = order.paymentDetails ? JSON.parse(order.paymentDetails) : {};
      paymentDetails.paidAt = new Date().toISOString();
      history.unshift({
        status: 'Pembayaran Lunas',
        location: 'Admin NakulaGarage',
        timestamp: new Date().toISOString(),
        description: 'Pembayaran telah dikonfirmasi oleh Admin NakulaGarage.'
      });
      const updated = await prisma.order.update({
        where: { id },
        data: {
          status: 'Paid',
          paymentDetails: JSON.stringify(paymentDetails),
          trackingHistory: JSON.stringify(history)
        }
      });
      return res.json({
        success: true,
        message: 'Status berubah menjadi Paid.',
        order: {
          ...updated,
          status: updated.status as OrderStatus,
          paymentMethod: updated.paymentMethod as 'Virtual Account' | 'QRIS',
          shippingCourier: updated.shippingCourier as 'JNE' | 'POS Indonesia' | 'J&T',
          items: JSON.parse(updated.items),
          paymentDetails: JSON.parse(updated.paymentDetails || '{}'),
          trackingHistory: JSON.parse(updated.trackingHistory),
          createdAt: updated.createdAt.toISOString()
        }
      });
    }

    const loc = order.customerAddress.split(',')[1]?.trim() || 'Kota Tujuan';

    if (order.status === 'Paid') {
      history.unshift({
        status: 'Sedang Diproses',
        location: 'Gudang NakulaGarage',
        timestamp: new Date().toISOString(),
        description: 'Suku cadang retro sedang dipacking rapi dengan pelindung benturan ekstra.'
      });
      const updated = await prisma.order.update({
        where: { id },
        data: { status: 'Processing', trackingHistory: JSON.stringify(history) }
      });
      return res.json({ 
        success: true, 
        message: 'Simulasi: Status berubah menjadi Sedang Diproses.', 
        order: { 
          ...updated, 
          status: updated.status as OrderStatus,
          paymentMethod: updated.paymentMethod as 'Virtual Account' | 'QRIS',
          shippingCourier: updated.shippingCourier as 'JNE' | 'POS Indonesia' | 'J&T',
          items: JSON.parse(updated.items), 
          paymentDetails: JSON.parse(updated.paymentDetails),
          trackingHistory: JSON.parse(updated.trackingHistory),
          createdAt: updated.createdAt.toISOString()
        } 
      });
    }

    if (order.status === 'Processing') {
      const randomPrefix = order.shippingCourier === 'JNE' ? 'JNE-' : order.shippingCourier === 'J&T' ? 'JNT-' : 'POS-';
      const trackingNum = randomPrefix + Math.floor(10000000 + Math.random() * 90000000);
      history.unshift({
        status: 'Dikirim',
        location: 'NakulaGarage Warehouse',
        timestamp: new Date().toISOString(),
        description: `Paket telah diserahkan ke kurir ${order.shippingCourier} dengan Nomor Resi: ${trackingNum}`
      });
      const updated = await prisma.order.update({
        where: { id },
        data: { status: 'Shipped', trackingNumber: trackingNum, trackingHistory: JSON.stringify(history) }
      });
      return res.json({ 
        success: true, 
        message: 'Simulasi: Suku cadang diserahkan ke kurir.', 
        order: { 
          ...updated, 
          status: updated.status as OrderStatus,
          paymentMethod: updated.paymentMethod as 'Virtual Account' | 'QRIS',
          shippingCourier: updated.shippingCourier as 'JNE' | 'POS Indonesia' | 'J&T',
          items: JSON.parse(updated.items), 
          paymentDetails: JSON.parse(updated.paymentDetails),
          trackingHistory: JSON.parse(updated.trackingHistory),
          createdAt: updated.createdAt.toISOString()
        } 
      });
    }

    if (order.status === 'Shipped') {
      const steps = [
        { status: 'Tiba di Sortir', location: 'Transit Hub Jakarta', desc: `Paket sedang diproses di hub transit ${order.shippingCourier} Jakarta.` },
        { status: 'Dalam Perjalanan', location: `Hub Logistik ${loc}`, desc: `Paket dalam perjalanan menuju kota tujuan (${loc}).` },
        { status: 'Kurir Mengantar', location: `Hub Lokal ${loc}`, desc: `Kurir ${order.shippingCourier} sedang mengantar barang retro Anda ke alamat penerima.` },
        { status: 'Paket Diterima', location: order.customerAddress.split(',')[0]?.trim() || 'Alamat Tujuan', desc: `Suku cadang retro Toyota telah diterima dengan selamat oleh ${order.customerName}. Terima kasih telah merestorasi bersama NakulaGarage!` }
      ];

      const existingStatuses = history.map((h: any) => h.status);
      let nextStatus = '';

      if (!existingStatuses.includes('Tiba di Sortir')) {
        history.unshift({ status: 'Tiba di Sortir', location: steps[0].location, timestamp: new Date().toISOString(), description: steps[0].desc });
      } else if (!existingStatuses.includes('Dalam Perjalanan')) {
        history.unshift({ status: 'Dalam Perjalanan', location: steps[1].location, timestamp: new Date().toISOString(), description: steps[1].desc });
      } else if (!existingStatuses.includes('Kurir Mengantar')) {
        history.unshift({ status: 'Kurir Mengantar', location: steps[2].location, timestamp: new Date().toISOString(), description: steps[2].desc });
      } else if (!existingStatuses.includes('Paket Diterima')) {
        nextStatus = 'Delivered';
        history.unshift({ status: 'Paket Diterima', location: steps[3].location, timestamp: new Date().toISOString(), description: steps[3].desc });
      }

      const updated = await prisma.order.update({
        where: { id },
        data: {
          status: nextStatus === 'Delivered' ? 'Delivered' : undefined,
          trackingHistory: JSON.stringify(history)
        }
      });

      return res.json({ 
        success: true, 
        message: 'Simulasi: Perjalanan kurir berlanjut.', 
        order: { 
          ...updated, 
          status: updated.status as OrderStatus,
          paymentMethod: updated.paymentMethod as 'Virtual Account' | 'QRIS',
          shippingCourier: updated.shippingCourier as 'JNE' | 'POS Indonesia' | 'J&T',
          items: JSON.parse(updated.items), 
          paymentDetails: JSON.parse(updated.paymentDetails),
          trackingHistory: JSON.parse(updated.trackingHistory),
          createdAt: updated.createdAt.toISOString()
        } 
      });
    }

    res.json({ 
      success: true, 
      message: 'Suku cadang retro telah sampai di tujuan.', 
      order: { 
        ...order, 
        status: order.status as OrderStatus,
        paymentMethod: order.paymentMethod as 'Virtual Account' | 'QRIS',
        shippingCourier: order.shippingCourier as 'JNE' | 'POS Indonesia' | 'J&T',
        items: JSON.parse(order.items), 
        paymentDetails: JSON.parse(order.paymentDetails),
        trackingHistory: JSON.parse(order.trackingHistory),
        createdAt: order.createdAt.toISOString()
      } 
    });
  } catch (error) {
    res.status(500).json({ error: 'Gagal memproses simulasi pelacakan.' });
  }
});

// DIKUNCI: Pembaruan status pesanan manual oleh admin (termasuk input resi manual)
app.post('/api/orders/:id/update-status', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { status, description, location } = req.body;
  const trackingNumber = typeof req.body.trackingNumber === 'string' ? req.body.trackingNumber : '';

  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status tidak valid. Pilih salah satu: ${ORDER_STATUSES.join(', ')}.` });
  }

  try {
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) return res.status(404).json({ error: 'Order tidak ditemukan.' });

    const history = JSON.parse(order.trackingHistory);
    let finalTrackingNumber = order.trackingNumber;

    // 1. Gunakan nomor resi yang dikirim admin (input manual) jika ada
    if (trackingNumber && trackingNumber.trim()) {
      finalTrackingNumber = String(trackingNumber).trim();
    }
    // 2. Jika status Shipped dan belum ada resi, generate otomatis
    else if (status === 'Shipped' && !finalTrackingNumber) {
      const randomPrefix = order.shippingCourier === 'JNE' ? 'JNE-' : order.shippingCourier === 'J&T' ? 'JNT-' : 'POS-';
      finalTrackingNumber = randomPrefix + Math.floor(10000000 + Math.random() * 90000000);
    }

    history.unshift({
      status: status === 'Paid' ? 'Pembayaran Lunas' : status === 'Processing' ? 'Sedang Diproses' : status === 'Shipped' ? 'Paket Dikirim' : status === 'Delivered' ? 'Paket Diterima' : status,
      location: location || 'Warehouse NakulaGarage',
      timestamp: new Date().toISOString(),
      description: description || `Status pesanan diperbarui menjadi ${status} oleh Admin NakulaGarage.`
    });

    // Jika admin memasukkan resi manual, catat di tracking history
    if (trackingNumber && trackingNumber.trim() && !description) {
      history[0].description = `Nomor Resi: ${String(trackingNumber).trim()} — paket telah dikirim via ${order.shippingCourier}.`;
    }

    const updated = await prisma.order.update({
      where: { id },
      data: {
        status: status as OrderStatus,
        trackingNumber: finalTrackingNumber,
        trackingHistory: JSON.stringify(history)
      }
    });

    res.json({
      ...updated,
      status: updated.status as OrderStatus,
      paymentMethod: updated.paymentMethod as 'Virtual Account' | 'QRIS',
      shippingCourier: updated.shippingCourier as 'JNE' | 'POS Indonesia' | 'J&T',
      items: JSON.parse(updated.items),
      paymentDetails: JSON.parse(updated.paymentDetails),
      trackingHistory: JSON.parse(updated.trackingHistory),
      createdAt: updated.createdAt.toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Gagal memperbarui status.' });
  }
});

// DIKUNCI: Metrik penjualan untuk dasbor admin
app.get('/api/metrics', authenticateAdmin, async (req, res) => {
  try {
    const dbOrders = await prisma.order.findMany();
    const completedOrders = dbOrders.filter(o => PAID_STATUSES.includes(o.status));
    const totalRevenue = completedOrders.reduce((sum, o) => sum + o.subtotal, 0);
    const totalOrders = dbOrders.length;

    // Parsing data item dari string JSON
    const parsedOrders = completedOrders.map(o => ({
      ...o,
      items: JSON.parse(o.items)
    }));

    const totalItemsSold = parsedOrders.reduce((sum, o) => sum + o.items.reduce((itemSum: number, item: any) => itemSum + item.quantity, 0), 0);

    const productSalesMap: Record<string, { quantity: number; revenue: number }> = {};
    parsedOrders.forEach(o => {
      o.items.forEach((item: any) => {
        // Pesanan lama bisa tidak menyimpan nama/harga produk
        const name = item.product?.name || 'Produk tanpa nama';
        if (!productSalesMap[name]) {
          productSalesMap[name] = { quantity: 0, revenue: 0 };
        }
        productSalesMap[name].quantity += item.quantity;
        productSalesMap[name].revenue += (item.product?.price ?? 0) * item.quantity;
      });
    });

    const topProducts = Object.entries(productSalesMap).map(([name, data]) => ({
      name,
      quantity: data.quantity,
      revenue: data.revenue
    })).sort((a, b) => b.revenue - a.revenue);

    const metrics: SalesMetrics = {
      totalRevenue,
      totalOrders,
      totalItemsSold,
      topProducts
    };

    res.json(metrics);
  } catch (error) {
    res.status(500).json({ error: 'Gagal mengambil data metrik.' });
  }
});

// NEW: Sales chart data endpoint for Recharts
app.get('/api/admin/sales-chart', authenticateAdmin, async (req, res) => {
  try {
    const dbOrders = await prisma.order.findMany({
      orderBy: { createdAt: 'asc' }
    });
    const completedOrders = dbOrders.filter(o => PAID_STATUSES.includes(o.status));

    // Parse orders with items
    const parsedOrders = completedOrders.map(o => ({
      ...o,
      createdAt: new Date(o.createdAt),
      items: JSON.parse(o.items)
    }));

    // Helper to group by time period
    const groupByPeriod = (orders: any[], getKey: (d: Date) => string, periods: string[]) => {
      const map = new Map<string, { revenue: number; orders: number }>();
      periods.forEach(p => map.set(p, { revenue: 0, orders: 0 }));
      
      orders.forEach(o => {
        const key = getKey(o.createdAt);
        if (map.has(key)) {
          map.get(key)!.revenue += o.subtotal;
          map.get(key)!.orders += 1;
        }
      });
      
      return Array.from(map.entries()).map(([name, data]) => ({ name, ...data }));
    };

    // WEEKLY: Last 7 days
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekLabels: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      weekLabels.push(d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }));
    }
    const weekly = groupByPeriod(parsedOrders, d => d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }), weekLabels);

    // MONTHLY: Last 12 months
    const monthLabels: string[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      monthLabels.push(d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' }));
    }
    const monthly = groupByPeriod(parsedOrders, d => d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' }), monthLabels);

    // YEARLY: Last 5 years
    const currentYear = today.getFullYear();
    const yearLabels: string[] = [];
    for (let i = 4; i >= 0; i--) {
      yearLabels.push(String(currentYear - i));
    }
    const yearly = groupByPeriod(parsedOrders, d => String(d.getFullYear()), yearLabels);

    res.json({ weekly, monthly, yearly });
  } catch (error) {
    console.error('Error fetching sales chart data:', error);
    res.status(500).json({ error: 'Gagal mengambil data chart penjualan.' });
  }
});

// =========================================
// API: RAJAONGKIR SHIPPING INTEGRATION (Komerce V2)
// =========================================

// GET /api/shipping/cities — Search cities via RajaOngkir V2
app.get('/api/shipping/cities', shippingLimiter, async (req, res) => {
  const { search } = req.query;
  const apiKey = process.env.RAJAONGKIR_API_KEY;

  if (!apiKey || apiKey === 'your-rajaongkir-api-key') {
    return res.status(503).json({ error: 'RajaOngkir API belum dikonfigurasi. Silakan set RAJAONGKIR_API_KEY di .env' });
  }

  if (!search || typeof search !== 'string') {
    return res.status(400).json({ error: 'Parameter "search" wajib diisi.' });
  }

  try {
    const response = await fetch(
      `https://rajaongkir.komerce.id/api/v1/destination/domestic-destination?origin_id=${encodeURIComponent(process.env.RAJAONGKIR_ORIGIN_CITY_ID || '14')}&search=${encodeURIComponent(search)}&limit=10`,
      { 
        headers: { 'key': apiKey },
        signal: AbortSignal.timeout(10000) 
      }
    );
    const data = await response.json() as any;

    // RajaOngkir V2 format: data.meta.code & data.data
    const statusCode = data.meta?.code;
    if (statusCode && statusCode !== 200) {
      return res.status(502).json({ error: 'Gagal mengambil data kota dari RajaOngkir.' });
    }

    const results = (data.data || []) as any[];
    const cities = results.map((c: any) => ({
      id: c.id,
      city_name: c.city_name || c.name,
      province: c.province_name || c.province,
      type: 'city',
      postal_code: c.zip_code || ''
    }));

    res.json(cities);
  } catch (error: any) {
    console.error('Error fetching cities:', error.message);
    res.status(500).json({ error: 'Gagal menghubungi RajaOngkir API.' });
  }
});

type ShippingCost = { service: string; description: string; cost: number; etd: string };

async function fetchShippingCosts(apiKey: string, destination: string, weight: number, courier: string): Promise<ShippingCost[]> {
  const response = await fetch('https://rajaongkir.komerce.id/api/v1/calculate/domestic-cost', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'key': apiKey },
    body: new URLSearchParams({
      origin: process.env.RAJAONGKIR_ORIGIN_CITY_ID || '501',
      origin_type: 'city',
      destination,
      destination_type: 'city',
      weight: String(weight),
      courier
    }),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json() as any;
  if (data.meta?.code && data.meta.code !== 200) {
    throw new Error(`RajaOngkir error ${data.meta.code}`);
  }
  // V2 format: data is array of {service, description, cost, etd}
  return (data.data || []).map((c: any) => ({
    service: c.service,
    description: c.description,
    cost: c.cost || 0,
    etd: c.etd || '-'
  }));
}

// POST /api/shipping/calculate — Calculate shipping cost via RajaOngkir
app.post('/api/shipping/calculate', shippingLimiter, async (req, res) => {
  const { destination, weight, courier } = req.body;
  const apiKey = process.env.RAJAONGKIR_API_KEY;

  if (!apiKey || apiKey === 'your-rajaongkir-api-key') {
    return res.status(503).json({ error: 'RajaOngkir API belum dikonfigurasi. Silakan set RAJAONGKIR_API_KEY di .env' });
  }

  if (!destination || !weight || !courier) {
    return res.status(400).json({ error: 'Field "destination", "weight", dan "courier" wajib diisi.' });
  }

  // Normalize courier values for RajaOngkir API (lowercase)
  const courierMap: Record<string, string> = {
    'JNE': 'jne',
    'J&T': 'jne', // Will be handled below
    'POS': 'pos',
    'jne': 'jne',
    'j&t': 'jne', // RajaOngkir uses jne for J&T on starter plan
    'pos': 'pos'
  };

  // RajaOngkir Starter API only supports 'jne', 'tiki', 'pos'
  // J&T is not available on the Starter plan, so we use 'jne' as fallback
  const courierKey = courier === 'J&T' ? 'jne' : (courierMap[courier] || courier).toLowerCase();

  try {
    res.json(await fetchShippingCosts(apiKey, String(destination), Number(weight), courierKey));
  } catch (error: any) {
    console.error('Error calculating shipping cost:', error.message);
    res.status(502).json({ error: 'Gagal menghitung ongkos kirim dari RajaOngkir.' });
  }
});

// ==========================================
// EMAIL SERVICE (Resend) — for forgot-password & order notifications
// ==========================================
// Fallback mailer stub: jika RESEND_API_KEY tidak dikonfigurasi, email
// "dikirim" hanya dicatat di log (agar flow tetap bisa diuji secara lokal).
let resendClient: any = null;
let resendInitPromise: Promise<void> | null = null;

function initResend(): Promise<void> {
  if (!process.env.RESEND_API_KEY) return Promise.resolve();
  if (resendInitPromise) return resendInitPromise;
  resendInitPromise = (async () => {
    try {
      const { Resend } = await import('resend');
      resendClient = new Resend(process.env.RESEND_API_KEY);
    } catch (error) {
      console.warn('Failed to initialize Resend client:', error);
    }
  })();
  return resendInitPromise;
}

async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  if (process.env.RESEND_API_KEY) {
    await initResend();
    if (resendClient) {
      try {
        await resendClient.emails.send({
          from: process.env.EMAIL_FROM || 'NakulaGarage <onboarding@resend.dev>',
          to,
          subject,
          html,
        });
        return true;
      } catch (error: any) {
        console.error('Resend send failed:', error?.message || error);
        return false;
      }
    }
  }
  console.log(`[mail:stub] To=${to} Subject="${subject}" Body=${html.slice(0, 120)}...`);
  return true;
}

// POST /api/auth/forgot-password — Kirim link reset password
app.post('/api/auth/forgot-password', strictLimiter, async (req, res) => {
  const { email } = req.body;
  if (typeof email !== 'string' || !email.trim()) {
    return res.status(400).json({ error: 'Email wajib diisi.' });
  }
  try {
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user) {
      // JANGAN bocorkan apakah email terdaftar (anti user enumeration)
      return res.json({ message: 'Jika email terdaftar, link reset telah dikirim.' });
    }
    const resetToken = jwt.sign(
      { userId: user.id, purpose: 'password-reset' },
      process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET must be set in .env'); })(),
      { expiresIn: '1h' }
    );

    const baseUrl = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
    const resetLink = `${baseUrl}/reset-password?token=${resetToken}`;

    const sent = await sendEmail(
      user.email,
      'Reset Password NakulaGarage',
      `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #eee;border-radius:12px">
        <h2 style="color:#EB1C24;margin-top:0">NakulaGarage</h2>
        <p>Halo ${escapeHtml(user.name || 'pengguna')},</p>
        <p>Kami menerima permintaan reset password untuk akun NakulaGarage Anda.</p>
        <p>Klik tombol di bawah untuk membuat password baru (berlaku 1 jam):</p>
        <p style="text-align:center;margin:28px 0">
          <a href="${resetLink}" style="background:#EB1C24;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Reset Password</a>
        </p>
        <p style="font-size:13px;color:#666">Jika tombol tidak berfungsi, salin tautan ini:<br/><span style="word-break:break-all">${resetLink}</span></p>
        <p style="font-size:12px;color:#999">Abaikan email ini jika Anda tidak meminta reset password.</p>
      </div>`
    );

    if (!sent) {
      return res.status(502).json({ error: 'Gagal mengirim email reset. Coba lagi nanti.' });
    }

    // Mode dev lokal tanpa RESEND_API_KEY: link ikut di response agar flow bisa diuji.
    // Production: link HANYA lewat email, apa pun konfigurasinya.
    if (!process.env.RESEND_API_KEY) {
      if (process.env.NODE_ENV !== 'production') {
        return res.json({ message: 'Link reset password telah dikirim ke email Anda.', resetLink });
      }
      console.warn('RESEND_API_KEY belum diset di production: email reset password tidak terkirim.');
    }
    res.json({ message: 'Link reset password telah dikirim ke email Anda.' });
  } catch (error: any) {
    console.error('Error forgot password:', error.message);
    res.status(500).json({ error: 'Gagal memproses permintaan reset password.' });
  }
});


// POST /api/auth/reset-password — Set password baru dengan token valid
app.post('/api/auth/reset-password', strictLimiter, async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) {
    return res.status(400).json({ error: 'Token dan password baru wajib diisi.' });
  }
  if (String(password).length < 8) {
    return res.status(400).json({ error: 'Password minimal 8 karakter.' });
  }
  if (!/[A-Z]/.test(String(password)) || !/[a-z]/.test(String(password)) || !/[0-9]/.test(String(password))) {
    return res.status(400).json({ error: 'Password harus mengandung huruf besar, huruf kecil, dan angka.' });
  }
  try {
    let payload: any;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET || '', { algorithms: ['HS256'] });
    } catch {
      return res.status(400).json({ error: 'Link reset tidak valid atau sudah kedaluwarsa. Minta link baru.' });
    }
    if (!payload || payload.purpose !== 'password-reset' || !payload.userId) {
      return res.status(400).json({ error: 'Token reset tidak valid.' });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    await prisma.user.update({
      where: { id: payload.userId },
      data: { password: hashedPassword },
    });

    res.json({ message: 'Password berhasil diubah. Silakan masuk dengan password baru.' });
  } catch (error: any) {
    console.error('Error reset password:', error.message);
    res.status(500).json({ error: 'Gagal mereset password.' });
  }
});
