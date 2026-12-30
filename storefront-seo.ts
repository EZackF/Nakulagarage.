import { catalogCategory, catalogUrl } from './src/lib/catalog-url.js';
import { catalogPage } from './catalog-page.js';
import type { Express } from 'express';
import type { PrismaClient } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { getUnitPrice } from './src/lib/pricing.js';
import { productPath } from './src/lib/product-url.js';
import { toStorefrontImageUrl } from './src/lib/media-url.js';
import { SPAREPART_CATEGORIES } from './src/data/categories.js';
import { resolveCategoryId } from './src/lib/categoryFilter.js';
import { CAR_BRANDS } from './src/data/carBrands.js';
import { WHATSAPP_DISPLAY, WHATSAPP_NUMBER } from './src/lib/whatsapp.js';
import { STORE_FAQS } from './src/data/faq.js';

const fallbackOrigin = 'https://nakulagarage-ezackfs-projects.vercel.app';
const CONDITION_LABELS: Record<string, string> = { New: 'Baru', Used: 'Bekas', NOS: 'NOS (New Old Stock)' };

function inferVehicleBrand(text: string): string | undefined {
  const lower = text.toLowerCase();
  return CAR_BRANDS.find(b => [b.brand, ...(b.aliases ?? [])].some(name => lower.includes(name.toLowerCase())))?.brand;
}

function safeJsonLd(schema: unknown): string {
  return JSON.stringify(schema).replace(/</g, '\\u003c');
}

function brandedNotFoundHtml(title: string, message: string, escape: (value: unknown) => string): string {
  return [
    '<!doctype html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="robots" content="noindex, nofollow"><title>' + escape(title) + ' | NakulaGarage</title>',
    '<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#f7f6f2;color:#252724;font-family:system-ui,sans-serif;padding:24px}',
    'main{max-width:440px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;text-align:center}',
    'a{display:inline-block;margin-top:16px;padding:11px 20px;border-radius:10px;background:#8e3f36;color:#fff;font-weight:700;text-decoration:none;font-size:14px}</style>',
    '</head><body><main><h1>' + escape(title) + '</h1><p>' + escape(message) + '</p><a href="/katalog">Kembali ke Katalog</a></main></body></html>',
  ].join('');
}

export function installStorefrontSeo(app: Express, prisma: PrismaClient, escape: (value: unknown) => string) {
  const origin = new URL(process.env.BASE_URL || fallbackOrigin).origin;
  const ogBannerUrl = origin + '/og-banner.jpg';

  app.get('/', async (_req, res) => {
    try {
      const devTemplate = app.get('seoDevTemplate');
      const template: string = devTemplate ? await devTemplate('/') : await readFile('dist/index.html', 'utf8');
      const featured = await prisma.product.findMany({ orderBy: { createdAt: 'desc' }, take: 12 }).catch(() => []);
      const faqSchema = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: STORE_FAQS.map(f => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      };
      const faqScript = '<script type="application/ld+json">' + safeJsonLd(faqSchema) + '</script>';
      const categoryLinks = SPAREPART_CATEGORIES
        .map(c => '<li><a href="/kategori/' + escape(c.id) + '">' + escape(c.label) + ' (' + escape(c.en) + ')</a></li>')
        .join('');
      const productLinks = featured
        .map(p => '<li><a href="' + escape(productPath(p)) + '">' + escape(p.name) + '</a> — Rp ' + getUnitPrice(p, false).toLocaleString('id-ID') + '</li>')
        .join('');
      const faqHtml = STORE_FAQS
        .map(f => '<details><summary>' + escape(f.question) + '</summary><p>' + escape(f.answer) + '</p></details>')
        .join('');
      const content = '<main>'
        + '<h1>Suku cadang mobil dari mesin sampai bodi | NakulaGarage</h1>'
        + '<p>Jual suku cadang mobil untuk Toyota, Honda, Daihatsu, Suzuki, Mitsubishi, Nissan, BMW, Mercedes-Benz, dan merek lainnya. Tersedia part baru, OEM, NOS, dan copotan layak pakai dengan pengiriman ke seluruh Indonesia.</p>'
        + '<section><h2>Kategori Suku Cadang</h2><ul>' + categoryLinks + '</ul></section>'
        + (productLinks ? '<section><h2>Suku Cadang Terbaru</h2><ul>' + productLinks + '</ul></section>' : '')
        + '<section><h2>Pertanyaan Umum</h2>' + faqHtml + '</section>'
        + '</main>';
      res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
      res.type('html').send(
        template
          .replace('<!-- seo:end -->', () => faqScript + '\n    <!-- seo:end -->')
          .replace('<div id="root"></div>', () => '<div id="root">' + content + '</div>')
      );
    } catch {
      res.sendStatus(503);
    }
  });

  app.get('/robots.txt', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    res.type('text').send(['User-agent: *', 'Allow: /', 'Allow: /api/media/', 'Disallow: /api/', 'Disallow: /admin', 'Disallow: /auth', 'Disallow: /cart', 'Sitemap: ' + origin + '/sitemap.xml', ''].join('\n'));
  });

  app.get('/llms.txt', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    const categories = SPAREPART_CATEGORIES.map(c => `- ${c.label} (${c.en}): ${origin}/kategori/${c.id}`).join('\n');
    res.type('text/plain; charset=utf-8').send([
      '# NakulaGarage',
      '',
      '> Toko online suku cadang mobil di Indonesia untuk berbagai merek harian maupun klasik (Toyota, Honda, Daihatsu, Suzuki, Mitsubishi, Nissan, Mazda, Isuzu, BMW, Mercedes-Benz, dan lainnya).',
      '',
      '## Informasi Utama',
      `- Website: ${origin}/`,
      `- Katalog lengkap: ${origin}/katalog`,
      `- Sitemap XML: ${origin}/sitemap.xml`,
      '- Kondisi suku cadang: Baru (New), Bekas (Used), dan NOS (New Old Stock).',
      '- Mata uang: Rupiah (IDR).',
      '- Pengiriman: Seluruh Indonesia via kurir reguler & kargo (JNE/JTR, POS Indonesia/POS Kargo, Lion Parcel, J&T, SiCepat via RajaOngkir; konfirmasi ongkir final sebelum pembayaran QRIS Midtrans).',
      `- WhatsApp resmi: ${WHATSAPP_DISPLAY} (https://wa.me/${WHATSAPP_NUMBER})`,
      '- Email: nakulagarage8@gmail.com',
      '',
      '## Kategori Suku Cadang',
      categories,
      '',
    ].join('\n'));
  });

  app.get('/sitemap.xml', async (_req, res) => {
    try {
      const products = await prisma.product.findMany({ select: { id: true, slug: true, updatedAt: true }, orderBy: { id: 'asc' } });
      const staticUrls = [
        '<url><loc>' + escape(origin) + '/</loc></url>',
        '<url><loc>' + escape(origin) + '/katalog</loc></url>',
        ...SPAREPART_CATEGORIES.map(c => '<url><loc>' + escape(origin + '/kategori/' + c.id) + '</loc></url>'),
      ];
      const entries = products.map(p => '<url><loc>' + escape(origin + productPath(p)) + '</loc><lastmod>' + p.updatedAt.toISOString() + '</lastmod></url>');
      res.set('Cache-Control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600');
      res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + staticUrls.join('') + entries.join('') + '</urlset>');
    } catch {
      res.status(503).type('text').send('Sitemap sementara tidak tersedia.');
    }
  });

  app.get(['/kategori/:id', '/katalog'], async (req, res) => {
    const official = catalogCategory(req.path);
    if (req.params.id && !official) {
      return res.status(404).type('html').send(brandedNotFoundHtml('Kategori tidak ditemukan', 'Kategori suku cadang yang Anda cari tidak tersedia.', escape));
    }
    const category = official?.label || String(req.query.kategori || 'Semua');
    const page = Number(req.query.halaman || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page >= 1e8) return res.sendStatus(404);
    const brand = String(req.query.merek || ''), model = String(req.query.model || ''), search = String(req.query.q || '');
    if ([brand, model, search, category].some(v => v.length > 255)) return res.sendStatus(400);
    try {
      const result = await catalogPage(prisma, { category, page, brand, model, search });
      if (page > result.pages) return res.sendStatus(404);
      const url = (n: number) => catalogUrl(category, n, brand, model, search);
      const canonical = origin + url(page);
      const label = category === 'Semua' ? 'Katalog suku cadang' : category;
      const title = label + (page > 1 ? ' · Halaman ' + page : '') + ' | NakulaGarage';
      const description = official
        ? `Daftar ${result.total} suku cadang mobil kategori ${official.label} (${official.en}) untuk berbagai merek di NakulaGarage.`
        : `Katalog ${result.total} suku cadang mobil untuk berbagai merek di NakulaGarage, mulai dari mesin, rem, kelistrikan, suspensi, sampai bodi.`;
      const robots = (brand || model || search || !result.total ? 'noindex' : 'index') + ', follow, max-image-preview:large';
      const breadcrumbItems: Array<Record<string, unknown>> = [
        { '@type': 'ListItem', position: 1, name: 'Beranda', item: origin + '/' },
        official
          ? { '@type': 'ListItem', position: 2, name: official.label, item: origin + '/kategori/' + official.id }
          : { '@type': 'ListItem', position: 2, name: 'Katalog', item: origin + '/katalog' },
      ];
      const schema = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'CollectionPage',
            name: title,
            description,
            url: canonical,
            inLanguage: 'id-ID',
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: result.items.length,
              itemListElement: result.items.map((p, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                url: origin + productPath(p),
                name: p.name,
              })),
            },
          },
          { '@type': 'BreadcrumbList', itemListElement: breadcrumbItems },
        ],
      };
      const head = [
        '<title>' + escape(title) + '</title>',
        '<meta name="description" content="' + escape(description) + '">',
        '<meta name="robots" content="' + escape(robots) + '">',
        '<meta name="theme-color" content="#252724">',
        '<link rel="canonical" href="' + escape(canonical) + '">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="NakulaGarage">',
        '<meta property="og:locale" content="id_ID">',
        '<meta property="og:title" content="' + escape(title) + '">',
        '<meta property="og:description" content="' + escape(description) + '">',
        '<meta property="og:url" content="' + escape(canonical) + '">',
        '<meta property="og:image" content="' + escape(ogBannerUrl) + '">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta name="twitter:title" content="' + escape(title) + '">',
        '<meta name="twitter:description" content="' + escape(description) + '">',
        '<meta name="twitter:image" content="' + escape(ogBannerUrl) + '">',
        '<script type="application/ld+json">' + safeJsonLd(schema) + '</script>',
      ].join('\n');
      const devTemplate = app.get('seoDevTemplate');
      const template = devTemplate ? await devTemplate(req.path) : await readFile('dist/index.html', 'utf8');
      const links = result.items.map(p => '<li><a href="' + escape(productPath(p)) + '">' + escape(p.name) + '</a> — Rp ' + getUnitPrice(p, false).toLocaleString('id-ID') + '</li>').join('');
      const nav = [page - 1, page + 1].filter(n => n >= 1 && n <= result.pages).map(n => '<a href="' + escape(url(n)) + '">Halaman ' + n + '</a>').join(' ');
      res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
      res.type('html').send(
        template
          .replace(/<!-- seo:start -->([\s\S]*?)<!-- seo:end -->/, () => head)
          .replace('<div id="root"></div>', () => '<div id="root"><main><h1>' + escape(label) + '</h1><p>' + escape(description) + '</p><ul>' + links + '</ul><nav>' + nav + '</nav></main></div>')
      );
    } catch { res.sendStatus(503); }
  });

  app.get('/produk/:id', async (req, res) => {
    try {
      const key = req.params.id;
      const p = (await prisma.product.findUnique({ where: { slug: key } }))
        ?? (await prisma.product.findUnique({ where: { id: key } }));
      if (!p) {
        return res.status(404).type('html').send(brandedNotFoundHtml('Produk tidak ditemukan', 'Suku cadang yang Anda cari sudah dihapus atau tautan tidak valid.', escape));
      }
      if (p.slug && key !== p.slug) {
        res.set('Cache-Control', 'public, max-age=300, s-maxage=3600');
        return res.redirect(301, productPath(p));
      }
      const canonical = origin + productPath(p);
      const price = getUnitPrice(p, false);
      const description = p.description.trim() || [p.name, p.partNumber, p.compatibility].filter(Boolean).join(' · ');
      const title = p.name + ' | NakulaGarage';
      const storefrontImage = p.image ? toStorefrontImageUrl(p.image) : '';
      const imageUrl = storefrontImage && URL.canParse(storefrontImage, origin) ? new URL(storefrontImage, origin) : null;
      const image = imageUrl && ['http:', 'https:'].includes(imageUrl.protocol) ? imageUrl.href : undefined;
      const brandName = inferVehicleBrand(`${p.name} ${p.compatibility}`);
      const categoryId = resolveCategoryId(p.category);
      const categoryEntry = SPAREPART_CATEGORIES.find(c => c.id === categoryId);
      const reviewStats = await prisma.review.aggregate({
        where: { productId: p.id },
        _avg: { rating: true },
        _count: { _all: true },
      }).catch(() => null);
      const reviewCount = reviewStats?._count?._all ?? 0;
      const ratingValue = reviewStats?._avg?.rating;
      const productSchema: Record<string, unknown> = {
        '@type': 'Product',
        name: p.name,
        sku: p.partNumber,
        mpn: p.partNumber,
        category: p.category,
        description,
        ...(image && { image }),
        ...(brandName && { brand: { '@type': 'Brand', name: brandName } }),
        ...(reviewCount > 0 && ratingValue && {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(ratingValue.toFixed(1)),
            reviewCount,
          },
        }),
        url: canonical,
        offers: {
          '@type': 'Offer',
          url: canonical,
          price,
          priceCurrency: 'IDR',
          availability: 'https://schema.org/' + (p.stock > 0 ? 'InStock' : 'OutOfStock'),
          itemCondition: 'https://schema.org/' + (p.condition === 'Used' ? 'UsedCondition' : 'NewCondition'),
        },
      };
      const breadcrumbSchema = {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Beranda', item: origin + '/' },
          categoryEntry
            ? { '@type': 'ListItem', position: 2, name: categoryEntry.label, item: origin + '/kategori/' + categoryEntry.id }
            : { '@type': 'ListItem', position: 2, name: 'Katalog', item: origin + '/katalog' },
          { '@type': 'ListItem', position: 3, name: p.name, item: canonical },
        ],
      };
      const schema = { '@context': 'https://schema.org', '@graph': [productSchema, breadcrumbSchema] };
      const head = [
        '<title>' + escape(title) + '</title>',
        '<meta name="description" content="' + escape(description) + '">',
        '<meta name="robots" content="index, follow, max-image-preview:large">',
        '<meta name="theme-color" content="#252724">',
        '<link rel="canonical" href="' + escape(canonical) + '">',
        '<meta property="og:type" content="product">',
        '<meta property="og:site_name" content="NakulaGarage">',
        '<meta property="og:locale" content="id_ID">',
        ...Object.entries({ 'og:title': title, 'og:description': description, 'og:url': canonical, 'og:image': image || ogBannerUrl })
          .map(([key, value]) => '<meta property="' + key + '" content="' + escape(value) + '">'),
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta name="twitter:title" content="' + escape(title) + '">',
        '<meta name="twitter:description" content="' + escape(description) + '">',
        '<meta name="twitter:image" content="' + escape(image || ogBannerUrl) + '">',
        '<script type="application/ld+json">' + safeJsonLd(schema) + '</script>',
      ].join('\n');
      const devTemplate = app.get('seoDevTemplate');
      const template: string = devTemplate ? await devTemplate(req.path) : await readFile('dist/index.html', 'utf8');
      const specs = [
        ['Part Number', p.partNumber],
        ['Kategori', p.category],
        ['Kondisi', CONDITION_LABELS[p.condition] || p.condition],
        ['Kecocokan', p.compatibility || 'Hubungi admin'],
        ...(p.fitmentYears ? [['Tahun', p.fitmentYears]] : []),
        ...(p.fitmentVariant ? [['Varian', p.fitmentVariant]] : []),
        ['Ketersediaan', p.stock > 0 ? `Tersedia (${p.stock} unit)` : 'Stok habis'],
        ...(p.weight > 0 ? [['Berat', `${p.weight} gram`]] : []),
      ].map(([k, v]) => '<dt>' + escape(k) + '</dt><dd>' + escape(v) + '</dd>').join('');
      const content = '<main><article><h1>' + escape(p.name) + '</h1><p>' + escape(description) + '</p><p>Rp ' + price.toLocaleString('id-ID') + '</p>'
        + '<dl>' + specs + '</dl>'
        + (image ? '<img src="' + escape(image) + '" alt="' + escape(p.name) + '">' : '')
        + '<a href="/katalog">Katalog</a></article></main>';
      res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
      res.type('html').send(template.replace(/<!-- seo:start -->([\s\S]*?)<!-- seo:end -->/, (_match, home) =>
        '<template id="home-seo">' + home + '</template>' + head)
        .replace('<div id="root"></div>', () => '<div id="root" data-product="' + escape(p.id) + '">' + content + '</div>'));
    } catch {
      res.status(503).type('text').send('Halaman produk sementara tidak tersedia.');
    }
  });
}

export function installNotFoundHandler(app: Express, escape: (value: unknown) => string) {
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
    }
    res.set('Cache-Control', 'no-store');
    return res.status(404).type('html').send(
      brandedNotFoundHtml(
        'Halaman tidak ditemukan',
        'Tautan yang Anda buka tidak tersedia di NakulaGarage.',
        escape,
      ),
    );
  });
}
