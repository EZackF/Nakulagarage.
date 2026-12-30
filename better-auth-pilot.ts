import 'dotenv/config';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { toNodeHandler } from 'better-auth/node';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { isIP } from 'node:net';
import { lockCredentialPassword } from './customer-session.js';
import { sendEmail } from './send-email.js';
import { previewAuthOrigin } from './auth-origin.js';
import { isValidPhone, normalizePhone } from './src/lib/phone.js';

export const prisma = new PrismaClient();
const authRequest = new AsyncLocalStorage<{ verifiedHash?: string; verificationReference?: string }>();
const prismaOptions = { provider: 'mysql' } as const;
const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
export const socialProviders = {
  ...(clientId && clientSecret && {
    google: { clientId, clientSecret, disableImplicitSignUp: true, prompt: 'select_account' as const, requireEmailVerification: true },
  }),
};
const isProduction = process.env.NODE_ENV === 'production';

function productionAuthOrigin() {
  let url: URL;
  try {
    url = new URL(process.env.BASE_URL ?? '');
  } catch {
    throw new Error('Production auth requires BASE_URL to be a public HTTPS origin.');
  }
  const host = url.hostname.replace(/\.$/, '');
  if (url.protocol !== 'https:' || !host.includes('.') || isIP(host)
    || host.endsWith('.localhost') || host.endsWith('.local')
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Production auth requires BASE_URL to be a public HTTPS origin.');
  }
  const extraOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? '').split(',').filter(Boolean);
  if (extraOrigins.some(origin => origin !== url.origin)) {
    throw new Error('Production Better Auth only trusts the origin in BASE_URL.');
  }
  return url.origin;
}

const authSecret = process.env.BETTER_AUTH_SECRET || (!isProduction ? process.env.JWT_SECRET : undefined);
if ((isProduction || process.env.VERCEL) && (!authSecret || authSecret.length < 32)) {
  throw new Error('Production Better Auth requires BETTER_AUTH_SECRET of at least 32 characters.');
}

export const betterAuthPilot = betterAuth({
  appName: 'NakulaGarage Better Auth Pilot',
  basePath: '/api/better-auth',
  disabledPaths: ['/change-password', '/reset-password', '/request-password-reset', '/update-user'],
  secret: authSecret,
  baseURL: process.env.VERCEL_ENV === 'preview'
    ? previewAuthOrigin(process.env.VERCEL_URL)
    : isProduction
      ? productionAuthOrigin()
      : { allowedHosts: ['localhost:3000', '127.0.0.1:3000'], protocol: 'http', fallback: 'http://localhost:3000' },
  advanced: { trustedProxyHeaders: false },
  database: (options: Parameters<ReturnType<typeof prismaAdapter>>[0]) => {
    const adapter = prismaAdapter(prisma, prismaOptions)(options);
    return {
      ...adapter,
      create(input: Parameters<typeof adapter.create>[0]) {
        const verifiedHash = authRequest.getStore()?.verifiedHash;
        if (input.model !== 'session' || !verifiedHash) return adapter.create(input);
        return prisma.$transaction(async tx => {
          const { userId } = input.data as { userId: string };
          if (await lockCredentialPassword(tx, userId) !== verifiedHash) {
            throw new APIError('UNAUTHORIZED', { message: 'Password sudah berubah. Silakan masuk kembali.' });
          }
          return prismaAdapter(tx, prismaOptions)(options).create(input);
        });
      },
    };
  },
  databaseHooks: {
    session: {
      create: {
        before: async (_session, ctx) => {
          if (ctx?.path === '/sign-in/email' && !authRequest.getStore()?.verifiedHash) return false;
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async ctx => {
      if (ctx.path !== '/sign-up/email') return { context: ctx };
      const body = ctx.body as Record<string, unknown> | undefined;
      const password = body?.password;
      const message = typeof password !== 'string' || password.length < 8
        ? 'Password minimal 8 karakter.'
        : Buffer.byteLength(password, 'utf8') > 72
          ? 'Password maksimal 72 byte.'
          : !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)
            ? 'Password harus mengandung huruf besar, huruf kecil, dan angka.'
            : null;
      if (message) throw new APIError('BAD_REQUEST', { message });
      const lengthLimits = [
        ['name', 255], ['address', 2000], ['city', 100], ['district', 100], ['subDistrict', 100], ['postalCode', 10],
      ] as const;
      for (const [field, max] of lengthLimits) {
        const val = body?.[field];
        if (val !== undefined && (typeof val !== 'string' || val.trim().length > max)) {
          throw new APIError('BAD_REQUEST', { message: `Field ${field} melebihi batas panjang.` });
        }
      }
      if (body && typeof body.phone === 'string' && body.phone.trim()) {
        const cleanPhone = normalizePhone(body.phone);
        if (!isValidPhone(cleanPhone)) {
          throw new APIError('BAD_REQUEST', { message: 'Format nomor HP tidak valid. Gunakan 10-14 digit nomor HP Indonesia.' });
        }
        body.phone = cleanPhone;
      }
      return { context: ctx };
    }),
  },
  user: {
    modelName: 'User',
    fields: {
      emailVerified: 'emailVerified',
      image: 'image',
    },
    additionalFields: {
      phone: { type: 'string', required: false, input: true },
      address: { type: 'string', required: false, input: true },
      city: { type: 'string', required: false, input: true },
      district: { type: 'string', required: false, input: true },
      subDistrict: { type: 'string', required: false, input: true },
      postalCode: { type: 'string', required: false, input: true },
    },
  },
  session: { modelName: 'BetterAuthSession' },
  account: {
    modelName: 'BetterAuthAccount',
    accountLinking: {
      disableImplicitLinking: true,
    },
  },
  verification: { modelName: 'BetterAuthVerification' },
  emailVerification: {
    sendOnSignIn: true,
    async sendVerificationEmail({ user, url }) {
      const href = url.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
      await sendEmail(user.email, 'Verifikasi email Nakula Garage',
        `<p><a href="${href}">Verifikasi email</a>, lalu masuk kembali. Abaikan jika kamu tidak meminta ini.</p>`,
        authRequest.getStore()?.verificationReference);
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: false,
    autoSignIn: false,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 72,
    revokeSessionsOnPasswordReset: true,
    password: {
      hash: password => bcrypt.hash(password, 10),
      async verify({ hash, password }) {
        const valid = await bcrypt.compare(password, hash);
        const attempt = authRequest.getStore();
        if (valid && attempt) attempt.verifiedHash = hash;
        return valid;
      },
    },
  },
  socialProviders,
});

const nodeHandler = toNodeHandler(betterAuthPilot);
export const handleBetterAuth: typeof nodeHandler = (req, res) => {
  const reference = res.getHeader('X-Verification-Reference');
  return authRequest.run({
    verificationReference: typeof reference === 'string' ? reference : undefined,
  }, () => nodeHandler(req, res));
};
