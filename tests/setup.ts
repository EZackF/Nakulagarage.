import { vi } from 'vitest';
import { db } from './helpers';

process.env.JWT_SECRET = 'test-secret';
delete process.env.RAJAONGKIR_API_KEY;
delete process.env.RESEND_API_KEY;

vi.mock('@prisma/client', () => ({ PrismaClient: class { constructor() { return db; } } }));
