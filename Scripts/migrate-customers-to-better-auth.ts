import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { Prisma, PrismaClient } from '@prisma/client';

const databaseUrl = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
if (databaseUrl?.protocol !== 'mysql:' || !['localhost', '127.0.0.1'].includes(databaseUrl.hostname)) {
  throw new Error('This backfill rehearsal requires a local MySQL copy.');
}

const prisma = new PrismaClient();

async function migrate() {
  const migration = new URL(
    '../prisma-production/migrations/20261229020000_backfill_better_auth_accounts/migration.sql',
    import.meta.url,
  );
  // Execute the checked-in production statement as-is, without user input.
  const accountsAdded = await prisma.$executeRawUnsafe(await readFile(migration, 'utf8'));
  console.log(JSON.stringify({ accountsAdded }));
}

try {
  await migrate();
} catch (error) {
  if (error instanceof Prisma.PrismaClientKnownRequestError
    && error.code === 'P2010' && String(error.meta?.code) === '1062') {
    console.error('Better Auth backfill aborted: an account binding already belongs to another customer.');
    process.exitCode = 1;
  } else {
    throw error;
  }
} finally {
  await prisma.$disconnect();
}
