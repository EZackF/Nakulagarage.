import { vi } from 'vitest';
import jwt from 'jsonwebtoken';

const model = () => ({
  findMany: vi.fn(), findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), findFirst: vi.fn(),
  groupBy: vi.fn(),
  create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(),
});

export const db: any = {
  product: model(),
  order: model(),
  user: model(),
  adminSession: model(),
  customerSession: model(),
  betterAuthAccount: model(),
  betterAuthSession: model(),
  adminLoginLimit: model(),
  review: { ...model(), aggregate: vi.fn(), upsert: vi.fn() },
  featureSuggestion: model(),
  cSVImportLog: model(),
  $executeRaw: vi.fn(),
  $queryRaw: vi.fn(),
  $transaction: vi.fn((fn: any) => fn(db)),
};

export const sign = (payload: object) => jwt.sign(payload, 'test-secret');
export const adminToken = () => sign({ role: 'admin' });
export const customerToken = (userId = 'u1') => sign({ userId, role: 'customer' });
export const resetToken = (userId = 'u1') => sign({ userId, purpose: 'password-reset' });
export const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

export const product = (over: object = {}) => ({
  id: 'p1', sku: null, name: 'Kampas Rem', price: 100000, discountPercent: 0, stock: 5, weight: 500,
  partNumber: '04465', category: 'Rem', images: '[]', ...over,
});
