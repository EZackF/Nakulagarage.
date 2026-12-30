import { catalogCategory, catalogUrl } from './src/lib/catalog-url.js';
import { catalogPage } from './catalog-page.js';
import type { Express } from 'express';
import type { PrismaClient } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { getUnitPrice } from './src/lib/pricing.js';
import { productPath } from './src/lib/product-url.js';

const fallbackOrigin = 'https://nakulagarage-ezackfs-projects.vercel.app';

export function installStorefrontSeo(app: Express, prisma: PrismaClient, escape: (value: unknown) => string) {
  const origin = new URL(process.env.BASE_URL || fallbackOrigin).origin;

  app.get('/robots.txt', (_req, res) => {
    res.type('text').send(['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /admin', 'Disallow: /auth', 'Disallow: /cart', 'Sitemap: ' + origin + '/sitemap.xml', ''].join('\n'));
  });

  app.get('/sitemap.xml', async (_req, res) => {
    try {
      const products = await prisma.product.findMany({ select: { id: true, updatedAt: true }, orderBy: { id: 'asc' } });
      const entries = products.map(p => '<url><loc>' + escape(origin + productPath(p.id)) + '</loc><lastmod>' + p.updatedAt.toISOString() + '</lastmod></url>');
      res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + escape(origin) + '/</loc></url>' + entries.join('') + '</urlset>');
    } catch {
      res.status(503).type('text').send('Sitemap sementara tidak tersedia.');
    }
  });

  app.get(['/kategori/:id', '/katalog'], async (req, res) => {
    const official = catalogCategory(req.path);
    if (req.params.id && !official) return res.sendStatus(404);
    const category = official?.label || String(req.query.kategori || 'Semua');
    const page = Number(req.query.halaman || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page >= 1e8) return res.sendStatus(404);
    const brand = String(req.query.merek || ''), model = String(req.query.model || ''), search = String(req.query.q || '');
    if ([brand, model, search, category].some(v => v.length > 255)) return res.sendStatus(400);
    try {
      const result = await catalogPage(prisma, {category, page, brand, model, search});
      if (page > result.pages) return res.sendStatus(404);
      const url = (n: number) => catalogUrl(category, n, brand, model, search);
      const canonical = origin + url(page);
      const title = (category === 'Semua' ? 'Katalog suku cadang' : category) + (page > 1 ? ' · Halaman ' + page : '') + ' | NakulaGarage';
      const devTemplate = app.get('seoDevTemplate');
      const template = devTemplate ? await devTemplate(req.path) : await readFile('dist/index.html', 'utf8');
      const links = result.items.map(p => '<li><a href="' + escape(productPath(p.id)) + '">' + escape(p.name) + '</a></li>').join('');
      const nav = [page - 1, page + 1].filter(n => n >= 1 && n <= result.pages).map(n => '<a href="' + escape(url(n)) + '">Halaman ' + n + '</a>').join(' ');
      res.type('html').send(template.replace(/<title>.*?<\/title>/, () => '<title>' + escape(title) + '</title>')
        .replace(/<link rel="canonical"[^>]*>/, () => '<link rel="canonical" href="' + escape(canonical) + '">')
        .replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="' + (brand || model || search || !result.total ? 'noindex' : 'index') + ', follow">')
        .replace('<div id="root"></div>', () => '<div id="root"><h1>' + escape(title) + '</h1><ul>' + links + '</ul>' + nav + '</div>'));
    } catch { res.sendStatus(503); }
  });

  app.get('/produk/:id', async (req, res) => {
    try {
      const p = await prisma.product.findUnique({ where: { id: req.params.id } });
      if (!p) return res.status(404).type('html').send('<h1>Produk tidak ditemukan</h1><a href="/">Kembali ke katalog</a>');
      const canonical = origin + productPath(p.id);
      const price = getUnitPrice(p, false);
      const description = p.description.trim() || [p.name, p.partNumber, p.compatibility].filter(Boolean).join(' · ');
      const title = p.name + ' | NakulaGarage';
      const imageUrl = p.image && URL.canParse(p.image, origin) ? new URL(p.image, origin) : null;
      const image = imageUrl && ['http:', 'https:'].includes(imageUrl.protocol) ? imageUrl.href : undefined;
      const schema = {
        '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.partNumber,
        description, image, url: canonical,
        offers: { '@type': 'Offer', url: canonical, price, priceCurrency: 'IDR',
          availability: 'https://schema.org/' + (p.stock > 0 ? 'InStock' : 'OutOfStock'),
          itemCondition: 'https://schema.org/' + (p.condition === 'Used' ? 'UsedCondition' : 'NewCondition') },
      };
      const head = [
        '<title>' + escape(title) + '</title>',
        '<link rel="canonical" href="' + escape(canonical) + '">',
        '<meta name="description" content="' + escape(description) + '">',
        ...Object.entries({ 'og:type': 'product', 'og:title': title, 'og:description': description, 'og:url': canonical, 'og:image': image })
          .filter(([, value]) => value).map(([key, value]) => '<meta property="' + key + '" content="' + escape(value) + '">'),
        '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>',
      ].join('\n');
      const devTemplate = app.get('seoDevTemplate');
      const template: string = devTemplate ? await devTemplate(req.path) : await readFile('dist/index.html', 'utf8');
      const content = '<h1>' + escape(p.name) + '</h1><p>' + escape(description) + '</p><p>Rp ' + price.toLocaleString('id-ID') + '</p>'
        + (image ? '<img src="' + escape(image) + '" alt="' + escape(p.name) + '">' : '') + '<a href="/">Katalog</a>';
      res.type('html').send(template.replace(/<!-- seo:start -->([\s\S]*?)<!-- seo:end -->/, (_match, home) =>
        '<template id="home-seo">' + home + '</template>' + head)
        .replace('<div id="root"></div>', () => '<div id="root" data-product="' + escape(p.id) + '">' + content + '</div>'));
    } catch {
      res.status(503).type('text').send('Halaman produk sementara tidak tersedia.');
    }
  });
}
