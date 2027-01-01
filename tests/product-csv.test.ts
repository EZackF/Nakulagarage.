import { describe, expect, it } from 'vitest';
import {
  MAX_CSV_BYTES,
  MAX_CSV_COLS,
  MAX_CSV_ROWS,
  PRODUCT_CSV_HEADERS,
  buildCsvTemplate,
  buildProductsCsv,
  hasRealPartNumber,
  isValidCsvImageUrl,
  normalizeCsvCategory,
  normalizeCsvCondition,
  parseCsvInteger,
  parseCsvText,
  sanitizeCsvCell,
  unsanitizeCsvCell,
} from '../src/lib/product-csv';
import type { Product } from '../src/types';

describe('product CSV utilities', () => {
  it('parses standard comma-delimited CSV with UTF-8 BOM, quotes, and embedded commas/newlines', () => {
    const csv = '\uFEFF' + [
      'sku,partNumber,name,category,price,stock,description',
      'NG-001,81510-12160,"Lampu Sein, KE70 ""DX""",Eksterior,350000,8,"Baris 1\nBaris 2, cocok KE70"',
      'NG-002,,Karet Mudflap,Aksesoris,"Rp 175.000",15,"Polos"',
      '',
    ].join('\r\n');

    const res = parseCsvText(csv);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.delimiter).toBe(',');
    expect(res.headers).toEqual(['sku', 'partNumber', 'name', 'category', 'price', 'stock', 'description']);
    expect(res.rows).toHaveLength(2);
    expect(res.rows[0]).toEqual({
      rowNumber: 2,
      values: {
        sku: 'NG-001',
        partNumber: '81510-12160',
        name: 'Lampu Sein, KE70 "DX"',
        category: 'Eksterior',
        price: '350000',
        stock: '8',
        description: 'Baris 1\nBaris 2, cocok KE70',
      },
    });
    expect(res.rows[1].rowNumber).toBe(3);
    expect(res.rows[1].values.partNumber).toBe('');
  });

  it('auto-detects semicolon delimiter from Indonesian/European Excel exports and maps ID header aliases', () => {
    const csv = [
      'kode sku;OEM;Nama Produk;Kategori;Harga;Stok;Kondisi;Diskon;Berat Gram;Model Kendaraan;Tahun;Varian;Foto',
      'NG-REM-10;04465-12010;Kampas Rem Depan;Rem;150.000;12;Baru;10%;850;Toyota Corolla;1980-1984;DX;/logo.png',
    ].join('\n');

    const res = parseCsvText(csv);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.delimiter).toBe(';');
    expect(res.headers).toEqual([
      'sku',
      'partNumber',
      'name',
      'category',
      'price',
      'stock',
      'condition',
      'discountPercent',
      'weight',
      'compatibility',
      'fitmentYears',
      'fitmentVariant',
      'image',
    ]);
    expect(res.rows[0].values.sku).toBe('NG-REM-10');
    expect(res.rows[0].values.partNumber).toBe('04465-12010');
    expect(res.rows[0].values.price).toBe('150.000');
  });

  it('rejects malformed CSV, NUL bytes, duplicate alias headers, and size/row/column limits', () => {
    expect(parseCsvText('sku,name\nNG-1,"unclosed quote').ok).toBe(false);
    expect(parseCsvText('sku,name\nNG-1,\0bad').ok).toBe(false);
    expect(parseCsvText('price,harga\n10000,20000').ok).toBe(false);
    expect(parseCsvText('foo,bar\n1,2').ok).toBe(false);
    expect(parseCsvText('').ok).toBe(false);

    // > MAX_CSV_COLS
    const wideHeader = Array.from({ length: MAX_CSV_COLS + 1 }, (_, i) => `col${i}`).join(',');
    expect(parseCsvText(`${wideHeader}\n1`).ok).toBe(false);

    // > MAX_CSV_ROWS
    const tooManyRows = ['sku,stock', ...Array.from({ length: MAX_CSV_ROWS + 1 }, (_, i) => `NG-${i},5`)].join('\n');
    const overRows = parseCsvText(tooManyRows);
    expect(overRows.ok).toBe(false);
    if (!overRows.ok) expect(overRows.error).toMatch(/500/);

    // > MAX_CSV_BYTES
    const hugeCsv = 'sku,description\nNG-1,' + 'a'.repeat(MAX_CSV_BYTES + 10);
    expect(parseCsvText(hugeCsv).ok).toBe(false);
  });

  it('parses IDR integers strictly and rejects negatives, decimals, and out-of-range values', () => {
    expect(parseCsvInteger('150000', { min: 1, max: 2_147_483_647, allowCurrency: true })).toBe(150000);
    expect(parseCsvInteger('Rp 150.000', { min: 1, max: 2_147_483_647, allowCurrency: true })).toBe(150000);
    expect(parseCsvInteger('Rp. 1.250.000', { min: 1, max: 2_147_483_647, allowCurrency: true })).toBe(1250000);
    expect(parseCsvInteger('Rp150.000,00', { min: 1, max: 2_147_483_647, allowCurrency: true })).toBe(150000);
    expect(parseCsvInteger('150,000', { min: 1, max: 2_147_483_647, allowCurrency: true })).toBe(150000);
    expect(parseCsvInteger('150,000.00', { min: 1, max: 2_147_483_647, allowCurrency: true })).toBe(150000);
    expect(parseCsvInteger('15%', { min: 0, max: 100, allowPercent: true })).toBe(15);
    expect(parseCsvInteger('0', { min: 0, max: 100 })).toBe(0);

    expect(parseCsvInteger('-5000', { min: 0, max: 100000, allowCurrency: true })).toBeNull();
    expect(parseCsvInteger('1250.5', { min: 1, max: 100000, allowCurrency: true })).toBeNull();
    expect(parseCsvInteger('1250,50', { min: 1, max: 100000, allowCurrency: true })).toBeNull();
    expect(parseCsvInteger('150.000,50', { min: 1, max: 1000000, allowCurrency: true })).toBeNull();
    expect(parseCsvInteger('150,000.25', { min: 1, max: 1000000, allowCurrency: true })).toBeNull();
    expect(parseCsvInteger('0', { min: 1, max: 100000, allowCurrency: true })).toBeNull();
    expect(parseCsvInteger('NaN', { min: 0, max: 100 })).toBeNull();
    expect(parseCsvInteger('101', { min: 0, max: 100 })).toBeNull();
  });

  it('normalizes condition, category, part number visibility, and image URLs strictly', () => {
    expect(normalizeCsvCondition('New')).toBe('New');
    expect(normalizeCsvCondition('Baru')).toBe('New');
    expect(normalizeCsvCondition('Bekas')).toBe('Used');
    expect(normalizeCsvCondition('Used')).toBe('Used');
    expect(normalizeCsvCondition('NOS')).toBe('NOS');
    expect(normalizeCsvCondition('Refurbished')).toBeNull();

    expect(normalizeCsvCategory('Mesin')).toBe('Sistem Mesin');
    expect(normalizeCsvCategory('Rem')).toBe('Kaki-Kaki & Rem');
    expect(normalizeCsvCategory('')).toBeNull();
    expect(normalizeCsvCategory('a'.repeat(101))).toBeNull();

    expect(isValidCsvImageUrl('/logo.png')).toBe(true);
    expect(isValidCsvImageUrl('/api/media/products/abc.webp')).toBe(true);
    expect(isValidCsvImageUrl('https://cdn.example/part.jpg')).toBe(true);
    expect(isValidCsvImageUrl('http://insecure.example/part.jpg')).toBe(false);
    expect(isValidCsvImageUrl('//evil.example/part.jpg')).toBe(false);
    expect(isValidCsvImageUrl('/\\evil.com/x.jpg')).toBe(false);
    expect(isValidCsvImageUrl('https://cdn.example/a\\b.jpg')).toBe(false);
    expect(isValidCsvImageUrl('javascript:alert(1)')).toBe(false);
    expect(isValidCsvImageUrl('data:image/png;base64,AAAA')).toBe(false);

    expect(hasRealPartNumber('81510-12160')).toBe(true);
    expect(hasRealPartNumber('')).toBe(false);
    expect(hasRealPartNumber('N/A')).toBe(false);
    expect(hasRealPartNumber('-')).toBe(false);
  });

  it('protects CSV export cells against formula injection and round-trips template/catalog exports', () => {
    expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(sanitizeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(sanitizeCsvCell('-SUM(A1:A2)')).toBe('"\'-SUM(A1:A2)"');
    expect(sanitizeCsvCell('@SUM(1,2)')).toBe('"\'@SUM(1,2)"');
    expect(sanitizeCsvCell('  =HYPERLINK("https://evil")')).toBe('"\'  =HYPERLINK(""https://evil"")"');
    expect(sanitizeCsvCell('04111-16040')).toBe('"04111-16040"');
    expect(sanitizeCsvCell('NG-TYT-001')).toBe('"NG-TYT-001"');

    const template = buildCsvTemplate();
    expect(template.startsWith('\uFEFF')).toBe(true);
    const parsedTemplate = parseCsvText(template);
    expect(parsedTemplate.ok).toBe(true);
    if (!parsedTemplate.ok) return;
    expect(parsedTemplate.headers).toEqual([...PRODUCT_CSV_HEADERS]);
    expect(parsedTemplate.rows).toHaveLength(2);
    expect(parsedTemplate.rows[0].values.sku).toBe('NG-TYT-001');
    expect(parsedTemplate.rows[0].values.partNumber).toBe('81510-12160');
    expect(parsedTemplate.rows[1].values.sku).toBe('NG-ACC-002');
    expect(parsedTemplate.rows[1].values.partNumber).toBe('-');

    const sampleProducts: Product[] = [
      {
        id: 'prod-1',
        sku: 'NG-TYT-009',
        partNumber: '04111-16040',
        name: 'Seal Kit =Test',
        category: 'Sistem Mesin',
        price: 450000,
        stock: 4,
        condition: 'NOS',
        discountPercent: 5,
        weight: 400,
        length: 20,
        width: 15,
        height: 5,
        compatibility: 'Toyota AE86',
        fitmentYears: '1983-1987',
        fitmentVariant: 'GT-Apex',
        description: 'Baris 1\nBaris 2',
        image: '/api/media/products/seal.webp',
      },
    ];
    const exported = buildProductsCsv(sampleProducts);
    expect(exported.startsWith('\uFEFF')).toBe(true);
    const reparsed = parseCsvText(exported);
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) return;
    expect(reparsed.rows).toHaveLength(1);
    expect(reparsed.rows[0].values.id).toBe('prod-1');
    expect(reparsed.rows[0].values.sku).toBe('NG-TYT-009');
    expect(reparsed.rows[0].values.description).toBe('Baris 1\nBaris 2');
  });

  it('losslessly round-trips formula-prefixed values without corrupting legitimate apostrophes', () => {
    expect(unsanitizeCsvCell("'- Kondisi mulus")).toBe('- Kondisi mulus');
    expect(unsanitizeCsvCell("'-")).toBe('-');
    expect(unsanitizeCsvCell("'+SKU-1")).toBe('+SKU-1');
    expect(unsanitizeCsvCell("'80s Corolla")).toBe("'80s Corolla");

    const products: Product[] = [
      {
        id: 'p-rt-1',
        sku: '+SKU-1',
        partNumber: '-',
        name: "'80s Corolla Emblem",
        category: 'Eksterior',
        price: 120000,
        stock: 2,
        condition: 'Used',
        discountPercent: 0,
        weight: 200,
        length: 10,
        width: 5,
        height: 2,
        compatibility: 'Corolla KE70',
        description: '- Kondisi mulus\n- Klip utuh',
        image: '/logo.png',
      },
      {
        id: 'p-rt-2',
        sku: '-SKU-2',
        partNumber: '',
        name: 'Seal Karet',
        category: 'Eksterior',
        price: 90000,
        stock: 5,
        condition: 'New',
        discountPercent: 0,
        weight: 150,
        length: 10,
        width: 10,
        height: 2,
        compatibility: 'Universal',
        description: '- Baru',
        image: '/logo.png',
      },
    ];

    const exported = buildProductsCsv(products);
    // Export file remains formula-safe for Excel/Sheets
    expect(exported).toContain('"\'+SKU-1"');
    expect(exported).toContain('"\'-SKU-2"');
    expect(exported).toContain('"\'-"');
    expect(exported).toContain('"\'- Kondisi mulus');

    // Re-importing reverses the protective prefix losslessly
    const parsed = parseCsvText(exported);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.rows[0].values.sku).toBe('+SKU-1');
    expect(parsed.rows[0].values.partNumber).toBe('-');
    expect(parsed.rows[0].values.name).toBe("'80s Corolla Emblem");
    expect(parsed.rows[0].values.description).toBe('- Kondisi mulus\n- Klip utuh');
    expect(parsed.rows[1].values.sku).toBe('-SKU-2');
    expect(parsed.rows[1].values.description).toBe('- Baru');
  });

  it('guards against prototype header names, Excel sep= directives, leading blanks, and newline-only memory floods', () => {
    // Prototype keys must be treated as unknown headers rather than resolving Object.prototype properties
    const protoCsv = 'Constructor,toString,__proto__,sku,stock\n1,2,3,NG-1,5';
    const protoParsed = parseCsvText(protoCsv);
    expect(protoParsed.ok).toBe(true);
    if (!protoParsed.ok) return;
    expect(protoParsed.headers).toEqual(['sku', 'stock']);
    expect(protoParsed.unknownHeaders).toEqual(['Constructor', 'toString', '__proto__']);
    expect(protoParsed.rows[0].values).toEqual({ sku: 'NG-1', stock: '5' });

    // Excel `sep=;` directive + leading blank lines
    const excelCsv = '\n\nsep=;\nsku;harga;stok\nNG-1;Rp150.000,00;7\n';
    const excelParsed = parseCsvText(excelCsv);
    expect(excelParsed.ok).toBe(true);
    if (!excelParsed.ok) return;
    expect(excelParsed.delimiter).toBe(';');
    expect(excelParsed.rows).toHaveLength(1);
    expect(excelParsed.rows[0].rowNumber).toBe(5);
    expect(excelParsed.rows[0].values.sku).toBe('NG-1');

    // Huge newline-only payload fails cleanly without storing empty rows
    const blankFlood = '\n'.repeat(100_000);
    expect(parseCsvText(blankFlood)).toEqual({ ok: false, error: 'File CSV kosong.' });
  });
});
