import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { db, adminToken, customerToken, resetToken, bearer, product } from './helpers';

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock('resend', () => ({ Resend: class { emails = { send: sendMail }; } }));
vi.mock('express-rate-limit', () => ({ default: () => (_req: any, _res: any, next: any) => next() }));

const { app } = await import('../app');

const order = (over: object = {}) => ({
  id: 'TRX-1', customerName: 'A', customerEmail: 'a@b.co', customerPhone: '081234567890',
  customerAddress: 'Jl. X', items: '[]', paymentDetails: '{}', trackingHistory: '[]',
  status: 'Pending', subtotal: 0, shippingFee: 0, total: 0, shippingCourier: 'JNE',
  trackingNumber: '', userId: null, createdAt: new Date(), ...over,
});

const checkout = (over: object = {}) => ({
  customerName: 'Budi', customerEmail: 'budi@mail.com', customerPhone: '081234567890',
  customerAddress: 'Jl. Merdeka 1', items: [{ product: { id: 'p1' }, quantity: 2 }], ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((fn: any) => fn(db));
  db.order.findMany.mockResolvedValue([order()]);
  db.order.create.mockImplementation(({ data }: any) => Promise.resolve({ ...data, createdAt: new Date() }));
  db.product.findMany.mockResolvedValue([product()]);
  db.product.updateMany.mockResolvedValue({ count: 1 });
  db.user.findUnique.mockResolvedValue({ id: 'u1', name: 'Budi', email: 'budi@mail.com' });
});

describe('admin routes', () => {
  it('accept an admin token', async () => {
    await request(app).get('/api/orders').set(bearer(adminToken())).expect(200);
  });

  it('reject a customer token', async () => {
    await request(app).get('/api/orders').set(bearer(customerToken())).expect(403);
    await request(app).post('/api/products').set(bearer(customerToken())).send({ name: 'x', price: 1, category: 'y' }).expect(403);
    expect(db.product.create).not.toHaveBeenCalled();
  });

  it('reject a password-reset token', async () => {
    await request(app).get('/api/orders').set(bearer(resetToken())).expect(403);
  });
});

describe('customer session', () => {
  it('accepts a customer token on /api/auth/me', async () => {
    await request(app).get('/api/auth/me').set(bearer(customerToken())).expect(200);
  });

  it('rejects reset and admin tokens on /api/auth/me', async () => {
    await request(app).get('/api/auth/me').set(bearer(resetToken())).expect(403);
    await request(app).get('/api/auth/me').set(bearer(adminToken())).expect(403);
  });
});

describe('GET /api/orders/customer', () => {
  it('requires a phone number for guests', async () => {
    await request(app).get('/api/orders/customer?email=a@b.co').expect(400);
    expect(db.order.findMany).not.toHaveBeenCalled();
  });

  it('matches guests by email and phone', async () => {
    await request(app).get('/api/orders/customer?email=A@B.co&phone=081234567890').expect(200);
    expect(db.order.findMany.mock.calls[0][0].where).toEqual({ customerEmail: 'a@b.co', customerPhone: '081234567890' });
  });

  it('returns only the logged-in customer orders', async () => {
    await request(app).get('/api/orders/customer?email=other@b.co').set(bearer(customerToken('u9'))).expect(200);
    expect(db.order.findMany.mock.calls[0][0].where).toEqual({ userId: 'u9' });
  });
});

describe('POST /api/orders', () => {
  it.each([0, -1, 1.5, '2', 1000])('rejects quantity %s', async (quantity) => {
    await request(app).post('/api/orders').send(checkout({ items: [{ product: { id: 'p1' }, quantity }] })).expect(400);
    expect(db.order.create).not.toHaveBeenCalled();
  });

  it('rejects unknown products', async () => {
    db.product.findMany.mockResolvedValue([]);
    await request(app).post('/api/orders').send(checkout()).expect(400);
  });

  it('rejects when stock runs out and creates no order', async () => {
    db.product.updateMany.mockResolvedValue({ count: 0 });
    const res = await request(app).post('/api/orders').send(checkout()).expect(400);
    expect(res.body.error).toContain('Kampas Rem');
    expect(db.order.create).not.toHaveBeenCalled();
  });

  it('computes totals on the server and ignores client prices and shipping', async () => {
    db.product.findMany.mockResolvedValue([product({ discountPercent: 10, weight: 1200 })]);
    const res = await request(app).post('/api/orders')
      .send(checkout({ shippingFee: 1, items: [{ product: { id: 'p1', price: 1 }, quantity: 2 }] }))
      .expect(201);
    expect(res.body).toMatchObject({ subtotal: 180000, shippingFee: 27000, total: 207000, status: 'Pending' });
    expect(res.body.items[0].product).toMatchObject({ name: 'Kampas Rem', price: 90000, partNumber: '04465' });
    expect(db.product.updateMany).toHaveBeenCalledWith({ where: { id: 'p1', stock: { gte: 2 } }, data: { stock: { decrement: 2 } } });
  });

  it('applies the member discount for logged-in customers', async () => {
    const res = await request(app).post('/api/orders').set(bearer(customerToken())).send(checkout()).expect(201);
    expect(res.body.subtotal).toBe(190000);
    expect(db.order.create.mock.calls[0][0].data.userId).toBe('u1');
  });

  it('escapes customer input in the confirmation email', async () => {
    process.env.RESEND_API_KEY = 'test';
    try {
      await request(app).post('/api/orders').send(checkout({ customerName: '<script>x</script>' })).expect(201);
    } finally {
      delete process.env.RESEND_API_KEY;
    }
    const html = sendMail.mock.calls[0][0].html;
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
  });
});

describe('POST /api/orders/:id/update-status', () => {
  it('rejects unknown statuses', async () => {
    db.order.findUnique.mockResolvedValue(order());
    await request(app).post('/api/orders/TRX-1/update-status').set(bearer(adminToken())).send({ status: 'Hacked' }).expect(400);
    expect(db.order.update).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/forgot-password', () => {
  it('never returns the reset link in production and normalizes the email', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      const res = await request(app).post('/api/auth/forgot-password').send({ email: ' Budi@Mail.com ' }).expect(200);
      expect(res.body.resetLink).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
    expect(db.user.findUnique).toHaveBeenCalledWith({ where: { email: 'budi@mail.com' } });
  });
});
