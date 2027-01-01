import { WHATSAPP_NUMBER } from './whatsapp.js';
import { DEFAULT_IDR_PER_USD, idrToUsd } from './locale.js';
import { hasRealPartNumber } from './product-csv.js';

export interface InternationalCountry {
  code: string;
  name: string;
  region: string;
  etd: string;
}

export const INTERNATIONAL_COUNTRIES: readonly InternationalCountry[] = [
  { code: 'US', name: 'United States', region: 'North America', etd: '4–8 business days' },
  { code: 'CA', name: 'Canada', region: 'North America', etd: '5–9 business days' },
  { code: 'GB', name: 'United Kingdom', region: 'Europe', etd: '4–8 business days' },
  { code: 'DE', name: 'Germany', region: 'Europe', etd: '4–8 business days' },
  { code: 'NL', name: 'Netherlands', region: 'Europe', etd: '4–8 business days' },
  { code: 'FR', name: 'France', region: 'Europe', etd: '4–8 business days' },
  { code: 'IT', name: 'Italy', region: 'Europe', etd: '5–9 business days' },
  { code: 'AU', name: 'Australia', region: 'Oceania', etd: '3–7 business days' },
  { code: 'NZ', name: 'New Zealand', region: 'Oceania', etd: '4–8 business days' },
  { code: 'JP', name: 'Japan', region: 'Asia', etd: '3–6 business days' },
  { code: 'SG', name: 'Singapore', region: 'Southeast Asia', etd: '2–5 business days' },
  { code: 'MY', name: 'Malaysia', region: 'Southeast Asia', etd: '2–5 business days' },
  { code: 'TH', name: 'Thailand', region: 'Southeast Asia', etd: '3–6 business days' },
  { code: 'AE', name: 'United Arab Emirates', region: 'Middle East', etd: '4–8 business days' },
  { code: 'SA', name: 'Saudi Arabia', region: 'Middle East', etd: '5–9 business days' },
  { code: 'OTHER', name: 'Other Country', region: 'Worldwide', etd: '5–14 business days' },
] as const;

export const INTERNATIONAL_CARRIERS = ['DHL Express', 'FedEx', 'Pos Indonesia EMS'] as const;
export type InternationalCarrier = (typeof INTERNATIONAL_CARRIERS)[number];

export const OVERSIZE_WEIGHT_KG = 20;
export const OVERSIZE_DIMENSION_CM = 100;
const EXPRESS_VOLUMETRIC_DIVISOR = 5000;
const MAX_WHATSAPP_MESSAGE_LENGTH = 1800;

const RESTRICTED_EXPORT_CATEGORY_PATTERN = /^(cairan\s*&\s*pelumas|fluids)$/i;
const RESTRICTED_EXPORT_KEYWORD_PATTERN =
  /\b(oli|engine oil|gear oil|atf|coolant|minyak rem|brake fluid|radiator coolant|aki|accu|battery|aerosol|spray|grease|gemuk)\b/i;
const DRY_PART_EXEMPTION_PATTERN =
  /\b(filter|seal|sil|pompa|pump|tutup|cap|selang|hose|sensor|switch|klem|clamp|kabel|cable|bracket|tray|tatakan|karter|pan|dipstick|paking|gasket|tabung|tank|reservoir|nozzle|cooler|saklar|relay|terminal|cover|baut|bolt|ring)\b/i;

export interface ExportInspectableItem {
  name: string;
  category?: string | null;
  partNumber?: string | null;
  weight?: number;
  length?: number;
  width?: number;
  height?: number;
  quantity: number;
  unitPriceIdr?: number;
}

export interface InternationalPackageMetrics {
  actualWeightGrams: number;
  actualWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  maxDimensionCm: number;
  hasMissingDimensions: boolean;
  isOversized: boolean;
}

export function resolveInternationalCountry(code: unknown): InternationalCountry | null {
  if (typeof code !== 'string') return null;
  const upper = code.trim().toUpperCase();
  return INTERNATIONAL_COUNTRIES.find((c) => c.code === upper) ?? null;
}

export function resolveInternationalCarrier(carrier: unknown): InternationalCarrier | null {
  if (typeof carrier !== 'string') return null;
  const lower = carrier.trim().toLowerCase();
  return INTERNATIONAL_CARRIERS.find((c) => c.toLowerCase() === lower) ?? null;
}

export function isRestrictedForInternationalExport(item: Pick<ExportInspectableItem, 'name' | 'category'>): boolean {
  const category = (item.category ?? '').trim();
  if (RESTRICTED_EXPORT_CATEGORY_PATTERN.test(category)) return true;
  if (!RESTRICTED_EXPORT_KEYWORD_PATTERN.test(item.name)) return false;
  // Exempt dry hardware components whose names mention oil/battery/coolant (e.g. Filter Oli, Klem Aki, Sensor Coolant).
  return !DRY_PART_EXEMPTION_PATTERN.test(item.name);
}

export function findRestrictedExportItems<T extends Pick<ExportInspectableItem, 'name' | 'category'>>(items: T[]): T[] {
  return items.filter((item) => isRestrictedForInternationalExport(item));
}

export function calculateInternationalPackageMetrics(items: ExportInspectableItem[]): InternationalPackageMetrics {
  let actualWeightGrams = 0;
  let volumetricWeightKg = 0;
  let maxDimensionCm = 0;
  let hasMissingDimensions = false;

  for (const item of items) {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const weight = Math.max(0, Number(item.weight) || 0);
    const length = Math.max(0, Number(item.length) || 0);
    const width = Math.max(0, Number(item.width) || 0);
    const height = Math.max(0, Number(item.height) || 0);

    actualWeightGrams += weight * qty;
    maxDimensionCm = Math.max(maxDimensionCm, length, width, height);

    if (length > 0 && width > 0 && height > 0) {
      volumetricWeightKg += ((length * width * height) / EXPRESS_VOLUMETRIC_DIVISOR) * qty;
    } else {
      hasMissingDimensions = true;
    }
  }

  const actualWeightKg = Math.round((actualWeightGrams / 1000) * 100) / 100;
  const roundedVolKg = Math.round(volumetricWeightKg * 100) / 100;
  const rawMaxKg = Math.max(actualWeightKg, roundedVolKg);
  // Express air couriers bill in 0.5 kg increments with a 0.5 kg minimum.
  const chargeableWeightKg = Math.max(0.5, Math.ceil(rawMaxKg * 2) / 2);
  const isOversized = chargeableWeightKg > OVERSIZE_WEIGHT_KG || maxDimensionCm >= OVERSIZE_DIMENSION_CM;

  return {
    actualWeightGrams: Math.round(actualWeightGrams),
    actualWeightKg,
    volumetricWeightKg: roundedVolKg,
    chargeableWeightKg,
    maxDimensionCm: Math.round(maxDimensionCm),
    hasMissingDimensions,
    isOversized,
  };
}

export function sanitizeQuoteField(value: string, maxLen: number): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export interface InternationalQuotePayload {
  quoteId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  countryName: string;
  cityPostal: string;
  customerAddress: string;
  carrier: InternationalCarrier;
  subtotalIdr: number;
  metrics: InternationalPackageMetrics;
  items: Array<{
    name: string;
    partNumber: string;
    quantity: number;
    unitPriceIdr: number;
  }>;
  idrPerUsd?: number;
}

export function buildInternationalQuoteLinks(payload: InternationalQuotePayload) {
  const rate = payload.idrPerUsd ?? DEFAULT_IDR_PER_USD;
  const estUsd = idrToUsd(payload.subtotalIdr, rate).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const itemLines = payload.items.map(
    (item, idx) =>
      `${idx + 1}. ${sanitizeQuoteField(item.name, 70)}${hasRealPartNumber(item.partNumber) ? ` (${sanitizeQuoteField(item.partNumber, 30)})` : ''} x${item.quantity} — Rp ${(item.unitPriceIdr * item.quantity).toLocaleString('id-ID')}`,
  );

  const lines = [
    `INTERNATIONAL SHIPPING QUOTE — ${sanitizeQuoteField(payload.quoteId, 32)}`,
    `Name: ${sanitizeQuoteField(payload.customerName, 100)}`,
    `Email: ${sanitizeQuoteField(payload.customerEmail, 120)}`,
    `Phone/WA: ${sanitizeQuoteField(payload.customerPhone, 24)}`,
    `Destination: ${sanitizeQuoteField(payload.cityPostal, 100)}, ${sanitizeQuoteField(payload.countryName, 60)}`,
    `Address: ${sanitizeQuoteField(payload.customerAddress, 240)}`,
    `Preferred Carrier: ${payload.carrier}`,
    `Chargeable Weight: ${payload.metrics.chargeableWeightKg} kg (Actual ${payload.metrics.actualWeightKg} kg / Vol ${payload.metrics.volumetricWeightKg} kg)${payload.metrics.isOversized ? ' [OVERSIZED CARGO]' : ''}`,
    `Parts Subtotal: Rp ${payload.subtotalIdr.toLocaleString('id-ID')} (Est. $${estUsd})`,
    '',
    'Items:',
    ...itemLines,
    '',
    'Customs duties & destination import taxes acknowledged by buyer.',
  ];

  const truncationSuffix = '\n...(truncated for length)';
  let message = lines.join('\n');
  if (message.length > MAX_WHATSAPP_MESSAGE_LENGTH) {
    message = message.slice(0, MAX_WHATSAPP_MESSAGE_LENGTH - truncationSuffix.length).trimEnd() + truncationSuffix;
  }

  const subject = `International Shipping Quote ${sanitizeQuoteField(payload.quoteId, 32)} — NakulaGarage`;
  return {
    message,
    whatsappUrl: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`,
    mailtoUrl: `mailto:nakulagarage8@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`,
  };
}
