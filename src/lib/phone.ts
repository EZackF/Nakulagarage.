/**
 * Normalisasi dan validasi nomor HP Indonesia secara konsisten
 * di seluruh form pendaftaran, profil, dan checkout.
 */
export const PHONE_REGEX = /^[0-9]{10,14}$/;

export function normalizePhone(value: unknown): string {
  if (typeof value !== 'string') return '';
  let cleaned = value.trim().replace(/[\s().-]+/g, '');
  if (cleaned.startsWith('+62')) cleaned = '0' + cleaned.slice(3);
  else if (cleaned.startsWith('62') && cleaned.length >= 11) cleaned = '0' + cleaned.slice(2);
  return cleaned;
}

export function isValidPhone(value: unknown): boolean {
  return PHONE_REGEX.test(normalizePhone(value));
}
