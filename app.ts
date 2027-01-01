import { sendEmail } from './send-email.js';
import { customerLogin, clearCustomerCookie, sessionHash } from './customer-session.js';
import { betterAuthPilot, handleBetterAuth, prisma, socialProviders } from './better-auth-pilot.js';
import { fromNodeHeaders } from 'better-auth/node';
import { catalogPage, clearCategoryCache, formatAdminProduct, formatProduct, suggestCatalog, type CatalogSort } from './catalog-page.js';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { SAFE_MEDIA_FILENAME, toStorefrontImageUrl } from './src/lib/media-url.js';
import crypto from 'crypto'; // Untuk membuat nama file unik
import { isIP } from 'node:net';
import express from 'express';
import path from 'path';
import { installNotFoundHandler, installStorefrontSeo } from './storefront-seo.js';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cors from 'cors'; // DITAMBAHKAN: Mengimpor CORS
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { OrderStatus, Order, SalesMetrics, type CsvImportMode, type CsvImportRowPreview } from './src/types.js';
import {
  MAX_CSV_BYTES,
  hasRealPartNumber,
  isValidCsvImageUrl,
  normalizeCsvCategory,
  normalizeCsvCondition,
  parseCsvInteger,
  parseCsvText,
} from './src/lib/product-csv.js';
import { calculateSubtotal, getUnitPrice } from './src/lib/pricing.js';
import { isValidInternationalPhone, isValidPhone, normalizeInternationalPhone, normalizePhone } from './src/lib/phone.js';
import {
  buildInternationalQuoteLinks,
  calculateInternationalPackageMetrics,
  findRestrictedExportItems,
  resolveInternationalCarrier,
  resolveInternationalCountry,
  sanitizeQuoteField,
} from './src/lib/international-shipping.js';
import { COURIER_LABELS, DEFAULT_MULTI_COURIER, normalizeShippingCosts, resolveCourierCode, resolveCourierQuery, type CourierLabel, type ShippingOption } from './src/lib/shipping.js';
import { slugifyProduct } from './src/lib/product-url.js';
import { formatPaymentDeadline, qrisLinkCutoff } from './src/lib/orders.js';
import {
  allowedMidtransChannels,
  channelMaxAmount,
  createPaymentLink,
  getPaymentLink,
  isSupportedMidtransChannel,
  matchesPurchasePaymentMethod,
  matchesWebhookPaymentType,
  maxCheckoutTotalForChannels,
  midtransChannelLabel,
  midtransConfig,
  orderPaymentMethodForChannel,
  readPaymentDetails,
  signedNotification,
  visiblePaymentDetails,
} from './src/lib/midtrans.js';
import { localCities } from './src/data/indonesia-cities.js';
import { Prisma, PrismaClient, type Order as DbOrder } from '@prisma/client';
import multer from 'multer';
import vercel from './vercel.json' with { type: 'json' };

// Extend Express Request to include user from JWT middleware
declare global {
  namespace Express {
    interface Request {
      user?: { userId: string; role?: string; [key: string]: any };
    }
  }
}

dotenv.config();

export const app = express();

// ==========================================
// SECURITY CONFIGURATIONS (Helmet, CORS, & Rate Limiting)
// ==========================================
export const productionCsp = vercel.routes.find(route => route.headers?.['Content-Security-Policy'])!.headers!['Content-Security-Policy'];
app.use(helmet({ contentSecurityPolicy: false, frameguard: { action: 'deny' } }));
app.use((_req, res, next) => {
  res.set('Content-Security-Policy', app.get('contentSecurityPolicy') ?? productionCsp);
  next();
});

// The storefront and API share the deployment host, including on preview URLs.
app.use(cors((req, callback) => {
  const origin = req.get('origin');
  const host = req.get('host');
  const sameOrigin = origin === `https://${host}` || (isLocalAdminRequest(req) && origin === `http://${host}`);
  callback(null, { origin: !!origin && sameOrigin, credentials: true });
}));

const clientIp = (req: express.Request) => {
  const ip = process.env.VERCEL === '1'
    ? req.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
    : req.socket.remoteAddress;
  return ip && isIP(ip) ? ipKeyGenerator(ip) : 'unknown';
};

// Global rate limiter untuk membatasi requests spam secara umum
const globalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 menit
  max: 100, // Maksimal 100 request per menit per IP
  keyGenerator: clientIp,
  skip: (req) => req.method === 'GET' && req.path.startsWith('/media/'),
  message: { error: 'Terlalu banyak permintaan dari IP ini. Silakan coba lagi nanti.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const mediaLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  keyGenerator: clientIp,
  standardHeaders: true,
  legacyHeaders: false,
});

// Strict rate limiter for checkout and email links.
const strictLimiter: express.RequestHandler = (req, res, next) => sharedLimit(req, res, next, 'strict', 10);
app.use('/api', globalLimiter);
app.use(['/api/orders', '/api/auth', '/api/better-auth', '/api/webhooks'], (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Limiter khusus untuk Autentikasi Pengguna/Customer
const userAuthLimiter: express.RequestHandler = (req, res, next) => sharedLimit(req, res, next, 'customer', 15);

// Limiter khusus untuk RajaOngkir Shipping API (mencegah eksploitasi API key)
const shippingLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 menit
  max: 20, // Maksimal 20 request per menit per IP untuk pencarian kota & ongkir
  keyGenerator: clientIp,
  message: { error: 'Terlalu banyak permintaan shipping. Silakan tunggu beberapa saat.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const betterAuthRateLimit: express.RequestHandler = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const normalizedPath = req.path.toLowerCase().replace(/\/+$/, '');
  if (req.method === 'POST' && normalizedPath === '/api/better-auth/send-verification-email') {
    const reference = crypto.randomUUID();
    res.set('X-Verification-Reference', reference);
    if (!process.env.RESEND_API_KEY?.trim()) {
      console.error('Verification email unavailable.', { reference, reason: 'missing_api_key' });
      return res.status(503).json({ error: 'Layanan email sedang tidak tersedia.' });
    }
    return strictLimiter(req, res, next);
  }
  if (req.method === 'POST' && (/^\/api\/better-auth\/(?:sign-in|sign-up)\//.test(normalizedPath) || normalizedPath === '/api/better-auth/link-social')) {
    return userAuthLimiter(req, res, next);
  }
  next();
};
app.all('/api/better-auth/*', betterAuthRateLimit, handleBetterAuth);
app.get('/api/auth/social/config', (_req, res) => {
  res.json({ providers: Object.keys(socialProviders) });
});
app.get('/api/auth/google/config', (_req, res) => {
  res.json({ enabled: Boolean(socialProviders.google) });
});
app.all([
  '/api/auth/google/start',
  '/api/auth/google/callback',
  '/api/auth/google/finish',
], (_req, res) => res.status(410).json({ error: 'Login Google sekarang ditangani oleh Better Auth.' }));

// KEAMANAN: Membatasi request body (CSV impor dibatasi 3MB JSON agar payload CSV 2MB + escaping tetap valid sebelum cek MAX_CSV_BYTES)
app.use('/api/admin/products/import-csv', express.json({ limit: '3mb' }));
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
const EXT_TO_IMAGE_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

// Same-origin media proxy for Cloudflare R2 product photos (avoids Indonesian ISP DNS blocks on *.r2.dev).
app.get('/api/media/products/:filename', mediaLimiter, async (req, res) => {
  const filename = typeof req.params.filename === 'string' ? req.params.filename : '';
  if (!SAFE_MEDIA_FILENAME.test(filename)) {
    return res.sendStatus(400);
  }
  if (!process.env.R2_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY || !process.env.R2_BUCKET_NAME) {
    return res.sendStatus(503);
  }
  try {
    const obj = await r2Client.send(new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: `products/${filename}`,
    }));
    if (!obj.Body) return res.sendStatus(404);
    const bytes = await obj.Body.transformToByteArray();
    const ext = path.extname(filename).toLowerCase();
    const contentType = obj.ContentType && ALLOWED_IMAGE_TYPES.includes(obj.ContentType)
      ? obj.ContentType
      : (EXT_TO_IMAGE_MIME[ext] || 'application/octet-stream');
    res.set({
      'Content-Type': contentType,
      'Content-Length': String(bytes.byteLength),
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      ...(obj.ETag ? { ETag: obj.ETag } : {}),
    });
    return res.send(Buffer.from(bytes));
  } catch (error: any) {
    const status = error?.$metadata?.httpStatusCode;
    if (error?.name === 'NoSuchKey' || error?.name === 'NotFound' || status === 404) {
      return res.sendStatus(404);
    }
    console.error('Error proxying R2 media:', error?.message || error);
    return res.sendStatus(502);
  }
});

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
const readCustomerSession: express.RequestHandler = async (req, res, next) => {
  const tokenHash = sessionHash(req);
  try {
    const authSession = await betterAuthPilot.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (authSession?.user?.id) {
      if (!authSession.user.emailVerified) {
        return res.status(403).json({ error: 'Verifikasi email sebelum melanjutkan.' });
      }
      req.user = { userId: authSession.user.id, role: 'customer' };
      return next();
    }
    if (!tokenHash) {
      if (req.get('Authorization')) return res.status(403).json({ error: 'Silakan masuk kembali.' });
      if (!req.get('cookie')?.match(/(?:^|;\s*)ng_customer_session=/)) return next();
    }
    const session = tokenHash && await prisma.customerSession.findUnique({
      where: { tokenHash, expiresAt: { gt: new Date() }, user: { emailVerified: true } },
      select: { userId: true }
    });
    if (!session) {
      clearCustomerCookie(res);
      return res.status(401).json({ error: 'Sesi berakhir, silakan masuk kembali.' });
    }
    req.user = { userId: session.userId, role: 'customer' };
    next();
  } catch {
    res.status(503).json({ error: 'Sesi pelanggan belum dapat diperiksa.' });
  }
};

const authenticateUser: express.RequestHandler = (req, res, next) => {
  readCustomerSession(req, res, (err?: unknown) => {
    if (err) return next(err);
    if (!req.user) return res.status(401).json({ error: 'Silakan masuk kembali.' });
    next();
  });
};

const ADMIN_COOKIE = 'ng_admin_session';
const ADMIN_SESSION_MS = 2 * 60 * 60 * 1000;
const ADMIN_LOGIN_LIMIT = 5;


const sharedLimit = async (req: express.Request, res: express.Response, next: express.NextFunction, scope: string, limit: number) => {
  const identity = clientIp(req);
  const bucket = scope === 'admin' ? identity : crypto.createHash('sha256').update(`${scope}:${identity}`).digest('hex');
  try {
    const attempt = await prisma.$transaction(async tx => {
      await tx.$executeRaw`
        INSERT INTO AdminLoginLimit (bucket, attempts, expiresAt)
        VALUES (${bucket}, 1, CAST(TIMESTAMPADD(MINUTE, 15, UTC_TIMESTAMP(3)) AS DATETIME(3)))
        ON DUPLICATE KEY UPDATE
          attempts = IF(expiresAt <= UTC_TIMESTAMP(3), 1, LEAST(attempts + 1, ${limit + 1})),
          expiresAt = IF(expiresAt <= UTC_TIMESTAMP(3), CAST(TIMESTAMPADD(MINUTE, 15, UTC_TIMESTAMP(3)) AS DATETIME(3)), expiresAt)
      `;
      return tx.adminLoginLimit.findUniqueOrThrow({ where: { bucket } });
    });
    if (attempt.attempts <= limit) return next();
    res.set('Retry-After', String(Math.max(1, Math.ceil((attempt.expiresAt.getTime() - Date.now()) / 1000))));
    return res.status(429).json({ error: 'Terlalu banyak percobaan. Silakan coba lagi nanti.' });
  } catch (error) {
    console.error('Gagal memeriksa batas permintaan:', error);
    return res.status(503).json({ error: 'Layanan sementara tidak tersedia.' });
  }
};

const limitAdminLogin: express.RequestHandler = (req, res, next) =>
  sharedLimit(req, res, next, 'admin', ADMIN_LOGIN_LIMIT);

const adminCsvLimiter: express.RequestHandler = (req, res, next) =>
  sharedLimit(req, res, next, 'admin-csv', 30);

const adminTokenHash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
const readAdminCookie = (req: express.Request) =>
  req.get('cookie')?.match(/(?:^|;\s*)ng_admin_session=([a-f0-9]{64})(?=;|$)/)?.[1];

const isLocalAdminRequest = (req: express.Request) =>
  process.env.NODE_ENV !== 'production' && !process.env.VERCEL &&
  ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') &&
  /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.get('host') ?? '');

const adminCookieOptions: express.CookieOptions = {
  httpOnly: true, secure: true, sameSite: 'strict', path: '/api'
};

const requireStoreOrigin: express.RequestHandler = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const origin = req.get('origin');
  const host = req.get('host');
  if (host && (origin === `https://${host}` || (isLocalAdminRequest(req) && origin === `http://${host}`))) return next();
  if (!origin && (req.method === 'GET' || req.method === 'HEAD')) return next();
  res.status(403).json({ error: 'Permintaan harus berasal dari halaman toko.' });
};

const authenticateAdmin: express.RequestHandler = (req, res, next) => {
  requireStoreOrigin(req, res, async (err?: unknown) => {
    if (err) return next(err);
    const token = readAdminCookie(req);
    if (!token) return res.status(401).json({ error: 'Silakan masuk sebagai admin.' });
    try {
      const session = await prisma.adminSession.findUnique({
        where: { tokenHash: adminTokenHash(token), expiresAt: { gt: new Date() } },
        select: { tokenHash: true }
      });
      if (!session) {
        res.clearCookie(ADMIN_COOKIE, adminCookieOptions);
        return res.status(401).json({ error: 'Sesi admin berakhir, silakan masuk kembali.' });
      }
      next();
    } catch (error) {
      console.error('Gagal memeriksa sesi admin:', error);
      res.status(503).json({ error: 'Sesi admin belum dapat diperiksa.' });
    }
  });
};

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!
));

installStorefrontSeo(app, prisma, escapeHtml);
export const installStorefrontNotFound = () => installNotFoundHandler(app, escapeHtml);

class OrderInputError extends Error {}

const ORDER_STATUSES: OrderStatus[] = ['Pending', 'Paid', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
const PAID_STATUSES: string[] = ['Paid', 'Processing', 'Shipped', 'Delivered'];
const PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000;

function detectImageType(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: '.jpg', mime: 'image/jpeg' };
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) return { ext: '.png', mime: 'image/png' };
  if (buf.length >= 6) {
    const header = buf.subarray(0, 6).toString('ascii');
    if (header === 'GIF87a' || header === 'GIF89a') return { ext: '.gif', mime: 'image/gif' };
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

// ==========================================
// ENDPOINT UPLOAD GAMBAR (Admin -> Cloudflare R2)
// ==========================================
app.post('/api/upload', authenticateAdmin, upload.single('file'), async (req, res) => {
  try {
    const file = (req as any).file;

    if (!file) {
      return res.status(400).json({ error: 'Tidak ada file yang dikirim.' });
    }

    const detected = detectImageType(file.buffer);
    if (!detected) {
      return res.status(400).json({ error: 'Isi file bukan gambar JPG, PNG, WEBP, atau GIF yang valid.' });
    }

    if (!process.env.R2_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY || !process.env.R2_BUCKET_NAME) {
      return res.status(503).json({ error: 'Penyimpanan gambar cloud belum dikonfigurasi.' });
    }

    // Nama file dan ekstensi diturunkan ketat dari magic bytes, bukan file.originalname.
    const fileName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${detected.ext}`;
    const uniqueName = `products/${fileName}`;

    await r2Client.send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: uniqueName,
      Body: file.buffer,
      ContentType: detected.mime,
    }));

    const configuredBase = process.env.R2_PUBLIC_URL?.trim().replace(/\/$/, '') || '';
    const rawUrl = configuredBase ? `${configuredBase}/${uniqueName}` : `/api/media/products/${fileName}`;
    const publicUrl = toStorefrontImageUrl(rawUrl);

    res.status(201).json({ url: publicUrl });
  } catch (error: any) {
    console.error('Error uploading file to R2:', error);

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
app.post('/api/admin/login', requireStoreOrigin, limitAdminLogin, async (req, res) => {
  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';

  if (!pin) {
    return res.status(400).json({ error: 'PIN wajib diisi.' });
  }

  try {
    const adminHash = process.env.ADMIN_PIN_HASH?.trim();
    if (!adminHash) {
      return res.status(500).json({ error: 'Konfigurasi server belum lengkap.' });
    }

    const isMatch = await bcrypt.compare(pin, adminHash);

    if (!isMatch) {
      return res.status(401).json({ error: 'PIN yang dimasukkan tidak cocok.' });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const previous = readAdminCookie(req);
    const now = new Date();
    await prisma.$transaction(async tx => {
      await tx.adminLoginLimit.deleteMany({ where: { expiresAt: { lte: now } } });
      await tx.adminSession.deleteMany({ where: {
        OR: [{ expiresAt: { lte: now } }, ...(previous ? [{ tokenHash: adminTokenHash(previous) }] : [])]
      } });
      await tx.adminSession.create({ data: {
        tokenHash: adminTokenHash(token), expiresAt: new Date(now.getTime() + ADMIN_SESSION_MS)
      } });
    });
    res.cookie(ADMIN_COOKIE, token, { ...adminCookieOptions, maxAge: ADMIN_SESSION_MS });
    res.json({ success: true, role: 'admin' });
  } catch (error) {
    console.error('Error Admin Login:', error);
    res.status(500).json({ error: 'Terjadi kegagalan proses di server.' });
  }
});

app.get('/api/admin/session', authenticateAdmin, (_req, res) => {
  res.json({ role: 'admin' });
});

app.post('/api/admin/logout', requireStoreOrigin, async (req, res) => {
  try {
    const token = readAdminCookie(req);
    if (token) await prisma.adminSession.deleteMany({ where: { tokenHash: adminTokenHash(token) } });
    res.clearCookie(ADMIN_COOKIE, adminCookieOptions);
    res.sendStatus(204);
  } catch (error) {
    console.error('Gagal mencabut sesi admin:', error);
    res.status(503).json({ error: 'Gagal keluar dari sesi admin. Coba lagi.' });
  }
});

// ==========================================
// BARU: ENDPOINT AUTENTIKASI CUSTOMER (OPSIONAL)
// ==========================================

function passwordPolicyError(password: unknown) {
  if (typeof password !== 'string' || password.length < 8) return 'Password minimal 8 karakter.';
  if (Buffer.byteLength(password, 'utf8') > 72) return 'Password maksimal 72 byte.';
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password harus mengandung huruf besar, huruf kecil, dan angka.';
  }
}

async function replaceCustomerPassword(userId: string, previousHash: string, password: string) {
  const hash = await bcrypt.hash(password, 10);
  return prisma.$transaction(async tx => {
    const updated = await tx.betterAuthAccount.updateMany({
      where: { userId, accountId: userId, providerId: 'credential', password: previousHash },
      data: { password: hash },
    });
    if (updated.count !== 1) return false;
    await tx.user.update({ where: { id: userId }, data: { password: hash } });
    await tx.customerSession.deleteMany({ where: { userId } });
    await tx.betterAuthSession.deleteMany({ where: { userId } });
    return true;
  });
}

async function credentialPasswordHash(userId: string) {
  const account = await prisma.betterAuthAccount.findFirst({
    where: { userId, accountId: userId, providerId: 'credential' }, select: { password: true },
  });
  return account?.password ?? null;
}

function clearBetterAuthCookies(res: express.Response) {
  res.clearCookie('better-auth.session_token', { httpOnly: true, sameSite: 'lax', path: '/' });
  res.clearCookie('__Secure-better-auth.session_token', { httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
}

// 1. Registrasi Akun Customer legacy — dinonaktifkan (ditangani oleh Better Auth)
app.post('/api/auth/register', (_req, res) => {
  res.status(410).json({ error: 'Pendaftaran akun sekarang ditangani oleh Better Auth.' });
});

// 2. Login Akun Customer
app.post('/api/auth/login', requireStoreOrigin, userAuthLimiter, async (req, res) => {
  const { email, password } = req.body;

  if (!normalizeEmail(email) || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'Email dan password wajib diisi.' });
  }

  try {
    const cleanEmail = String(email).trim().toLowerCase();

    // Cari User di Database
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user || normalizeEmail(user.email) !== cleanEmail) {
      return res.status(401).json({ error: 'Email atau password salah.' });
    }

    // Verifikasi password
    const passwordHash = await credentialPasswordHash(user.id);
    const isMatch = passwordHash && await bcrypt.compare(password, passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Email atau password salah.' });
    }

    if (!user.emailVerified) {
      await betterAuthPilot.api.sendVerificationEmail({ body: { email: cleanEmail } });
      return res.status(403).json({ error: 'Verifikasi email lewat tautan yang dikirim sebelum masuk.' });
    }

    if (!await customerLogin(prisma, req, res, user, passwordHash)) {
      return res.status(401).json({ error: 'Akun berubah. Silakan masuk kembali.' });
    }
  } catch (error) {
    console.error('Error User Login:', error);
    res.status(500).json({ error: 'Terjadi kegagalan login di server.' });
  }
});

app.post('/api/auth/logout', requireStoreOrigin, async (req, res) => {
  try {
    const tokenHash = sessionHash(req);
    if (tokenHash) await prisma.customerSession.deleteMany({ where: { tokenHash } });
    const authSession = await betterAuthPilot.api.getSession({ headers: fromNodeHeaders(req.headers) }).catch(() => null);
    if (authSession?.session?.id) {
      await prisma.betterAuthSession.deleteMany({ where: { id: authSession.session.id } });
    }
    clearCustomerCookie(res);
    clearBetterAuthCookies(res);
    res.sendStatus(204);
  } catch {
    res.status(503).json({ error: 'Gagal keluar. Silakan coba lagi.' });
  }
});

app.post('/api/auth/logout-all', requireStoreOrigin, authenticateUser, async (req, res) => {
  const where = { userId: req.user!.userId };
  try {
    await prisma.$transaction(async tx => {
      await tx.betterAuthSession.deleteMany({ where });
      await tx.customerSession.deleteMany({ where });
    });
    clearCustomerCookie(res);
    clearBetterAuthCookies(res);
    res.sendStatus(204);
  } catch {
    res.status(503).json({ error: 'Gagal keluar dari semua perangkat. Coba lagi.' });
  }
});

app.post('/api/auth/change-password', requireStoreOrigin, userAuthLimiter, authenticateUser, async (req, res) => {
  const { currentPassword, password } = req.body ?? {};
  if (typeof currentPassword !== 'string' || !currentPassword || Buffer.byteLength(currentPassword, 'utf8') > 72) {
    return res.status(400).json({ error: 'Masukkan password saat ini.' });
  }
  const error = passwordPolicyError(password);
  if (error) return res.status(400).json({ error });
  if (password === currentPassword) return res.status(400).json({ error: 'Password baru harus berbeda.' });

  try {
    const userId = req.user!.userId;
    const currentHash = await credentialPasswordHash(userId);
    if (!currentHash || !await bcrypt.compare(currentPassword, currentHash)) {
      return res.status(400).json({ error: 'Password saat ini salah.' });
    }
    if (!await replaceCustomerPassword(userId, currentHash, password)) {
      return res.status(409).json({ error: 'Password sudah berubah. Silakan masuk kembali.' });
    }
    clearCustomerCookie(res);
    clearBetterAuthCookies(res);
    res.json({ message: 'Password berhasil diubah. Silakan masuk dengan password baru.' });
  } catch {
    res.status(500).json({ error: 'Gagal mengganti password. Silakan coba lagi.' });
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
app.put('/api/auth/me', requireStoreOrigin, authenticateUser, async (req, res) => {
  try {
    const { name, phone, address, city, district, subDistrict, postalCode } = req.body;

    if (typeof name !== 'string' || !name.trim() || name.trim().length > 255) {
      return res.status(400).json({ error: 'Nama wajib diisi (maks 255 karakter).' });
    }

    const cleanPhone = typeof phone === 'string' && phone.trim() ? normalizePhone(phone) : '';
    if (cleanPhone && !isValidPhone(cleanPhone)) {
      return res.status(400).json({ error: 'Format nomor HP tidak valid. Gunakan 10-14 digit nomor HP Indonesia.' });
    }

    const cleanAddress = address ? String(address).trim() : '';
    const cleanCity = city ? String(city).trim() : '';
    const cleanDistrict = district ? String(district).trim() : '';
    const cleanSubDistrict = subDistrict ? String(subDistrict).trim() : '';
    const cleanPostalCode = postalCode ? String(postalCode).trim() : '';
    if (cleanAddress.length > 2000 || cleanCity.length > 100 || cleanDistrict.length > 100
      || cleanSubDistrict.length > 100 || cleanPostalCode.length > 10) {
      return res.status(400).json({ error: 'Periksa panjang data alamat dan kode pos.' });
    }

    // Update data di database MySQL menggunakan Prisma
    const updatedUser = await prisma.user.update({
      where: { id: req.user!.userId },
      data: {
        name: name.trim(),
        phone: cleanPhone,
        address: cleanAddress,
        city: cleanCity,
        district: cleanDistrict,
        subDistrict: cleanSubDistrict,
        postalCode: cleanPostalCode,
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
const VALID_SORTS = new Set<CatalogSort>(['newest', 'price_asc', 'price_desc', 'discount_desc']);

const pagedCatalog: express.RequestHandler = async (req, res) => {
  const { page = '1', category = '', brand = '', model = '', search = '', condition = '', inStock = '', sort = 'newest' } = req.query;
  const ids = req.method === 'POST' ? req.body?.ids : undefined;
  if (![category, brand, model, search, condition, inStock, sort].every(s => typeof s === 'string' && s.length <= 255)
    || typeof page !== 'string' || !/^[1-9]\d{0,7}$/.test(page)
    || (condition && !VALID_CONDITIONS.includes(String(condition)))
    || !VALID_SORTS.has(String(sort) as CatalogSort)
    || (req.method === 'POST' && (!Array.isArray(ids) || ids.length > 10000 || ids.some(id => typeof id !== 'string' || id.length > 191)))) {
    res.status(400).json({ error: 'Filter katalog tidak valid.' });
    return;
  }
  try {
    await expirePublicReservations();
    const result = await catalogPage(prisma, {
      page: Number(page),
      category: String(category),
      brand: String(brand),
      model: String(model),
      search: String(search),
      condition: String(condition),
      inStock: inStock === '1' || inStock === 'true',
      sort: String(sort) as CatalogSort,
      ids,
    });
    res.json(result);
  } catch {
    res.status(503).json({ error: 'Katalog gagal dimuat.' });
  }
};
app.get('/api/catalog', pagedCatalog);
app.post('/api/catalog/wishlist', pagedCatalog);
app.get('/api/catalog/suggest', async (req, res) => {
  const q = req.query.q ?? '';
  if (typeof q !== 'string' || q.length > 120) {
    return res.status(400).json({ error: 'Kata kunci pencarian tidak valid.' });
  }
  try {
    const result = await suggestCatalog(prisma, q);
    res.set('Cache-Control', 'public, max-age=30, s-maxage=60');
    res.json(result);
  } catch {
    res.status(503).json({ error: 'Saran pencarian sedang tidak tersedia.' });
  }
});
app.get('/api/catalog/deals', async (_req, res) => {
  try {
    const products = await prisma.product.findMany({ where: { discountPercent: { gt: 0 } }, orderBy: [{discountPercent:'desc'}, {id:'asc'}], take: 8 });
    res.json(products.map(formatProduct));
  } catch { res.sendStatus(503); }
});
app.get('/api/catalog/product/:id', async (req, res) => {
  try {
    await expirePublicReservations();
    const key = req.params.id;
    const item = (await prisma.product.findUnique({ where: { slug: key } }))
      ?? (await prisma.product.findUnique({ where: { id: key } }));
    if (!item) return res.sendStatus(404);
    const related = await prisma.product.findMany({ where: { category: item.category, id: { not: item.id } }, take: 8, orderBy: {id:'asc'} });
    const others = related.length < 8 ? await prisma.product.findMany({ where: { category: { not: item.category } }, take: 8 - related.length, orderBy: {id:'asc'} }) : [];
    res.json([item, ...related, ...others].map(formatProduct));
  } catch { res.sendStatus(503); }
});

app.get('/api/products', async (req, res) => {
  try {
    await expirePublicReservations();
    const products = await prisma.product.findMany({ orderBy: { createdAt: 'desc' } });

    const formatted = products.map(formatProduct);

    res.json(formatted);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Gagal memuat daftar produk.' });
  }
});

app.get('/api/admin/products', authenticateAdmin, async (_req, res) => {
  try {
    await expireLocalReservations();
    const products = await prisma.product.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(products.map(formatAdminProduct));
  } catch (error) {
    console.error('Error fetching admin products:', error);
    res.status(500).json({ error: 'Gagal memuat daftar produk admin.' });
  }
});

const VALID_CONDITIONS = ['New', 'Used', 'NOS'];
const CONTROL_CHAR_PATTERN = /[\x00-\x1f\x7f]/;
const DESC_CONTROL_CHAR_PATTERN = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;

function productUniqueConflictMessage(error: Prisma.PrismaClientKnownRequestError): string {
  const target = Array.isArray(error.meta?.target) ? error.meta.target.join(',') : String(error.meta?.target ?? '');
  if (target.toLowerCase().includes('slug')) {
    return 'Slug produk sudah digunakan oleh produk lain.';
  }
  return 'SKU sudah digunakan oleh produk lain.';
}

function parseOptionalSkuInput(value: unknown): { ok: true; value: string | null | undefined } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: undefined };
  if (value === null) return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false, error: 'Format SKU tidak valid.' };
  if (CONTROL_CHAR_PATTERN.test(value)) return { ok: false, error: 'SKU tidak boleh mengandung karakter kontrol.' };
  const trimmed = value.trim();
  if (trimmed.length > 100) return { ok: false, error: 'SKU maksimal 100 karakter.' };
  return { ok: true, value: trimmed || null };
}

function parseOptionalPartNumberInput(value: unknown): { ok: true; value: string | undefined } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: undefined };
  if (value === null) return { ok: true, value: '-' };
  if (typeof value !== 'string') return { ok: false, error: 'Format part number tidak valid.' };
  if (CONTROL_CHAR_PATTERN.test(value)) return { ok: false, error: 'Part number tidak boleh mengandung karakter kontrol.' };
  const trimmed = value.trim();
  if (trimmed.length > 100) return { ok: false, error: 'Part number maksimal 100 karakter.' };
  return { ok: true, value: !trimmed || /^n\/a$/i.test(trimmed) ? '-' : trimmed };
}

function sanitizeCsvFilename(raw: unknown): string {
  if (typeof raw !== 'string') return 'import.csv';
  const base = path.posix
    .basename(raw.replace(/\\/g, '/'))
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim();
  if (!base || base === '.' || base === '..') return 'import.csv';
  return base.slice(0, 255);
}

function parseStoredImages(raw: string): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((u): u is string => typeof u === 'string' && u.length > 0) : [];
  } catch {
    return [];
  }
}

function isValidImageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 500) return false;
  if (CONTROL_CHAR_PATTERN.test(value) || value.includes('\\')) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  if (!URL.canParse(value)) return false;
  return new URL(value).protocol === 'https:';
}

function parseBoundedInt(value: unknown, fallback: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 && n <= max ? n : null;
}

function readProductFitment(body: Record<string, unknown>) {
  const fields = [['compatibility', 255], ['fitmentYears', 64], ['fitmentVariant', 120]] as const;
  const fitment: Partial<Record<typeof fields[number][0], string>> = {};
  for (const [field, maxLength] of fields) {
    const value = body[field] === null ? '' : body[field];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.trim().length > maxLength) return null;
    fitment[field] = value.trim();
  }
  return fitment;
}

app.post('/api/products', authenticateAdmin, async (req, res) => {
  const { name, price, description, image, images, category, sku, partNumber, stock, weight, length, width, height, condition, discountPercent, isFeatured } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 255
    || price === undefined || price === null || price === ''
    || typeof category !== 'string' || !category.trim() || category.trim().length > 100) {
    return res.status(400).json({ error: 'Nama (maks 255 karakter), harga, dan kategori wajib diisi.' });
  }
  if (description !== undefined && (typeof description !== 'string' || description.length > 10_000)) {
    return res.status(400).json({ error: 'Deskripsi maksimal 10.000 karakter.' });
  }
  const parsedSku = parseOptionalSkuInput(sku);
  if (!parsedSku.ok) {
    return res.status(400).json({ error: parsedSku.error });
  }
  const parsedPartNumber = parseOptionalPartNumberInput(partNumber);
  if (!parsedPartNumber.ok) {
    return res.status(400).json({ error: parsedPartNumber.error });
  }
  const cleanPrice = Number(price);
  if (!Number.isSafeInteger(cleanPrice) || cleanPrice <= 0 || cleanPrice > 2_147_483_647) {
    return res.status(400).json({ error: 'Harga harus berupa bilangan bulat positif dalam Rupiah.' });
  }
  const cleanStock = parseBoundedInt(stock, 0, 1_000_000);
  const cleanWeight = parseBoundedInt(weight, 500, 500_000);
  const cleanLength = parseBoundedInt(length, 0, 10_000);
  const cleanWidth = parseBoundedInt(width, 0, 10_000);
  const cleanHeight = parseBoundedInt(height, 0, 10_000);
  const cleanDiscount = parseBoundedInt(discountPercent, 0, 100);
  if (cleanStock === null || cleanWeight === null || cleanLength === null || cleanWidth === null || cleanHeight === null || cleanDiscount === null) {
    return res.status(400).json({ error: 'Stok, berat, dimensi, dan diskon harus berupa bilangan bulat tidak negatif yang valid.' });
  }
  const fitment = readProductFitment(req.body);
  if (!fitment) return res.status(400).json({ error: 'Periksa panjang dan format data kecocokan.' });

  // VALIDASI: kondisi barang harus salah satu dari New/Used/NOS
  const cleanCondition = condition && VALID_CONDITIONS.includes(condition) ? condition : 'New';

  try {
    const imageList = Array.isArray(images) && images.length > 0 ? images : [image];
    if (imageList.length > 9 || !imageList.every(isValidImageUrl) || (image !== undefined && !isValidImageUrl(image))) {
      return res.status(400).json({ error: 'URL foto tidak valid. Gunakan HTTPS atau upload lewat /api/upload.' });
    }
    const cleanSku = parsedSku.value ?? null;
    const cleanPartNumber = parsedPartNumber.value ?? '-';
    // Never derive public URL slugs from internal admin-only SKU.
    const baseSlug = slugifyProduct(name.trim(), hasRealPartNumber(cleanPartNumber) ? cleanPartNumber : null) || 'part';
    const existingSlug = await prisma.product.findUnique({ where: { slug: baseSlug }, select: { id: true } });
    const slug = existingSlug ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}` : baseSlug;

    const newProduct = await prisma.product.create({
      data: {
        slug,
        sku: cleanSku,
        name: name.trim(),
        price: cleanPrice,
        description: typeof description === 'string' ? description : '',
        image: image || imageList[0],
        images: JSON.stringify(imageList),
        category: category.trim(),
        partNumber: cleanPartNumber,
        compatibility: fitment.compatibility ?? '',
        fitmentYears: fitment.fitmentYears || null,
        fitmentVariant: fitment.fitmentVariant || null,
        stock: cleanStock,
        weight: cleanWeight,
        length: cleanLength,
        width: cleanWidth,
        height: cleanHeight,
        condition: cleanCondition,
        discountPercent: cleanDiscount,
        ...(typeof isFeatured === 'boolean' && { isFeatured }),
      }
    });
    clearCategoryCache();
    res.status(201).json(formatAdminProduct(newProduct));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: productUniqueConflictMessage(error) });
    }
    console.error('Error creating product:', error);
    res.status(500).json({ error: 'Gagal menambahkan produk ke database.' });
  }
});

app.put('/api/products/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, price, description, image, images, category, sku, partNumber, stock, weight, length, width, height, condition, discountPercent, isFeatured } = req.body;
  if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 255)) {
    return res.status(400).json({ error: 'Nama produk wajib diisi (maks 255 karakter).' });
  }
  if (category !== undefined && (typeof category !== 'string' || !category.trim() || category.trim().length > 100)) {
    return res.status(400).json({ error: 'Kategori wajib diisi (maks 100 karakter).' });
  }
  if (description !== undefined && (typeof description !== 'string' || description.length > 10_000)) {
    return res.status(400).json({ error: 'Deskripsi maksimal 10.000 karakter.' });
  }
  const parsedSku = parseOptionalSkuInput(sku);
  if (!parsedSku.ok) {
    return res.status(400).json({ error: parsedSku.error });
  }
  const parsedPartNumber = parseOptionalPartNumberInput(partNumber);
  if (!parsedPartNumber.ok) {
    return res.status(400).json({ error: parsedPartNumber.error });
  }
  if (image !== undefined && !isValidImageUrl(image)) {
    return res.status(400).json({ error: 'URL foto tidak valid. Gunakan HTTPS atau upload lewat /api/upload.' });
  }
  if (images !== undefined && (!Array.isArray(images) || images.length === 0 || images.length > 9 || !images.every(isValidImageUrl))) {
    return res.status(400).json({ error: 'Daftar URL foto tidak valid (maks 9 foto HTTPS).' });
  }
  const fitment = readProductFitment(req.body);
  if (!fitment) return res.status(400).json({ error: 'Periksa panjang dan format data kecocokan.' });

  let cleanPrice: number | undefined;
  if (price !== undefined) {
    cleanPrice = Number(price);
    if (!Number.isSafeInteger(cleanPrice) || cleanPrice <= 0 || cleanPrice > 2_147_483_647) {
      return res.status(400).json({ error: 'Harga harus berupa bilangan bulat positif dalam Rupiah.' });
    }
  }
  const cleanWeight = weight !== undefined ? parseBoundedInt(weight, 0, 500_000) : undefined;
  const cleanLength = length !== undefined ? parseBoundedInt(length, 0, 10_000) : undefined;
  const cleanWidth = width !== undefined ? parseBoundedInt(width, 0, 10_000) : undefined;
  const cleanHeight = height !== undefined ? parseBoundedInt(height, 0, 10_000) : undefined;
  const cleanDiscount = discountPercent !== undefined ? parseBoundedInt(discountPercent, 0, 100) : undefined;
  if (cleanWeight === null || cleanLength === null || cleanWidth === null || cleanHeight === null || cleanDiscount === null) {
    return res.status(400).json({ error: 'Berat, dimensi, dan diskon harus berupa bilangan bulat tidak negatif yang valid.' });
  }

  // VALIDASI: kalau field dikirim, pastikan nilainya valid; kalau tidak dikirim, biarkan undefined (tidak diubah)
  const cleanCondition = condition !== undefined
    ? (VALID_CONDITIONS.includes(condition) ? condition : 'New')
    : undefined;

  try {
    if (stock !== undefined && (!Number.isSafeInteger(stock) || stock < 0 || stock > 1_000_000 || !Number.isSafeInteger(req.body.previousStock))) {
      return res.status(400).json({ error: 'Muat ulang stok sebelum memperbarui produk.' });
    }
    const updatedProduct = await prisma.product.update({
      where: { id, ...(stock !== undefined && { stock: req.body.previousStock }) },
      data: {
        sku: parsedSku.value,
        name: name !== undefined ? name.trim() : undefined,
        price: cleanPrice,
        description,
        image,
        images: images !== undefined ? JSON.stringify(images) : undefined,
        category: category !== undefined ? category.trim() : undefined,
        partNumber: parsedPartNumber.value,
        compatibility: fitment.compatibility,
        fitmentYears: fitment.fitmentYears === '' ? null : fitment.fitmentYears,
        fitmentVariant: fitment.fitmentVariant === '' ? null : fitment.fitmentVariant,
        stock: stock !== undefined ? Number(stock) : undefined,
        weight: cleanWeight,
        length: cleanLength,
        width: cleanWidth,
        height: cleanHeight,
        condition: cleanCondition,
        discountPercent: cleanDiscount,
        ...(typeof isFeatured === 'boolean' && { isFeatured }),
      }
    });
    clearCategoryCache();
    res.json(formatAdminProduct(updatedProduct));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return res.status(409).json({ error: 'Stok berubah. Muat ulang produk sebelum menyimpan.' });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: productUniqueConflictMessage(error) });
    }
    console.error('Error updating product:', error);
    res.status(500).json({ error: 'Gagal mengedit produk di database.' });
  }
});

app.post('/api/admin/products/import-csv', authenticateAdmin, adminCsvLimiter, async (req, res) => {
  const { csvText, filename, mode = 'upsert', dryRun = false } = req.body ?? {};
  if (typeof csvText !== 'string' || !csvText.trim()) {
    return res.status(400).json({ error: 'Konten CSV wajib diisi.' });
  }
  if (csvText.includes('\0') || Buffer.byteLength(csvText, 'utf8') > MAX_CSV_BYTES) {
    return res.status(400).json({ error: 'File CSV tidak valid atau melebihi batas maksimal 2 MB.' });
  }
  if (mode !== 'upsert' && mode !== 'stock_price') {
    return res.status(400).json({ error: 'Mode impor CSV harus "upsert" atau "stock_price".' });
  }
  if (typeof dryRun !== 'boolean') {
    return res.status(400).json({ error: 'Parameter dryRun harus bernilai boolean.' });
  }

  const importMode: CsvImportMode = mode;
  const safeFilename = sanitizeCsvFilename(filename);
  const parsed = parseCsvText(csvText);
  if (!parsed.ok) {
    return res.status(400).json({ error: parsed.error });
  }
  if (parsed.rows.length === 0) {
    return res.status(400).json({ error: 'File CSV tidak memiliki baris data produk.' });
  }

  const presentCols = new Set(parsed.headers);
  if (importMode === 'stock_price') {
    if (!presentCols.has('sku') && !presentCols.has('id')) {
      return res.status(400).json({ error: 'Mode update stok & harga memerlukan kolom "sku" atau "id".' });
    }
    if (!presentCols.has('stock') && !presentCols.has('price') && !presentCols.has('discountPercent')) {
      return res.status(400).json({ error: 'Mode update stok & harga memerlukan minimal satu kolom "stock", "price", atau "discountPercent".' });
    }
  }

  try {
    const existingProducts = await prisma.product.findMany({
      select: {
        id: true,
        sku: true,
        partNumber: true,
        name: true,
        price: true,
        stock: true,
        image: true,
        images: true,
        slug: true,
        category: true,
        discountPercent: true,
      },
    });

    type ExistingProductRow = (typeof existingProducts)[number];
    const byId = new Map<string, ExistingProductRow>(existingProducts.map(p => [p.id, p]));
    const bySku = new Map<string, ExistingProductRow>();
    for (const p of existingProducts) {
      if (p.sku && p.sku.trim()) {
        bySku.set(p.sku.trim().toLowerCase(), p);
      }
    }
    const usedSlugs = new Set<string>(existingProducts.map(p => p.slug).filter((s): s is string => Boolean(s)));
    const seenCsvSkus = new Set<string>();
    const seenCsvIds = new Set<string>();

    type PlannedRow =
      | { preview: CsvImportRowPreview; action: 'error'; errors: string[] }
      | { preview: CsvImportRowPreview; action: 'create'; createData: Prisma.ProductCreateInput }
      | { preview: CsvImportRowPreview; action: 'update'; targetId: string; updateData: Prisma.ProductUpdateInput };

    const plannedRows: PlannedRow[] = [];

    for (const row of parsed.rows) {
      const { rowNumber, values } = row;
      const errors: string[] = [];

      const rawId = (values.id ?? '').trim();
      const rawSku = (values.sku ?? '').trim();

      if (rawId) {
        if (rawId.length > 191 || CONTROL_CHAR_PATTERN.test(rawId)) {
          errors.push('Format ID produk tidak valid.');
        } else if (seenCsvIds.has(rawId)) {
          errors.push(`ID produk "${rawId}" duplikat di dalam file CSV.`);
        } else {
          seenCsvIds.add(rawId);
        }
      }

      if (rawSku) {
        if (rawSku.length > 100 || CONTROL_CHAR_PATTERN.test(rawSku)) {
          errors.push('SKU maksimal 100 karakter dan tanpa karakter kontrol.');
        } else {
          const normSku = rawSku.toLowerCase();
          if (seenCsvSkus.has(normSku)) {
            errors.push(`SKU "${rawSku}" duplikat di dalam file CSV.`);
          } else {
            seenCsvSkus.add(normSku);
          }
        }
      }

      const normSku = rawSku && rawSku.length <= 100 && !CONTROL_CHAR_PATTERN.test(rawSku)
        ? rawSku.toLowerCase()
        : '';

      // Matching order: (1) explicit id, else (2) normalized sku
      let matched: ExistingProductRow | undefined;
      if (rawId) {
        matched = byId.get(rawId);
        if (!matched) {
          errors.push(`ID produk "${rawId}" tidak ditemukan di katalog.`);
        }
      } else if (normSku) {
        matched = bySku.get(normSku);
      }

      // Check SKU collision against another product in DB
      if (normSku) {
        const skuOwner = bySku.get(normSku);
        if (skuOwner && (!matched || skuOwner.id !== matched.id)) {
          errors.push('SKU sudah digunakan oleh produk lain.');
        }
      }

      if (importMode === 'stock_price') {
        if (!matched && !rawId) {
          errors.push('SKU atau ID tidak ditemukan di katalog.');
        }

        const updateData: Prisma.ProductUpdateInput = {};
        const changeNotes: string[] = [];

        const rawPrice = (values.price ?? '').trim();
        if (presentCols.has('price') && rawPrice !== '') {
          const pVal = parseCsvInteger(rawPrice, { min: 1, max: 2_147_483_647, allowCurrency: true });
          if (pVal === null) {
            errors.push('Harga harus berupa bilangan bulat positif dalam Rupiah.');
          } else {
            updateData.price = pVal;
            changeNotes.push(`Harga Rp ${pVal.toLocaleString('id-ID')}`);
          }
        }

        const rawStock = (values.stock ?? '').trim();
        if (presentCols.has('stock') && rawStock !== '') {
          const sVal = parseCsvInteger(rawStock, { min: 0, max: 1_000_000 });
          if (sVal === null) {
            errors.push('Stok harus berupa bilangan bulat 0–1.000.000.');
          } else {
            updateData.stock = sVal;
            changeNotes.push(`Stok ${sVal}`);
          }
        }

        const rawDiscount = (values.discountPercent ?? '').trim();
        if (presentCols.has('discountPercent') && rawDiscount !== '') {
          const dVal = parseCsvInteger(rawDiscount, { min: 0, max: 100, allowPercent: true });
          if (dVal === null) {
            errors.push('Diskon harus berupa bilangan bulat 0–100.');
          } else {
            updateData.discountPercent = dVal;
            changeNotes.push(`Diskon ${dVal}%`);
          }
        }

        if (changeNotes.length === 0 && errors.length === 0) {
          errors.push('Isi minimal salah satu kolom harga, stok, atau diskon.');
        }

        if (errors.length > 0 || !matched) {
          plannedRows.push({
            action: 'error',
            errors,
            preview: {
              rowNumber,
              action: 'error',
              id: matched?.id ?? (rawId || undefined),
              sku: rawSku || matched?.sku || null,
              partNumber: matched?.partNumber,
              name: matched?.name,
              price: typeof updateData.price === 'number' ? updateData.price : matched?.price,
              stock: typeof updateData.stock === 'number' ? updateData.stock : matched?.stock,
              discountPercent: typeof updateData.discountPercent === 'number' ? updateData.discountPercent : matched?.discountPercent,
              message: errors.join(' '),
              errors,
            },
          });
        } else {
          plannedRows.push({
            action: 'update',
            targetId: matched.id,
            updateData,
            preview: {
              rowNumber,
              action: 'update',
              id: matched.id,
              sku: matched.sku ?? (rawSku || null),
              partNumber: matched.partNumber,
              name: matched.name,
              price: typeof updateData.price === 'number' ? updateData.price : matched.price,
              previousPrice: matched.price,
              stock: typeof updateData.stock === 'number' ? updateData.stock : matched.stock,
              previousStock: matched.stock,
              discountPercent: typeof updateData.discountPercent === 'number' ? updateData.discountPercent : matched.discountPercent,
              message: `Perbarui: ${changeNotes.join(', ')}`,
            },
          });
        }
        continue;
      }

      // Mode 'upsert'
      const rawPartNumber = (values.partNumber ?? '').trim();
      const normalizedPartNumber = rawPartNumber && !/^n\/a$/i.test(rawPartNumber) ? rawPartNumber : '-';
      const rawName = (values.name ?? '').trim();
      const rawCategory = (values.category ?? '').trim();
      const rawPrice = (values.price ?? '').trim();
      const rawStock = (values.stock ?? '').trim();
      const rawCondition = (values.condition ?? '').trim();
      const rawDiscount = (values.discountPercent ?? '').trim();
      const rawWeight = (values.weight ?? '').trim();
      const rawLength = (values.length ?? '').trim();
      const rawWidth = (values.width ?? '').trim();
      const rawHeight = (values.height ?? '').trim();
      const rawCompatibility = (values.compatibility ?? '').trim();
      const rawFitmentYears = (values.fitmentYears ?? '').trim();
      const rawFitmentVariant = (values.fitmentVariant ?? '').trim();
      const rawDescription = values.description ?? '';
      const rawImage = (values.image ?? '').trim();

      if (rawPartNumber && (rawPartNumber.length > 100 || CONTROL_CHAR_PATTERN.test(rawPartNumber))) {
        errors.push('Part number maksimal 100 karakter dan tanpa karakter kontrol.');
      }
      if (rawName && (rawName.length > 255 || CONTROL_CHAR_PATTERN.test(rawName))) {
        errors.push('Nama produk maksimal 255 karakter dan tanpa karakter kontrol.');
      }
      if (rawCompatibility && (rawCompatibility.length > 255 || CONTROL_CHAR_PATTERN.test(rawCompatibility))) {
        errors.push('Kecocokan kendaraan maksimal 255 karakter.');
      }
      if (rawFitmentYears && (rawFitmentYears.length > 64 || CONTROL_CHAR_PATTERN.test(rawFitmentYears))) {
        errors.push('Tahun kendaraan maksimal 64 karakter.');
      }
      if (rawFitmentVariant && (rawFitmentVariant.length > 120 || CONTROL_CHAR_PATTERN.test(rawFitmentVariant))) {
        errors.push('Varian kendaraan maksimal 120 karakter.');
      }
      if (rawDescription && (rawDescription.length > 10_000 || DESC_CONTROL_CHAR_PATTERN.test(rawDescription))) {
        errors.push('Deskripsi maksimal 10.000 karakter dan tanpa karakter kontrol.');
      }

      const parsedCategory = rawCategory ? normalizeCsvCategory(rawCategory) : null;
      if (rawCategory && !parsedCategory) {
        errors.push('Kategori tidak valid (maks 100 karakter).');
      }
      const parsedPrice = rawPrice ? parseCsvInteger(rawPrice, { min: 1, max: 2_147_483_647, allowCurrency: true }) : null;
      if (rawPrice && parsedPrice === null) {
        errors.push('Harga harus berupa bilangan bulat positif dalam Rupiah.');
      }
      const parsedStock = rawStock ? parseCsvInteger(rawStock, { min: 0, max: 1_000_000 }) : null;
      if (rawStock && parsedStock === null) {
        errors.push('Stok harus berupa bilangan bulat 0–1.000.000.');
      }
      const parsedCondition = rawCondition ? normalizeCsvCondition(rawCondition) : null;
      if (rawCondition && !parsedCondition) {
        errors.push('Kondisi barang harus New/Baru, Used/Bekas, atau NOS.');
      }
      const parsedDiscount = rawDiscount ? parseCsvInteger(rawDiscount, { min: 0, max: 100, allowPercent: true }) : null;
      if (rawDiscount && parsedDiscount === null) {
        errors.push('Diskon harus berupa bilangan bulat 0–100.');
      }
      const parsedWeight = rawWeight ? parseCsvInteger(rawWeight, { min: 0, max: 500_000 }) : null;
      if (rawWeight && parsedWeight === null) {
        errors.push('Berat harus berupa bilangan bulat 0–500.000 gram.');
      }
      const parsedLength = rawLength ? parseCsvInteger(rawLength, { min: 0, max: 10_000 }) : null;
      if (rawLength && parsedLength === null) {
        errors.push('Panjang harus berupa bilangan bulat 0–10.000 cm.');
      }
      const parsedWidth = rawWidth ? parseCsvInteger(rawWidth, { min: 0, max: 10_000 }) : null;
      if (rawWidth && parsedWidth === null) {
        errors.push('Lebar harus berupa bilangan bulat 0–10.000 cm.');
      }
      const parsedHeight = rawHeight ? parseCsvInteger(rawHeight, { min: 0, max: 10_000 }) : null;
      if (rawHeight && parsedHeight === null) {
        errors.push('Tinggi harus berupa bilangan bulat 0–10.000 cm.');
      }
      if (rawImage && !isValidCsvImageUrl(rawImage)) {
        errors.push('URL foto tidak valid. Gunakan path relatif "/" atau URL HTTPS.');
      }

      if (matched) {
        const updateData: Prisma.ProductUpdateInput = {};
        if (presentCols.has('sku')) updateData.sku = rawSku || null;
        if (presentCols.has('partNumber')) updateData.partNumber = normalizedPartNumber;
        if (presentCols.has('name') && rawName) updateData.name = rawName;
        if (presentCols.has('category') && parsedCategory) updateData.category = parsedCategory;
        if (presentCols.has('price') && parsedPrice !== null) updateData.price = parsedPrice;
        if (presentCols.has('stock') && parsedStock !== null) updateData.stock = parsedStock;
        if (presentCols.has('condition') && parsedCondition) updateData.condition = parsedCondition;
        if (presentCols.has('discountPercent') && parsedDiscount !== null) updateData.discountPercent = parsedDiscount;
        if (presentCols.has('weight') && parsedWeight !== null) updateData.weight = parsedWeight;
        if (presentCols.has('length') && parsedLength !== null) updateData.length = parsedLength;
        if (presentCols.has('width') && parsedWidth !== null) updateData.width = parsedWidth;
        if (presentCols.has('height') && parsedHeight !== null) updateData.height = parsedHeight;
        if (presentCols.has('compatibility') && rawCompatibility) updateData.compatibility = rawCompatibility;
        if (presentCols.has('fitmentYears') && rawFitmentYears) updateData.fitmentYears = rawFitmentYears;
        if (presentCols.has('fitmentVariant') && rawFitmentVariant) updateData.fitmentVariant = rawFitmentVariant;
        if (presentCols.has('description') && rawDescription.trim()) updateData.description = rawDescription;
        // Preserve existing uploaded photos when image cell is blank or unchanged after storefront URL rewrite.
        if (presentCols.has('image') && rawImage && rawImage !== matched.image && rawImage !== toStorefrontImageUrl(matched.image)) {
          const existingImgs = parseStoredImages(matched.images);
          const filteredExisting = existingImgs.filter(
            u => u !== rawImage && toStorefrontImageUrl(u) !== rawImage && (rawImage === '/logo.png' || u !== '/logo.png'),
          );
          const nextImgs = [rawImage, ...filteredExisting].slice(0, 9);
          updateData.image = rawImage;
          updateData.images = JSON.stringify(nextImgs);
        }

        if (errors.length > 0) {
          plannedRows.push({
            action: 'error',
            errors,
            preview: {
              rowNumber,
              action: 'error',
              id: matched.id,
              sku: rawSku || matched.sku || null,
              partNumber: presentCols.has('partNumber') ? normalizedPartNumber : matched.partNumber,
              name: rawName || matched.name,
              price: parsedPrice ?? matched.price,
              stock: parsedStock ?? matched.stock,
              discountPercent: parsedDiscount ?? matched.discountPercent,
              message: errors.join(' '),
              errors,
            },
          });
        } else {
          // Keep in-memory SKU ownership synced so sequential SKU releases/reassignments within one CSV succeed.
          if (presentCols.has('sku')) {
            const oldNormSku = matched.sku?.trim().toLowerCase() ?? '';
            if (oldNormSku && bySku.get(oldNormSku)?.id === matched.id && oldNormSku !== normSku) {
              bySku.delete(oldNormSku);
            }
            if (normSku) {
              bySku.set(normSku, matched);
            }
          }
          const matchReason = rawId ? 'cocok ID' : 'cocok SKU';
          plannedRows.push({
            action: 'update',
            targetId: matched.id,
            updateData,
            preview: {
              rowNumber,
              action: 'update',
              id: matched.id,
              sku: presentCols.has('sku') ? (rawSku || null) : (matched.sku ?? null),
              partNumber: presentCols.has('partNumber') ? normalizedPartNumber : matched.partNumber,
              name: rawName || matched.name,
              price: parsedPrice ?? matched.price,
              previousPrice: matched.price,
              stock: parsedStock ?? matched.stock,
              previousStock: matched.stock,
              discountPercent: parsedDiscount ?? matched.discountPercent,
              message: `Perbarui produk (${matchReason})`,
            },
          });
        }
      } else {
        // Create new product (only when no unknown ID error was supplied)
        if (!rawId) {
          if (!rawName) errors.push('Nama produk wajib diisi untuk produk baru.');
          if (parsedPrice === null) errors.push('Harga wajib diisi dengan bilangan bulat positif.');
          if (!parsedCategory) errors.push('Kategori wajib diisi untuk produk baru.');
          if (parsedStock === null) errors.push('Stok wajib diisi (0 atau lebih).');
        }

        if (errors.length > 0) {
          plannedRows.push({
            action: 'error',
            errors,
            preview: {
              rowNumber,
              action: 'error',
              id: rawId || undefined,
              sku: rawSku || null,
              partNumber: normalizedPartNumber,
              name: rawName || undefined,
              price: parsedPrice ?? undefined,
              stock: parsedStock ?? undefined,
              discountPercent: parsedDiscount ?? undefined,
              message: errors.join(' '),
              errors,
            },
          });
        } else {
          const cleanImage = rawImage || '/logo.png';
          // Never derive public URL slugs from internal admin-only SKU.
          const baseSlug = slugifyProduct(rawName, hasRealPartNumber(normalizedPartNumber) ? normalizedPartNumber : null) || 'part';
          let slug = baseSlug;
          while (usedSlugs.has(slug)) {
            slug = `${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
          }
          usedSlugs.add(slug);

          plannedRows.push({
            action: 'create',
            createData: {
              slug,
              sku: rawSku || null,
              name: rawName,
              price: parsedPrice!,
              description: rawDescription,
              image: cleanImage,
              images: JSON.stringify([cleanImage]),
              category: parsedCategory!,
              partNumber: normalizedPartNumber,
              compatibility: rawCompatibility,
              fitmentYears: rawFitmentYears || null,
              fitmentVariant: rawFitmentVariant || null,
              stock: parsedStock!,
              weight: parsedWeight ?? 500,
              length: parsedLength ?? 0,
              width: parsedWidth ?? 0,
              height: parsedHeight ?? 0,
              condition: parsedCondition ?? 'New',
              discountPercent: parsedDiscount ?? 0,
            },
            preview: {
              rowNumber,
              action: 'create',
              sku: rawSku || null,
              partNumber: normalizedPartNumber,
              name: rawName,
              price: parsedPrice!,
              stock: parsedStock!,
              discountPercent: parsedDiscount ?? 0,
              message: 'Tambah produk baru',
            },
          });
        }
      }
    }

    const createCount = plannedRows.filter(r => r.action === 'create').length;
    const updateCount = plannedRows.filter(r => r.action === 'update').length;
    const errorCount = plannedRows.filter(r => r.action === 'error').length;

    if (dryRun) {
      return res.json({
        dryRun: true,
        mode: importMode,
        unknownHeaders: parsed.unknownHeaders,
        summary: {
          totalRows: plannedRows.length,
          validRows: createCount + updateCount,
          createCount,
          updateCount,
          errorCount,
        },
        rows: plannedRows.map(r => r.preview),
      });
    }

    const log = await prisma.cSVImportLog.create({
      data: {
        filename: safeFilename,
        status: 'PROCESSING',
        totalRows: plannedRows.length,
        successRows: 0,
        failedRows: 0,
      },
    });

    let createdCount = 0;
    let updatedCount = 0;
    const rowErrors: Array<{ rowNumber: number; sku?: string | null; message: string }> = [];

    for (const plan of plannedRows) {
      if (plan.action === 'error') {
        rowErrors.push({
          rowNumber: plan.preview.rowNumber,
          sku: plan.preview.sku ?? null,
          message: plan.errors.join(' '),
        });
        continue;
      }

      try {
        if (plan.action === 'create') {
          await prisma.product.create({ data: plan.createData });
          createdCount++;
        } else {
          if (Object.keys(plan.updateData).length > 0) {
            await prisma.product.update({ where: { id: plan.targetId }, data: plan.updateData });
          }
          updatedCount++;
        }
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          rowErrors.push({
            rowNumber: plan.preview.rowNumber,
            sku: plan.preview.sku ?? null,
            message: productUniqueConflictMessage(err),
          });
        } else if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
          rowErrors.push({
            rowNumber: plan.preview.rowNumber,
            sku: plan.preview.sku ?? null,
            message: 'Produk tidak ditemukan saat menyimpan perubahan.',
          });
        } else {
          rowErrors.push({
            rowNumber: plan.preview.rowNumber,
            sku: plan.preview.sku ?? null,
            message: 'Gagal menyimpan baris ke database.',
          });
        }
      }
    }

    const successRows = createdCount + updatedCount;
    const failedRows = rowErrors.length;
    const finalStatus: 'COMPLETED' | 'FAILED' = successRows === 0 && failedRows > 0 ? 'FAILED' : 'COMPLETED';
    const cappedErrors = rowErrors.slice(0, 100);

    await prisma.cSVImportLog.update({
      where: { id: log.id },
      data: {
        status: finalStatus,
        successRows,
        failedRows,
        errors: JSON.stringify(cappedErrors),
        completedAt: new Date(),
      },
    });

    clearCategoryCache();

    return res.json({
      dryRun: false,
      logId: log.id,
      status: finalStatus,
      mode: importMode,
      totalRows: plannedRows.length,
      createdCount,
      updatedCount,
      successRows,
      failedRows,
      errors: cappedErrors,
    });
  } catch (error) {
    console.error('Error processing CSV import:', error);
    return res.status(500).json({ error: 'Gagal memproses impor CSV produk.' });
  }
});

app.get('/api/admin/products/import-logs', authenticateAdmin, async (_req, res) => {
  try {
    const logs = await prisma.cSVImportLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 15,
    });
    res.json(
      logs.map(log => {
        let parsedErrors: Array<{ rowNumber?: number; sku?: string | null; message: string }> = [];
        if (log.errors) {
          try {
            const raw: unknown = JSON.parse(log.errors);
            if (Array.isArray(raw)) {
              parsedErrors = raw.filter(
                (item): item is { rowNumber?: number; sku?: string | null; message: string } =>
                  !!item && typeof item === 'object' && typeof (item as { message?: unknown }).message === 'string',
              );
            }
          } catch {
            parsedErrors = [];
          }
        }
        return {
          id: log.id,
          filename: log.filename,
          status: log.status,
          totalRows: log.totalRows,
          successRows: log.successRows,
          failedRows: log.failedRows,
          errors: parsedErrors,
          createdAt: log.createdAt.toISOString(),
          completedAt: log.completedAt ? log.completedAt.toISOString() : null,
        };
      }),
    );
  } catch (error) {
    console.error('Error fetching CSV import logs:', error);
    res.status(500).json({ error: 'Gagal memuat riwayat impor CSV.' });
  }
});

app.delete('/api/products/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const deleted = await prisma.$transaction(async tx => {
      // Serialize deletion with the conditional stock decrement in checkout.
      await tx.$queryRaw`SELECT id FROM Product WHERE id = ${id} FOR UPDATE`;
      const reservations = await tx.order.findMany({
        where: { status: 'Pending', items: { contains: id } }, select: { items: true },
      });
      if (reservations.some(row => (JSON.parse(row.items) as Order['items']).some(item => item.product?.id?.toLowerCase() === id.toLowerCase()))) return false;
      await tx.product.delete({ where: { id } });
      return true;
    });
    if (!deleted) return res.status(409).json({ error: 'Produk masih dipesan. Selesaikan pesanan sebelum menghapusnya.' });
    clearCategoryCache();
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Gagal menghapus produk.' });
  }
});

// ==========================================
// API: ORDERS
// ==========================================
function formatOrder(order: DbOrder) {
  const { checkoutKey, checkoutFingerprint, ...details } = order;
  const paymentDetails = visiblePaymentDetails(order.paymentDetails, order.status === 'Pending');
  const legacyCheckout = order.paymentMethod === 'WhatsApp' && order.status === 'Pending';
  const isPending = order.status === 'Pending' && (legacyCheckout || ['QRIS', 'Virtual Account', 'Credit Card'].includes(order.paymentMethod ?? '') || paymentDetails.midtrans);
  const history: Order['trackingHistory'] = JSON.parse(order.trackingHistory) ?? [];
  for (const entry of history) {
    if (entry.location === 'NakulaGarage WhatsApp Order') {
      entry.location = 'NakulaGarage';
      entry.description = 'Pesanan diterima.';
    }
  }
  const paymentToken = isPending && process.env.JWT_SECRET
    ? jwt.sign({ purpose: 'payment', orderId: order.id }, process.env.JWT_SECRET, { expiresIn: '25h' })
    : undefined;
  return {
    ...details,
    shippingFee: order.shippingFee ?? 0,
    status: order.status as OrderStatus,
    paymentMethod: legacyCheckout ? 'QRIS' as const : order.paymentMethod as Order['paymentMethod'],
    shippingCourier: order.shippingCourier as Order['shippingCourier'],
    items: JSON.parse(order.items),
    paymentDetails,
    paymentToken,
    trackingHistory: history,
    createdAt: order.createdAt.toISOString(),
    paymentDueAt: order.paymentDueAt?.toISOString() ?? null
  };
}

// Settlement, expiry and manual cancellation all compete for the same Pending row.
async function checkPayment(order: DbOrder, now: Date, purchaseId?: string) {
  const details = readPaymentDetails(order.paymentDetails);
  const link = details.midtrans;
  if (!link) return 'unlinked';
  const config = midtransConfig();
  if (!config) throw new Error('Midtrans unavailable');
  const detail = await getPaymentLink(link, config);
  if (!detail) return 'missing';
  if (detail.gross_amount !== order.total || (detail.custom_field1 && detail.custom_field1 !== order.id)) {
    throw new Error('Payment does not match order');
  }
  const paid = detail.purchases.find(
    (p) => p.payment_status === 'SETTLEMENT' || (link.channel === 'credit_card' && p.payment_status === 'CAPTURE'),
  );
  if (paid) {
    if (purchaseId && paid.order_id !== purchaseId) return 'mismatch';
    if (!paid.order_id || !matchesPurchasePaymentMethod(link.channel, paid.payment_method) || paid.amount_currency !== 'IDR' || paid.amount_value !== order.total) {
      throw new Error('Unexpected Midtrans purchase');
    }
    const paidAt = now.toISOString();
    const channelLabel = midtransChannelLabel(link.channel);
    const paymentMethod = orderPaymentMethodForChannel(link.channel);
    const history = JSON.parse(order.trackingHistory) ?? [];
    history.unshift({
      status: 'Pembayaran Lunas', location: 'Midtrans', timestamp: paidAt,
      description: `Pembayaran ${channelLabel} telah diverifikasi oleh Midtrans.`,
    });
    const { count } = await prisma.order.updateMany({
      where: { id: order.id, status: 'Pending', paymentDetails: order.paymentDetails, total: order.total },
      data: {
        status: 'Paid', paymentMethod, trackingHistory: JSON.stringify(history),
        paymentDetails: JSON.stringify({ ...details, paidAt, purchaseId: paid.order_id }),
      },
    });
    if (count && process.env.RESEND_API_KEY?.trim()) {
      await sendEmail(
        order.customerEmail,
        `Pembayaran Lunas ${order.id} — NakulaGarage`,
        `<p>Halo ${escapeHtml(order.customerName)},</p><p>Pembayaran ${escapeHtml(channelLabel)} sebesar <strong>Rp ${order.total.toLocaleString('id-ID')}</strong> untuk pesanan <strong>${escapeHtml(order.id)}</strong> sudah kami terima. Pesanan Anda segera kami siapkan.</p>`
      ).catch(() => {});
    }
    return count ? 'paid' : 'changed';
  }
  if (detail.usage === 0 && Date.parse(detail.expires_at) <= +now
    && detail.purchases.every(p => ['EXPIRE', 'CANCEL', 'DENY', 'FAILURE'].includes(p.payment_status))) {
    return 'closed';
  }
  return 'pending';
}

async function releaseOrderStock(order: DbOrder, status: 'Cancelled' | 'Expired', now: Date, description?: string) {
  const link = readPaymentDetails(order.paymentDetails).midtrans;
  if (link) {
    // A QR code can remain payable after its link closes.
    if (Date.parse(link.expiresAt) > +now || (order.paymentDueAt && order.paymentDueAt > now)) return false;
    const result = await checkPayment(order, now);
    if (result !== 'closed' && result !== 'missing') return false;
  }
  return prisma.$transaction(async tx => {
    const history = JSON.parse(order.trackingHistory) ?? [];
    history.unshift({
      status: status === 'Expired' ? 'Batas Pembayaran Lewat' : 'Pesanan Dibatalkan',
      location: 'NakulaGarage',
      timestamp: now.toISOString(),
      description: description || (status === 'Expired'
        ? 'Batas pembayaran telah lewat. Stok dikembalikan.'
        : 'Pesanan dibatalkan oleh admin. Stok dikembalikan.')
    });
    const { count } = await tx.order.updateMany({
      where: { id: order.id, status: 'Pending', paymentDetails: order.paymentDetails, paymentDueAt: status === 'Expired' ? { lte: now } : undefined },
      data: { status, trackingHistory: JSON.stringify(history) }
    });
    if (!count) return false;

    for (const { product, quantity } of JSON.parse(order.items) as Order['items']) {
      if (!product?.id || !Number.isSafeInteger(quantity) || quantity < 1) throw new Error('Invalid reserved order item');
      const restored = await tx.product.updateMany({ where: { id: product.id }, data: { stock: { increment: quantity } } });
      if (!restored.count) console.error('Produk reservasi lama sudah dihapus:', product.id);
    }
    return true;
  });
}

// Storefront requests only release reservations that require no provider call.
async function expireLocalReservations() {
  return sweepExpired(false, true);
}

let lastPublicSweepAt = 0;
async function expirePublicReservations() {
  if (!process.env.VITEST && Date.now() - lastPublicSweepAt < 30_000) return { released: 0, failed: 0 };
  lastPublicSweepAt = Date.now();
  return expireLocalReservations();
}

async function sweepExpired(withLink: boolean, singlePage = false) {
  const now = new Date();
  const batchSize = 50;
  const linked = { paymentDetails: { contains: '"midtrans' } };
  let cursor: DbOrder | undefined;
  let released = 0;
  let failed = 0;

  async function expire(order: DbOrder) {
    try {
      if (await releaseOrderStock(order, 'Expired', now)) released++;
    } catch {
      failed++;
      console.error('Gagal melepas stok pesanan kedaluwarsa:', order.id);
    }
  }

  while (true) {
    const orders: DbOrder[] = await prisma.order.findMany({
      where: {
        status: 'Pending',
        paymentDueAt: { lte: now },
        AND: withLink ? linked : { OR: [{ paymentDetails: null }, { NOT: linked }] },
        ...(cursor && { OR: [
          { paymentDueAt: { gt: cursor.paymentDueAt! } },
          { paymentDueAt: cursor.paymentDueAt, id: { gt: cursor.id } },
        ] }),
      },
      orderBy: [{ paymentDueAt: 'asc' }, { id: 'asc' }],
      take: batchSize,
    });
    // Limit concurrent database transactions and outbound requests per sweep.
    for (let i = 0; i < orders.length; i += 4) {
      await Promise.all(orders.slice(i, i + 4).map(expire));
    }
    if (singlePage || orders.length < batchSize) return { released, failed };
    cursor = orders[orders.length - 1];
  }
}

let runningSweep: Promise<{ released: number; failed: number }> | undefined;

export function expirePendingOrders() {
  // The local timer and cron can overlap while Midtrans is slow.
  runningSweep ??= (async () => {
    try {
      await prisma.adminLoginLimit.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    } catch { /* Non-fatal cleanup of expired rate-limit buckets. */ }
    const local = await sweepExpired(false);
    const gateway = await sweepExpired(true);
    return { released: local.released + gateway.released, failed: local.failed + gateway.failed };
  })().finally(() => { runningSweep = undefined; });
  return runningSweep;
}

app.get('/api/cron/expire-orders', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  const received = Buffer.from(req.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    return res.sendStatus(401);
  }

  try {
    const result = await expirePendingOrders();
    return res.status(result.failed ? 500 : 200).json(result);
  } catch (error) {
    console.error('Gagal menjalankan cron kedaluwarsa pesanan:', error);
    return res.sendStatus(500);
  }
});

app.get('/api/orders', authenticateAdmin, async (req, res) => {
  try {
    await expireLocalReservations();
    const dbOrders = await prisma.order.findMany({ orderBy: { createdAt: 'desc' } });
    
    const formattedOrders: Order[] = dbOrders.map(formatOrder);
    res.json(formattedOrders);
  } catch (e) {
    res.status(500).json({ error: 'Gagal memuat transaksi.' });
  }
});

app.get('/api/orders/customer', authenticateUser, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await expireLocalReservations();
    const dbOrders = await prisma.order.findMany({ where: { userId: req.user!.userId }, orderBy: { createdAt: 'desc' } });
    res.json(dbOrders.map(formatOrder));
  } catch (e) {
    console.error('Error fetching customer orders:', e);
    res.status(500).json({ error: 'Gagal memuat riwayat pesanan' });
  }
});

app.post('/api/shipping/international-quote', requireStoreOrigin, strictLimiter, readCustomerSession, async (req, res) => {
  const {
    customerName,
    customerEmail,
    customerPhone,
    countryCode,
    customCountry,
    cityPostal,
    customerAddress,
    preferredCarrier,
    acceptedCustomsTerms,
    items,
  } = req.body ?? {};

  if (
    typeof customerName !== 'string' || customerName.trim().length < 2 || customerName.trim().length > 120
    || typeof cityPostal !== 'string' || cityPostal.trim().length < 2 || cityPostal.trim().length > 120
    || typeof customerAddress !== 'string' || customerAddress.trim().length < 5 || customerAddress.trim().length > 1000
    || acceptedCustomsTerms !== true
    || !Array.isArray(items) || items.length === 0 || items.length > 50
  ) {
    return res.status(400).json({ error: 'Mohon lengkapi data alamat internasional dan persetujuan pabean.' });
  }

  const cleanEmail = normalizeEmail(customerEmail);
  if (!cleanEmail) {
    return res.status(400).json({ error: 'Format alamat email tidak valid.' });
  }

  const cleanPhone = normalizeInternationalPhone(customerPhone);
  if (!isValidInternationalPhone(cleanPhone)) {
    return res.status(400).json({ error: 'Gunakan nomor telepon/WhatsApp internasional dengan kode negara (contoh: +1 310 555 0199).' });
  }

  const country = resolveInternationalCountry(countryCode);
  if (!country) {
    return res.status(400).json({ error: 'Pilih negara tujuan internasional yang valid.' });
  }
  const countryName = country.code === 'OTHER'
    ? sanitizeQuoteField(typeof customCountry === 'string' ? customCountry : '', 80)
    : country.name;
  if (country.code === 'OTHER' && countryName.length < 2) {
    return res.status(400).json({ error: 'Tuliskan nama negara tujuan pengiriman.' });
  }

  const carrier = resolveInternationalCarrier(preferredCarrier);
  if (!carrier) {
    return res.status(400).json({ error: 'Pilih kurir ekspor yang tersedia (DHL Express, FedEx, atau Pos Indonesia EMS).' });
  }

  const quantities = new Map<string, number>();
  for (const item of items) {
    const id = item?.product?.id;
    const qty = item?.quantity;
    if (typeof id !== 'string' || quantities.has(id) || !Number.isInteger(qty) || qty < 1 || qty > 999) {
      return res.status(400).json({ error: 'Data barang pada permintaan ongkir tidak valid.' });
    }
    quantities.set(id, qty);
  }

  try {
    const ids = [...quantities.keys()];
    const dbProducts = await prisma.product.findMany({ where: { id: { in: ids } } });
    if (dbProducts.length !== ids.length) {
      return res.status(400).json({ error: 'Sebagian produk sudah tidak tersedia. Muat ulang keranjang Anda.' });
    }

    const lines = dbProducts.map((product) => ({ product, quantity: quantities.get(product.id)! }));
    const outOfStock = lines.find((l) => l.product.stock < l.quantity);
    if (outOfStock) {
      return res.status(400).json({ error: `Stok ${outOfStock.product.name} tidak mencukupi untuk ${outOfStock.quantity} unit.` });
    }

    const restricted = findRestrictedExportItems(lines.map((l) => ({ name: l.product.name, category: l.product.category })));
    if (restricted.length > 0) {
      return res.status(400).json({
        error: `Produk berikut tidak dapat dikirim via udara internasional (cairan/aki): ${restricted.map((r) => r.name).join(', ')}.`,
      });
    }

    const userId = req.user?.userId ?? null;
    const subtotalIdr = calculateSubtotal(lines, !!userId);
    if (!Number.isSafeInteger(subtotalIdr) || subtotalIdr <= 0) {
      return res.status(400).json({ error: 'Harga pesanan tidak valid.' });
    }

    const metrics = calculateInternationalPackageMetrics(
      lines.map(({ product, quantity }) => ({
        name: product.name,
        category: product.category,
        partNumber: product.partNumber,
        weight: product.weight,
        length: product.length,
        width: product.width,
        height: product.height,
        quantity,
      })),
    );

    const quoteId = 'INTL-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const quoteItems = lines.map(({ product, quantity }) => ({
      name: product.name,
      partNumber: product.partNumber,
      quantity,
      unitPriceIdr: getUnitPrice(product, !!userId),
    }));

    const links = buildInternationalQuoteLinks({
      quoteId,
      customerName: customerName.trim(),
      customerEmail: cleanEmail,
      customerPhone: cleanPhone,
      countryName,
      cityPostal: cityPostal.trim(),
      customerAddress: customerAddress.trim(),
      carrier,
      subtotalIdr,
      metrics,
      items: quoteItems,
    });

    let emailed = false;
    if (process.env.RESEND_API_KEY?.trim()) {
      const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL);
      const verifiedUserEmail = req.user?.email ? normalizeEmail(req.user.email) : '';
      const canEmailCustomer = Boolean(verifiedUserEmail && verifiedUserEmail === cleanEmail);
      const rowsHtml = quoteItems
        .map(
          (i) =>
            `<tr><td style="padding:6px;font-size:13px">${escapeHtml(i.name)}${hasRealPartNumber(i.partNumber) ? ` (${escapeHtml(i.partNumber)})` : ''}</td><td style="padding:6px;font-size:13px;text-align:center">x${i.quantity}</td><td style="padding:6px;font-size:13px;text-align:right">Rp ${(i.unitPriceIdr * i.quantity).toLocaleString('id-ID')}</td></tr>`,
        )
        .join('');
      const summaryHtml = `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:560px;margin:auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px">`
        + `<h2 style="margin:0 0 12px 0;color:#252724">International Shipping Quote ${escapeHtml(quoteId)}</h2>`
        + `<p style="font-size:14px">Recipient: <strong>${escapeHtml(customerName.trim())}</strong> (${escapeHtml(cleanPhone)} · ${escapeHtml(cleanEmail)})</p>`
        + `<p style="font-size:14px">Destination: <strong>${escapeHtml(cityPostal.trim())}, ${escapeHtml(countryName)}</strong><br/>${escapeHtml(customerAddress.trim())}</p>`
        + `<p style="font-size:14px">Preferred Carrier: <strong>${escapeHtml(carrier)}</strong> · Chargeable Weight: <strong>${metrics.chargeableWeightKg} kg</strong> (Actual ${metrics.actualWeightKg} kg / Vol ${metrics.volumetricWeightKg} kg)${metrics.isOversized ? ' — <strong>OVERSIZED</strong>' : ''}</p>`
        + `<table style="width:100%;border-collapse:collapse;margin:12px 0"><thead><tr><th style="text-align:left;padding:6px;border-bottom:1px solid #e2e8f0">Part</th><th style="text-align:center;padding:6px;border-bottom:1px solid #e2e8f0">Qty</th><th style="text-align:right;padding:6px;border-bottom:1px solid #e2e8f0">Subtotal</th></tr></thead><tbody>${rowsHtml}</tbody></table>`
        + `<p style="font-size:15px;font-weight:bold">Parts Subtotal (excl. freight): Rp ${subtotalIdr.toLocaleString('id-ID')}</p>`
        + `<p style="font-size:12px;color:#64748b">Customs duties and destination import taxes are borne by the buyer.</p></div>`;

      const tasks: Promise<boolean>[] = [];
      if (adminEmail) {
        tasks.push(sendEmail(adminEmail, `[WORLDWIDE QUOTE] ${quoteId} (${countryName}) — Rp ${subtotalIdr.toLocaleString('id-ID')}`, summaryHtml));
      }
      // Never relay emails to arbitrary unauthenticated third-party addresses (anti-spam relay).
      if (canEmailCustomer) {
        tasks.push(sendEmail(cleanEmail, `International Shipping Quote ${quoteId} — NakulaGarage`, summaryHtml));
      }
      if (tasks.length > 0) {
        const results = await Promise.allSettled(tasks);
        emailed = results.some((r) => r.status === 'fulfilled' && r.value === true);
      }
    }

    return res.status(201).json({
      quoteId,
      subtotalIdr,
      countryName,
      carrier,
      metrics,
      items: quoteItems,
      whatsappUrl: links.whatsappUrl,
      mailtoUrl: links.mailtoUrl,
      emailed,
    });
  } catch (error) {
    console.error('International quote error:', error instanceof Error ? error.name : 'unknown');
    return res.status(500).json({ error: 'Gagal memproses permintaan ongkir internasional.' });
  }
});

app.get('/api/admin/payment-channels', authenticateAdmin, (_req, res) => {
  res.set('Cache-Control', 'no-store');
  const channels = allowedMidtransChannels().map((id) => ({
    id,
    label: midtransChannelLabel(id),
    maxAmount: channelMaxAmount(id),
  }));
  return res.json({ channels });
});

app.post('/api/orders', requireStoreOrigin, strictLimiter, readCustomerSession, async (req, res) => {
  const { customerName, customerEmail, customerPhone, customerAddress, destination, items, shippingService, shippingCourier } = req.body ?? {};
  const checkoutKey = req.get('Idempotency-Key')?.toLowerCase();
  if (!checkoutKey || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(checkoutKey)) {
    return res.status(400).json({ error: 'Sesi checkout tidak valid. Muat ulang halaman.' });
  }

  if (typeof customerName !== 'string' || !customerName.trim() || customerName.trim().length > 255 || !customerEmail
    || typeof customerAddress !== 'string' || !customerAddress.trim() || customerAddress.trim().length > 2000 || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Mohon lengkapi data pemesanan.' });
  }

  const rawCityId = req.body.destination_city_id ?? destination?.cityId;
  const destinationCityId = typeof rawCityId === 'string' || Number.isSafeInteger(rawCityId) ? String(rawCityId).trim() : '';
  const localCity = localCities.find(city => city.id === destinationCityId);
  const cityName = localCity?.city_name ?? (req.body.destination_city_name ?? destination?.cityName);
  const province = localCity?.province ?? (req.body.destination_province ?? destination?.province);
  const apiKey = process.env.RAJAONGKIR_API_KEY;
  const hasLiveDestination = !!apiKey && apiKey !== 'your-rajaongkir-api-key' && /^\d{1,10}$/.test(destinationCityId);
  if ((!localCity && !hasLiveDestination) || typeof cityName !== 'string' || !cityName.trim() || cityName.length > 255
    || typeof province !== 'string' || !province.trim() || province.length > 255) {
    return res.status(400).json({ error: 'Pilih kota atau kabupaten tujuan dari daftar.' });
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

  // KEAMANAN VALIDASI FORM INPUT SISI SERVER (REGEX + NORMALISASI)
  const cleanEmail = normalizeEmail(customerEmail);
  const cleanPhone = normalizePhone(customerPhone);

  if (!cleanEmail) {
    return res.status(400).json({ error: 'Format alamat email tidak valid.' });
  }

  if (!isValidPhone(cleanPhone)) {
    return res.status(400).json({ error: 'Format nomor HP tidak valid. Harus berupa 10-14 digit nomor HP Indonesia.' });
  }

  const requestedCourierCode = shippingCourier !== undefined && shippingCourier !== null && shippingCourier !== ''
    ? resolveCourierCode(shippingCourier)
    : null;
  if (shippingCourier !== undefined && shippingCourier !== null && shippingCourier !== '' && !requestedCourierCode) {
    return res.status(400).json({ error: 'Kurir pengiriman tidak valid.' });
  }

  const userId = req.user?.userId ?? null;
  if (req.body.memberCheckout === true && !userId) return res.status(401).json({ error: 'Sesi sudah habis. Masuk kembali sebelum checkout.' });
  const checkoutFingerprint = crypto.createHash('sha256').update(JSON.stringify([
    userId, customerName.trim(), cleanEmail, cleanPhone, customerAddress.trim(),
    destinationCityId, cityName.trim(), province.trim(), requestedCourierCode || null, shippingService || null, [...quantities].sort()
  ])).digest('hex');
  const replayOrder = async () => {
    let existing = await prisma.order.findUnique({ where: { checkoutKey } });
    if (!existing) return false;
    if (existing.checkoutFingerprint !== checkoutFingerprint) {
      res.status(409).json({ error: 'Sesi checkout sudah dipakai untuk data pesanan lain.' });
      return true;
    }
    const now = new Date();
    if (existing.status === 'Pending' && existing.paymentDueAt && existing.paymentDueAt <= now
      && !readPaymentDetails(existing.paymentDetails).midtrans) {
      await releaseOrderStock(existing, 'Expired', now);
      existing = await prisma.order.findUniqueOrThrow({ where: { id: existing.id } });
    }
    res.status(200).json(formatOrder(existing));
    return true;
  };

  try {
    if (await replayOrder()) return;
    const gateway = midtransConfig();
    if (!gateway || !process.env.JWT_SECRET?.trim()) {
      return res.status(503).json({ error: 'Pembayaran QRIS sedang tidak tersedia. Coba lagi nanti.' });
    }
    if (gateway.mode === 'production' && !userId && (!emailLinkBase() || !process.env.EMAIL_FROM?.trim())) {
      return res.status(503).json({ error: 'Pelacakan pesanan tamu sedang tidak tersedia. Masuk ke akun untuk checkout.' });
    }
    await expireLocalReservations();
    const ids = [...quantities.keys()];
    const dbProducts = await prisma.product.findMany({ where: { id: { in: ids } } });
    if (dbProducts.length !== ids.length) {
      return res.status(400).json({ error: 'Sebagian produk sudah tidak tersedia. Muat ulang keranjang Anda.' });
    }
    const lines = dbProducts.map(product => ({ product, quantity: quantities.get(product.id)! }));
    const subtotal = calculateSubtotal(lines, !!userId);
    if (!Number.isSafeInteger(subtotal) || subtotal <= 0 || lines.some(l => l.product.price < 0)) {
      return res.status(400).json({ error: 'Harga pesanan tidak valid. Muat ulang keranjang.' });
    }
    const totalWeight = lines.reduce((sum, l) => sum + l.product.weight * l.quantity, 0);

    // Ongkir dihitung di server: RajaOngkir (multi-kurir/kargo) jika tersedia, selain itu flat-rate minimal 1 kg.
    let shippingFee = 9000 * Math.max(1, Math.ceil(totalWeight / 1000));
    let shippingCourierLabel: CourierLabel = requestedCourierCode ? COURIER_LABELS[requestedCourierCode] : 'JNE';
    let selectedService: string | null = null;
    let selectedServiceEtd: string | null = null;
    if (hasLiveDestination && totalWeight > 0) {
      try {
        const query = requestedCourierCode ?? DEFAULT_MULTI_COURIER;
        const costs = await fetchShippingCosts(apiKey, destinationCityId, totalWeight, query);
        const pick = (requestedCourierCode && shippingService
          ? costs.find(c => c.courierCode === requestedCourierCode && c.service === shippingService)
          : undefined)
          ?? (shippingService ? costs.find(c => c.service === shippingService) : undefined)
          ?? costs[0];
        if (pick) {
          shippingFee = pick.cost;
          shippingCourierLabel = pick.courier;
          selectedService = pick.service;
          selectedServiceEtd = pick.etd;
        }
      } catch (error: any) {
        console.error('RajaOngkir gagal, memakai ongkir flat-rate:', error.message);
      }
    }

    const maxCheckoutTotal = maxCheckoutTotalForChannels(allowedMidtransChannels());
    if (subtotal + shippingFee > maxCheckoutTotal) {
      return res.status(400).json({ error: `Total termasuk ongkir melebihi batas transaksi Rp${maxCheckoutTotal.toLocaleString('id-ID')}. Kurangi isi keranjang.` });
    }
    const paymentDetails: Order['paymentDetails'] = {};
    const orderId = 'TRX-' + crypto.randomBytes(8).toString('hex').toUpperCase();
    const createdAt = new Date();
    const paymentDueAt = new Date(createdAt.getTime() + PAYMENT_WINDOW_MS);

    const initialTracking = [
      {
        status: 'Menunggu Pembayaran',
        location: 'NakulaGarage',
        timestamp: new Date().toISOString(),
        description: 'Setelah admin mengonfirmasi ongkir, buka pesanan untuk membayar dengan QRIS.'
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

    // Klaim kunci sebelum menyentuh stok, supaya retry saat stok habis tetap mendapat pesanan yang sama.
    const newOrder = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          id: orderId,
          customerName: customerName.trim(),
          customerEmail: cleanEmail,
          customerPhone: cleanPhone,
          customerAddress: customerAddress.trim(),
          destinationCityId,
          destinationCityName: cityName.trim(),
          destinationProvince: province.trim(),
          selectedService,
          selectedServiceEtd,
          items: JSON.stringify(orderItems),
          subtotal,
          shippingFee,
          total: subtotal + shippingFee,
          status: 'Pending',
          checkoutKey,
          checkoutFingerprint,
          paymentDueAt,
          createdAt,
          paymentMethod: 'QRIS',
          paymentDetails: JSON.stringify(paymentDetails),
          shippingCourier: shippingCourierLabel,
          trackingNumber: '',
          trackingHistory: JSON.stringify(initialTracking),
          userId
        }
      });
      // Stok dikurangi secara kondisional di dalam transaksi supaya dua checkout bersamaan tidak oversell.
      for (const { product, quantity } of lines) {
        const { count } = await tx.product.updateMany({
          where: { id: product.id, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } }
        });
        if (count === 0) throw new OrderInputError(`Stok ${product.name} tidak mencukupi untuk ${quantity} unit.`);
      }
      if (userId) {
        await tx.user.update({
          where: { id: userId },
          data: {
            name: created.customerName,
            phone: created.customerPhone,
            address: created.customerAddress,
            city: cityName.trim().slice(0, 100),
          },
        });
      }
      return created;
    });

    if (!process.env.RESEND_API_KEY?.trim()) return res.status(201).json(formatOrder(newOrder));
    // ==========================================
    // ORDER CONFIRMATION EMAIL (via Resend)
    // ==========================================
    const orderItemsHtml = orderItems
      .map((item) => `<tr><td style="padding:6px;font-size:13px">${escapeHtml(item.product.name)}${hasRealPartNumber(item.product.partNumber) ? ` (${escapeHtml(item.product.partNumber)})` : ''}</td><td style="padding:6px;font-size:13px;text-align:center">x${item.quantity}</td><td style="padding:6px;font-size:13px;text-align:right">Rp ${item.product.price.toLocaleString('id-ID')}</td></tr>`)
      .join('');
    const totalItems = orderItems.reduce((s, i) => s + i.quantity, 0);

    const confirmationHtml = `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:520px;margin:auto;background:#fff;border:1px solid #eee;border-radius:12px;overflow:hidden">
  <div style="background:#EB1C24;padding:16px 20px">
    <span style="color:#fff;font-size:18px;font-weight:bold">NakulaGarage</span>
    <span style="color:#fff;font-size:13px;margin-left:8px">• Toko Suku Cadang Mobil</span>
  </div>
  <div style="padding:24px">
    <h3 style="margin:0 0 16px 0;color:#1e293b;font-size:17px">Konfirmasi Pesanan</h3>
    <p style="margin:0 0 12px 0;font-size:14px">Halo ${escapeHtml(customerName)},</p>
    <p style="margin:0 0 16px 0;font-size:14px">Pesanan <strong>${orderId}</strong> menunggu konfirmasi ongkir. Buka menu Pesanan untuk membayar dengan QRIS. Buka QRIS sebelum ${formatPaymentDeadline(qrisLinkCutoff(paymentDueAt))}. Batas bayar ${formatPaymentDeadline(paymentDueAt)}.</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px;margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px">
        <span style="color:#64748b">Total Barang</span>
        <span style="font-weight:bold">${totalItems} barang</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px">
        <span style="color:#64748b">Subtotal</span>
        <span>Rp ${subtotal.toLocaleString('id-ID')}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px">
        <span style="color:#64748b">Estimasi ongkir (${escapeHtml(shippingCourierLabel)})</span>
        <span>Rp ${shippingFee.toLocaleString('id-ID')}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:15px;font-weight:bold;border-top:1px solid #e2e8f0;padding-top:10px;margin-top:10px">
        <span>Estimasi total</span>
        <span style="color:#EB1C24">Rp ${(subtotal + shippingFee).toLocaleString('id-ID')}</span>
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <thead><tr><th style="text-align:left;padding:6px;border-bottom:1px solid #eee">Produk</th><th style="text-align:center;padding:6px;border-bottom:1px solid #eee">Qty</th><th style="text-align:right;padding:6px;border-bottom:1px solid #eee">Harga</th></tr></thead>
      <tbody>${orderItemsHtml}</tbody>
    </table>
  </div>
  <div style="background:#f8fafc;padding:14px 20px;font-size:11px;color:#94a3b8;border-top:1px solid #eee">
    &copy; 2026 NakulaGarage.
  </div>
</div>`;

    const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL);
    const emailTasks: Promise<unknown>[] = [
      sendEmail(
        cleanEmail,
        `Konfirmasi Pesanan ${orderId} — NakulaGarage`,
        confirmationHtml
      ).catch(() => console.error('Order confirmation email failed.')),
    ];
    if (adminEmail) {
      emailTasks.push(
        sendEmail(
          adminEmail,
          `Pesanan Baru ${orderId} — Rp ${(subtotal + shippingFee).toLocaleString('id-ID')}`,
          `<p>Pesanan baru masuk dari <strong>${escapeHtml(customerName.trim())}</strong> (${escapeHtml(cleanPhone)}).</p><p>ID: <strong>${escapeHtml(orderId)}</strong> · Tujuan: ${escapeHtml(cityName.trim())}, ${escapeHtml(province.trim())} · Estimasi Total: Rp ${(subtotal + shippingFee).toLocaleString('id-ID')}</p><p>Buka Backoffice Admin untuk mengonfirmasi ongkir dan membuat tautan QRIS.</p>`
        ).catch(() => {})
      );
    }
    await Promise.allSettled(emailTasks);
    return res.status(201).json(formatOrder(newOrder));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) {
      try {
        if (await replayOrder()) return;
      } catch (replayError) {
        console.error('Gagal memuat ulang pesanan:', replayError);
      }
      return res.status(503).json({ error: 'Checkout belum terkonfirmasi. Silakan coba lagi.' });
    }
    console.error(error);
    if (error instanceof OrderInputError) return res.status(400).json({ error: error.message });
    res.status(500).json({ error: 'Terjadi kesalahan sistem saat membuat pesanan.' });
  }
});

// A receipt only authorizes a payment check for one order, including for guest checkout.
app.post('/api/orders/payment-status', requireStoreOrigin, (req, res, next) => sharedLimit(req, res, next, 'payment', 60), async (req, res) => {
  let id: string;
  try {
    const claim = jwt.verify(req.body?.token, process.env.JWT_SECRET!, { algorithms: ['HS256'] });
    if (typeof claim !== 'object' || claim.purpose !== 'payment' || typeof claim.orderId !== 'string') {
      return res.sendStatus(403);
    }
    id = claim.orderId;
  } catch {
    return res.sendStatus(403);
  }
  try {
    let order = await prisma.order.findUnique({ where: { id } });
    if (!order) return res.sendStatus(404);
    if (order.status === 'Pending') {
      const now = new Date();
      if (order.paymentDueAt && order.paymentDueAt <= now) {
        await releaseOrderStock(order, 'Expired', now);
      } else if (readPaymentDetails(order.paymentDetails).midtrans?.url) {
        await checkPayment(order, now);
      }
      order = await prisma.order.findUniqueOrThrow({ where: { id } });
    }
    const { status, total, shippingFee, paymentDueAt } = order;
    const { midtrans } = visiblePaymentDetails(order.paymentDetails, status === 'Pending');
    return res.json({ id, status, total, shippingFee, paymentDueAt, paymentDetails: { midtrans } });
  } catch {
    return res.status(503).json({ error: 'Status QRIS belum dapat diperiksa. Coba lagi nanti.' });
  }
});

app.post('/api/orders/:id/payment-link', authenticateAdmin, async (req, res) => {
  const config = midtransConfig();
  if (!config) return res.status(503).json({ error: 'Konfigurasi Midtrans belum tersedia.' });
  const enabledChannels = allowedMidtransChannels();
  const { shippingFee, channel } = req.body ?? {};
  const selectedChannel = channel === undefined
    ? (enabledChannels.includes('other_qris') ? 'other_qris' : enabledChannels[0])
    : channel;
  if (!Number.isSafeInteger(shippingFee) || shippingFee < 0 || !isSupportedMidtransChannel(selectedChannel) || !enabledChannels.includes(selectedChannel)) {
    return res.status(400).json({ error: `Masukkan ongkir final dalam rupiah. Kanal yang diizinkan: ${enabledChannels.join(', ')}.` });
  }

  try {
    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!order) return res.sendStatus(404);
    // Pre-reservation WhatsApp orders had no deadline. Start their first payment window on admin confirmation.
    const firstWindow = order.paymentMethod === 'WhatsApp' && !order.paymentDueAt;
    const due = firstWindow ? new Date(Date.now() + PAYMENT_WINDOW_MS) : order.paymentDueAt;
    if (order.status !== 'Pending' || !due || +due <= Date.now()) {
      return res.status(409).json({ error: 'Pesanan tidak lagi menunggu pembayaran atau tidak memiliki batas bayar.' });
    }

    const details = readPaymentDetails(order.paymentDetails);
    const pending = { id: order.id, status: 'Pending', paymentDueAt: order.paymentDueAt };
    const total = Math.round(order.subtotal) + shippingFee;
    if (!Number.isSafeInteger(total) || total < 1) return res.status(400).json({ error: 'Total pembayaran tidak valid.' });

    const channelLimit = channelMaxAmount(selectedChannel);
    if (total > channelLimit) {
      return res.status(400).json({ error: `Total termasuk ongkir melebihi batas ${midtransChannelLabel(selectedChannel)} Rp${channelLimit.toLocaleString('id-ID')}.` });
    }
    let link = details.midtrans;
    let savedDetails = order.paymentDetails;
    const qrCutoff = qrisLinkCutoff(due);
    if (link) {
      if (link.environment !== config.mode || link.channel !== selectedChannel || Date.parse(link.expiresAt) !== +qrCutoff) {
        return res.status(409).json({ error: 'Tautan lama berbeda dari konfigurasi kanal pembayaran saat ini.' });
      }
      if (shippingFee !== order.shippingFee) return res.status(409).json({ error: 'Ongkir sudah dikunci untuk tautan ini.' });
    }
    if (+qrCutoff <= Date.now()) {
      return res.status(409).json({ error: 'Waktu tersisa tidak cukup untuk membuka tautan pembayaran baru.' });
    }
    if (link?.url) return res.json(formatOrder(order));
    if (!link) {
      link = { id: crypto.randomUUID(), environment: config.mode, channel: selectedChannel, expiresAt: qrCutoff.toISOString() };
      savedDetails = JSON.stringify({ ...details, midtrans: link });
      const claim = await prisma.order.updateMany({
        where: { ...pending, paymentDetails: order.paymentDetails },
        data: {
          paymentMethod: orderPaymentMethodForChannel(selectedChannel),
          paymentDueAt: due,
          shippingFee,
          total,
          paymentDetails: savedDetails,
        },
      });
      if (!claim.count) return res.status(409).json({ error: 'Pesanan sudah berubah. Muat ulang detail pesanan.' });
    }

    // The reference is stored before calling Midtrans so an interrupted request can recover the same link.
    const url = await createPaymentLink(link, total, order.id, config);
    await prisma.order.updateMany({
      where: { ...pending, paymentDetails: savedDetails, paymentDueAt: { gt: new Date() } },
      data: { paymentDetails: JSON.stringify({ ...details, midtrans: { ...link, url } }) },
    });
    const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    if (updated.status !== 'Pending' || !updated.paymentDueAt || +updated.paymentDueAt <= Date.now()) {
      return res.status(409).json({ error: 'Pesanan tidak lagi menunggu pembayaran.' });
    }
    if (process.env.RESEND_API_KEY?.trim()) {
      const channelLabel = midtransChannelLabel(link.channel);
      await sendEmail(
        updated.customerEmail,
        `Tautan ${channelLabel} Siap untuk Pesanan ${updated.id} — NakulaGarage`,
        `<p>Halo ${escapeHtml(updated.customerName)},</p><p>Ongkir final pesanan <strong>${escapeHtml(updated.id)}</strong> telah dikonfirmasi (Rp ${shippingFee.toLocaleString('id-ID')}). Total akhir: <strong>Rp ${total.toLocaleString('id-ID')}</strong>.</p><p><a href="${escapeHtml(url)}">Bayar sekarang dengan ${escapeHtml(channelLabel)}</a> sebelum ${escapeHtml(formatPaymentDeadline(qrCutoff))} (batas bayar ${escapeHtml(formatPaymentDeadline(updated.paymentDueAt))}).</p>`
      ).catch(() => {});
    }
    return res.json(formatOrder(updated));
  } catch (error) {
    console.error('Gagal membuat tautan Midtrans:', error instanceof Error ? error.name : 'unknown');
    return res.status(502).json({ error: 'Tautan pembayaran belum tersedia. Periksa konfigurasi Midtrans, lalu coba lagi dengan ongkir yang sama.' });
  }
});

app.post(['/api/webhooks/midtrans', '/api/webhooks/midtrans-sandbox'], async (req, res) => {
  const config = midtransConfig();
  if (!config) return res.sendStatus(503);
  if (req.path.endsWith('-sandbox') && config.mode !== 'sandbox') return res.sendStatus(404);
  const body = req.body ?? {};
  if (!signedNotification(body, config.signatureKey)) return res.sendStatus(403);
  const { custom_field1: orderId, order_id: purchaseId } = body;
  const expired = body.transaction_status === 'expire';
  const capturedCard = body.transaction_status === 'capture' && body.payment_type === 'credit_card' && body.fraud_status === 'accept';
  if (!expired && body.transaction_status !== 'settlement' && !capturedCard) return res.sendStatus(204);
  if (typeof orderId !== 'string' || !/^TRX-[A-F0-9]{8}(?:[A-F0-9]{8})?$/.test(orderId)) return res.sendStatus(400);
  const enabledChannels = allowedMidtransChannels();
  if (!enabledChannels.some((ch) => matchesWebhookPaymentType(ch, body.payment_type)) || (body.currency && body.currency !== 'IDR')) {
    return res.sendStatus(409);
  }
  if (!expired && (body.status_code !== '200' || (body.fraud_status && body.fraud_status !== 'accept'))) return res.sendStatus(409);
  try {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.status !== 'Pending') return res.sendStatus(204);
    const link = readPaymentDetails(order.paymentDetails).midtrans;
    if (!link || !matchesWebhookPaymentType(link.channel, body.payment_type)) return res.sendStatus(409);
    if (Number(body.gross_amount) !== order.total) return res.sendStatus(409);
    if (expired) {
      const now = new Date();
      if (order.paymentDueAt && order.paymentDueAt <= now && link) {
        await releaseOrderStock(order, 'Expired', now);
      }
      return res.sendStatus(204);
    }
    const result = await checkPayment(order, new Date(), purchaseId);
    if (result === 'unlinked' || result === 'mismatch') return res.sendStatus(409);
    if (result === 'changed') {
      const current = await prisma.order.findUnique({ where: { id: orderId } });
      if (current && PAID_STATUSES.includes(current.status)) return res.sendStatus(204);
    }
    return res.sendStatus(result === 'paid' ? 204 : 503);
  } catch {
    return res.sendStatus(503);
  }
});

// DIKUNCI: Pembaruan status pesanan manual oleh admin (termasuk input resi manual)
app.post('/api/orders/:id/update-status', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { status, description, location } = req.body;
  const trackingNumber = typeof req.body.trackingNumber === 'string' ? req.body.trackingNumber.trim() : '';

  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Status tidak valid. Pilih salah satu: ${ORDER_STATUSES.join(', ')}.` });
  }

  try {
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) return res.status(404).json({ error: 'Order tidak ditemukan.' });

    const now = new Date();
    if (order.status === 'Pending' && order.paymentDueAt && order.paymentDueAt <= now) {
      await releaseOrderStock(order, 'Expired', now);
      return res.status(409).json({ error: 'Batas pembayaran sudah lewat. Muat ulang pesanan untuk melihat status terbaru.' });
    }
    if (status === 'Cancelled' && order.status === 'Cancelled') return res.json(formatOrder(order));
    if (order.status === 'Cancelled' || order.status === 'Expired') {
      return res.status(409).json({ error: 'Pesanan sudah ditutup.' });
    }
    if (order.status !== 'Pending' && ['Cancelled', 'Pending'].includes(status)) {
      return res.status(409).json({ error: 'Pesanan yang sudah dibayar tidak bisa dibatalkan dari menu ini.' });
    }
    if (status === 'Cancelled') {
      if (!await releaseOrderStock(order, 'Cancelled', now, description)) {
        return res.status(409).json({ error: 'Pesanan berubah atau masih menunggu kepastian pembayaran. Muat ulang pesanan.' });
      }
      return res.json(formatOrder(await prisma.order.findUniqueOrThrow({ where: { id } })));
    }
    if (order.status === 'Pending' && (['QRIS', 'Virtual Account', 'Credit Card', 'WhatsApp'].includes(order.paymentMethod ?? '') || readPaymentDetails(order.paymentDetails).midtrans)) {
      return res.status(409).json({ error: 'Status pesanan menunggu konfirmasi pembayaran dari Midtrans.' });
    }

    if (['QRIS', 'Virtual Account', 'Credit Card'].includes(order.paymentMethod ?? '') && status === 'Paid') {
      return order.status === 'Paid' ? res.json(formatOrder(order)) : res.status(409).json({ error: 'Pembayaran sudah tercatat.' });
    }
    const finalTrackingNumber = trackingNumber || order.trackingNumber.trim();
    if (status === 'Shipped' && !finalTrackingNumber) {
      return res.status(400).json({ error: 'Masukkan nomor resi dari kurir sebelum menandai pesanan dikirim.' });
    }
    if (finalTrackingNumber.length > 100) {
      return res.status(400).json({ error: 'Nomor resi maksimal 100 karakter.' });
    }

    const history = JSON.parse(order.trackingHistory) ?? [];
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

    const { count } = await prisma.order.updateMany({
      where: { id, status: order.status, paymentDetails: order.paymentDetails, ...(order.paymentDueAt && order.status === 'Pending' && { paymentDueAt: { gt: new Date() } }) },
      data: {
        status: status as OrderStatus,
        trackingNumber: finalTrackingNumber,
        trackingHistory: JSON.stringify(history)
      }
    });

    if (!count) return res.status(409).json({ error: 'Status pesanan sudah berubah atau batas bayar telah lewat.' });
    const updatedOrder = await prisma.order.findUniqueOrThrow({ where: { id } });
    if (status === 'Shipped' && finalTrackingNumber && process.env.RESEND_API_KEY?.trim()) {
      await sendEmail(
        updatedOrder.customerEmail,
        `Pesanan ${updatedOrder.id} Telah Dikirim — NakulaGarage`,
        `<p>Halo ${escapeHtml(updatedOrder.customerName)},</p><p>Pesanan <strong>${escapeHtml(updatedOrder.id)}</strong> telah dikirim melalui <strong>${escapeHtml(updatedOrder.shippingCourier || 'JNE')}</strong>.</p><p>Nomor Resi: <strong>${escapeHtml(finalTrackingNumber)}</strong></p>`
      ).catch(() => {});
    }
    res.json(formatOrder(updatedOrder));
  } catch (error) {
    res.status(500).json({ error: 'Gagal memperbarui status.' });
  }
});

// DIKUNCI: Metrik penjualan untuk dasbor admin
app.get('/api/metrics', authenticateAdmin, async (req, res) => {
  try {
    const dbOrders = await prisma.order.findMany({
      select: { status: true, subtotal: true, items: true },
    });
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
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fiveYearsAgo = new Date(today.getFullYear() - 4, 0, 1);
    const dbOrders = await prisma.order.findMany({
      where: { status: { in: PAID_STATUSES }, createdAt: { gte: fiveYearsAgo } },
      select: { status: true, subtotal: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    const completedOrders = dbOrders.filter(o => PAID_STATUSES.includes(o.status));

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
    const weekLabels: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      weekLabels.push(d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }));
    }
    const weekly = groupByPeriod(completedOrders, d => d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }), weekLabels);

    // MONTHLY: Last 12 months
    const monthLabels: string[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      monthLabels.push(d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' }));
    }
    const monthly = groupByPeriod(completedOrders, d => d.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' }), monthLabels);

    // YEARLY: Last 5 years
    const currentYear = today.getFullYear();
    const yearLabels: string[] = [];
    for (let i = 4; i >= 0; i--) {
      yearLabels.push(String(currentYear - i));
    }
    const yearly = groupByPeriod(completedOrders, d => String(d.getFullYear()), yearLabels);

    res.json({ weekly, monthly, yearly });
  } catch (error) {
    console.error('Error fetching sales chart data:', error);
    res.status(500).json({ error: 'Gagal mengambil data chart penjualan.' });
  }
});

// =========================================
// API: RAJAONGKIR SHIPPING INTEGRATION (Komerce V2)
// =========================================

const rajaOngkirOrigin = () => process.env.RAJAONGKIR_ORIGIN_CITY_ID || '14';

// GET /api/shipping/cities — Search cities via RajaOngkir V2
app.get('/api/shipping/cities', shippingLimiter, async (req, res) => {
  const { search } = req.query;
  const apiKey = process.env.RAJAONGKIR_API_KEY;

  if (typeof search !== 'string' || search.trim().length < 2) {
    return res.status(400).json({ error: 'Parameter "search" wajib diisi.' });
  }

  const query = search.trim().toLowerCase();
  const localResults = () => res.json(localCities
    .filter(city => city.city_name.toLowerCase().includes(query))
    .slice(0, 10));
  if (!apiKey || apiKey === 'your-rajaongkir-api-key') return localResults();

  try {
    const response = await fetch(
      `https://rajaongkir.komerce.id/api/v1/destination/domestic-destination?origin_id=${encodeURIComponent(rajaOngkirOrigin())}&search=${encodeURIComponent(search)}&limit=10`,
      { 
        headers: { 'key': apiKey },
        signal: AbortSignal.timeout(10000) 
      }
    );
    const data = await response.json() as any;

    // RajaOngkir V2 format: data.meta.code & data.data
    const statusCode = data.meta?.code;
    if (!response.ok || (statusCode && statusCode !== 200)) return localResults();

    const results = (data.data || []) as any[];
    const cities = results.map((c: any) => ({
      id: c.id,
      city_name: c.city_name || c.name,
      province: c.province_name || c.province,
      type: 'city',
      postal_code: c.zip_code || ''
    }));

    if (!cities.length) return localResults();
    return res.json(cities);
  } catch (error: any) {
    console.error('Error fetching cities:', error.message);
    return localResults();
  }
});

async function fetchShippingCosts(apiKey: string, destination: string, weight: number, courier: string): Promise<ShippingOption[]> {
  const response = await fetch('https://rajaongkir.komerce.id/api/v1/calculate/domestic-cost', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'key': apiKey },
    body: new URLSearchParams({
      origin: rajaOngkirOrigin(),
      origin_type: 'city',
      destination,
      destination_type: 'city',
      weight: String(weight),
      courier
    }),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json() as any;
  if (!response.ok || (data.meta?.code && data.meta.code !== 200)) {
    throw new Error(`RajaOngkir error ${data.meta?.code || response.status}`);
  }
  const singleFallback = !courier.includes(':') ? (resolveCourierCode(courier) ?? undefined) : undefined;
  return normalizeShippingCosts(data.data || [], singleFallback);
}

// POST /api/shipping/calculate — Calculate shipping cost via RajaOngkir (multi-courier & cargo)
app.post('/api/shipping/calculate', shippingLimiter, async (req, res) => {
  const { destination, weight, courier } = req.body ?? {};
  const apiKey = process.env.RAJAONGKIR_API_KEY;

  if (!apiKey || apiKey === 'your-rajaongkir-api-key') {
    return res.status(503).json({ error: 'RajaOngkir API belum dikonfigurasi. Silakan set RAJAONGKIR_API_KEY di .env' });
  }

  const cleanDest = typeof destination === 'string' || Number.isSafeInteger(destination) ? String(destination).trim() : '';
  const cleanWeight = Number(weight);
  const courierQuery = resolveCourierQuery(courier === undefined ? 'all' : courier);

  if (!/^\d{1,10}$/.test(cleanDest) || !Number.isSafeInteger(cleanWeight) || cleanWeight < 1 || cleanWeight > 500_000 || !courierQuery) {
    return res.status(400).json({ error: 'Tujuan, berat (1–500.000 g), dan kurir (JNE/J&T/SiCepat/Lion/POS/TIKI) tidak valid.' });
  }

  try {
    res.json(await fetchShippingCosts(apiKey, cleanDest, cleanWeight, courierQuery));
  } catch (error: any) {
    console.error('Error calculating shipping cost:', error.message);
    res.status(502).json({ error: 'Gagal menghitung ongkos kirim dari RajaOngkir.' });
  }
});

const accountEmailMessage = 'Jika email terdaftar, cek kotak masuk dan folder spam. Jika tautan belum datang, coba lagi nanti.';
const guestEmailMessage = 'Jika ada pesanan tamu dengan email ini, cek kotak masuk dan folder spam.';
const emailUnavailable = { error: 'Layanan email sedang tidak tersedia. Coba lagi nanti.' };

function emailLinkBase(): URL | null {
  if (!process.env.RESEND_API_KEY?.trim() || !process.env.JWT_SECRET?.trim()) return null;
  try {
    const configured = process.env.BASE_URL || (process.env.NODE_ENV !== 'production' ? 'http://localhost:3000' : '');
    const base = new URL('/', configured);
    if (base.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && base.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))) return base;
  } catch {
    // Missing or invalid base URL disables emailed links.
  }
  return null;
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

app.post('/api/orders/guest/request-link', requireStoreOrigin, strictLimiter, async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!email) return res.status(400).json({ error: 'Masukkan email yang dipakai saat checkout.' });
  const link = emailLinkBase();
  if (!link) return res.status(503).json(emailUnavailable);
  try {
    // MySQL's accent-insensitive comparison can match more than one email address.
    const matches = await prisma.order.findMany({ where: { customerEmail: email, userId: null }, select: { customerEmail: true } });
    if (matches.some(match => normalizeEmail(match.customerEmail) === email)) {
      const token = jwt.sign({ email, purpose: 'guest-orders' }, process.env.JWT_SECRET!, { expiresIn: '15m' });
      link.hash = new URLSearchParams({ guestOrderToken: token }).toString();
      await sendEmail(email, 'Lihat pesanan tamu NakulaGarage',
        `<p><a href="${escapeHtml(link.href)}">Lihat pesanan tamu</a>. Tautan berlaku 15 menit.</p>`);
    }
    return res.status(202).json({ message: guestEmailMessage });
  } catch {
    console.error('Guest order email request failed.');
    return res.status(503).json(emailUnavailable);
  }
});

app.post('/api/orders/guest/view', requireStoreOrigin, strictLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const invalid = { error: 'Tautan pesanan tidak valid atau kedaluwarsa. Minta tautan baru.' };
  let email: string;
  try {
    const payload = jwt.verify(req.body.token, process.env.JWT_SECRET!, { algorithms: ['HS256'] });
    if (typeof payload !== 'object' || payload.purpose !== 'guest-orders' || typeof payload.email !== 'string') {
      return res.status(400).json(invalid);
    }
    email = payload.email;
  } catch {
    return res.status(400).json(invalid);
  }
  try {
    await expireLocalReservations();
    const dbOrders = await prisma.order.findMany({ where: { customerEmail: email, userId: null }, orderBy: { createdAt: 'desc' } });
    return res.json(dbOrders.filter(order => normalizeEmail(order.customerEmail) === email).map(formatOrder));
  } catch {
    console.error('Guest order history could not be loaded.');
    return res.status(503).json({ error: 'Riwayat pesanan gagal dimuat. Coba lagi nanti.' });
  }
});

const passwordVersion = (hash: string) => crypto.createHash('sha256').update(hash).digest('hex');

app.post('/api/auth/forgot-password', requireStoreOrigin, strictLimiter, async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!email) return res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
  const link = emailLinkBase();
  if (!link) return res.status(503).json(emailUnavailable);
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && normalizeEmail(user.email) === email) {
      const currentHash = await credentialPasswordHash(user.id);
      if (!currentHash) return res.status(202).json({ message: accountEmailMessage });
      const token = jwt.sign(
        { userId: user.id, purpose: 'password-reset', passwordVersion: passwordVersion(currentHash) },
        process.env.JWT_SECRET!, { expiresIn: '1h' }
      );
      link.hash = new URLSearchParams({ token }).toString();
      await sendEmail(user.email, 'Reset Password NakulaGarage',
        `<p><a href="${escapeHtml(link.href)}">Buat password baru</a>. Tautan berlaku satu jam dan hanya bisa dipakai sekali.</p>`);
    }
    return res.status(202).json({ message: accountEmailMessage });
  } catch {
    console.error('Password reset email request failed.');
    return res.status(503).json(emailUnavailable);
  }
});


// POST /api/auth/reset-password — Set password baru dengan token valid
app.post('/api/auth/reset-password', requireStoreOrigin, strictLimiter, async (req, res) => {
  const { token, password } = req.body;
  if (typeof token !== 'string' || typeof password !== 'string' || !token || !password) {
    return res.status(400).json({ error: 'Token dan password baru wajib diisi.' });
  }
  const error = passwordPolicyError(password);
  if (error) return res.status(400).json({ error });
  const invalid = { error: 'Tautan reset tidak valid, sudah dipakai, atau kedaluwarsa. Minta tautan baru.' };
  try {
    let payload: any;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET || '', { algorithms: ['HS256'] });
    } catch {
      return res.status(400).json(invalid);
    }
    if (payload?.purpose !== 'password-reset' || typeof payload.userId !== 'string' || typeof payload.passwordVersion !== 'string') {
      return res.status(400).json(invalid);
    }

    const currentHash = await credentialPasswordHash(payload.userId);
    if (!currentHash || passwordVersion(currentHash) !== payload.passwordVersion) return res.status(400).json(invalid);
    if (!await replaceCustomerPassword(payload.userId, currentHash, password)) {
      return res.status(400).json(invalid);
    }
    clearCustomerCookie(res);
    clearBetterAuthCookies(res);

    res.json({ message: 'Password berhasil diubah. Silakan masuk dengan password baru.' });
  } catch (error: any) {
    console.error('Error reset password:', error.message);
    res.status(500).json({ error: 'Gagal mereset password.' });
  }
});

// ==========================================
// API: PRODUCT REVIEWS (Verified Buyer Reviews)
// ==========================================
app.get('/api/products/:id/reviews', async (req, res) => {
  try {
    const [reviews, stats] = await Promise.all([
      prisma.review.findMany({
        where: { productId: req.params.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true, rating: true, title: true, content: true, isVerified: true, createdAt: true,
          user: { select: { name: true } },
        },
      }),
      prisma.review.aggregate({
        where: { productId: req.params.id },
        _avg: { rating: true },
        _count: { _all: true },
      }),
    ]);
    const count = stats?._count?._all ?? reviews.length;
    const averageRating = count
      ? Number((stats?._avg?.rating ?? (reviews.reduce((sum, r) => sum + r.rating, 0) / Math.max(1, reviews.length))).toFixed(1))
      : 0;
    res.json({
      count,
      averageRating,
      items: reviews.map(r => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        content: r.content,
        isVerified: r.isVerified,
        authorName: r.user?.name || 'Member',
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch {
    res.status(503).json({ error: 'Ulasan belum dapat dimuat.' });
  }
});

app.post('/api/products/:id/reviews', requireStoreOrigin, strictLimiter, authenticateUser, async (req, res) => {
  const { rating, title, content } = req.body ?? {};
  const cleanRating = Number(rating);
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanContent = typeof content === 'string' ? content.trim() : '';
  if (!Number.isInteger(cleanRating) || cleanRating < 1 || cleanRating > 5) {
    return res.status(400).json({ error: 'Rating harus berupa angka 1 sampai 5.' });
  }
  if (cleanTitle.length > 255 || cleanContent.length < 5 || cleanContent.length > 2000) {
    return res.status(400).json({ error: 'Ulasan minimal 5 karakter (maks 2000 karakter).' });
  }
  try {
    const productItem = await prisma.product.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!productItem) return res.status(404).json({ error: 'Produk tidak ditemukan.' });

    const paidOrders = await prisma.order.findMany({
      where: { userId: req.user!.userId, status: { in: PAID_STATUSES } },
      select: { id: true, items: true },
    });
    const matchedOrder = paidOrders.find(o => {
      try {
        return (JSON.parse(o.items) as Order['items']).some(item => item.product?.id === productItem.id);
      } catch {
        return false;
      }
    });

    const saved = await prisma.review.upsert({
      where: { userId_productId: { userId: req.user!.userId, productId: productItem.id } },
      update: { rating: cleanRating, title: cleanTitle || null, content: cleanContent, isVerified: !!matchedOrder, orderId: matchedOrder?.id ?? null },
      create: {
        userId: req.user!.userId,
        productId: productItem.id,
        rating: cleanRating,
        title: cleanTitle || null,
        content: cleanContent,
        isVerified: !!matchedOrder,
        orderId: matchedOrder?.id ?? null,
      },
      select: { id: true, rating: true, title: true, content: true, isVerified: true, createdAt: true, user: { select: { name: true } } },
    });

    res.status(201).json({
      id: saved.id,
      rating: saved.rating,
      title: saved.title,
      content: saved.content,
      isVerified: saved.isVerified,
      authorName: saved.user?.name || 'Member',
      createdAt: saved.createdAt.toISOString(),
    });
  } catch {
    res.status(500).json({ error: 'Gagal menyimpan ulasan.' });
  }
});

// ==========================================
// API: PART REQUESTS (FeatureSuggestion)
// ==========================================
const PART_REQUEST_STATUSES = ['pending', 'planned', 'in stock', 'discontinued'] as const;

app.post('/api/part-requests', requireStoreOrigin, strictLimiter, readCustomerSession, async (req, res) => {
  const { partName, brand, model, notes, contactInfo } = req.body ?? {};
  const cleanPart = typeof partName === 'string' ? partName.trim() : '';
  const cleanBrand = typeof brand === 'string' ? brand.trim() : '';
  const cleanModel = typeof model === 'string' ? model.trim() : '';
  const cleanNotes = typeof notes === 'string' ? notes.trim() : '';
  const cleanContact = typeof contactInfo === 'string' ? contactInfo.trim() : '';
  if (!cleanPart || cleanPart.length > 255 || !cleanBrand || cleanBrand.length > 100
    || !cleanModel || cleanModel.length > 100 || !cleanContact || cleanContact.length > 255
    || cleanNotes.length > 1000) {
    return res.status(400).json({ error: 'Lengkapi nama part, merek, model mobil, dan kontak yang valid.' });
  }
  try {
    const created = await prisma.featureSuggestion.create({
      data: {
        partName: cleanPart,
        brand: cleanBrand,
        model: cleanModel,
        notes: cleanNotes || null,
        contactInfo: cleanContact,
        userId: req.user?.userId ?? null,
      },
    });
    res.status(201).json({ id: created.id, status: created.status });
  } catch {
    res.status(500).json({ error: 'Gagal mengirim permintaan part.' });
  }
});

app.get('/api/admin/part-requests', authenticateAdmin, async (_req, res) => {
  try {
    const rows = await prisma.featureSuggestion.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
    res.json(rows.map(r => ({ ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() })));
  } catch {
    res.status(500).json({ error: 'Gagal memuat permintaan part.' });
  }
});

app.patch('/api/admin/part-requests/:id', authenticateAdmin, async (req, res) => {
  const status = req.body?.status;
  if (typeof status !== 'string' || !PART_REQUEST_STATUSES.includes(status as typeof PART_REQUEST_STATUSES[number])) {
    return res.status(400).json({ error: 'Status permintaan part tidak valid.' });
  }
  try {
    const updated = await prisma.featureSuggestion.update({ where: { id: req.params.id }, data: { status } });
    res.json({ ...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString() });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return res.status(404).json({ error: 'Permintaan part tidak ditemukan.' });
    }
    res.status(500).json({ error: 'Gagal memperbarui status permintaan part.' });
  }
});
