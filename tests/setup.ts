import { vi } from 'vitest';
import { db } from './helpers';

process.env.BASE_URL = 'http://localhost:3000';
process.env.JWT_SECRET = 'test-secret';
process.env.MIDTRANS_ENV = 'sandbox';
process.env.MIDTRANS_SANDBOX_SIGNATURE_KEY = 'sandbox-signature-test';
process.env.MIDTRANS_SANDBOX_SERVER_KEY = 'SB-Mid-server-test';
delete process.env.RAJAONGKIR_API_KEY;
delete process.env.RESEND_API_KEY;

vi.mock('@prisma/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@prisma/client')>(),
  PrismaClient: class { constructor() { return db; } }
}));
