import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Prisma, PrismaClient, User } from '@prisma/client';

const cookieName = 'ng_customer_session';
const options = { httpOnly: true, secure: true, sameSite: 'strict' as const, path: '/api' };
const lifetime = 7 * 24 * 60 * 60 * 1000;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export function sessionHash(req: Request) {
  const token = req.get('cookie')?.match(/(?:^|;\s*)ng_customer_session=([a-f0-9]{64})(?=;|$)/)?.[1];
  return token ? hash(token) : undefined;
}

export function clearCustomerCookie(res: Response) {
  res.clearCookie(cookieName, options);
}

export async function lockCredentialPassword(tx: Prisma.TransactionClient, userId: string) {
  const [credential] = await tx.$queryRaw<{ password: string | null }[]>`
    SELECT password FROM \`BetterAuthAccount\`
    WHERE providerId = 'credential' AND accountId = ${userId} AND userId = ${userId}
    FOR UPDATE
  `;
  return credential?.password;
}

export async function customerLogin(db: PrismaClient, req: Request, res: Response, user: User, passwordHash: string) {
  const token = randomBytes(32).toString('hex');
  const now = new Date();
  const previous = sessionHash(req);
  const created = await db.$transaction(async tx => {
    // Serialize session creation with password updates on the credential account.
    if (await lockCredentialPassword(tx, user.id) !== passwordHash) return false;

    await tx.customerSession.deleteMany({ where: { OR: [
      { expiresAt: { lte: now } }, ...(previous ? [{ tokenHash: previous }] : []),
    ] } });
    await tx.customerSession.create({ data: {
      userId: user.id, tokenHash: hash(token), expiresAt: new Date(now.getTime() + lifetime),
    } });
    return true;
  });
  if (!created) return false;
  res.cookie(cookieName, token, { ...options, maxAge: lifetime });
  const { id, email, name, phone, address, city, district, subDistrict, postalCode } = user;
  res.json({ success: true, user: { id, email, name, phone, address, city, district, subDistrict, postalCode } });
  return true;
}
