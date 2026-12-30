export const SAFE_MEDIA_FILENAME = /^(?!.*\.\.)[a-zA-Z0-9][a-zA-Z0-9._-]{0,160}\.(?:jpg|jpeg|png|webp|gif)$/i;

const R2_DEV_PRODUCT_RE = /^https:\/\/pub-[a-z0-9]+\.r2\.dev\/products\/((?!.*\.\.)[a-zA-Z0-9][a-zA-Z0-9._-]{0,160}\.(?:jpg|jpeg|png|webp|gif))$/i;

/**
 * Rewrite Cloudflare R2 dev subdomain (*.r2.dev) URLs to same-origin /api/media/products/<file>
 * so browsers without DNS-over-HTTPS (e.g., Safari on Indonesian ISPs) load product photos reliably.
 */
export function toStorefrontImageUrl(url: string): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  const match = R2_DEV_PRODUCT_RE.exec(trimmed);
  return match ? `/api/media/products/${match[1]}` : trimmed;
}
