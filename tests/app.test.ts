import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { db, adminToken, customerToken, resetToken, bearer, product } from './helpers';

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock('resend', () => ({ Resend: class { emails = { send: sendMail }; } }));
vi.mock('express-rate-limit', async importOriginal => ({
  ...await importOriginal<typeof import('express-rate-limit')>(),
  default: () => (_req: any, _res: any, next: any) => next()
}));

const { app, installStorefrontNotFound } = await import('../app');
installStorefrontNotFound();

const order = (over: object = {}) => ({
  id: 'TRX-1', customerName: 'A', customerEmail: 'a@b.co', customerPhone: '081234567890',
  customerAddress: 'Jl. X', items: '[]', paymentDetails: '{}', trackingHistory: '[]',
  status: 'Pending', subtotal: 0, shippingFee: 0, total: 0, shippingCourier: 'JNE',
  trackingNumber: '', userId: null, createdAt: new Date(), ...over,
});

const qrDetails = {
  payment_link_type: 'FIXED_AMOUNT', enabled_payments: ['other_qris'], usage_limit: 1,
  currency: 'IDR', expires_at: new Date(0).toISOString(), usage: 0, purchases: [],
};
const qrPurchase = { order_id: 'purchase-1', payment_method: 'QRIS', amount_currency: 'IDR' };

const checkout = (over: object = {}) => ({
  customerName: 'Budi', customerEmail: 'budi@mail.com', customerPhone: '081234567890',
  customerAddress: 'Jl. Merdeka 1', destination_city_id: 'id:3273',
  items: [{ product: { id: 'p1' }, quantity: 2 }], ...over,
});
const postCheckout = () => request(app).post('/api/orders')
  .set({ Host: 'shop.example', Origin: 'https://shop.example' })
  .set('Idempotency-Key', '115bd53d-7066-4a2e-9a68-f85d2330f043');
const adminOrigin = { Host: '127.0.0.1:3000', Origin: 'http://127.0.0.1:3000' };
const adminCookie = { ...adminOrigin, Cookie: `ng_admin_session=${'a'.repeat(64)}` };

const customerCookie = { ...adminOrigin, Cookie: `ng_customer_session=${'b'.repeat(64)}` };

describe('Better Auth pilot routes', () => {
  it('exposes Google availability and removes the legacy Google signup routes', async () => {
    const config = await request(app).get('/api/auth/google/config').expect(200);
    expect(typeof config.body.enabled).toBe('boolean');
    await request(app).get('/api/auth/google/start').expect(410);
    await request(app).post('/api/auth/google/finish').set(adminOrigin).send({}).expect(410);
  });
});

beforeEach(() => {
  vi.clearAllMocks();
  sendMail.mockResolvedValue({ data: { id: 'mail-1' }, error: null });
  db.$transaction.mockImplementation((fn: any) => fn(db));
  db.order.findMany.mockImplementation(async (args: any) => args.where?.paymentDueAt ? [] : [order()]);
  db.order.findUnique.mockResolvedValue(null);
  db.order.updateMany.mockResolvedValue({ count: 1 });
  db.order.create.mockImplementation(({ data }: any) => Promise.resolve(data));
  db.product.findMany.mockResolvedValue([product()]);
  db.product.updateMany.mockResolvedValue({ count: 1 });
  db.user.findUnique.mockResolvedValue({ id: 'u1', name: 'Budi', email: 'budi@mail.com' });
  db.betterAuthAccount.findFirst.mockResolvedValue(null);
  db.customerSession.findUnique.mockResolvedValue({ userId: 'u1' });
  db.adminSession.findUnique.mockResolvedValue({ tokenHash: 'active' });
  db.$executeRaw.mockResolvedValue(1);
  db.adminLoginLimit.findUniqueOrThrow.mockResolvedValue({ attempts: 1, expiresAt: new Date(Date.now() + 900_000) });
  db.review.aggregate.mockResolvedValue({ _avg: { rating: null }, _count: { _all: 0 } });
  db.review.findMany.mockResolvedValue([]);
  db.featureSuggestion.findMany.mockResolvedValue([]);
});

describe('shared customer and checkout limits', () => {
  it.each([['/api/auth/login', 16], ['/api/orders', 11]])('blocks %s when its bucket is full', async (url, attempts) => {
    db.adminLoginLimit.findUniqueOrThrow.mockResolvedValue({ attempts, expiresAt: new Date(Date.now() + 900_000) });
    const result = await request(app).post(url).set(adminOrigin).send({}).expect(429);
    expect(Number(result.headers['retry-after'])).toBeGreaterThan(0);
    expect(db.user.findUnique).not.toHaveBeenCalled();
    expect(db.order.create).not.toHaveBeenCalled();
  });

  it('fails closed when the shared store is unavailable', async () => {
    db.$executeRaw.mockRejectedValueOnce(new Error('database unavailable'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try { await request(app).post('/api/auth/login').set(adminOrigin).send({}).expect(503); }
    finally { log.mockRestore(); }
  });
});

describe('admin routes', () => {
  it('allows the exact HTTPS deployment origin and rejects another origin', async () => {
    await request(app).get('/api/products').set('Host', 'store.vercel.app')
      .set('Origin', 'https://store.vercel.app').expect('Access-Control-Allow-Origin', 'https://store.vercel.app').expect(200);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await request(app).get('/api/products').set('Host', 'store.vercel.app')
        .set('Origin', 'https://evil.example');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    } finally { log.mockRestore(); }
  });
  it('serves the production CSP without inline scripts or eval', async () => {
    const response = await request(app).get('/api/products').expect(200);
    const scriptPolicy = response.headers['content-security-policy'].split(';').find((directive: string) => directive.trim().startsWith('script-src '));
    expect(scriptPolicy?.trim()).toBe("script-src 'self'");
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });

  it('blocks login before checking credentials when the shared bucket is full', async () => {
    db.adminLoginLimit.findUniqueOrThrow.mockResolvedValue({ attempts: 6, expiresAt: new Date(Date.now() + 900_000) });
    const result = await request(app).post('/api/admin/login').set(adminOrigin)
      .set('X-Forwarded-For', '192.0.2.8').send({ pin: 'test-admin-pin' }).expect(429);
    expect(Number(result.headers['retry-after'])).toBeGreaterThan(0);
    expect(db.adminLoginLimit.findUniqueOrThrow).toHaveBeenCalledWith({ where: { bucket: '127.0.0.1' } });
    expect(db.adminSession.create).not.toHaveBeenCalled();
  });

  it('fails closed when the shared login limiter is unavailable', async () => {
    db.$executeRaw.mockRejectedValueOnce(new Error('test database failure'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await request(app).post('/api/admin/login').set(adminOrigin).send({ pin: 'test-admin-pin' }).expect(503);
      expect(db.adminSession.create).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it('accepts a stored admin session and prevents response caching', async () => {
    await request(app).get('/api/orders').set(adminCookie).expect('Cache-Control', 'no-store').expect(200);
    expect(db.adminSession.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ expiresAt: { gt: expect.any(Date) } })
    }));
  });

  it.each([adminToken(), customerToken(), resetToken()])('ignores bearer tokens for admin access', async (token) => {
    await request(app).get('/api/orders').set(bearer(token)).expect(401);
    await request(app).post('/api/products').set(adminOrigin).set(bearer(token)).send({}).expect(401);
    expect(db.product.create).not.toHaveBeenCalled();
  });

  it('rejects cross-origin admin requests even from an allowed CORS origin', async () => {
    const headers = { ...adminCookie, Origin: 'https://www.nakulagarage.com' };
    await request(app).get('/api/orders').set(headers).expect(403);
    await request(app).post('/api/admin/logout').set(headers).expect(403);
    await request(app).delete('/api/products/p1').set(headers).expect(403);
    expect(db.adminSession.findUnique).not.toHaveBeenCalled();
    expect(db.adminSession.deleteMany).not.toHaveBeenCalled();
    expect(db.product.delete).not.toHaveBeenCalled();
  });

  it('issues a Secure HttpOnly cookie and revokes its stored session on logout', async () => {
    vi.stubEnv('ADMIN_PIN_HASH', await bcrypt.hash('test-admin-pin', 4));
    const origin = { Host: 'nakulagarage.com', Origin: 'https://nakulagarage.com' };
    const sessions = new Set<string>();
    db.adminSession.create.mockImplementation(async ({ data }: any) => sessions.add(data.tokenHash));
    db.adminSession.deleteMany.mockImplementation(async ({ where }: any) => sessions.delete(where.tokenHash));
    db.adminSession.findUnique.mockImplementation(async ({ where }: any) =>
      sessions.has(where.tokenHash) ? { tokenHash: where.tokenHash } : null
    );
    try {
      const response = await request(app).post('/api/admin/login').set(origin).send({ pin: 'test-admin-pin' }).expect(200);
      expect(response.body).toEqual({ success: true, role: 'admin' });
      const cookie = response.headers['set-cookie'][0] as string;
      expect(cookie).toMatch(/Path=\/api;.*HttpOnly; Secure; SameSite=Strict/);
      const [nameValue] = cookie.split(';');
      const hash = createHash('sha256').update(nameValue.split('=')[1]).digest('hex');
      expect(sessions.has(hash)).toBe(true);
      const authenticated = { ...origin, Cookie: nameValue };
      await request(app).get('/api/admin/session').set(authenticated).expect(200);
      const logout = await request(app).post('/api/admin/logout').set(authenticated).expect(204);
      expect(logout.headers['set-cookie'][0]).toContain('ng_admin_session=;');
      expect(sessions.has(hash)).toBe(false);
      await request(app).get('/api/admin/session').set(authenticated).expect(401);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('customer session', () => {
  it('accepts a customer session cookie on /api/auth/me', async () => {
    await request(app).get('/api/auth/me').set(customerCookie).expect(200);
  });

  it('issues a protected cookie and stores only its hash on email login', async () => {
    const password = await bcrypt.hash('TestPassword123', 4);
    db.user.findUnique.mockResolvedValueOnce({ id: 'u1', email: 'budi@mail.com', name: 'Budi', password, emailVerified: true });
    db.betterAuthAccount.findFirst.mockResolvedValueOnce({ password });
    db.$queryRaw.mockResolvedValueOnce([{ password }]);
    const result = await request(app).post('/api/auth/login').set(adminOrigin)
      .send({ email: 'budi@mail.com', password: 'TestPassword123' }).expect(200);
    expect(result.body.token).toBeUndefined();
    const cookie = result.headers['set-cookie'][0];
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) expect(cookie).toContain(flag);
    const [pair] = cookie.split(';');
    const tokenHash = createHash('sha256').update(pair.split('=')[1]).digest('hex');
    expect(db.customerSession.create).toHaveBeenCalledWith({ data: {
      userId: 'u1', tokenHash, expiresAt: expect.any(Date),
    } });
    await request(app).post('/api/auth/logout').set(adminOrigin).set('Cookie', pair).expect(204);
    expect(db.customerSession.deleteMany).toHaveBeenCalledWith({ where: { tokenHash } });
    await request(app).get('/api/auth/me').set(bearer(customerToken())).expect(403);
  });

  it('rejects a login verified before a password change', async () => {
    const password = await bcrypt.hash('OldPassword1', 4);
    db.user.findUnique.mockResolvedValueOnce({ id: 'u1', email: 'budi@mail.com', password, emailVerified: true });
    db.betterAuthAccount.findFirst.mockResolvedValueOnce({ password });
    db.$queryRaw.mockResolvedValueOnce([{ password: 'updated-hash' }]);
    const result = await request(app).post('/api/auth/login').set(adminOrigin)
      .send({ email: 'budi@mail.com', password: 'OldPassword1' }).expect(401);
    expect(result.headers['set-cookie']).toBeUndefined();
    expect(db.customerSession.create).not.toHaveBeenCalled();
  });

  it('blocks customer account mutations without a same origin', async () => {
    await request(app).post('/api/auth/change-password').set('Cookie', customerCookie.Cookie).send({}).expect(403);
    const headers = { ...customerCookie, Origin: 'http://localhost:3001' };
    await request(app).post('/api/auth/reset-password').set(headers).send({}).expect(403);
    await request(app).put('/api/auth/me').set(headers).send({}).expect(403);
    await request(app).post('/api/auth/logout').set(headers).expect(403);
    expect(db.user.updateMany).not.toHaveBeenCalled();
    expect(db.customerSession.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects reset and admin tokens on /api/auth/me', async () => {
    await request(app).get('/api/auth/me').set(bearer(resetToken())).expect(403);
    await request(app).get('/api/auth/me').set(bearer(adminToken())).expect(403);
  });
});

describe('product fitment', () => {
  it('stores model, years, and variant on product creation', async () => {
    db.product.create.mockImplementation(async ({ data }: any) => data);
    const res = await request(app).post('/api/products').set(adminCookie).send({
      name: 'Cover dashboard', price: 200000, category: 'Interior', image: '/logo.png',
      compatibility: ' Toyota Corolla KE70 ', fitmentYears: '1980–1984', fitmentVariant: ' DX '
    }).expect(201);
    expect(res.body).toMatchObject({ compatibility: 'Toyota Corolla KE70', fitmentYears: '1980–1984', fitmentVariant: 'DX' });
  });

  it('can clear a variant without overwriting omitted fitment fields', async () => {
    db.product.update.mockImplementation(async ({ data }: any) => ({ images: '[]', ...data }));
    await request(app).put('/api/products/p1').set(adminCookie).send({ fitmentVariant: ' ' }).expect(200);
    expect(db.product.update.mock.calls[0][0].data).toMatchObject({
      compatibility: undefined, fitmentYears: undefined, fitmentVariant: null
    });
  });

  it('rejects invalid fitment input before writing', async () => {
    await request(app).put('/api/products/p1').set(adminCookie).send({ fitmentYears: 'y'.repeat(65) }).expect(400);
    expect(db.product.update).not.toHaveBeenCalled();
  });

  it('rejects non-integer or non-positive product prices, allows blank/shared partNumber, and returns 409 on duplicate sku', async () => {
    for (const badPrice of [-5000, 0, 1250.5]) {
      await request(app).post('/api/products').set(adminCookie).send({
        name: 'Kampas Rem', price: badPrice, category: 'Rem', image: '/logo.png',
      }).expect(400);
    }
    expect(db.product.create).not.toHaveBeenCalled();

    // Blank partNumber stays empty string (never auto-generated fake NG-XXXX) and sku is stored
    db.product.create.mockImplementationOnce(async ({ data }: any) => ({ id: 'p-new', ...data }));
    const created = await request(app).post('/api/products').set(adminCookie).send({
      name: 'Karet Mudflap Universal', price: 175000, category: 'Aksesoris', image: '/logo.png',
      sku: ' NG-ACC-002 ', partNumber: '   ',
    }).expect(201);
    expect(created.body.sku).toBe('NG-ACC-002');
    expect(created.body.partNumber).toBe('-');

    db.product.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002', clientVersion: '6.19.3', meta: { target: 'Product_sku_key' },
    }));
    const dup = await request(app).post('/api/products').set(adminCookie).send({
      name: 'Kampas Rem', price: 150000, category: 'Rem', image: '/logo.png', sku: 'NG-ACC-002', partNumber: '04465',
    }).expect(409);
    expect(dup.body.error).toMatch(/SKU/i);
  });
});

describe('GET /api/orders/customer', () => {
  it('requires an account session on the customer endpoint', async () => {
    await request(app).get('/api/orders/customer').expect(401);
    expect(db.order.findMany).not.toHaveBeenCalled();
  });

  it('uses the verified email and returns only guest orders', async () => {
    vi.stubEnv('RESEND_API_KEY', 'test');
    vi.stubEnv('BASE_URL', 'https://shop.example');
    db.order.findMany.mockImplementation(async (args: any) => args.where?.paymentDueAt ? [] : [
      order(), order({ id: 'TRX-2', customerEmail: 'á@b.co' }),
    ]);
    try {
      await request(app).post('/api/orders/guest/request-link').set(adminOrigin).send({ email: ' A@B.co ' }).expect(202);
      const html = sendMail.mock.calls[0][0].html;
      const token = new URLSearchParams(new URL(html.match(/href="([^"]+)"/)![1]).hash.slice(1)).get('guestOrderToken');
      const response = await request(app).post('/api/orders/guest/view').set(adminOrigin).send({ token }).expect(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body).toHaveLength(1);
      expect(response.body[0]).toMatchObject({ id: 'TRX-1' });
      expect(db.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { customerEmail: 'a@b.co', userId: null }
      }));
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('returns only the logged-in customer orders', async () => {
    db.customerSession.findUnique.mockResolvedValueOnce({ userId: 'u9' });
    await request(app).get('/api/orders/customer?email=other@b.co').set(customerCookie).expect(200);
    expect(db.order.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u9' } }));
  });
});

describe('POST /api/orders', () => {
  it.each(['', 'id:0000'])('rejects missing or unknown city %s before writing an order', async (destination_city_id) => {
    await postCheckout().send(checkout({ destination_city_id })).expect(400);
    expect(db.product.updateMany).not.toHaveBeenCalled();
    expect(db.order.create).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, '2', 1000])('rejects quantity %s', async (quantity) => {
    await postCheckout().send(checkout({ items: [{ product: { id: 'p1' }, quantity }] })).expect(400);
    expect(db.order.create).not.toHaveBeenCalled();
  });

  it('rejects unknown products', async () => {
    db.product.findMany.mockResolvedValue([]);
    await postCheckout().send(checkout()).expect(400);
  });

  it('rejects when stock runs out inside the checkout transaction', async () => {
    db.product.updateMany.mockResolvedValue({ count: 0 });
    const res = await postCheckout().send(checkout()).expect(400);
    expect(res.body.error).toContain('Kampas Rem');
    await expect(db.$transaction.mock.results.at(-1).value).rejects.toThrow('Stok Kampas Rem');
  });

  it('computes totals on the server and ignores client prices and shipping', async () => {
    db.product.findMany.mockResolvedValue([product({ discountPercent: 10, weight: 1200 })]);
    const res = await postCheckout()
      .send(checkout({ shippingFee: 1, items: [{ product: { id: 'p1', price: 1 }, quantity: 2 }] }))
      .expect(201);
    expect(res.body).toMatchObject({ subtotal: 180000, shippingFee: 27000, total: 207000, status: 'Pending' });
    expect(Date.parse(res.body.paymentDueAt) - Date.parse(res.body.createdAt)).toBe(24 * 60 * 60 * 1000);
    expect(res.body).toMatchObject({ destinationCityId: 'id:3273', destinationCityName: 'Kota Bandung', destinationProvince: 'Jawa Barat' });
    expect(res.body.items[0].product).toMatchObject({ name: 'Kampas Rem', price: 90000, partNumber: '04465' });
    expect(db.product.updateMany).toHaveBeenCalledWith({ where: { id: 'p1', stock: { gte: 2 } }, data: { stock: { decrement: 2 } } });
  });

  it('issues a scoped QRIS receipt without exposing customer or session data on refresh', async () => {
    const created = await postCheckout().send(checkout({ paymentMethod: 'WhatsApp' })).expect(201);
    expect(created.body.paymentMethod).toBe('QRIS');
    expect(JSON.stringify(created.body.trackingHistory)).not.toMatch(/whatsapp/i);
    const token = created.body.paymentToken;
    const refresh = (token: string) => request(app).post('/api/orders/payment-status').set(adminOrigin).send({ token });
    await refresh(resetToken()).expect(403);
    await refresh(customerToken()).expect(403);
    await request(app).get('/api/auth/me').set(bearer(token)).expect(403);
    const saved = db.order.create.mock.calls[0][0].data;
    db.order.findUnique.mockResolvedValue(saved);
    db.order.findUniqueOrThrow.mockResolvedValue(saved);
    const result = await refresh(token).expect(200);
    expect(result.body.id).toBe(saved.id);
    expect(result.headers['cache-control']).toBe('no-store');
    expect(result.body).not.toHaveProperty('customerAddress');
    expect(result.body).not.toHaveProperty('checkoutKey');
    expect(result.body).not.toHaveProperty('paymentToken');
  });

  it('blocks orders above the QRIS amount limit before reserving stock', async () => {
    db.product.findMany.mockResolvedValue([product({ price: 5_000_000 })]);
    await postCheckout().send(checkout()).expect(400);
    expect(db.order.create).not.toHaveBeenCalled();
  });

  it('disables sandbox checkout and hides old test links on the production host', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const old = { channel: 'other_qris', id: 'link-1', url: 'https://app.sandbox.midtrans.com/payment-links/link-1' };
    db.order.findMany.mockImplementation(async (args: any) => args.where?.paymentDueAt ? [] :
      [order({ paymentDetails: JSON.stringify({ midtransSandbox: old }) })]);
    try {
      await postCheckout().send(checkout()).expect(503);
      const list = await request(app).get('/api/orders/customer').set(customerCookie).expect(200);
      expect(list.body[0].paymentDetails.midtrans.url).toBeUndefined();
      expect(db.order.create).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });

  it('rejects unavailable QRIS before creating a reservation', async () => {
    vi.stubEnv('MIDTRANS_SANDBOX_SERVER_KEY', '');
    try {
      await postCheckout().send(checkout()).expect(503);
      expect(db.order.create).not.toHaveBeenCalled();
      expect(db.product.updateMany).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });

  it('keeps the catalog independent of Midtrans', async () => {
    const provider = vi.spyOn(globalThis, 'fetch');
    try {
      await request(app).get('/api/products').expect(200);
      expect(db.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ AND: { OR: [
          { paymentDetails: null }, { NOT: { paymentDetails: { contains: '"midtrans' } } },
        ] } }),
      }));
      expect(provider).not.toHaveBeenCalled();
    } finally { provider.mockRestore(); }
  });

  it('applies the member discount and saves their shipping details', async () => {
    const res = await postCheckout().set(customerCookie).send(checkout()).expect(201);
    expect(res.body.subtotal).toBe(190000);
    expect(db.order.create.mock.calls[0][0].data.userId).toBe('u1');
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { name: 'Budi', phone: '081234567890', address: 'Jl. Merdeka 1', city: 'Kota Bandung' },
    });
  });

  it('normalizes +62 and hyphenated phone numbers at checkout', async () => {
    const res = await postCheckout().send(checkout({ customerPhone: '+62 812-3456-7890' })).expect(201);
    expect(res.body.customerPhone).toBe('081234567890');
  });

  it('escapes customer input in the confirmation email', async () => {
    process.env.RESEND_API_KEY = 'test';
    try {
      await postCheckout().send(checkout({ customerName: '<script>x</script>' })).expect(201);
    } finally {
      delete process.env.RESEND_API_KEY;
    }
    const html = sendMail.mock.calls[0][0].html;
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toMatch(/whatsapp/i);
    expect(html).toContain('QRIS');
  });

  it('replays the same checkout without reserving stock again and rejects a changed payload', async () => {
    const first = await postCheckout().send(checkout()).expect(201);
    db.order.findUnique.mockResolvedValue(order(db.order.create.mock.calls[0][0].data));
    const retry = await postCheckout().send(checkout()).expect(200);
    expect(retry.body.id).toBe(first.body.id);
    expect(retry.body).not.toHaveProperty('checkoutKey');
    await postCheckout().send(checkout({ customerName: 'Someone else' })).expect(409);
    expect(db.product.updateMany).toHaveBeenCalledTimes(1);
  });
});

it('finds a selectable city without a RajaOngkir key', async () => {
  vi.stubEnv('RAJAONGKIR_API_KEY', '');
  try {
    const res = await request(app).get('/api/shipping/cities?search=bandung').expect(200);
    expect(res.body).toContainEqual(expect.objectContaining({ id: 'id:3273', city_name: 'Kota Bandung', province: 'Jawa Barat' }));
  } finally {
    vi.unstubAllEnvs();
  }
});

describe('POST /api/orders/:id/update-status', () => {
  it('requires a carrier tracking number before marking an order shipped', async () => {
    db.order.findUnique.mockResolvedValue(order());
    await request(app).post('/api/orders/TRX-1/update-status')
      .set(adminCookie).send({ status: 'Shipped' }).expect(400);
    expect(db.order.updateMany).not.toHaveBeenCalled();
  });

  it('keeps a reserved product until checkout is resolved', async () => {
    const items = JSON.stringify([{ product: { id: 'p1' }, quantity: 1 }, { product: { id: 'p2' }, quantity: 2 }]);
    db.order.findMany.mockResolvedValue([order({ items })]);
    await request(app).delete('/api/products/p1').set(adminCookie).expect(409);
    expect(db.product.delete).not.toHaveBeenCalled();
    db.order.findUnique.mockResolvedValue(order({ items }));
    db.order.findUniqueOrThrow.mockResolvedValue(order({ status: 'Cancelled', items }));
    await request(app).post('/api/orders/TRX-1/update-status').set(adminCookie).send({ status: 'Cancelled' }).expect(200);
    expect(db.product.updateMany).toHaveBeenCalledTimes(2);
    expect(db.product.updateMany).toHaveBeenCalledWith({ where: { id: 'p2' }, data: { stock: { increment: 2 } } });
  });

  it.each(['WhatsApp', 'QRIS'])('requires confirmation even before a %s order gets its link', async paymentMethod => {
    db.order.findUnique.mockResolvedValue(order({ paymentMethod }));
    await request(app).post('/api/orders/TRX-1/update-status').set(adminCookie).send({ status: 'Paid' }).expect(409);
    expect(db.order.updateMany).not.toHaveBeenCalled();
  });

  it('rejects unknown statuses', async () => {
    db.order.findUnique.mockResolvedValue(order());
    await request(app).post('/api/orders/TRX-1/update-status').set(adminCookie).send({ status: 'Hacked' }).expect(400);
    expect(db.order.updateMany).not.toHaveBeenCalled();
  });

  it('releases stock once on cancellation and blocks reopening', async () => {
    const items = JSON.stringify([{ product: { id: 'p1' }, quantity: 2 }]);
    db.order.findUnique.mockResolvedValueOnce(order({ items })).mockResolvedValue(order({ status: 'Cancelled', items }));
    db.order.findUniqueOrThrow.mockResolvedValue(order({ status: 'Cancelled', items }));
    const update = (status: string) => request(app).post('/api/orders/TRX-1/update-status')
      .set(adminCookie).send({ status });
    await update('Cancelled').expect(200);
    await update('Cancelled').expect(200);
    await update('Paid').expect(409);
    expect(db.product.updateMany).toHaveBeenCalledExactlyOnceWith({ where: { id: 'p1' }, data: { stock: { increment: 2 } } });
  });

  it('expires and releases an overdue order before accepting a status update', async () => {
    db.order.findUnique.mockResolvedValue(order({
      paymentDueAt: new Date(0), items: JSON.stringify([{ product: { id: 'p1' }, quantity: 1 }])
    }));
    await request(app).post('/api/orders/TRX-1/update-status').set(adminCookie).send({ status: 'Paid' }).expect(409);
    expect(db.order.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'Expired' })
    }));
    expect(db.product.updateMany).toHaveBeenCalledExactlyOnceWith({ where: { id: 'p1' }, data: { stock: { increment: 1 } } });
  });

  it('keeps a paid order reserved after the original payment deadline', async () => {
    db.order.findUnique.mockResolvedValue(order({ status: 'Paid', paymentDueAt: new Date(0) }));
    await request(app).post('/api/orders/TRX-1/update-status')
      .set(adminCookie).send({ status: 'Cancelled' }).expect(409);
    expect(db.product.updateMany).not.toHaveBeenCalled();
  });

  it.each(['Paid', 'Processing', 'Shipped', 'Delivered'])('blocks manual %s while QRIS is pending', async status => {
    db.order.findUnique.mockResolvedValue(order({
      paymentDueAt: new Date(Date.now() + 60_000),
      paymentDetails: JSON.stringify({ midtransSandbox: { id: 'fixture-qris', channel: 'other_qris' } }),
    }));
    await request(app).post('/api/orders/TRX-1/update-status')
      .set(adminCookie).send({ status, trackingNumber: 'TEST' }).expect(409);
    expect(db.order.updateMany).not.toHaveBeenCalled();
    expect(db.product.updateMany).not.toHaveBeenCalled();
  });
});

describe('Midtrans sandbox payment links', () => {
  it('locks final shipping, creates a fixed link, and reuses it on retry', async () => {
    vi.stubEnv('MIDTRANS_SANDBOX_SERVER_KEY', 'SB-Mid-server-test');
    const paymentDueAt = new Date(Date.now() + 3_600_000);
    let stored = order({ subtotal: 100_000, shippingFee: 9_000, paymentDueAt });
    db.order.findUnique.mockImplementation(async () => stored);
    db.order.findUniqueOrThrow.mockImplementation(async () => stored);
    db.order.updateMany.mockImplementation(async ({ data }: any) => {
      stored = { ...stored, ...data };
      return { count: 1 };
    });
    const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const start = Date.parse(body.expiry.start_time.replace(' ', 'T').replace(' +0700', '+07:00'));
      expect(start + body.expiry.duration * 60_000).toBe(Math.floor(+paymentDueAt / 1_000) * 1_000 - 15 * 60_000);
      expect(body).toMatchObject({ transaction_details: { gross_amount: 112_000 }, enabled_payments: ['other_qris'], usage_limit: 1 });
      expect(body.custom_field1).toBe('TRX-1');
      expect(body.expiry.unit).toBe('minutes');
      expect(body).not.toHaveProperty('dynamic_amount');
      expect(body).not.toHaveProperty('customer_details');
      const id = body.transaction_details.order_id;
      return Response.json({ order_id: id, payment_url: `https://app.sandbox.midtrans.com/payment-links/${id}-provider-suffix` });
    });
    const create = (shippingFee: number) => request(app).post('/api/orders/TRX-1/payment-link')
      .set(adminCookie).send({ shippingFee, channel: 'other_qris' });
    try {
      const first = await create(12_000).expect(200);
      const retry = await create(12_000).expect(200);
      await create(13_000).expect(409);
      expect(first.body).toMatchObject({ shippingFee: 12_000, total: 112_000, status: 'Pending' });
      expect(retry.body.paymentDetails.midtrans.url).toBe(first.body.paymentDetails.midtrans.url);
      expect(provider).toHaveBeenCalledTimes(1);
    } finally {
      provider.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it('rejects unauthenticated and overdue payment link requests', async () => {
    vi.stubEnv('MIDTRANS_SANDBOX_SERVER_KEY', 'SB-Mid-server-test');
    const endpoint = '/api/orders/TRX-1/payment-link';
    try {
      await request(app).post(endpoint).set(adminOrigin).send({}).expect(401);
      await request(app).post(endpoint).set(adminCookie).send({ shippingFee: 0, channel: 'bni_va' }).expect(400);
      db.order.findUnique.mockResolvedValue(order({ paymentDueAt: new Date(0) }));
      await request(app).post(endpoint).set(adminCookie).send({ shippingFee: 0 }).expect(409);
      db.order.findUnique.mockResolvedValue(order({ subtotal: 100, paymentDueAt: new Date(Date.now() + 10 * 60_000) }));
      await request(app).post(endpoint).set(adminCookie).send({ shippingFee: 0 }).expect(409);
      expect(db.order.updateMany).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });

  it('opens a first payment window for old pending WhatsApp orders without a deadline', async () => {
    let stored = order({ paymentMethod: 'WhatsApp', subtotal: 120_000, paymentDueAt: null });
    db.order.findUnique.mockImplementation(async () => stored);
    db.order.findUniqueOrThrow.mockImplementation(async () => stored);
    db.order.updateMany.mockImplementation(async ({ data }: any) => {
      stored = { ...stored, ...data };
      return { count: 1 };
    });
    const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const id = JSON.parse(String(init?.body)).transaction_details.order_id;
      return Response.json({ order_id: id, payment_url: 'https://app.sandbox.midtrans.com/payment-links/' + id });
    });
    try {
      const result = await request(app).post('/api/orders/TRX-1/payment-link').set(adminCookie).send({ shippingFee: 0 }).expect(200);
      expect(result.body.paymentMethod).toBe('QRIS');
      expect(Date.parse(result.body.paymentDueAt)).toBeGreaterThan(Date.now() + 23 * 3600_000);
      expect(db.product.updateMany).not.toHaveBeenCalled();
    } finally { provider.mockRestore(); }
  });

  it('recovers an existing QRIS link after a duplicate response from Midtrans', async () => {
    vi.stubEnv('MIDTRANS_SANDBOX_SERVER_KEY', 'SB-Mid-server-test');
    const paymentDueAt = new Date(Date.now() + 3_600_000);
    const link = { id: 'fixture-qris', channel: 'other_qris', expiresAt: new Date(Math.floor(+paymentDueAt / 1000) * 1000 - 15 * 60_000).toISOString() };
    const url = `https://app.sandbox.midtrans.com/payment-links/${link.id}`;
    const stored = order({ paymentDueAt, paymentDetails: JSON.stringify({ midtransSandbox: link }) });
    db.order.findUnique.mockResolvedValue(stored);
    db.order.findUniqueOrThrow.mockResolvedValue({ ...stored, paymentDetails: JSON.stringify({ midtransSandbox: { ...link, url } }) });
    const provider = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({}, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ ...qrDetails, order_id: link.id, gross_amount: 100, custom_field1: stored.id,
        expires_at: link.expiresAt, payment_link_url: url }));
    try {
      db.order.findUnique.mockResolvedValue({ ...stored, subtotal: 100, total: 100 });
      const response = await request(app).post('/api/orders/TRX-1/payment-link')
        .set(adminCookie).send({ shippingFee: 0 }).expect(200);
      expect(response.body.paymentDetails.midtrans.url).toBe(url);
      expect(provider).toHaveBeenLastCalledWith(`https://api.sandbox.midtrans.com/v1/payment-links/${link.id}`, expect.anything());
    } finally {
      provider.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it.each([
    ['PENDING', null, false], ['CAPTURE', null, false], ['SETTLEMENT', 'Paid', false], ['EXPIRE', 'Expired', true],
  ])('handles %s QRIS at the stock release boundary', async (payment_status, status, releasesStock) => {
    vi.stubEnv('MIDTRANS_SANDBOX_SERVER_KEY', 'SB-Mid-server-test');
    vi.stubEnv('CRON_SECRET', 'sandbox-cron-test');
    const link = { id: 'fixture-qris', channel: 'other_qris', expiresAt: new Date(0).toISOString() };
    db.order.findMany.mockImplementation(async ({ where }: any) => where.AND.paymentDetails ? [order({ total: 100, paymentDueAt: new Date(0),
      paymentDetails: JSON.stringify({ midtransSandbox: link }), items: JSON.stringify([{ product: { id: 'p1' }, quantity: 1 }]),
    })] : []);
    const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({
      ...qrDetails, order_id: link.id, gross_amount: 100, usage: payment_status === 'SETTLEMENT' ? 1 : 0,
      purchases: [{ ...qrPurchase, amount_value: 100, payment_status }],
    }));
    try {
      const sweep = () => request(app).get('/api/cron/expire-orders').set('Authorization', 'Bearer sandbox-cron-test').expect(200);
      expect((await sweep()).body.released).toBe(releasesStock ? 1 : 0);
      if (status) expect(db.order.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status }) }));
      else expect(db.order.updateMany).not.toHaveBeenCalled();
      if (releasesStock) {
        db.order.updateMany.mockResolvedValueOnce({ count: 0 });
        expect((await sweep()).body.released).toBe(0);
      }
      expect(db.product.updateMany).toHaveBeenCalledTimes(releasesStock ? 1 : 0);
    } finally {
      provider.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it('releases a newer overdue reservation behind 50 unresolved QRIS orders with the same deadline', async () => {
    vi.stubEnv('MIDTRANS_SANDBOX_SERVER_KEY', 'SB-Mid-server-test');
    vi.stubEnv('CRON_SECRET', 'sandbox-cron-test');
    const paymentDueAt = new Date(0);
    const link = { id: 'fixture-qris', channel: 'other_qris', expiresAt: paymentDueAt.toISOString() };
    const firstPage = Array.from({ length: 50 }, (_, index) => order({
      id: `order-${String(index).padStart(2, '0')}`, paymentDueAt, total: 100,
      paymentDetails: JSON.stringify({ midtransSandbox: link }),
    }));
    const last = order({ id: 'order-50', paymentDueAt, total: 100,
      paymentDetails: JSON.stringify({ midtransSandbox: { ...link, id: 'last' } }),
      items: JSON.stringify([{ product: { id: 'p1' }, quantity: 1 }]),
    });
    db.order.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce(firstPage).mockResolvedValueOnce([last]);
    let active = 0;
    let peak = 0;
    const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async url => {
      active++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active--;
      const id = String(url).split('/').pop();
      return Response.json({ ...qrDetails, order_id: id, gross_amount: 100,
        purchases: [{ ...qrPurchase, amount_value: 100, payment_status: id === 'last' ? 'EXPIRE' : 'PENDING' }] });
    });
    try {
      const response = await request(app).get('/api/cron/expire-orders')
        .set('Authorization', 'Bearer sandbox-cron-test').expect(200);
      expect(response.body).toMatchObject({ released: 1, failed: 0 });
      expect(peak).toBe(4);
      expect(db.order.findMany).toHaveBeenNthCalledWith(3, expect.objectContaining({
        orderBy: [{ paymentDueAt: 'asc' }, { id: 'asc' }], take: 50,
        where: expect.objectContaining({ OR: [
          { paymentDueAt: { gt: paymentDueAt } },
          { paymentDueAt, id: { gt: 'order-49' } },
        ] }),
      }));
      expect(db.product.updateMany).toHaveBeenCalledExactlyOnceWith({ where: { id: 'p1' }, data: { stock: { increment: 1 } } });
    } finally {
      provider.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});

describe('Midtrans Sandbox webhook', () => {
  it('ignores unverified notifications and marks a verified purchase Paid only once', async () => {
    vi.stubEnv('MIDTRANS_SANDBOX_SERVER_KEY', 'SB-Mid-server-test');
    const id = 'TRX-ABCD1234';
    const link = { id: 'fixture-qris', channel: 'other_qris' };
    let stored = order({ id, total: 112_000, paymentDetails: JSON.stringify({ midtransSandbox: link }) });
    db.order.findUnique.mockImplementation(async () => stored);
    db.order.updateMany.mockImplementation(async ({ data }: any) => {
      stored = { ...stored, ...data };
      return { count: 1 };
    });
    const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({
      ...qrDetails, order_id: link.id, gross_amount: 112_000, usage: 1,
      purchases: [{ ...qrPurchase, amount_value: 112_000, payment_status: 'SETTLEMENT' }],
    }));
    const notify = (purchaseId: string, status: string, extra = {}) => request(app).post('/api/webhooks/midtrans')
      .set('Host', 'store.example').send({
        custom_field1: id, order_id: purchaseId, transaction_status: status,
        payment_type: 'qris', currency: 'IDR', status_code: '200', gross_amount: '112000.00',
        signature_key: createHash('sha512').update(purchaseId + '200112000.00sandbox-signature-test').digest('hex'),
        ...extra,
      });
    try {
      await notify('purchase-1', 'settlement', { signature_key: '0'.repeat(128) }).expect(403);
      await notify('purchase-1', 'settlement', { fraud_status: 'deny' }).expect(409);
      await notify('purchase-1', 'settlement', { currency: 'USD' }).expect(409);
      await notify('purchase-1', 'settlement', { payment_type: 'bank_transfer' }).expect(409);
      expect(provider).not.toHaveBeenCalled();
      await notify('purchase-1', 'pending').expect(204);
      await notify('purchase-1', 'expire').expect(204);
      provider.mockResolvedValueOnce(Response.json({ ...qrDetails, order_id: link.id, gross_amount: 112_000,
        purchases: [{ ...qrPurchase, payment_status: 'SETTLEMENT', amount_value: 100 }] }));
      await notify('purchase-1', 'settlement').expect(503);
      await notify('wrong-purchase', 'settlement').expect(409);
      expect(db.order.updateMany).not.toHaveBeenCalled();
      db.order.updateMany.mockResolvedValueOnce({ count: 0 });
      await notify('purchase-1', 'settlement').expect(503);
      await notify('purchase-1', 'settlement').expect(204);
      await notify('purchase-1', 'settlement').expect(204);
      expect(stored.status).toBe('Paid');
      expect(JSON.parse(stored.trackingHistory)).toHaveLength(1);
      expect(db.order.updateMany).toHaveBeenCalledTimes(2);
      expect(db.product.updateMany).not.toHaveBeenCalled();
    } finally {
      provider.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});

describe('POST /api/auth/forgot-password', () => {
  it('reports the email service as unavailable when there is no configuration', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_API_KEY', '');
    try {
      const res = await request(app).post('/api/auth/forgot-password')
        .set({ Host: 'shop.example', Origin: 'https://shop.example' }).send({ email: ' Budi@Mail.com ' }).expect(503);
      expect(res.body.resetLink).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('records a provider rejection and keeps the public reply neutral', async () => {
    vi.stubEnv('RESEND_API_KEY', 'test');
    vi.stubEnv('BASE_URL', 'https://shop.example');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    sendMail.mockResolvedValue({ data: null, error: { name: 'validation_error', message: 'Rejected', statusCode: 400 } });
    db.user.findUnique.mockResolvedValueOnce({ id: 'u1', email: 'budi@mail.com', password: 'existing-hash' }).mockResolvedValueOnce(null);
    db.betterAuthAccount.findFirst.mockResolvedValueOnce({ password: 'existing-hash' });
    try {
      const rejected = await request(app).post('/api/auth/forgot-password').set(adminOrigin).send({ email: 'budi@mail.com' }).expect(202);
      const unknown = await request(app).post('/api/auth/forgot-password').set(adminOrigin).send({ email: 'unknown@example.test' }).expect(202);
      expect(rejected.body).toEqual(unknown.body);
      expect(log).toHaveBeenCalledWith('Email was not accepted by the configured provider.');
    } finally {
      log.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it('emails a reset link that can authorize only one password change', async () => {
    vi.stubEnv('RESEND_API_KEY', 'test');
    vi.stubEnv('BASE_URL', 'https://shop.example');
    let password = await bcrypt.hash('OldPassword1', 4);
    db.user.findUnique.mockImplementation(async () => ({ id: 'u1', name: 'Budi', email: 'budi@mail.com', password }));
    db.betterAuthAccount.findFirst.mockImplementation(async () => ({ password }));
    db.betterAuthAccount.updateMany.mockImplementation(async ({ where, data }: any) => {
      if (where.password !== password) return { count: 0 };
      password = data.password;
      return { count: 1 };
    });
    db.user.update.mockResolvedValue({});
    db.betterAuthSession.deleteMany.mockResolvedValue({ count: 1 });
    try {
      const response = await request(app).post('/api/auth/forgot-password').set(adminOrigin).send({ email: ' Budi@Mail.com ' }).expect(202);
      expect(response.body.resetLink).toBeUndefined();
      expect(sendMail.mock.calls[0][0].to).toBe('budi@mail.com');
      const html = sendMail.mock.calls[0][0].html;
      const token = new URLSearchParams(new URL(html.match(/href="([^"]+)"/)![1]).hash.slice(1)).get('token');
      expect(token).toBeTruthy();
      await request(app).post('/api/auth/reset-password').set(adminOrigin).send({ token, password: 'NewPassword1' }).expect(200);
      expect(await bcrypt.compare('NewPassword1', password)).toBe(true);
      expect(db.customerSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
      await request(app).post('/api/auth/reset-password').set(adminOrigin).send({ token, password: 'NewPassword2' }).expect(400);
      expect(await bcrypt.compare('NewPassword1', password)).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});


describe('order cleanup regressions', () => {
  it('preserves order data and serializes JSON fields on both order lists', async () => {
    const createdAt = new Date('2026-12-20T10:00:00Z');
    const items = [{ product: { id: 'p1', name: 'Kampas Rem' }, quantity: 2 }];
    const trackingHistory = [{ status: 'Pending' }];
    db.order.findMany.mockResolvedValue([order({
      createdAt, items: JSON.stringify(items),
      paymentDetails: '{"paidAt":"2026-12-20"}', trackingHistory: JSON.stringify(trackingHistory)
    })]);
    for (const [path, headers] of [['/api/orders', adminCookie], ['/api/orders/customer', customerCookie]] as const) {
      const res = await request(app).get(path).set(headers).expect(200);
      expect(res.body[0]).toMatchObject({
        id: 'TRX-1', items, paymentDetails: { paidAt: '2026-12-20' },
        trackingHistory, createdAt: createdAt.toISOString()
      });
    }
  });

  it('builds revenue charts without parsing unused order items', async () => {
    db.order.findMany.mockResolvedValue([order({ status: 'Paid', subtotal: 125000, items: 'invalid legacy JSON' })]);
    const res = await request(app).get('/api/admin/sales-chart').set(adminCookie).expect(200);
    for (const period of ['weekly', 'monthly', 'yearly']) {
      expect(res.body[period].reduce((sum: number, point: any) => sum + point.revenue, 0)).toBe(125000);
      expect(res.body[period].reduce((sum: number, point: any) => sum + point.orders, 0)).toBe(1);
    }
  });

  it('removes the tracking simulation endpoint without changing orders', async () => {
    await request(app).post('/api/orders/TRX-1/simulate-tracking').set(adminCookie).expect(404);
    expect(db.order.update).not.toHaveBeenCalled();
  });

  it('keeps manual status updates and real tracking numbers', async () => {
    db.order.findUnique.mockResolvedValue(order());
    db.order.findUniqueOrThrow.mockImplementation(async () => order(db.order.updateMany.mock.calls[0][0].data));
    const res = await request(app).post('/api/orders/TRX-1/update-status')
      .set(adminCookie).send({ status: 'Shipped', trackingNumber: 'JNE123456789' }).expect(200);
    expect(res.body).toMatchObject({ status: 'Shipped', trackingNumber: 'JNE123456789', items: [] });
    expect(res.body.trackingHistory[0].description).toContain('JNE123456789');
  });
});

describe('P1 security hardening', () => {
  it('rejects non-image payloads with spoofed image MIME on /api/upload', async () => {
    const res = await request(app)
      .post('/api/upload')
      .set(adminCookie)
      .attach('file', Buffer.from('<svg onload=alert(1)>'), { filename: 'evil.svg', contentType: 'image/jpeg' })
      .expect(400);
    expect(res.body.error).toMatch(/bukan gambar/i);
  });

  it('rejects javascript: image URLs and negative stock/weight on product mutations', async () => {
    await request(app).post('/api/products').set(adminCookie).send({
      name: 'Kampas Rem', price: 100000, category: 'Rem', image: 'javascript:alert(1)',
    }).expect(400);
    await request(app).post('/api/products').set(adminCookie).send({
      name: 'Kampas Rem', price: 100000, category: 'Rem', image: '/logo.png', stock: -1,
    }).expect(400);
    expect(db.product.create).not.toHaveBeenCalled();
  });

  it('blocks cross-origin POSTs on guest order and payment-status routes', async () => {
    await request(app).post('/api/orders/guest/request-link').send({ email: 'a@b.co' }).expect(403);
    await request(app).post('/api/orders/guest/view').send({ token: 'x' }).expect(403);
    await request(app).post('/api/orders/payment-status').send({ token: 'x' }).expect(403);
  });
});

describe('storefront SEO and AIO routes', () => {
  it('serves /llms.txt and /robots.txt with public caching', async () => {
    const robots = await request(app).get('/robots.txt').expect(200);
    expect(robots.headers['cache-control']).toContain('s-maxage=3600');
    expect(robots.text).toContain('Sitemap:');

    const llms = await request(app).get('/llms.txt').expect(200);
    expect(llms.headers['cache-control']).toContain('s-maxage=3600');
    expect(llms.text).toContain('# NakulaGarage');
    expect(llms.text).toContain('/kategori/engine');
    expect(llms.text).toContain('0821-1277-0776');
    expect(llms.text).toContain('Worldwide Export');
    expect(llms.text).toContain('https://shopee.co.id/nakulagarage');
    expect(llms.text).toContain('?lang=en');
  });

  it('includes home, /katalog, all 13 categories, and products in /sitemap.xml', async () => {
    db.product.findMany.mockResolvedValueOnce([{ id: 'p-ae86', slug: 'seal-kit-toyota-ae86-04111', updatedAt: new Date('2026-12-30T00:00:00.000Z') }]);
    const res = await request(app).get('/sitemap.xml').expect(200);
    expect(res.headers['cache-control']).toContain('s-maxage=300');
    expect(res.text).toContain('/katalog</loc>');
    expect(res.text).toContain('/faq</loc>');
    expect(res.text).toContain('/kategori/engine</loc>');
    expect(res.text).toContain('/kategori/fluids</loc>');
    expect(res.text).toContain('/produk/seal-kit-toyota-ae86-04111</loc>');
  });

  it('redirects old UUID /produk/:id with 301 to canonical product slug', async () => {
    db.product.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(product({ id: 'uuid-old-1', slug: 'lampu-depan-ae86-81510-12160' }));
    const res = await request(app).get('/produk/uuid-old-1').expect(301);
    expect(res.headers.location).toBe('/produk/lampu-depan-ae86-81510-12160');
  });

  it('retires legacy /api/auth/register with 410 Gone to prevent enumeration', async () => {
    const res = await request(app).post('/api/auth/register').set(adminOrigin).send({ email: 'a@b.co' }).expect(410);
    expect(res.body.error).toMatch(/Better Auth/i);
  });

  it('renders complete SEO meta, OG/Twitter, JSON-LD, and structured specs on /produk/:id', async () => {
    db.product.findUnique.mockResolvedValueOnce(product({
      id: 'p-ae86', name: 'Seal Kit Toyota AE86 4A-GE', description: 'Seal kit OEM Jepang.',
      image: 'https://cdn.example/seal.jpg', category: 'Sistem Mesin', partNumber: '04111-16040',
      compatibility: 'Toyota Corolla Levin AE86', fitmentYears: '1983-1987', fitmentVariant: 'GT-Apex',
      condition: 'NOS', stock: 3, weight: 450,
    }));
    const res = await request(app).get('/produk/p-ae86').expect(200);
    expect(res.headers['cache-control']).toContain('s-maxage=300');
    expect(res.text).toContain('meta name="robots" content="index, follow, max-image-preview:large"');
    expect(res.text).toContain('meta name="twitter:card" content="summary_large_image"');
    expect(res.text).toContain('property="og:locale:alternate" content="en_US"');
    expect(res.text).toContain('"areaServed":["ID","US","GB","DE","NL","AU","JP","SG","MY"]');
    expect(res.text).toContain('"mpn":"04111-16040"');
    expect(res.text).toContain('"BreadcrumbList"');
    expect(res.text).toContain('"@type":"Brand","name":"Toyota"');
    expect(res.text).toContain('<dl>');
    expect(res.text).toContain('NOS (New Old Stock)');
  });

  it('renders category-specific OG, description, and CollectionPage JSON-LD on /kategori/:id', async () => {
    db.product.groupBy.mockResolvedValueOnce([{ category: 'Sistem Mesin' }]);
    db.$queryRaw
      .mockResolvedValueOnce([{ n: 1n }])
      .mockResolvedValueOnce([{ id: 'p-ae86' }]);
    db.product.findMany.mockResolvedValueOnce([product({ id: 'p-ae86', name: 'Seal Kit AE86', category: 'Sistem Mesin' })]);
    const res = await request(app).get('/kategori/engine').expect(200);
    expect(res.headers['cache-control']).toContain('s-maxage=300');
    expect(res.text).toContain('property="og:url" content="http://localhost:3000/kategori/engine"');
    expect(res.text).toContain('"CollectionPage"');
    expect(res.text).toContain('"BreadcrumbList"');
    expect(res.text).toContain('Seal Kit AE86');
  });

  it('serves SSR homepage / with categories, latest products, and /faq link without hidden FAQPage markup', async () => {
    db.product.findMany.mockResolvedValueOnce([product({ id: 'p-ke70', name: 'Lampu Depan KE70', price: 350000 })]);
    const res = await request(app).get('/').expect(200);
    expect(res.headers['cache-control']).toContain('s-maxage=300');
    expect(res.text).not.toContain('"@type":"FAQPage"');
    expect(res.text).toContain('/kategori/engine');
    expect(res.text).toContain('/faq');
    expect(res.text).toContain('Lampu Depan KE70');
  });

  it('serves dedicated SSR /faq route with visible FAQ items and FAQPage JSON-LD', async () => {
    const res = await request(app).get('/faq').expect(200);
    expect(res.headers['cache-control']).toContain('s-maxage=300');
    expect(res.text).toContain('"@type":"FAQPage"');
    expect(res.text).toContain('pengiriman ke luar negeri');
    expect(res.text).toContain('BreadcrumbList');
  });

  it('attaches AggregateRating to /produk/:id JSON-LD when reviews exist', async () => {
    db.product.findUnique.mockResolvedValueOnce(product({ id: 'p-rated', name: 'Kopling AE86', description: 'Ori', category: 'Transmisi & Kopling', partNumber: '31210' }));
    db.review.aggregate.mockResolvedValueOnce({ _avg: { rating: 4.5 }, _count: { _all: 2 } });
    const res = await request(app).get('/produk/p-rated').expect(200);
    expect(res.text).toContain('"AggregateRating"');
    expect(res.text).toContain('"ratingValue":4.5');
    expect(res.text).toContain('"reviewCount":2');
  });
});

describe('P2 catalog filter, reviews, part requests, and transactional emails', () => {
  it('rejects invalid sort or condition filter on /api/catalog', async () => {
    await request(app).get('/api/catalog?sort=drop_table').expect(400);
    await request(app).get('/api/catalog?condition=Fake').expect(400);
  });

  it('creates verified review when member has a paid order containing the product', async () => {
    db.product.findUnique.mockResolvedValueOnce({ id: 'p1' });
    db.order.findMany.mockResolvedValueOnce([{ id: 'TRX-PAID', items: JSON.stringify([{ product: { id: 'p1' }, quantity: 1 }]) }]);
    db.review.upsert.mockImplementationOnce(async ({ create }: any) => ({
      id: 'rev-1', ...create, createdAt: new Date('2026-12-30T00:00:00Z'), user: { name: 'Budi' },
    }));
    const res = await request(app).post('/api/products/p1/reviews').set(customerCookie)
      .send({ rating: 5, title: 'Pas di AE86', content: 'Pemasangan presisi sesuai kode OEM.' }).expect(201);
    expect(res.body).toMatchObject({ id: 'rev-1', rating: 5, isVerified: true, authorName: 'Budi' });
    expect(res.body.email).toBeUndefined();
  });

  it('normalizes trailing slash and case on better-auth rate limit and sets no-store', async () => {
    const res = await request(app).post('/api/better-auth/Send-Verification-Email/').send({ email: 'a@b.co' }).expect(503);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('validates /api/shipping/calculate input and renders branded 404 on unknown category', async () => {
    process.env.RAJAONGKIR_API_KEY = 'live-test-key';
    try {
      await request(app).post('/api/shipping/calculate').send({ destination: 'bad', weight: -5, courier: 123 }).expect(400);
    } finally {
      delete process.env.RAJAONGKIR_API_KEY;
    }
    const notFound = await request(app).get('/kategori/tidak-ada').expect(404);
    expect(notFound.text).toContain('<!doctype html>');
    expect(notFound.text).toContain('noindex');
  });

  it('accepts customer part request and lets admin update status', async () => {
    db.featureSuggestion.create.mockResolvedValueOnce({ id: 'req-1', status: 'pending' });
    const created = await request(app).post('/api/part-requests').set(adminOrigin)
      .send({ partName: 'Karet kaca depan', brand: 'Toyota', model: 'Corolla KE70', contactInfo: '081234567890' }).expect(201);
    expect(created.body).toEqual({ id: 'req-1', status: 'pending' });

    db.featureSuggestion.update.mockResolvedValueOnce({
      id: 'req-1', partName: 'Karet kaca depan', brand: 'Toyota', model: 'Corolla KE70',
      contactInfo: '081234567890', notes: null, status: 'in stock',
      createdAt: new Date('2026-12-30T00:00:00Z'), updatedAt: new Date('2026-12-30T01:00:00Z'),
    });
    const updated = await request(app).patch('/api/admin/part-requests/req-1').set(adminCookie)
      .send({ status: 'in stock' }).expect(200);
    expect(updated.body.status).toBe('in stock');
  });

  it('emails tracking number when admin marks order as Shipped', async () => {
    process.env.RESEND_API_KEY = 'test';
    try {
      db.order.findUnique.mockResolvedValueOnce(order({ status: 'Paid' }));
      db.order.findUniqueOrThrow.mockResolvedValueOnce(order({ status: 'Shipped', trackingNumber: 'JNE999888' }));
      await request(app).post('/api/orders/TRX-1/update-status').set(adminCookie)
        .send({ status: 'Shipped', trackingNumber: 'JNE999888' }).expect(200);
      expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
        to: 'a@b.co',
        subject: expect.stringContaining('TRX-1'),
        html: expect.stringContaining('JNE999888'),
      }));
    } finally {
      delete process.env.RESEND_API_KEY;
    }
  });

  it('rewrites r2.dev product URLs to /api/media/products and rejects unsafe media filenames', async () => {
    const r2Url = 'https://pub-2097121287aa4b9e97540cddbfc6d47e.r2.dev/products/1785050185390-e51901b233affb72.jpg';
    db.product.findMany.mockResolvedValueOnce([{
      id: 'p-r2', slug: 'cover-ke70', name: 'Cover KE70', price: 250000, description: 'Cover',
      image: r2Url, images: JSON.stringify([r2Url]), category: 'Interior', partNumber: 'KE70-COV',
      compatibility: 'Toyota Corolla', fitmentYears: null, fitmentVariant: null, stock: 2,
      weight: 500, length: 0, width: 0, height: 0, condition: 'New', discountPercent: 0, isFeatured: false,
      createdAt: new Date('2026-12-30T00:00:00Z'), updatedAt: new Date('2026-12-30T00:00:00Z'),
    }]);
    const list = await request(app).get('/api/products').expect(200);
    expect(list.body[0].image).toBe('/api/media/products/1785050185390-e51901b233affb72.jpg');
    expect(list.body[0].images).toEqual(['/api/media/products/1785050185390-e51901b233affb72.jpg']);

    await request(app).get('/api/media/products/not-an-image.svg').expect(400);
    await request(app).get('/api/media/products/foo..bar.jpg').expect(400);

    const robots = await request(app).get('/robots.txt').expect(200);
    expect(robots.text).toContain('Allow: /api/media/');
  });

  it('returns branded HTML 404 with noindex on unknown paths and JSON 404 on unknown API routes', async () => {
    const html404 = await request(app).get('/halaman-typo-tidak-ada').expect(404);
    expect(html404.headers['content-type']).toContain('text/html');
    expect(html404.headers['cache-control']).toBe('no-store');
    expect(html404.text).toContain('noindex, nofollow');
    expect(html404.text).toContain('Halaman tidak ditemukan');
    expect(html404.text).toContain('/katalog');

    const api404 = await request(app).get('/api/tidak-ada').expect(404);
    expect(api404.body).toEqual({ error: 'Endpoint tidak ditemukan.' });
  });

  it('returns sorted multi-courier & cargo options from /api/shipping/calculate and filters motorcycle JTR tiers', async () => {
    vi.stubEnv('RAJAONGKIR_API_KEY', 'live-test-key');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({
      meta: { code: 200, status: 'success' },
      data: [
        { code: 'jne', service: 'JTR<130', description: 'JNE Trucking Motor', cost: 1900000, etd: '3 day' },
        { code: 'jne', service: 'REG', description: 'Layanan Reguler', cost: 310000, etd: '3 day' },
        { code: 'jne', service: 'JTR', description: 'JNE Trucking', cost: 100000, etd: '3 day' },
        { code: 'pos', service: 'POS KARGO', description: 'Pjb', cost: 87500, etd: '7-14 day' },
      ],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    try {
      const res = await request(app)
        .post('/api/shipping/calculate')
        .send({ destination: '4816', weight: 10000, courier: 'all' })
        .expect(200);
      expect(res.body).toEqual([
        {
          courierCode: 'pos',
          courier: 'POS Indonesia',
          service: 'POS KARGO',
          description: 'Layanan Kargo',
          cost: 87500,
          etd: '7–14 hari',
          isCargo: true,
        },
        {
          courierCode: 'jne',
          courier: 'JNE',
          service: 'JTR',
          description: 'JNE Trucking',
          cost: 100000,
          etd: '3 hari',
          isCargo: true,
        },
        {
          courierCode: 'jne',
          courier: 'JNE',
          service: 'REG',
          description: 'Layanan Reguler',
          cost: 310000,
          etd: '3 hari',
          isCargo: false,
        },
      ]);
      const sentBody = String(fetchSpy.mock.calls[0]?.[1]?.body ?? '');
      expect(sentBody).toContain('courier=jne%3Ajnt%3Asicepat%3Alion%3Apos');
    } finally {
      fetchSpy.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it('persists chosen multi-courier cargo service on POST /api/orders and rejects invalid shippingCourier', async () => {
    vi.stubEnv('RAJAONGKIR_API_KEY', 'live-test-key');
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-key-32-chars-min!!');
    vi.stubEnv('RESEND_API_KEY', 'test-resend-key');
    vi.stubEnv('BASE_URL', 'https://shop.example');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({
      meta: { code: 200, status: 'success' },
      data: [
        { code: 'pos', service: 'Pos Reguler', description: '240', cost: 270000, etd: '4 day' },
        { code: 'pos', service: 'POS KARGO', description: 'Pjb', cost: 87500, etd: '7-14 day' },
      ],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    try {
      await postCheckout().send(checkout({ shippingCourier: 'kurir-palsu' })).expect(400);

      db.product.findMany.mockResolvedValueOnce([product({ id: 'p1', price: 250000, weight: 5000, stock: 5 })]);
      const created = await postCheckout().send(checkout({
        destination_city_id: '4816',
        destination_city_name: 'Bandung',
        destination_province: 'Jawa Barat',
        shippingCourier: 'POS Indonesia',
        shippingService: 'POS KARGO',
      })).expect(201);

      expect(created.body).toMatchObject({
        shippingCourier: 'POS Indonesia',
        selectedService: 'POS KARGO',
        shippingFee: 87500,
        subtotal: 500000,
        total: 587500,
      });
    } finally {
      fetchSpy.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it('serves typo-tolerant suggestions, rewritten media URLs, and popular terms from /api/catalog/suggest', async () => {
    await request(app).get('/api/catalog/suggest?q=' + 'a'.repeat(121)).expect(400);

    const r2Img = 'https://pub-2097121287aa4b9e97540cddbfc6d47e.r2.dev/products/cover-ke70.jpg';
    db.product.findMany.mockResolvedValueOnce([
      {
        id: 'p-dash',
        slug: 'cover-dashboard-ke70',
        name: 'Cover Dashboard Toyota Corolla DX KE70',
        partNumber: '55401-12340',
        compatibility: 'Toyota Corolla DX KE70',
        category: 'Interior',
        price: 350000,
        discountPercent: 10,
        stock: 4,
        image: r2Img,
        isFeatured: true,
      },
    ]);

    const res = await request(app)
      .get('/api/catalog/suggest?q=cover%20dasbord')
      .expect(200);
    expect(res.headers['cache-control']).toContain('s-maxage=60');
    expect(res.body.didYouMean).toBe('Cover Dashboard Toyota Corolla DX KE70');
    expect(res.body.products[0]).toMatchObject({
      id: 'p-dash',
      matchType: 'similar',
      image: '/api/media/products/cover-ke70.jpg',
    });
    expect(res.body.popular.length).toBeGreaterThan(0);
  });
});

describe('Phase 3 international shipping quotes and Midtrans multi-method channels', () => {
  it('computes canonical DB subtotal and air volumetric metrics on POST /api/shipping/international-quote and blocks restricted fluids', async () => {
    // Reject missing customs acceptance and Indonesian local phone without +country code
    await request(app)
      .post('/api/shipping/international-quote')
      .set(adminOrigin)
      .send({
        customerName: 'Alex Miller',
        customerEmail: 'alex@example.com',
        customerPhone: '081234567890',
        countryCode: 'US',
        cityPostal: 'Los Angeles, CA 90210',
        customerAddress: '123 Sunset Blvd',
        preferredCarrier: 'DHL Express',
        acceptedCustomsTerms: true,
        items: [{ product: { id: 'p-lens' }, quantity: 1 }],
      })
      .expect(400);

    // Block restricted export fluid category
    db.product.findMany.mockResolvedValueOnce([
      product({ id: 'p-oil', name: 'Toyota Engine Oil 10W-40', category: 'Cairan & Pelumas', price: 250000, stock: 5 }),
    ]);
    const restricted = await request(app)
      .post('/api/shipping/international-quote')
      .set(adminOrigin)
      .send({
        customerName: 'Alex Miller',
        customerEmail: 'alex@example.com',
        customerPhone: '+1 (310) 555-0199',
        countryCode: 'US',
        cityPostal: 'Los Angeles, CA 90210',
        customerAddress: '123 Sunset Blvd',
        preferredCarrier: 'DHL Express',
        acceptedCustomsTerms: true,
        items: [{ product: { id: 'p-oil' }, quantity: 1 }],
      })
      .expect(400);
    expect(restricted.body.error).toMatch(/cairan\/aki/i);

    // Verify unauthenticated request never relays email to unverified third-party customerEmail (anti-spam relay)
    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.stubEnv('EMAIL_FROM', 'NakulaGarage <noreply@nakulagarage.com>');
    vi.stubEnv('ADMIN_EMAIL', 'admin@nakulagarage.com');
    sendMail.mockClear();
    sendMail.mockResolvedValue({ data: { id: 'msg-1' }, error: null });

    // Canonical server pricing & volumetric weight calculation for dry vintage part
    db.product.findMany.mockResolvedValueOnce([
      product({
        id: 'p-lens',
        name: 'Amber Turn Signal Lens Corolla KE70',
        partNumber: '81510-12340',
        category: 'Eksterior',
        price: 300000,
        discountPercent: 10,
        stock: 4,
        weight: 600,
        length: 20,
        width: 15,
        height: 10,
      }),
    ]);
    try {
      const res = await request(app)
        .post('/api/shipping/international-quote')
        .set(adminOrigin)
        .send({
          customerName: 'Alex Miller',
          customerEmail: 'victim@example.com',
          customerPhone: '+1 (310) 555-0199',
          countryCode: 'US',
          cityPostal: 'Los Angeles, CA 90210',
          customerAddress: '123 Sunset Blvd',
          preferredCarrier: 'DHL Express',
          acceptedCustomsTerms: true,
          items: [{ product: { id: 'p-lens', price: 1 }, quantity: 2 }],
        })
        .expect(201);

      expect(res.body.quoteId).toMatch(/^INTL-[A-F0-9]{8}$/);
      // Canonical discounted unit price = 270,000 * 2 = 540,000 (ignores client price: 1)
      expect(res.body.subtotalIdr).toBe(540000);
      expect(res.body.countryName).toBe('United States');
      expect(res.body.carrier).toBe('DHL Express');
      expect(res.body.metrics.chargeableWeightKg).toBe(1.5);
      expect(res.body.whatsappUrl).toMatch(/^https:\/\/wa\.me\/62\d+\?text=/);
      expect(res.body.mailtoUrl).toMatch(/^mailto:nakulagarage8@gmail\.com\?subject=/);
      // Only adminEmail received notification; unauthenticated victim@example.com was NOT emailed
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(sendMail.mock.calls[0][0].to).toBe('admin@nakulagarage.com');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('enables Midtrans Virtual Account and Credit Card channels strictly via MIDTRANS_ENABLED_CHANNELS allowlist', async () => {
    vi.stubEnv('MIDTRANS_SANDBOX_SERVER_KEY', 'SB-Mid-server-test');
    vi.stubEnv('MIDTRANS_SANDBOX_SIGNATURE_KEY', 'SB-Mid-server-test');
    vi.stubEnv('MIDTRANS_ENABLED_CHANNELS', 'other_qris,bca_va,credit_card');
    const paymentDueAt = new Date(Date.now() + 2 * 3_600_000);
    let stored: Record<string, any> = order({
      id: 'TRX-ABCD1234',
      subtotal: 12_000_000,
      shippingFee: 0,
      total: 12_000_000,
      paymentDueAt,
    });
    db.order.findUnique.mockImplementation(async () => stored);
    db.order.findUniqueOrThrow.mockImplementation(async () => stored);
    db.order.updateMany.mockImplementation(async ({ data }: any) => {
      stored = { ...stored, ...data };
      return { count: 1 };
    });

    const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      expect(body.enabled_payments).toEqual(['credit_card']);
      const id = body.transaction_details.order_id;
      return Response.json({ order_id: id, payment_url: `https://app.sandbox.midtrans.com/payment-links/${id}` });
    });

    try {
      const channels = await request(app).get('/api/admin/payment-channels').set(adminCookie).expect(200);
      expect(channels.body.channels.map((c: any) => c.id)).toEqual(['other_qris', 'bca_va', 'credit_card']);

      // Unenabled VA channel (bni_va) is still rejected
      await request(app)
        .post('/api/orders/TRX-ABCD1234/payment-link')
        .set(adminCookie)
        .send({ shippingFee: 500_000, channel: 'bni_va' })
        .expect(400);

      // QRIS still enforces Rp 10.000.000 cap
      await request(app)
        .post('/api/orders/TRX-ABCD1234/payment-link')
        .set(adminCookie)
        .send({ shippingFee: 500_000, channel: 'other_qris' })
        .expect(400);

      // Credit Card allows > Rp 10.000.000 and binds exact channel
      const created = await request(app)
        .post('/api/orders/TRX-ABCD1234/payment-link')
        .set(adminCookie)
        .send({ shippingFee: 500_000, channel: 'credit_card' })
        .expect(200);
      expect(created.body.paymentMethod).toBe('Credit Card');
      expect(created.body.total).toBe(12_500_000);
      expect(created.body.paymentDetails.midtrans.channel).toBe('credit_card');

      // Mismatched webhook payment_type ('qris' for a 'credit_card' order) is rejected with 409
      const badSignature = createHash('sha512')
        .update('purchase-cc-1' + '200' + '12500000.00' + 'SB-Mid-server-test')
        .digest('hex');
      await request(app)
        .post('/api/webhooks/midtrans')
        .send({
          order_id: 'purchase-cc-1',
          custom_field1: 'TRX-ABCD1234',
          status_code: '200',
          gross_amount: '12500000.00',
          payment_type: 'qris',
          transaction_status: 'settlement',
          fraud_status: 'accept',
          currency: 'IDR',
          signature_key: badSignature,
        })
        .expect(409);

      // Valid credit_card capture (fraud_status: 'accept') settles the order via Midtrans verification
      const linkId = created.body.paymentDetails.midtrans.id;
      const linkExpires = created.body.paymentDetails.midtrans.expiresAt;
      provider.mockImplementationOnce(async () =>
        Response.json({
          order_id: linkId,
          payment_link_type: 'FIXED_AMOUNT',
          enabled_payments: ['credit_card'],
          usage_limit: 1,
          usage: 1,
          currency: 'IDR',
          gross_amount: 12_500_000,
          custom_field1: 'TRX-ABCD1234',
          expires_at: linkExpires,
          payment_link_url: created.body.paymentDetails.midtrans.url,
          purchases: [
            {
              order_id: 'purchase-cc-1',
              payment_status: 'CAPTURE',
              payment_method: 'CREDIT_CARD',
              amount_value: 12_500_000,
              amount_currency: 'IDR',
            },
          ],
        }),
      );
      await request(app)
        .post('/api/webhooks/midtrans')
        .send({
          order_id: 'purchase-cc-1',
          custom_field1: 'TRX-ABCD1234',
          status_code: '200',
          gross_amount: '12500000.00',
          payment_type: 'credit_card',
          transaction_status: 'capture',
          fraud_status: 'accept',
          currency: 'IDR',
          signature_key: badSignature,
        })
        .expect(204);
      expect(stored.status).toBe('Paid');
      expect(stored.paymentMethod).toBe('Credit Card');
    } finally {
      provider.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});

describe('internal SKU privacy and admin CSV bulk import', () => {
  it('never exposes internal sku on public endpoints or SSR HTML, while /api/admin/products returns it with no-store', async () => {
    const secretProduct = product({
      id: 'p-secret',
      slug: 'seal-kit-ae86',
      sku: 'INT-SECRET-SKU-99',
      name: 'Seal Kit AE86',
      description: 'Seal kit OEM.',
      image: '/logo.png',
      images: '["/logo.png"]',
      category: 'Sistem Mesin',
      partNumber: '',
      discountPercent: 10,
      condition: 'NOS',
    });

    // Public GET /api/products
    db.product.findMany.mockResolvedValueOnce([secretProduct]);
    const pubList = await request(app).get('/api/products').expect(200);
    expect(pubList.body[0].sku).toBeUndefined();
    expect(JSON.stringify(pubList.body)).not.toContain('INT-SECRET-SKU-99');

    // Public GET /api/catalog
    db.$queryRaw.mockResolvedValueOnce([{ n: 1n }]).mockResolvedValueOnce([{ id: 'p-secret' }]);
    db.product.findMany.mockResolvedValueOnce([secretProduct]);
    const pubCatalog = await request(app).get('/api/catalog').expect(200);
    expect(pubCatalog.body.items[0].sku).toBeUndefined();
    expect(JSON.stringify(pubCatalog.body)).not.toContain('INT-SECRET-SKU-99');

    // Public GET /api/catalog/deals
    db.product.findMany.mockResolvedValueOnce([secretProduct]);
    const pubDeals = await request(app).get('/api/catalog/deals').expect(200);
    expect(pubDeals.body[0].sku).toBeUndefined();

    // Public GET /api/catalog/product/:id
    db.product.findUnique.mockResolvedValueOnce(secretProduct);
    db.product.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const pubDetail = await request(app).get('/api/catalog/product/seal-kit-ae86').expect(200);
    expect(pubDetail.body[0].sku).toBeUndefined();

    // Public SSR GET /produk/:id never emits sku, and hides blank partNumber from JSON-LD & <dl>
    db.product.findUnique.mockResolvedValueOnce(secretProduct);
    const ssr = await request(app).get('/produk/seal-kit-ae86').expect(200);
    expect(ssr.text).not.toContain('INT-SECRET-SKU-99');
    expect(ssr.text).not.toContain('"sku":');
    expect(ssr.text).not.toContain('"mpn":');
    expect(ssr.text).not.toContain('<dt>Part Number</dt>');

    // Admin GET /api/admin/products requires auth, sets no-store, and includes sku
    await request(app).get('/api/admin/products').expect(401);
    db.product.findMany.mockResolvedValueOnce([secretProduct]);
    const adminList = await request(app).get('/api/admin/products').set(adminCookie).expect('Cache-Control', 'no-store').expect(200);
    expect(adminList.body[0].sku).toBe('INT-SECRET-SKU-99');
  });

  it('allows clearing partNumber and updating sku via PUT /api/products/:id', async () => {
    db.product.update.mockImplementationOnce(async ({ data }: any) => product({ id: 'p1', ...data }));
    const res = await request(app)
      .put('/api/products/p1')
      .set(adminCookie)
      .send({ sku: 'NG-REM-001', partNumber: '' })
      .expect(200);
    expect(db.product.update.mock.calls[0][0].data).toMatchObject({ sku: 'NG-REM-001', partNumber: '-' });
    expect(res.body.sku).toBe('NG-REM-001');
    expect(res.body.partNumber).toBe('-');
  });

  it('requires admin auth on CSV import and import-logs endpoints', async () => {
    await request(app).post('/api/admin/products/import-csv').set(adminOrigin).send({ csvText: 'sku,stock\nNG-1,5' }).expect(401);
    await request(app).get('/api/admin/products/import-logs').expect(401);
  });

  it('supports dry-run preview without mutating DB, then commits upsert create/update while preserving R2 images and logging CSVImportLog', async () => {
    const existing = [
      product({
        id: 'p-existing-id',
        sku: null,
        partNumber: 'OLD-INTERNAL-CODE',
        name: 'Lampu Depan KE70',
        price: 300000,
        stock: 4,
        image: 'https://pub-r2.example/products/original.webp',
        images: JSON.stringify(['https://pub-r2.example/products/original.webp', 'https://pub-r2.example/products/side.webp']),
        slug: 'lampu-depan-ke70',
        category: 'Eksterior',
        discountPercent: 0,
      }),
      product({
        id: 'p-by-sku',
        sku: 'NG-BRK-01',
        partNumber: '04465-12010',
        name: 'Kampas Rem Depan',
        price: 150000,
        stock: 10,
        image: '/logo.png',
        images: '["/logo.png"]',
        slug: 'kampas-rem-depan',
        category: 'Kaki-Kaki & Rem',
        discountPercent: 0,
      }),
    ];

    const csvText = [
      'id,sku,partNumber,name,category,price,stock,condition,image',
      'p-existing-id,NG-EXT-001,,Lampu Depan KE70,Eksterior,325000,6,New,',
      ',NG-BRK-01,04465-12010,Kampas Rem Depan,Rem,160000,15,New,',
      ',NG-NEW-003,81510-12160,Sein Bumper AE86,Eksterior,420000,3,NOS,',
      ',NG-NEW-003,,Duplikat SKU di CSV,Eksterior,100000,1,New,',
      ',NG-BAD-IMG,,Foto Bahaya,Eksterior,100000,1,New,javascript:alert(1)',
    ].join('\n');

    // Dry run preview
    db.product.findMany.mockResolvedValueOnce(existing);
    const previewRes = await request(app)
      .post('/api/admin/products/import-csv')
      .set(adminCookie)
      .send({ csvText, filename: '../katalog.csv', mode: 'upsert', dryRun: true })
      .expect(200);

    expect(previewRes.body.dryRun).toBe(true);
    expect(previewRes.body.summary).toEqual({
      totalRows: 5,
      validRows: 3,
      createCount: 1,
      updateCount: 2,
      errorCount: 2,
    });
    expect(previewRes.body.rows[3].action).toBe('error');
    expect(previewRes.body.rows[3].message).toMatch(/duplikat/i);
    expect(previewRes.body.rows[4].action).toBe('error');
    expect(previewRes.body.rows[4].message).toMatch(/URL foto tidak valid/i);
    expect(db.product.create).not.toHaveBeenCalled();
    expect(db.product.update).not.toHaveBeenCalled();
    expect(db.cSVImportLog.create).not.toHaveBeenCalled();

    // Commit upsert
    db.product.findMany.mockResolvedValueOnce(existing);
    db.cSVImportLog.create.mockResolvedValueOnce({ id: 'log-1' });
    db.product.update.mockResolvedValue({});
    db.product.create.mockResolvedValue({});
    db.cSVImportLog.update.mockResolvedValue({});

    const commitRes = await request(app)
      .post('/api/admin/products/import-csv')
      .set(adminCookie)
      .send({ csvText, filename: '../katalog.csv', mode: 'upsert', dryRun: false })
      .expect(200);

    expect(commitRes.body).toMatchObject({
      dryRun: false,
      logId: 'log-1',
      status: 'COMPLETED',
      totalRows: 5,
      createdCount: 1,
      updatedCount: 2,
      successRows: 3,
      failedRows: 2,
    });
    expect(db.cSVImportLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ filename: 'katalog.csv', status: 'PROCESSING', totalRows: 5 }),
    });

    // Update by ID migrated SKU and cleared partNumber while preserving existing R2 images
    const firstUpdate = db.product.update.mock.calls[0][0];
    expect(firstUpdate.where).toEqual({ id: 'p-existing-id' });
    expect(firstUpdate.data).toMatchObject({ sku: 'NG-EXT-001', partNumber: '-', price: 325000, stock: 6 });
    expect(firstUpdate.data.image).toBeUndefined();
    expect(firstUpdate.data.images).toBeUndefined();

    // Update by SKU normalized category alias ("Rem" -> "Kaki-Kaki & Rem")
    const secondUpdate = db.product.update.mock.calls[1][0];
    expect(secondUpdate.where).toEqual({ id: 'p-by-sku' });
    expect(secondUpdate.data).toMatchObject({ category: 'Kaki-Kaki & Rem', price: 160000, stock: 15 });

    // Create new product defaulted safe placeholder image
    const createCall = db.product.create.mock.calls[0][0].data;
    expect(createCall).toMatchObject({
      sku: 'NG-NEW-003',
      partNumber: '81510-12160',
      name: 'Sein Bumper AE86',
      price: 420000,
      stock: 3,
      condition: 'NOS',
      image: '/logo.png',
    });

    expect(db.cSVImportLog.update).toHaveBeenCalledWith({
      where: { id: 'log-1' },
      data: expect.objectContaining({ status: 'COMPLETED', successRows: 3, failedRows: 2 }),
    });
  });

  it('supports stock_price mode and rejects >500 CSV rows', async () => {
    const existing = [
      product({ id: 'p-sp-1', sku: 'NG-SP-01', name: 'Original Name', price: 100000, stock: 5, discountPercent: 0, image: '/orig.png', images: '["/orig.png"]' }),
    ];
    const csvText = [
      'sku;harga;stok;diskon;nama',
      'NG-SP-01;Rp 125.000;20;15%;Should Not Overwrite Name',
      'NG-UNKNOWN;50000;10;0;',
    ].join('\n');

    db.product.findMany.mockResolvedValueOnce(existing);
    db.cSVImportLog.create.mockResolvedValueOnce({ id: 'log-sp' });
    db.product.update.mockResolvedValue({});
    db.cSVImportLog.update.mockResolvedValue({});

    const res = await request(app)
      .post('/api/admin/products/import-csv')
      .set(adminCookie)
      .send({ csvText, filename: 'stok.csv', mode: 'stock_price', dryRun: false })
      .expect(200);

    expect(res.body).toMatchObject({
      updatedCount: 1,
      createdCount: 0,
      failedRows: 1,
      status: 'COMPLETED',
    });
    expect(db.product.update).toHaveBeenCalledWith({
      where: { id: 'p-sp-1' },
      data: { price: 125000, stock: 20, discountPercent: 15 },
    });

    // Reject >500 rows with 400
    const overLimitCsv = ['sku,stock', ...Array.from({ length: 501 }, (_, i) => `NG-${i},5`)].join('\n');
    await request(app)
      .post('/api/admin/products/import-csv')
      .set(adminCookie)
      .send({ csvText: overLimitCsv, mode: 'stock_price', dryRun: true })
      .expect(400);
  });

  it('returns latest parsed CSV import logs from GET /api/admin/products/import-logs', async () => {
    const now = new Date('2027-01-01T10:00:00.000Z');
    db.cSVImportLog.findMany.mockResolvedValueOnce([
      {
        id: 'log-1',
        filename: 'katalog.csv',
        status: 'COMPLETED',
        totalRows: 10,
        successRows: 9,
        failedRows: 1,
        errors: JSON.stringify([{ rowNumber: 4, sku: 'NG-DUP', message: 'SKU duplikat.' }]),
        createdAt: now,
        completedAt: now,
      },
    ]);

    const res = await request(app)
      .get('/api/admin/products/import-logs')
      .set(adminCookie)
      .expect('Cache-Control', 'no-store')
      .expect(200);

    expect(res.body).toEqual([
      {
        id: 'log-1',
        filename: 'katalog.csv',
        status: 'COMPLETED',
        totalRows: 10,
        successRows: 9,
        failedRows: 1,
        errors: [{ rowNumber: 4, sku: 'NG-DUP', message: 'SKU duplikat.' }],
        createdAt: '2027-01-01T10:00:00.000Z',
        completedAt: '2027-01-01T10:00:00.000Z',
      },
    ]);
  });

  it('never leaks internal sku into Product.slug, blocks backslash image URLs, reports unknownHeaders/deltas, and handles intra-CSV SKU reassignment', async () => {
    // 1. POST /api/products never derives slug from internal sku
    db.product.create.mockImplementationOnce(async ({ data }: any) => ({ id: 'p-slug-1', ...data }));
    const created = await request(app)
      .post('/api/products')
      .set(adminCookie)
      .send({
        name: 'Karet Pintu KE70',
        price: 180000,
        category: 'Eksterior',
        image: '/logo.png',
        sku: 'SECRET-SKU-99',
        partNumber: '',
      })
      .expect(201);
    expect(created.body.slug).toBe('karet-pintu-ke70');
    expect(String(created.body.slug).toLowerCase()).not.toContain('secret-sku-99');

    // Backslash relative image URL rejected on POST /api/products
    await request(app)
      .post('/api/products')
      .set(adminCookie)
      .send({
        name: 'Karet Pintu KE70',
        price: 180000,
        category: 'Eksterior',
        image: '/\\evil.com/x.jpg',
      })
      .expect(400);

    // 2. CSV dry-run reports unknownHeaders & previousPrice/previousStock deltas, and commit never leaks sku into slug
    const existing = [
      product({
        id: 'p-1',
        sku: 'OLD-SKU',
        partNumber: '',
        name: 'Spion KE70',
        price: 100000,
        stock: 3,
        image: '/logo.png',
        images: '["/logo.png"]',
        slug: 'spion-ke70',
        category: 'Eksterior',
        discountPercent: 0,
      }),
      product({
        id: 'p-2',
        sku: 'OTHER-SKU',
        partNumber: '',
        name: 'Handle Pintu KE70',
        price: 75000,
        stock: 5,
        image: '/logo.png',
        images: '["/logo.png"]',
        slug: 'handle-pintu-ke70',
        category: 'Eksterior',
        discountPercent: 0,
      }),
    ];

    const csvText = [
      'id,sku,part_numbr,name,category,price,stock,image',
      'p-1,,ignored,Spion KE70,Eksterior,120000,5,https://cdn.example/spion.webp',
      'p-2,OLD-SKU,ignored,Handle Pintu KE70,Eksterior,75000,8,',
      ',SECRET-SKU-99,ignored,Karet Bagasi AE86,Eksterior,210000,4,',
    ].join('\n');

    db.product.findMany.mockResolvedValueOnce(existing);
    const preview = await request(app)
      .post('/api/admin/products/import-csv')
      .set(adminCookie)
      .send({ csvText, filename: '..', mode: 'upsert', dryRun: true })
      .expect(200);

    expect(preview.body.unknownHeaders).toEqual(['part_numbr']);
    expect(preview.body.summary).toEqual({
      totalRows: 3,
      validRows: 3,
      createCount: 1,
      updateCount: 2,
      errorCount: 0,
    });
    expect(preview.body.rows[0]).toMatchObject({
      action: 'update',
      previousPrice: 100000,
      price: 120000,
      previousStock: 3,
      stock: 5,
    });

    db.product.findMany.mockResolvedValueOnce(existing);
    db.cSVImportLog.create.mockResolvedValueOnce({ id: 'log-regress' });
    db.product.update.mockClear();
    db.product.create.mockClear();
    db.product.update.mockResolvedValue({});
    db.product.create.mockResolvedValue({});
    db.cSVImportLog.update.mockResolvedValue({});

    await request(app)
      .post('/api/admin/products/import-csv')
      .set(adminCookie)
      .send({ csvText, filename: '..', mode: 'upsert', dryRun: false })
      .expect(200);

    // Dot-name sanitized to fallback 'import.csv'
    expect(db.cSVImportLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ filename: 'import.csv' }),
    });
    // Replacing default '/logo.png' drops placeholder from images array
    expect(db.product.update.mock.calls[0][0].data).toMatchObject({
      sku: null,
      image: 'https://cdn.example/spion.webp',
      images: JSON.stringify(['https://cdn.example/spion.webp']),
    });
    // Reassigned SKU 'OLD-SKU' succeeded on second row
    expect(db.product.update.mock.calls[1][0].data).toMatchObject({ sku: 'OLD-SKU', stock: 8 });
    // Created product slug does NOT contain secret-sku-99
    const createdCsvData = db.product.create.mock.calls[0][0].data;
    expect(createdCsvData.sku).toBe('SECRET-SKU-99');
    expect(createdCsvData.slug).toBe('karet-bagasi-ae86');
    expect(String(createdCsvData.slug).toLowerCase()).not.toContain('secret-sku-99');
  });
});
