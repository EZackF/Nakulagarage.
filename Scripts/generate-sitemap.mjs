#!/usr/bin/env node
// Generate sitemap.xml at build time
// Usage: node scripts/generate-sitemap.mjs
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

const BASE_URL = 'https://nakulagarage-wixr-one.vercel.app';
const OUTPUT_PATH = path.join(process.cwd(), 'public', 'sitemap.xml');

async function generateSitemap() {
  try {
    // Fetch products
    const products = await prisma.product.findMany({
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 5000,
    });

    // Static pages
    const staticPages = [
      { url: BASE_URL, changefreq: 'weekly', priority: 1.0 },
      { url: BASE_URL + '/catalog', changefreq: 'daily', priority: 0.9 },
      { url: BASE_URL + '/wishlist', changefreq: 'weekly', priority: 0.5 },
      { url: BASE_URL + '/cart', changefreq: 'daily', priority: 0.7 },
      { url: BASE_URL + '/history', changefreq: 'weekly', priority: 0.5 },
      { url: BASE_URL + '/profile', changefreq: 'monthly', priority: 0.3 },
      { url: BASE_URL + '/auth', changefreq: 'monthly', priority: 0.3 },
    ];

    // Product pages
    const productPages = products.map(p => ({
      url: `${BASE_URL}/product/${p.id}`,
      lastmod: p.updatedAt.toISOString().split('T')[0],
      changefreq: 'weekly',
      priority: 0.8,
    }));

    // Build XML
    const urls = [
      ...staticPages.map(p => `  <url>\n    <loc>${p.url}</loc>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority}</priority>\n  </url>`),
      ...productPages.map(p => `  <url>\n    <loc>${p.url}</loc>\n    <lastmod>${p.lastmod}</lastmod>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority}</priority>\n  </url>`),
    ].join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

    fs.writeFileSync(OUTPUT_PATH, xml, 'utf-8');
    console.log(`✅ Sitemap generated at ${OUTPUT_PATH} (${staticPages.length + productPages.length} URLs)`);
  } catch (error) {
    console.error('❌ Failed to generate sitemap:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

generateSitemap();