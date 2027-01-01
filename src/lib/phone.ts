/**
 * Normalisasi dan validasi nomor HP Indonesia (domestik) serta nomor telepon
 * internasional format E.164 (+countrycode...) untuk checkout & pengiriman global.
 */
export const PHONE_REGEX = /^[0-9]{10,14}$/;
export const INTERNATIONAL_PHONE_REGEX = /^\+[1-9][0-9]{6,14}$/;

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

export function normalizeInternationalPhone(value: unknown): string {
  if (typeof value !== 'string') return '';
  let cleaned = value.trim().replace(/[\s().-]+/g, '');
  if (cleaned.startsWith('00')) cleaned = '+' + cleaned.slice(2);
  return cleaned;
}

export function isValidInternationalPhone(value: unknown): boolean {
  return INTERNATIONAL_PHONE_REGEX.test(normalizeInternationalPhone(value));
}
