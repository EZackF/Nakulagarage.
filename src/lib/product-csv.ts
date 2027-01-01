import type { Product, ProductCondition } from '../types.js';
import { toOfficialCategoryLabel } from './categoryFilter.js';

export const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_CSV_ROWS = 500;
export const MAX_CSV_COLS = 30;

export const PRODUCT_CSV_HEADERS = [
  'id',
  'sku',
  'partNumber',
  'name',
  'category',
  'price',
  'stock',
  'condition',
  'discountPercent',
  'weight',
  'length',
  'width',
  'height',
  'compatibility',
  'fitmentYears',
  'fitmentVariant',
  'description',
  'image',
] as const;

export type ProductCsvColumn = (typeof PRODUCT_CSV_HEADERS)[number];

export interface ParsedCsvRow {
  rowNumber: number;
  values: Partial<Record<ProductCsvColumn, string>>;
}

export type ParsedCsvResult =
  | {
      ok: true;
      delimiter: ',' | ';';
      headers: ProductCsvColumn[];
      unknownHeaders: string[];
      rows: ParsedCsvRow[];
    }
  | {
      ok: false;
      error: string;
    };

const HEADER_ALIAS_MAP: Record<string, ProductCsvColumn> = {
  // id
  id: 'id',
  product_id: 'id',
  id_produk: 'id',
  // sku
  sku: 'sku',
  kode_sku: 'sku',
  kode_barang: 'sku',
  internal_sku: 'sku',
  // partNumber
  partnumber: 'partNumber',
  part_number: 'partNumber',
  part_no: 'partNumber',
  no_part: 'partNumber',
  nomor_part: 'partNumber',
  oem: 'partNumber',
  kode_oem: 'partNumber',
  // name
  name: 'name',
  nama: 'name',
  nama_produk: 'name',
  nama_barang: 'name',
  nama_suku_cadang: 'name',
  // category
  category: 'category',
  kategori: 'category',
  kategori_produk: 'category',
  // price
  price: 'price',
  harga: 'price',
  harga_idr: 'price',
  harga_rp: 'price',
  // stock
  stock: 'stock',
  stok: 'stock',
  qty: 'stock',
  jumlah_stok: 'stock',
  // condition
  condition: 'condition',
  kondisi: 'condition',
  kondisi_barang: 'condition',
  // discountPercent
  discountpercent: 'discountPercent',
  discount_percent: 'discountPercent',
  diskon: 'discountPercent',
  discount: 'discountPercent',
  diskon_persen: 'discountPercent',
  // weight
  weight: 'weight',
  berat: 'weight',
  berat_gram: 'weight',
  berat_g: 'weight',
  // length / width / height
  length: 'length',
  panjang: 'length',
  panjang_cm: 'length',
  width: 'width',
  lebar: 'width',
  lebar_cm: 'width',
  height: 'height',
  tinggi: 'height',
  tinggi_cm: 'height',
  // compatibility
  compatibility: 'compatibility',
  kecocokan: 'compatibility',
  model: 'compatibility',
  model_kendaraan: 'compatibility',
  // fitmentYears
  fitmentyears: 'fitmentYears',
  fitment_years: 'fitmentYears',
  tahun: 'fitmentYears',
  tahun_kendaraan: 'fitmentYears',
  // fitmentVariant
  fitmentvariant: 'fitmentVariant',
  fitment_variant: 'fitmentVariant',
  varian: 'fitmentVariant',
  varian_kendaraan: 'fitmentVariant',
  // description
  description: 'description',
  deskripsi: 'description',
  keterangan: 'description',
  // image
  image: 'image',
  foto: 'image',
  image_url: 'image',
  url_foto: 'image',
};

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * RFC 4180 cell quoting with spreadsheet CSV formula injection protection.
 */
export function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r\n?/g, '\n');
  if (/^\s*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Reverses the single leading quote added by `sanitizeCsvCell` for lossless round-trip
 * imports, while preserving legitimate apostrophes such as `'80s`.
 */
export function unsanitizeCsvCell(value: string): string {
  return value.replace(/^'(?=\s*[=+\-@\t\r])/, '');
}

function detectDelimiter(text: string): ',' | ';' {
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes) {
      if (ch === '\n' || ch === '\r') break;
      if (ch === ',') commas++;
      else if (ch === ';') semicolons++;
    }
  }

  return semicolons > commas ? ';' : ',';
}

/**
 * Strict RFC 4180 CSV parser supporting UTF-8 BOM, Excel `sep=` directive,
 * auto `,` / `;` delimiter, quoted values with escaped `""`, embedded delimiters/newlines,
 * lossless formula-prefix round-tripping, and memory/row/column safety caps.
 */
export function parseCsvText(rawText: string): ParsedCsvResult {
  if (typeof rawText !== 'string') {
    return { ok: false, error: 'Konten CSV harus berupa teks.' };
  }
  if (rawText.includes('\0')) {
    return { ok: false, error: 'File CSV mengandung byte tidak valid (NUL).' };
  }
  const byteLength = new TextEncoder().encode(rawText).byteLength;
  if (byteLength > MAX_CSV_BYTES) {
    return { ok: false, error: 'Ukuran file CSV melebihi batas maksimal 2 MB.' };
  }

  let text = rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText;
  if (!text.trim()) {
    return { ok: false, error: 'File CSV kosong.' };
  }

  // Skip leading blank lines and optional Excel `sep=,` / `sep=;` directive while tracking 1-based line offset.
  let recordNumber = 1;
  let explicitDelimiter: ',' | ';' | null = null;
  let offset = 0;
  while (offset < text.length) {
    let lineEnd = offset;
    while (lineEnd < text.length && text[lineEnd] !== '\n' && text[lineEnd] !== '\r') {
      lineEnd++;
    }
    const line = text.slice(offset, lineEnd);
    const nextOffset =
      lineEnd < text.length
        ? text[lineEnd] === '\r' && text[lineEnd + 1] === '\n'
          ? lineEnd + 2
          : lineEnd + 1
        : lineEnd;

    if (!line.trim()) {
      offset = nextOffset;
      recordNumber++;
      continue;
    }

    const sepMatch = !explicitDelimiter ? line.trim().match(/^sep=([,;])$/i) : null;
    if (sepMatch) {
      explicitDelimiter = sepMatch[1] as ',' | ';';
      offset = nextOffset;
      recordNumber++;
      continue;
    }
    break;
  }

  text = text.slice(offset);
  if (!text.trim()) {
    return { ok: false, error: 'File CSV kosong.' };
  }

  const delimiter = explicitDelimiter ?? detectDelimiter(text);
  const nonEmptyRecords: Array<{ rowNumber: number; cells: string[] }> = [];

  let cells: string[] = [];
  let field = '';
  let inQuotes = false;
  let atFieldStart = true;
  let justClosedQuote = false;

  const pushRecord = (): string | null => {
    cells.push(field);
    if (cells.some(c => c.trim() !== '')) {
      if (nonEmptyRecords.length >= MAX_CSV_ROWS + 1) {
        return `Jumlah data melebihi batas maksimal ${MAX_CSV_ROWS} baris per impor.`;
      }
      nonEmptyRecords.push({ rowNumber: recordNumber, cells });
    }
    recordNumber++;
    cells = [];
    field = '';
    atFieldStart = true;
    justClosedQuote = false;
    return null;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          justClosedQuote = true;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (justClosedQuote) {
      if (ch === delimiter) {
        cells.push(field);
        if (cells.length >= MAX_CSV_COLS) {
          return { ok: false, error: `Jumlah kolom CSV melebihi batas maksimal ${MAX_CSV_COLS} kolom.` };
        }
        field = '';
        atFieldStart = true;
        justClosedQuote = false;
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        const rowErr = pushRecord();
        if (rowErr) return { ok: false, error: rowErr };
      } else if (ch === '\n') {
        const rowErr = pushRecord();
        if (rowErr) return { ok: false, error: rowErr };
      } else if (ch === ' ' || ch === '\t') {
        // Tolerate trailing spaces after closing quote
      } else {
        return { ok: false, error: `Format tanda kutip pada baris ${recordNumber} tidak valid.` };
      }
      continue;
    }

    if (atFieldStart && ch === '"') {
      inQuotes = true;
      atFieldStart = false;
      continue;
    }

    if (ch === delimiter) {
      cells.push(field);
      if (cells.length >= MAX_CSV_COLS) {
        return { ok: false, error: `Jumlah kolom CSV melebihi batas maksimal ${MAX_CSV_COLS} kolom.` };
      }
      field = '';
      atFieldStart = true;
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      const rowErr = pushRecord();
      if (rowErr) return { ok: false, error: rowErr };
    } else if (ch === '\n') {
      const rowErr = pushRecord();
      if (rowErr) return { ok: false, error: rowErr };
    } else {
      field += ch;
      atFieldStart = false;
    }
  }

  if (inQuotes) {
    return { ok: false, error: 'Tanda kutip (") tidak ditutup dengan benar pada file CSV.' };
  }

  if (!atFieldStart || cells.length > 0 || justClosedQuote) {
    const rowErr = pushRecord();
    if (rowErr) return { ok: false, error: rowErr };
  }

  if (nonEmptyRecords.length === 0) {
    return { ok: false, error: 'File CSV kosong.' };
  }

  const headerRecord = nonEmptyRecords[0];
  if (headerRecord.cells.length > MAX_CSV_COLS) {
    return { ok: false, error: `Jumlah kolom CSV melebihi batas maksimal ${MAX_CSV_COLS} kolom.` };
  }

  const colMapping: Array<ProductCsvColumn | null> = [];
  const headers: ProductCsvColumn[] = [];
  const seenCols = new Set<ProductCsvColumn>();
  const unknownHeaders: string[] = [];

  for (const rawHeader of headerRecord.cells) {
    const key = normalizeHeaderKey(rawHeader);
    const canonical = Object.hasOwn(HEADER_ALIAS_MAP, key) ? HEADER_ALIAS_MAP[key] : null;
    if (canonical) {
      if (seenCols.has(canonical)) {
        return { ok: false, error: `Header CSV duplikat untuk kolom "${canonical}".` };
      }
      seenCols.add(canonical);
      headers.push(canonical);
      colMapping.push(canonical);
    } else {
      if (rawHeader.trim()) unknownHeaders.push(rawHeader.trim());
      colMapping.push(null);
    }
  }

  if (headers.length === 0) {
    return { ok: false, error: 'Header CSV tidak dikenali. Gunakan template CSV NakulaGarage.' };
  }

  const dataRecords = nonEmptyRecords.slice(1);
  if (dataRecords.length > MAX_CSV_ROWS) {
    return { ok: false, error: `Jumlah data melebihi batas maksimal ${MAX_CSV_ROWS} baris per impor.` };
  }

  const rows: ParsedCsvRow[] = dataRecords.map(rec => {
    const values: Partial<Record<ProductCsvColumn, string>> = {};
    for (let i = 0; i < colMapping.length; i++) {
      const col = colMapping[i];
      if (col) {
        values[col] = unsanitizeCsvCell(rec.cells[i] ?? '');
      }
    }
    return { rowNumber: rec.rowNumber, values };
  });

  return { ok: true, delimiter, headers, unknownHeaders, rows };
}

/**
 * Parses clean integers and optional IDR thousand-grouped currency strings
 * (e.g. "Rp 150.000", "Rp150.000,00", "150,000.00").
 * Strictly rejects negative values, non-zero decimals like "1250.5" / "150.000,50",
 * NaN, Infinity, or out-of-range numbers.
 */
export function parseCsvInteger(
  raw: string,
  opts: { min: number; max: number; allowCurrency?: boolean; allowPercent?: boolean },
): number | null {
  let text = raw.trim();
  if (!text) return null;

  if (opts.allowCurrency) {
    text = text.replace(/^(?:rp\.?|idr)\s*/i, '').trim();
    // Strip unambiguous zero-decimal cents from Excel currency exports (Rp150.000,00 or 150,000.00)
    if (/^(?:\d{1,3}(?:\.\d{3})+|\d+),00$/.test(text)) {
      text = text.slice(0, -3);
    } else if (/^(?:\d{1,3}(?:,\d{3})+|\d+)\.00$/.test(text)) {
      text = text.slice(0, -3);
    }
  }
  if (opts.allowPercent) {
    text = text.replace(/\s*%$/, '').trim();
  }

  let digits: string;
  if (/^\d+$/.test(text)) {
    digits = text;
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) {
    digits = text.replace(/\./g, '');
  } else if (/^\d{1,3}(?:,\d{3})+$/.test(text)) {
    digits = text.replace(/,/g, '');
  } else {
    return null;
  }

  const value = Number(digits);
  if (!Number.isSafeInteger(value) || value < opts.min || value > opts.max) {
    return null;
  }
  return value;
}

export function normalizeCsvCondition(raw: string): ProductCondition | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  if (key === 'new' || key === 'baru' || key === 'baru (new)') return 'New';
  if (key === 'used' || key === 'bekas' || key === 'bekas (used)' || key === 'copotan') return 'Used';
  if (key === 'nos' || key === 'new old stock' || key === 'nos (new old stock)') return 'NOS';
  return null;
}

export function normalizeCsvCategory(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 100 || CONTROL_CHAR_RE.test(trimmed)) return null;
  const official = toOfficialCategoryLabel(trimmed);
  return official.length <= 100 ? official : null;
}

export function isValidCsvImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500 || CONTROL_CHAR_RE.test(trimmed) || trimmed.includes('\\')) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    return new URL(trimmed).protocol === 'https:';
  } catch {
    return false;
  }
}

export function hasRealPartNumber(value: string | null | undefined): boolean {
  const clean = (value ?? '').trim();
  return Boolean(clean && !/^(n\/a|-)$/i.test(clean));
}

export function buildProductsCsv(products: Product[]): string {
  const lines = [
    PRODUCT_CSV_HEADERS.map(sanitizeCsvCell).join(','),
    ...products.map(p =>
      [
        p.id,
        p.sku ?? '',
        hasRealPartNumber(p.partNumber) ? p.partNumber.trim() : '-',
        p.name,
        p.category,
        p.price,
        p.stock,
        p.condition || 'New',
        p.discountPercent ?? 0,
        p.weight ?? 0,
        p.length ?? 0,
        p.width ?? 0,
        p.height ?? 0,
        p.compatibility ?? '',
        p.fitmentYears ?? '',
        p.fitmentVariant ?? '',
        p.description ?? '',
        p.image ?? '',
      ]
        .map(sanitizeCsvCell)
        .join(','),
    ),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export function buildCsvTemplate(): string {
  const sampleRows: Array<Array<string | number>> = [
    [
      '',
      'NG-TYT-001',
      '81510-12160',
      'Lampu Sein Depan Toyota Corolla KE70 DX',
      'Eksterior',
      350000,
      8,
      'New',
      0,
      600,
      22,
      14,
      10,
      'Toyota Corolla KE70',
      '1980-1984',
      'DX',
      'Lampu sein depan set kanan-kiri kualitas OEM untuk Toyota Corolla KE70 DX.',
      '',
    ],
    [
      '',
      'NG-ACC-002',
      '-',
      'Karet Mudflap Belakang Universal Klasik',
      'Aksesoris',
      175000,
      15,
      'New',
      10,
      450,
      28,
      20,
      4,
      'Universal Mobil Klasik',
      '',
      '',
      'Sepasang karet mudflap hitam polos tanpa kode OEM pabrikan, cocok untuk sedan klasik.',
      '',
    ],
  ];

  const lines = [
    PRODUCT_CSV_HEADERS.map(sanitizeCsvCell).join(','),
    ...sampleRows.map(row => row.map(sanitizeCsvCell).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}
