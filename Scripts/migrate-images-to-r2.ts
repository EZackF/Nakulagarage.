// ==========================================================
// SCRIPT MIGRASI SATU KALI JALAN:
// Konversi foto base64 lama (tersimpan di kolom database)
// menjadi file asli di Cloudflare R2, lalu update baris
// produk supaya cuma menyimpan URL-nya.
//
// Cara pakai (jalankan sekali saja, setelah .env terisi R2):
//   npx tsx scripts/migrate-images-to-r2.ts
// ==========================================================

import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import crypto from 'crypto';

const prisma = new PrismaClient();

const r2Client = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID as string,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY as string,
  },
});

function isBase64Image(str: string): boolean {
  return typeof str === 'string' && str.startsWith('data:image');
}

async function uploadBase64ToR2(base64: string): Promise<string> {
  const matches = base64.match(/^data:(image\/\w+);base64,(.+)$/);
  if (!matches) throw new Error('Format base64 tidak valid, dilewati.');

  const mimeType = matches[1];
  const buffer = Buffer.from(matches[2], 'base64');
  const ext = mimeType.split('/')[1] || 'jpg';
  const fileName = `products/migrated-${crypto.randomUUID()}.${ext}`;

  await r2Client.send(new PutObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME,
    Key: fileName,
    Body: buffer,
    ContentType: mimeType,
  }));

  return `${process.env.R2_PUBLIC_URL}/${fileName}`;
}

async function main() {
  const products = await prisma.product.findMany();
  console.log(`Ditemukan ${products.length} produk. Mengecek yang masih pakai base64...`);

  let migratedCount = 0;

  for (const product of products) {
    const oldImageList: string[] = JSON.parse(product.images || '[]');
    const needsMigration = oldImageList.some(isBase64Image) || isBase64Image(product.image);

    if (!needsMigration) continue;

    console.log(`Migrasi produk: ${product.name} (${product.id})...`);

    const newImageList: string[] = [];
    for (const img of oldImageList) {
      if (isBase64Image(img)) {
        try {
          const url = await uploadBase64ToR2(img);
          newImageList.push(url);
        } catch (err) {
          console.error(`  Gagal migrasi salah satu foto: ${err}`);
        }
      } else {
        newImageList.push(img); // sudah berupa URL, biarin aja
      }
    }

    if (newImageList.length === 0) continue;

    await prisma.product.update({
      where: { id: product.id },
      data: {
        image: newImageList[0],
        images: JSON.stringify(newImageList),
      },
    });

    migratedCount++;
    console.log(`  Selesai. ${newImageList.length} foto dipindahkan ke R2.`);
  }

  console.log(`\nMigrasi selesai. ${migratedCount} produk berhasil dimigrasi.`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('Migrasi gagal:', err);
  await prisma.$disconnect();
  process.exit(1);
});
